// Mode direct : connexions permanentes vers les équipements, partagées par Windows et Mac (C# 5).
//  - ATEM (UDP 9910) : session gardée ouverte, l'état poussé par le mélangeur est relayé à l'interface.
//  - Protocole Videohub (TCP 9990) : grilles Videohub et Blackmagic MultiView.
// L'interface ouvre une connexion (/api/live/open), envoie des commandes (/api/live/send) et reçoit
// en continu (/api/live/poll, attente longue) tout ce que l'équipement annonce, y compris les changements
// faits par un autre logiciel ou un panneau matériel.
using System;
using System.Collections.Generic;
using System.Collections.Specialized;
using System.Net.Sockets;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;

class LiveEvent { public long Rev; public string Key, Type, Text; }

abstract class LiveConn
{
    public string Key, Host, Kind; public int Port;
    public volatile bool Stop;
    public volatile bool Connected;
    public string Error = "", Product = "";
    public DateTime LastTouch = DateTime.Now;
    public LiveHub Hub;
    protected readonly object StateLock = new object();
    public abstract string FullState();          // null tant que l'état initial n'est pas reçu
    public abstract void Send(string body);
    public abstract void Run();
    // une connexion arrêtée se tait : une nouvelle connexion a peut-être déjà repris la même adresse (même clé)
    protected void Emit(string type, string text) { if (!Stop) Hub.Emit(Key, type, text); }
    protected void SetStatus(bool c, string err)
    {
        err = err ?? "";
        if (Connected == c && Error == err) return;
        Connected = c; Error = err;
        Emit("status", (c ? "1" : "0") + "\n" + err);
    }
    protected void Pause(int ms) { for (int i = 0; i < ms / 50 && !Stop; i++) Thread.Sleep(50); }
}

class LiveHub
{
    public Func<object, string> ToJson;
    public readonly PtzHub Ptz = new PtzHub();   // pont ATEM → caméras PTZ (Ptz.cs)
    public readonly TallyHub Tally = new TallyHub();   // tally du mélangeur vers les caméras, CCU et ROP (Tally.cs)
    public readonly RopHub Rop = new RopHub();   // appui PREVIEW des ROP Panasonic → écran de l'ingénieur vision (RopPreview.cs)
    public LiveHub() { Ptz.Hub = this; Tally.Hub = this; Rop.Hub = this; }
    public bool IsConnected(string key) { lock (lk) { LiveConn c; return conns.TryGetValue(key, out c) && c.Connected && !c.Stop; } }
    // Commande envoyée par le lanceur lui-même (Preview ROP) sur une connexion directe ouverte par l'interface
    public void SendTo(string key, string body)
    {
        LiveConn c;
        lock (lk) { if (key == null || !conns.TryGetValue(key, out c) || c.Stop) throw new Exception("destination pas en mode direct"); }
        c.Send(body);
    }
    readonly object lk = new object();
    readonly Dictionary<string, LiveConn> conns = new Dictionary<string, LiveConn>();
    readonly List<LiveEvent> events = new List<LiveEvent>();
    long rev = 0;

    public void Emit(string key, string type, string text)
    {
        lock (lk)
        {
            rev++;
            events.Add(new LiveEvent { Rev = rev, Key = key, Type = type, Text = text });
            if (events.Count > 4000) events.RemoveRange(0, 1000);
            Monitor.PulseAll(lk);
        }
    }

    public void StopAll() { Rop.StopAll(); Tally.StopAll(); lock (lk) { foreach (LiveConn c in conns.Values) c.Stop = true; conns.Clear(); } Ptz.StopAll(); }

    static readonly Regex HostRx = new Regex(@"^[A-Za-z0-9.\-:]{1,253}$");

