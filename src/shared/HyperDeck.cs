// HyperDeck : pilotage et état en direct des enregistreurs Blackmagic HyperDeck (protocole Ethernet, TCP 9993).
// Partagé par Windows et Mac (C# 5).
// Une connexion permanente par appareil, ouverte à la première demande et fermée seule si l'interface ne la suit plus.
// Un fil interroge l'appareil en continu (transport info : état, timecode, clip, vitesse… plusieurs fois par seconde ;
// slots, clips, configuration et télécommande plus rarement). L'interface lit l'état par /api/hd/state
// et envoie les commandes (play, stop, record, goto…) par /api/hd/cmd.
using System;
using System.Collections.Generic;
using System.Collections.Specialized;
using System.Net.Sockets;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;

class HdConn
{
    public string Host; public int Port;
    public volatile bool Stop, Connected;
    public string Error = "";
    public DateTime LastAsk = DateTime.Now;
    public long Rev;
    readonly object io = new object(), st = new object();
    TcpClient cl; NetworkStream ns;
    readonly byte[] buf = new byte[65536]; readonly StringBuilder acc = new StringBuilder();
    Dictionary<string, string> transport = new Dictionary<string, string>(), device = new Dictionary<string, string>(),
        config = new Dictionary<string, string>(), remote = new Dictionary<string, string>(), conn = new Dictionary<string, string>();
    readonly Dictionary<string, Dictionary<string, string>> slots = new Dictionary<string, Dictionary<string, string>>();
    List<string> clips = new List<string>();
    readonly List<string> log = new List<string>();

    // ---------- lecture ligne à ligne, avec délai ----------
    string ReadLine(int timeoutMs)
    {
        DateTime end = DateTime.Now.AddMilliseconds(timeoutMs);
        for (;;)
        {
            string a = acc.ToString(); int e = a.IndexOf('\n');
            if (e >= 0) { acc.Remove(0, e + 1); return a.Substring(0, e).TrimEnd('\r'); }
            if (DateTime.Now > end) throw new Exception("Plus de réponse du HyperDeck");
            if (ns.DataAvailable)
            {
                int n = ns.Read(buf, 0, buf.Length);
                if (n <= 0) throw new Exception("Connexion fermée par le HyperDeck");
                acc.Append(Encoding.UTF8.GetString(buf, 0, n));
                if (acc.Length > 4000000) throw new Exception("Réponse trop longue du HyperDeck");
            }
            else
            {
                if (cl.Client.Poll(0, SelectMode.SelectRead) && cl.Client.Available == 0) throw new Exception("Connexion fermée par le HyperDeck");
                Thread.Sleep(3);
            }
        }
    }

    // Réponse : « 208 transport info: » puis des lignes « clé: valeur » jusqu'à une ligne vide, ou une seule ligne (« 200 ok », « 1xx erreur »)
    KeyValuePair<int, List<string>> ReadResponse(int timeoutMs)
    {
        for (;;)
        {
            string first = ReadLine(timeoutMs);
            if (first.Trim() == "") continue;
            int code; int sp = first.IndexOf(' ');
            if (sp < 3 || !int.TryParse(first.Substring(0, sp), out code)) continue;
            List<string> l = new List<string> { first.Substring(sp + 1).Trim() };
            if (first.TrimEnd().EndsWith(":")) for (;;) { string x = ReadLine(timeoutMs); if (x.Trim() == "") break; if (l.Count > 100000) throw new Exception("Réponse trop longue du HyperDeck"); l.Add(x); }
            if (code >= 500 && code < 600) { Absorb(code, l); continue; }   // notification asynchrone
            return new KeyValuePair<int, List<string>>(code, l);
        }
    }

    static Dictionary<string, string> Kv(List<string> l)
    {
        Dictionary<string, string> d = new Dictionary<string, string>();
        for (int i = 1; i < l.Count; i++) { int c = l[i].IndexOf(':'); if (c > 0) d[l[i].Substring(0, c).Trim()] = l[i].Substring(c + 1).Trim(); }
        return d;
    }