    public string HandlePc(string path, NameValueCollection q, byte[] body)
    {
        try
        {
            switch (path)
            {
                case "/api/live/open": return ToJson(Open(q["kind"] ?? "", (q["host"] ?? "").Trim(), q["port"], q["want"] ?? ""));
                case "/api/live/close":
                    lock (lk) { LiveConn c; if (conns.TryGetValue(q["key"] ?? "", out c)) { c.Stop = true; conns.Remove(c.Key); } }
                    return ToJson(new Dictionary<string, object> { { "ok", true } });
                case "/api/live/send":
                    {
                        LiveConn c;
                        lock (lk) { if (!conns.TryGetValue(q["key"] ?? "", out c)) throw new Exception("Connexion directe fermée"); c.LastTouch = DateTime.Now; }
                        c.Send(Encoding.UTF8.GetString(body));
                        return ToJson(new Dictionary<string, object> { { "ok", true } });
                    }
                case "/api/live/poll": return ToJson(Poll(q["since"], q["keys"] ?? ""));
                case "/api/live/ptz":       // corps : caméras PTZ reliées à ce mélangeur, une par ligne
                    Ptz.Configure(q["key"] ?? "", Encoding.UTF8.GetString(body));
                    return ToJson(new Dictionary<string, object> { { "ok", true } });
                case "/api/live/tally":     // corps : appareils qui reçoivent le tally de ce mélangeur, un par ligne
                    Tally.Configure(q["key"] ?? "", Encoding.UTF8.GetString(body));
                    return ToJson(new Dictionary<string, object> { { "ok", true } });
                case "/api/live/rop":       // corps : réglage Preview ROP de ce mélangeur (voir RopHub.Configure), vide pour arrêter
                    Rop.Configure(q["key"] ?? "", Encoding.UTF8.GetString(body));
                    return ToJson(new Dictionary<string, object> { { "ok", true } });
                case "/api/live/tallydo":   // essai d'une couleur pendant 3 s
                    Tally.TestColor(q["key"] ?? "", Encoding.UTF8.GetString(body));
                    return ToJson(new Dictionary<string, object> { { "ok", true } });
                case "/api/live/ptzdo":     // test, AWB, ABB d'une caméra PTZ (corps : voir PtzHub.Direct)
                    return ToJson(new Dictionary<string, object> { { "ok", true }, { "text", Ptz.Direct(Encoding.UTF8.GetString(body)) } });
                case "/api/live/upload":   // corps : image YUV 10 bits déjà convertie par l'interface
                case "/api/live/lock":
                    {
                        LiveConn c;
                        lock (lk) { if (!conns.TryGetValue(q["key"] ?? "", out c)) throw new Exception("Connexion directe fermée"); c.LastTouch = DateTime.Now; }
                        AtemLive a = c as AtemLive; if (a == null) throw new Exception("Réservé aux mélangeurs ATEM");
                        int store, index; int.TryParse(q["store"], out store); int.TryParse(q["index"], out index);
                        if (path == "/api/live/lock") a.Lock(store, q["on"] == "1");
                        else a.Upload(store, index, body, q["name"] ?? "", q["desc"] ?? "", q["last"] != "0");
                        return ToJson(new Dictionary<string, object> { { "ok", true } });
                    }
            }
            throw new Exception("Commande inconnue");
        }
        catch (Exception e) { return ToJson(new Dictionary<string, object> { { "error", e.Message } }); }
    }

    Dictionary<string, object> Open(string kind, string host, string portS, string want)
    {
        if (kind != "atem" && kind != "vh" && kind != "wp") throw new Exception("Type d'équipement inconnu");
        if (host == "" || !HostRx.IsMatch(host)) throw new Exception("Adresse IP invalide");
        int port; if (!int.TryParse(portS, out port) || port < 1 || port > 65535) port = kind == "atem" ? 9910 : kind == "wp" ? 9977 : 9990;
        string key = kind + "|" + host + "|" + port;
        LiveConn c; long r;
        lock (lk)
        {
            r = rev;
            if (!conns.TryGetValue(key, out c))
            {
                if (kind == "atem") c = new AtemLive(want); else c = new VhLive { Wp = kind == "wp" };
                c.Key = key; c.Host = host; c.Port = port; c.Kind = kind; c.Hub = this;
                conns[key] = c;
                LiveConn cc = c;
                Thread t = new Thread(() => cc.Run()); t.IsBackground = true; t.Name = "live " + key; t.Start();
            }
            c.LastTouch = DateTime.Now;
        }
        return new Dictionary<string, object> { { "key", key }, { "rev", r }, { "connected", c.Connected }, { "error", c.Error }, { "product", c.Product }, { "state", c.FullState() } };
    }

    Dictionary<string, object> Poll(string sinceS, string keys)
    {
        long since; long.TryParse(sinceS, out since);
        DateTime end = DateTime.Now.AddSeconds(12);
        List<object> evs = new List<object>(); List<object> st = new List<object>();
        bool resync = false; long r;
        lock (lk)
        {
            // les connexions que l'interface ne suit plus (onglet fermé, équipement retiré) se ferment seules
            HashSet<string> want = new HashSet<string>(keys.Split(new[] { ',' }, StringSplitOptions.RemoveEmptyEntries));
            foreach (LiveConn c in new List<LiveConn>(conns.Values))
            {
                if (want.Contains(c.Key)) c.LastTouch = DateTime.Now;
                else if ((DateTime.Now - c.LastTouch).TotalSeconds > 40) { c.Stop = true; conns.Remove(c.Key); }
            }
            while (rev <= since && DateTime.Now < end) Monitor.Wait(lk, end - DateTime.Now > TimeSpan.Zero ? end - DateTime.Now : TimeSpan.Zero);
            if (events.Count > 0 && since > 0 && since < events[0].Rev - 1) resync = true;
            else foreach (LiveEvent e in events) if (e.Rev > since) evs.Add(new Dictionary<string, object> { { "r", e.Rev }, { "k", e.Key }, { "t", e.Type }, { "x", e.Text } });
            foreach (LiveConn c in conns.Values) st.Add(new Dictionary<string, object> { { "k", c.Key }, { "c", c.Connected }, { "e", c.Error }, { "p", c.Product } });
            r = rev;
        }
        return new Dictionary<string, object> { { "rev", r }, { "resync", resync }, { "events", evs }, { "conns", st } };
    }
}

// ---------- Protocole Videohub (grilles, MultiView) ----------
// Même principe (blocs texte, END PRELUDE, ACK / NACK) pour les Web Presenter / Streaming Encoder HD et 4K (TCP 9977) :
// pas de PING, le bloc STREAM STATE est redemandé toutes les 2 s (durée, débit et cache ne sont pas envoyés seuls).
class VhLive : LiveConn
{
    public bool Wp;
    readonly object sendLk = new object();
    NetworkStream stream;
    readonly List<string> order = new List<string>();
    readonly Dictionary<string, SortedDictionary<int, string>> idx = new Dictionary<string, SortedDictionary<int, string>>();
    readonly Dictionary<string, List<KeyValuePair<string, string>>> kv = new Dictionary<string, List<KeyValuePair<string, string>>>();
    bool ready;
    static readonly Regex IdxLine = new Regex(@"^(\d+) ");

    public override string FullState()
    {
        lock (StateLock)
        {
            if (!ready) return null;
            StringBuilder sb = new StringBuilder();
            foreach (string h in order)
            {
                sb.Append(h).Append('\n');
                SortedDictionary<int, string> d; List<KeyValuePair<string, string>> l;
                if (idx.TryGetValue(h, out d)) foreach (string v in d.Values) sb.Append(v).Append('\n');
                else if (kv.TryGetValue(h, out l)) foreach (KeyValuePair<string, string> p in l) sb.Append(p.Key).Append(": ").Append(p.Value).Append('\n');
                sb.Append('\n');
            }
            return sb.ToString();
        }
    }

    void Merge(string head, string[] lines)
    {
        lock (StateLock)
        {
            bool indexed = lines.Length > 1;
            for (int i = 1; i < lines.Length; i++) if (!IdxLine.IsMatch(lines[i] + " ")) { indexed = false; break; }
            if (!order.Contains(head)) order.Add(head);
            if (indexed || idx.ContainsKey(head))
            {
                SortedDictionary<int, string> d;
                if (!idx.TryGetValue(head, out d)) { d = new SortedDictionary<int, string>(); idx[head] = d; }
                for (int i = 1; i < lines.Length; i++) { Match m = IdxLine.Match(lines[i] + " "); if (m.Success) d[int.Parse(m.Groups[1].Value)] = lines[i]; }
            }
            else
            {
                List<KeyValuePair<string, string>> l;
                if (!kv.TryGetValue(head, out l)) { l = new List<KeyValuePair<string, string>>(); kv[head] = l; }
                for (int i = 1; i < lines.Length; i++)
                {
                    int c = lines[i].IndexOf(':'); if (c <= 0) continue;
                    string k = lines[i].Substring(0, c).Trim(), v = lines[i].Substring(c + 1).Trim();
                    int at = l.FindIndex(p => p.Key == k);
                    if (at >= 0) l[at] = new KeyValuePair<string, string>(k, v); else l.Add(new KeyValuePair<string, string>(k, v));
                    if ((head == "VIDEOHUB DEVICE:" && k == "Model name") || (head == "IDENTITY:" && k == "Model")) Product = v;
                }
            }
        }
    }