    void Absorb(int code, List<string> l)
    {
        lock (st)
        {
            string head = l[0].ToLowerInvariant();
            if (head.StartsWith("transport info")) { foreach (KeyValuePair<string, string> p in Kv(l)) transport[p.Key] = p.Value; }
            else if (head.StartsWith("slot info")) { Dictionary<string, string> d = Kv(l); string id; if (d.TryGetValue("slot id", out id)) slots[id] = d; }
            else if (head.StartsWith("device info")) device = Kv(l);
            else if (head.StartsWith("configuration")) { foreach (KeyValuePair<string, string> p in Kv(l)) config[p.Key] = p.Value; }
            else if (head.StartsWith("remote info")) remote = Kv(l);
            else if (head.StartsWith("connection info")) conn = Kv(l);
            else if (head.StartsWith("clips info")) { clips = new List<string>(); for (int i = 1; i < l.Count; i++) if (!l[i].StartsWith("clip count", StringComparison.OrdinalIgnoreCase)) clips.Add(l[i]); }
            else if (head.StartsWith("disk list")) { }
            Rev++;
        }
    }

    // Envoie une commande et attend sa réponse ; renvoie null si « ok », le texte de l'erreur sinon
    string Ask(string cmd, int timeoutMs)
    {
        lock (io)
        {
            if (ns == null) throw new Exception("HyperDeck non connecté (" + Host + ")");
            byte[] b = Encoding.UTF8.GetBytes(cmd.Trim() + "\n");
            ns.Write(b, 0, b.Length); ns.Flush();
            KeyValuePair<int, List<string>> r = ReadResponse(timeoutMs);
            if (r.Key >= 100 && r.Key < 200) return r.Value[0];
            if (r.Key >= 200 && r.Key < 300 && r.Value.Count > 1) Absorb(r.Key, r.Value);
            return null;
        }
    }

    public List<string> Command(string body)
    {
        List<string> errs = new List<string>();
        foreach (string raw in body.Replace("\r", "").Split('\n'))
        {
            string c = raw.Trim(); if (c == "") continue;
            if (c.Length > 300 || c.IndexOf('\0') >= 0) throw new Exception("commande invalide");
            string e = Ask(c, 3000);
            if (e != null) errs.Add(c + " → " + e);
            lock (st) { log.Add(DateTime.Now.ToString("HH:mm:ss") + "  " + c + (e != null ? "  ✕ " + e : "")); if (log.Count > 30) log.RemoveAt(0); }
        }
        return errs;
    }

    public Dictionary<string, object> State()
    {
        lock (st)
        {
            Dictionary<string, object> s = new Dictionary<string, object>();
            s["connected"] = Connected; s["error"] = Error; s["rev"] = Rev;
            s["transport"] = new Dictionary<string, string>(transport); s["device"] = new Dictionary<string, string>(device);
            s["config"] = new Dictionary<string, string>(config); s["remote"] = new Dictionary<string, string>(remote);
            Dictionary<string, object> sl = new Dictionary<string, object>();
            foreach (KeyValuePair<string, Dictionary<string, string>> p in slots) sl[p.Key] = new Dictionary<string, string>(p.Value);
            s["slots"] = sl; s["clips"] = new List<string>(clips); s["log"] = new List<string>(log);
            s["protocol"] = conn.ContainsKey("protocol version") ? conn["protocol version"] : "";
            return s;
        }
    }