    public override void Send(string body)
    {
        body = body.Replace("\r\n", "\n");
        if (!body.EndsWith("\n\n")) body = body.TrimEnd('\n') + "\n\n";
        Write(body);
    }

    void Write(string s)
    {
        lock (sendLk)
        {
            if (stream == null || !Connected) throw new Exception("Équipement non connecté (" + Host + ")");
            byte[] b = Encoding.UTF8.GetBytes(s);
            stream.Write(b, 0, b.Length); stream.Flush();
        }
    }

    public override void Run()
    {
        while (!Stop)
        {
            TcpClient cl = new TcpClient();
            try
            {
                IAsyncResult ar = cl.BeginConnect(Host, Port, null, null);
                if (!ar.AsyncWaitHandle.WaitOne(3000)) throw new Exception("Pas de réponse de " + Host + ":" + Port);
                cl.EndConnect(ar); cl.NoDelay = true;
                NetworkStream ns = cl.GetStream();
                lock (sendLk) stream = ns;
                lock (StateLock) { ready = false; order.Clear(); idx.Clear(); kv.Clear(); }
                Decoder dec = Encoding.UTF8.GetDecoder();
                StringBuilder acc = new StringBuilder();
                byte[] buf = new byte[65536]; char[] cbuf = new char[131072];
                bool prelude = true;
                DateTime lastRx = DateTime.Now, lastPing = DateTime.Now, start = DateTime.Now;
                while (!Stop)
                {
                    if (ns.DataAvailable)
                    {
                        int n = ns.Read(buf, 0, buf.Length);
                        if (n <= 0) throw new Exception("Connexion fermée par l'équipement");
                        acc.Append(cbuf, 0, dec.GetChars(buf, 0, n, cbuf, 0)).Replace("\r", "");
                        lastRx = DateTime.Now;
                        for (;;)
                        {
                            string a = acc.ToString().TrimStart('\n');
                            int e = a.IndexOf("\n\n");
                            if (e < 0) { if (a.Length > 4000000) throw new Exception("Réponse trop longue de l'équipement"); acc.Clear().Append(a); break; }
                            string blk = a.Substring(0, e);
                            acc.Clear().Append(a.Substring(e + 2));
                            string[] lines = blk.Split('\n');
                            string head = lines[0].Trim();
                            if (head == "END PRELUDE:")
                            {
                                prelude = false;
                                lock (StateLock) ready = true;
                                SetStatus(true, "");
                                Emit("state", FullState());
                            }
                            else if (head == "ACK") { }
                            else if (head == "NAK" || head == "NACK") Emit("nak", "");
                            else if (head.EndsWith(":"))
                            {
                                Merge(head, lines);
                                if (!prelude) Emit("data", blk + "\n\n");
                            }
                        }
                    }
                    else
                    {
                        // connexion fermée par l'équipement (arrêt, câble) : lisible tout de suite, sans attendre le PING
                        if (cl.Client.Poll(0, SelectMode.SelectRead) && cl.Client.Available == 0) throw new Exception("Connexion fermée par l'équipement");
                        if (prelude && (DateTime.Now - start).TotalSeconds > 8) throw new Exception("Réponse incomplète (pas un appareil Blackmagic ?)");
                        if (!prelude && (DateTime.Now - lastPing).TotalSeconds > (Wp ? 2 : 8)) { Write(Wp ? "STREAM STATE:\n\n" : "PING:\n\n"); lastPing = DateTime.Now; }
                        if ((DateTime.Now - lastRx).TotalSeconds > 20) throw new Exception("Plus de réponse de l'équipement");
                        Thread.Sleep(20);
                    }
                }
            }
            catch (Exception e) { SetStatus(false, e.Message); }
            finally
            {
                lock (sendLk) stream = null;
                try { cl.Close(); } catch { }
            }
            if (Connected) SetStatus(false, Stop ? "" : "Déconnecté");
            Pause(2000);
        }
    }
}

// ---------- ATEM (UDP 9910) ----------
// Mise en paquets d'après la documentation communautaire (atem-connection / Companion).
class AtemLive : LiveConn
{
    const int F_ACKREQ = 0x01, F_HELLO = 0x02, F_RETRANSMIT = 0x04, F_ACKREPLY = 0x10;
    readonly HashSet<string> want;
    readonly Dictionary<string, string> state = new Dictionary<string, string>();
    readonly List<string> stateOrder = new List<string>();
    bool ssNew;
    readonly Dictionary<string, KeyValuePair<string, byte[]>> tally = new Dictionary<string, KeyValuePair<string, byte[]>>();   // commandes qui décident du tally
    readonly Queue<byte[]> outbox = new Queue<byte[]>();
    readonly object outLk = new object();
    UdpClient udp;
    ushort session;
    int localId;
    bool initDone;
    readonly Queue<int> seenQ = new Queue<int>();
    readonly HashSet<int> seen = new HashSet<int>();
    class Pending { public int Id; public byte[] Pk; public DateTime At; public int Tries; }
    readonly List<Pending> pending = new List<Pending>();

    // nombre d'octets de début de commande qui identifient l'objet (ex. M/E + n° de keyer) : « NOM/k » dans la liste
    readonly Dictionary<string, int> keyLen = new Dictionary<string, int>();

    public AtemLive(string wantCsv)
    {
        want = new HashSet<string>();
        foreach (string t in wantCsv.Split(new[] { ',' }, StringSplitOptions.RemoveEmptyEntries))
        {
            int sl = t.IndexOf('/'), k;
            if (sl == 4 && int.TryParse(t.Substring(5), out k) && k >= 0 && k <= 16) { want.Add(t.Substring(0, 4)); keyLen[t.Substring(0, 4)] = k; }
            else want.Add(t);
        }
        if (want.Count == 0) foreach (string s in new[] { "_pin", "_ver", "_top", "InPr", "AuxS", "MvIn", "MvPr", "PrgI", "PrvI" }) want.Add(s);
    }

    string StateKey(string name, byte[] d)
    {
        int k;
        if (!keyLen.TryGetValue(name, out k))
            k = (name == "_pin" || name == "_ver" || name == "_top") ? 0 : (name == "MvPr" || name == "PrgI" || name == "PrvI" || name == "AuxS") ? 1 : 2;
        StringBuilder sb = new StringBuilder(name);
        for (int i = 0; i < k && i < d.Length; i++) sb.Append(':').Append(d[i]);
        return sb.ToString();
    }

    public override string FullState()
    {
        lock (StateLock)
        {
            if (!initDone) return null;
            StringBuilder sb = new StringBuilder();
            foreach (string k in stateOrder) sb.Append(state[k]).Append('\n');
            return sb.ToString();
        }
    }

    // corps : une commande par ligne, « NOM base64 »
    public override void Send(string body)
    {
        if (!Connected) throw new Exception("Mélangeur non connecté (" + Host + ")");
        List<byte> cur = new List<byte>(); List<byte[]> packets = new List<byte[]>();
        foreach (string raw in body.Replace("\r", "").Split('\n'))
        {
            string l = raw.Trim(); if (l == "") continue;
            int sp = l.IndexOf(' '); if (sp != 4) throw new Exception("Commande invalide");
            byte[] c = AtemSession.BuildCommand(l.Substring(0, 4), Convert.FromBase64String(l.Substring(5)));
            if (cur.Count + c.Length > 1300 && cur.Count > 0) { packets.Add(cur.ToArray()); cur.Clear(); }
            cur.AddRange(c);
        }
        if (cur.Count > 0) packets.Add(cur.ToArray());
        lock (outLk) foreach (byte[] p in packets) outbox.Enqueue(p);
    }

    // ---------- Transfert de fichiers vers la media pool ----------
    // Verrou de la réserve (LOCK / LKOB), demande d'envoi (FTSD), morceaux à la demande du mélangeur (FTCD → FTDa),
    // description du fichier (FTFD), fin (FTDC) puis déverrouillage. store 0 = images, 1… = clip n°.
    volatile bool upActive;
    readonly object upLk = new object(), upGate = new object();
    readonly Queue<KeyValuePair<string, byte[]>> upQ = new Queue<KeyValuePair<string, byte[]>>();
    readonly HashSet<int> locksHeld = new HashSet<int>();
    static readonly Random Rnd = new Random();