    public void Run()
    {
        while (!Stop)
        {
            try
            {
                cl = new TcpClient();
                IAsyncResult ar = cl.BeginConnect(Host, Port, null, null);
                if (!ar.AsyncWaitHandle.WaitOne(3000)) throw new Exception("Pas de réponse de " + Host + ":" + Port);
                cl.EndConnect(ar); cl.NoDelay = true;
                lock (io) { ns = cl.GetStream(); acc.Length = 0; }
                lock (io) { KeyValuePair<int, List<string>> hello = ReadResponse(4000); if (hello.Key != 500) Absorb(500, hello.Value); }
                Connected = true; Error = "";
                lock (st) { slots.Clear(); clips.Clear(); Rev++; }
                Ask("device info", 3000);
                DateTime slow = DateTime.MinValue; string lastClipKey = "";
                while (!Stop)
                {
                    Ask("transport info", 3000);
                    string key;
                    lock (st) { string a, b; transport.TryGetValue("slot id", out a); transport.TryGetValue("clip id", out b); key = a + "|" + b; }
                    if ((DateTime.Now - slow).TotalSeconds > 3 || key != lastClipKey)
                    {
                        slow = DateTime.Now; lastClipKey = key;
                        Ask("slot info: slot id: 1", 3000); Ask("slot info: slot id: 2", 3000);
                        Ask("clips get", 4000); Ask("configuration", 3000); Ask("remote", 3000);
                    }
                    if ((DateTime.Now - LastAsk).TotalSeconds > 20) Stop = true;
                    Thread.Sleep(120);
                }
            }
            catch (Exception e) { Connected = false; Error = e.Message; lock (st) Rev++; }
            finally { lock (io) ns = null; try { cl.Close(); } catch { } }
            Connected = false;
            for (int i = 0; i < 40 && !Stop; i++) { Thread.Sleep(50); if ((DateTime.Now - LastAsk).TotalSeconds > 20) Stop = true; }
        }
    }
}

class HdHub
{
    public Func<object, string> ToJson;
    readonly object lk = new object();
    readonly Dictionary<string, HdConn> conns = new Dictionary<string, HdConn>();
    static readonly Regex HostRx = new Regex(@"^[A-Za-z0-9.\-:]{1,253}$");

    HdConn Get(NameValueCollection q)
    {
        string host = (q["host"] ?? "").Trim();
        if (host == "" || !HostRx.IsMatch(host)) throw new Exception("Adresse IP invalide");
        int port; if (!int.TryParse(q["port"], out port) || port < 1 || port > 65535) port = 9993;
        string key = host + "|" + port;
        lock (lk)
        {
            HdConn c;
            if (!conns.TryGetValue(key, out c) || c.Stop)
            {
                c = new HdConn { Host = host, Port = port };
                conns[key] = c;
                HdConn cc = c;
                Thread t = new Thread(() => cc.Run()); t.IsBackground = true; t.Name = "hyperdeck " + key; t.Start();
            }
            c.LastAsk = DateTime.Now;
            return c;
        }
    }

    public string Handle(string path, NameValueCollection q, byte[] body)
    {
        try
        {
            switch (path)
            {
                case "/api/hd/state": return ToJson(Get(q).State());
                case "/api/hd/cmd":
                    {
                        HdConn c = Get(q);
                        if (!c.Connected) throw new Exception("HyperDeck non connecté" + (c.Error != "" ? " : " + c.Error : ""));
                        List<string> errs = c.Command(Encoding.UTF8.GetString(body));
                        Dictionary<string, object> r = c.State(); r["errors"] = errs; return ToJson(r);
                    }
                case "/api/hd/close":
                    {
                        string key = (q["host"] ?? "").Trim() + "|" + (q["port"] ?? "9993");
                        lock (lk) { HdConn c; if (conns.TryGetValue(key, out c)) { c.Stop = true; conns.Remove(key); } }
                        return ToJson(new Dictionary<string, object> { { "ok", true } });
                    }
            }
            throw new Exception("Commande inconnue");
        }
        catch (Exception e) { return ToJson(new Dictionary<string, object> { { "error", e.Message } }); }
    }

    public void StopAll() { lock (lk) { foreach (HdConn c in conns.Values) c.Stop = true; conns.Clear(); } }
}