    void Out(string name, byte[] data) { byte[] c = AtemSession.BuildCommand(name, data); lock (outLk) outbox.Enqueue(c); }
    static byte[] U16(int v) { return new[] { (byte)(v >> 8), (byte)v }; }

    KeyValuePair<string, byte[]> Wait(int ms, Func<string, byte[], bool> match)
    {
        DateTime end = DateTime.Now.AddMilliseconds(ms);
        lock (upLk)
            for (;;)
            {
                while (upQ.Count > 0) { KeyValuePair<string, byte[]> m = upQ.Dequeue(); if (match(m.Key, m.Value)) return m; }
                if (!Connected) throw new Exception("Connexion au mélangeur perdue pendant l'envoi");
                TimeSpan left = end - DateTime.Now; if (left <= TimeSpan.Zero) throw new Exception("Le mélangeur ne répond pas (délai dépassé)");
                Monitor.Wait(upLk, left);
            }
    }

    public void Lock(int store, bool on)
    {
        if (!Connected) throw new Exception("Mélangeur non connecté (" + Host + ")");
        if (on)
        {
            if (locksHeld.Contains(store)) return;
            lock (upLk) upQ.Clear();
            upActive = true;
            Out("LOCK", new byte[] { (byte)(store >> 8), (byte)store, 1, 0 });
            Wait(8000, (n, d) => (n == "LKOB" && d.Length >= 2 && ((d[0] << 8) | d[1]) == store) || (n == "LKST" && d.Length >= 3 && ((d[0] << 8) | d[1]) == store && d[2] == 1));
            locksHeld.Add(store);
        }
        else { if (locksHeld.Remove(store)) Out("LOCK", new byte[] { (byte)(store >> 8), (byte)store, 0, 0 }); }
    }

    public void Upload(int store, int index, byte[] data, string name, string desc, bool unlockAfter)
    {
        lock (upGate)
        {
            upActive = true;
            try
            {
                Lock(store, true);
                lock (upLk) upQ.Clear();
                int tid = Rnd.Next(1, 0xFFFF);
                byte[] rq = new byte[16];
                Array.Copy(U16(tid), 0, rq, 0, 2); Array.Copy(U16(store), 0, rq, 2, 2); Array.Copy(U16(index), 0, rq, 6, 2);
                rq[8] = (byte)(data.Length >> 24); rq[9] = (byte)(data.Length >> 16); rq[10] = (byte)(data.Length >> 8); rq[11] = (byte)data.Length;
                rq[12] = 0; rq[13] = 1;   // mode : écriture
                Out("FTSD", rq);
                int pos = 0, lastPct = -1; bool described = false;
                for (;;)
                {
                    KeyValuePair<string, byte[]> m = Wait(15000, (n, d) => (n == "FTCD" || n == "FTDC" || n == "FTDE") && d.Length >= 2 && ((d[0] << 8) | d[1]) == tid);
                    if (m.Key == "FTDE") throw new Exception("Le mélangeur a refusé le fichier (code " + (m.Value.Length > 2 ? m.Value[2] : 0) + ")");
                    if (m.Key == "FTDC") break;
                    if (described) continue;
                    int chunk = m.Value.Length >= 8 ? ((m.Value[6] << 8) | m.Value[7]) : 1300;
                    int count = m.Value.Length >= 10 ? ((m.Value[8] << 8) | m.Value[9]) : 20;
                    chunk = Math.Max(64, Math.Min(chunk - 4, 1400));
                    for (int i = 0; i < count && pos < data.Length; i++)
                    {
                        int n = Math.Min(chunk, data.Length - pos);
                        byte[] d = new byte[4 + n];
                        Array.Copy(U16(tid), 0, d, 0, 2); Array.Copy(U16(n), 0, d, 2, 2); Array.Copy(data, pos, d, 4, n);
                        Out("FTDa", d); pos += n;
                    }
                    int pct = (int)(pos * 100L / Math.Max(1, data.Length));
                    if (pct != lastPct) { lastPct = pct; Emit("upload", pct.ToString()); }
                    if (pos >= data.Length)
                    {
                        byte[] fd = new byte[212];
                        Array.Copy(U16(tid), 0, fd, 0, 2);
                        byte[] nb = Encoding.UTF8.GetBytes(name ?? ""), db = Encoding.UTF8.GetBytes(desc ?? "");
                        Array.Copy(nb, 0, fd, 2, Math.Min(63, nb.Length)); Array.Copy(db, 0, fd, 66, Math.Min(127, db.Length));
                        using (System.Security.Cryptography.MD5 md5 = System.Security.Cryptography.MD5.Create()) Array.Copy(md5.ComputeHash(data), 0, fd, 194, 16);
                        Out("FTFD", fd); described = true;
                    }
                }
                Emit("upload", "100");
            }
            finally
            {
                if (unlockAfter) { try { Lock(store, false); } catch { } }
                upActive = locksHeld.Count > 0;
            }
        }
    }

    byte[] Receive()
    {
        try { System.Net.IPEndPoint ep = null; return udp.Receive(ref ep); }
        catch (SocketException) { return null; }
    }

    void SendAck(int remoteId)
    {
        byte[] a = new byte[12];
        a[0] = 0x80; a[1] = 0x0C;
        a[2] = (byte)(session >> 8); a[3] = (byte)session;
        a[4] = (byte)(remoteId >> 8); a[5] = (byte)remoteId;
        udp.Send(a, a.Length);
    }

    public override void Run()
    {
        while (!Stop)
        {
            try
            {
                udp = new UdpClient();
                udp.Client.ReceiveTimeout = 40;
                udp.Connect(Host, Port);
                session = 0x53AB; localId = 0; initDone = false;
                seen.Clear(); seenQ.Clear(); pending.Clear(); locksHeld.Clear();
                lock (outLk) outbox.Clear();
                lock (StateLock) { state.Clear(); stateOrder.Clear(); } tally.Clear(); Hub.Tally.Forget(Key);
                byte[] hello = { 0x10, 0x14, 0x53, 0xAB, 0x00, 0x00, 0x00, 0x00, 0x00, 0x3A, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00 };
                DateTime start = DateTime.Now, lastHello = DateTime.MinValue, lastRx = DateTime.Now;
                bool helloOk = false;
                while (!Stop && !helloOk)
                {
                    if ((DateTime.Now - start).TotalSeconds > 3) throw new Exception("Pas de réponse du mélangeur (UDP 9910)");
                    if ((DateTime.Now - lastHello).TotalMilliseconds > 1000) { udp.Send(hello, hello.Length); lastHello = DateTime.Now; }
                    byte[] p = Receive();
                    if (p == null || p.Length < 12) continue;
                    if (((p[0] >> 3) & F_HELLO) != 0)
                    {
                        if (p.Length >= 13 && p[12] == 0x03) throw new Exception("Le mélangeur refuse la connexion (trop de clients connectés)");
                        session = (ushort)((p[2] << 8) | p[3]);
                        SendAck((p[10] << 8) | p[11]);
                        helloOk = true;
                    }
                }
                lastRx = DateTime.Now;
                while (!Stop)
                {
                    byte[] p = Receive();
                    if (p != null) { lastRx = DateTime.Now; Handle(p); }
                    if (!initDone && (DateTime.Now - start).TotalSeconds > 15) throw new Exception("État initial du mélangeur incomplet (délai dépassé)");
                    if ((DateTime.Now - lastRx).TotalSeconds > 5) throw new Exception("Plus de réponse du mélangeur");
                    if (initDone) Flush();
                }
            }
            catch (Exception e) { SetStatus(false, e.Message); }
            finally { try { udp.Close(); } catch { } }
            if (Connected) SetStatus(false, Stop ? "" : "Déconnecté");
            Pause(2000);
        }
    }

    void Flush()
    {
        DateTime now = DateTime.Now;
        for (int i = pending.Count - 1; i >= 0; i--)
        {
            Pending pd = pending[i];
            if ((now - pd.At).TotalMilliseconds < 250) continue;
            if (pd.Tries >= 8) { pending.RemoveAt(i); Emit("nak", "Commande non acquittée par le mélangeur"); continue; }
            int word = ((F_ACKREQ | F_RETRANSMIT) << 11) | pd.Pk.Length;
            pd.Pk[0] = (byte)(word >> 8); pd.Pk[1] = (byte)word;
            udp.Send(pd.Pk, pd.Pk.Length); pd.At = now; pd.Tries++;
        }
        while (pending.Count < 16)
        {
            byte[] payload;
            lock (outLk) { if (outbox.Count == 0) break; payload = outbox.Dequeue(); }
            localId = (localId + 1) & 0x7FFF;
            byte[] pk = new byte[12 + payload.Length];
            Array.Copy(payload, 0, pk, 12, payload.Length);
            int w = (F_ACKREQ << 11) | pk.Length;
            pk[0] = (byte)(w >> 8); pk[1] = (byte)w;
            pk[2] = (byte)(session >> 8); pk[3] = (byte)session;
            pk[10] = (byte)(localId >> 8); pk[11] = (byte)localId;
            udp.Send(pk, pk.Length);
            pending.Add(new Pending { Id = localId, Pk = pk, At = now, Tries = 0 });
        }
    }

    void Handle(byte[] p)
    {
        if (p.Length < 12) return;
        int flags = p[0] >> 3;
        int len = Math.Min(((p[0] & 0x07) << 8) | p[1], p.Length);
        session = (ushort)((p[2] << 8) | p[3]);
        int remoteId = (p[10] << 8) | p[11];
        if ((flags & F_ACKREPLY) != 0)
        {
            int a = (p[4] << 8) | p[5];
            // l'acquittement couvre ce paquet et les précédents (fenêtre glissante, n° sur 15 bits)
            pending.RemoveAll(x => ((a - x.Id) & 0x7FFF) < 0x4000);
        }
        if ((flags & F_ACKREQ) != 0)
        {
            SendAck(remoteId);
            if (seen.Contains(remoteId)) return;
            seen.Add(remoteId); seenQ.Enqueue(remoteId);
            if (seenQ.Count > 4000) seen.Remove(seenQ.Dequeue());
        }
        if ((flags & F_HELLO) != 0) return;
        StringBuilder outLines = null;
        int off = 12;
        bool tallyHit = false;
        while (off + 8 <= len)
        {
            int cl = (p[off] << 8) | p[off + 1];
            if (cl < 8 || off + cl > len) break;
            string name = Encoding.ASCII.GetString(p, off + 4, 4);
            if (name == "_pin") Product = Encoding.ASCII.GetString(p, off + 8, cl - 8).Split('\0')[0].Trim();
            if (upActive && (name == "FTCD" || name == "FTDC" || name == "FTDE" || name == "LKOB" || name == "LKST"))
            {
                byte[] d = new byte[cl - 8]; Array.Copy(p, off + 8, d, 0, d.Length);
                lock (upLk) { upQ.Enqueue(new KeyValuePair<string, byte[]>(name, d)); Monitor.PulseAll(upLk); }
            }
            if (want.Contains(name))
            {
                byte[] d = new byte[cl - 8];
                Array.Copy(p, off + 8, d, 0, d.Length);
                string key = StateKey(name, d);
                string line = name + " " + Convert.ToBase64String(d);
                lock (StateLock) { if (!state.ContainsKey(key)) stateOrder.Add(key); state[key] = line; }
                if (initDone) { if (outLines == null) outLines = new StringBuilder(); outLines.Append(line).Append('\n'); }
                // réglage caméra (panneau RCP, ATEM Software Control, RBMagic) : relayé aux caméras PTZ reliées
                if (name == "CCdP" && initDone && !Stop) Hub.Ptz.OnCcdp(Key, d);
                if (TallyHub.Names.Contains(name))
                {
                    if (name == "_ver" && d.Length >= 4) ssNew = d[1] > 2 || (d[1] == 2 && d[3] >= 27);
                    // SuperSource avant la version 8.0 : pas de n° de SuperSource en tête, l'octet 0 suffit à désigner la boîte
                    tally[name == "SSBP" && !ssNew && d.Length > 0 ? "SSBP:" + d[0] : key] = new KeyValuePair<string, byte[]>(name, d); tallyHit = true;
                }
            }
            if (name == "InCm" && !initDone)
            {
                tallyHit = true;
                lock (StateLock) initDone = true;
                SetStatus(true, "");
                Emit("state", FullState());
            }
            off += cl;
        }
        if (tallyHit && initDone && !Stop) Hub.Tally.OnState(Key, new List<KeyValuePair<string, byte[]>>(tally.Values));
        if (outLines != null) Emit("data", outLines.ToString());
    }
}
