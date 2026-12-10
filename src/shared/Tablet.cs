// RBTools - accès tablette sur le réseau local (commun Windows / Mac).
// Écrit en C# 5 : il est compilé par le csc du .NET Framework sous Windows.
//
// Principe : le projet reste dans la page RBMagic du PC. Quand l'accès tablette est activé depuis le PC,
// ce petit serveur HTTP écoute sur le réseau local (port 47950 à 47969) et sert l'interface tablette.
//  - le PC publie un instantané des labels (/api/tab/publish) et récupère les modifications (/api/tab/poll) ;
//  - la tablette lit l'instantané (/t/state, attente longue) et envoie ses modifications (/t/edit) ;
//  - l'envoi au matériel depuis la tablette se limite aux labels, vers les adresses IP du projet du PC,
//    et seulement si le PC l'autorise.
//  - la commutation (routage de la grille, presets, fenêtres et disposition des MultiView Blackmagic) a sa propre
//    autorisation sur le PC ; seules les commandes de routage / disposition sont acceptées, et chaque commutation
//    est renvoyée au PC (événements « route » / « mv ») pour mettre le projet à jour.
// Sécurité : rien n'écoute sur le réseau tant que l'accès n'est pas activé sur le PC. Une tablette doit
// s'appairer avec le code à 6 chiffres ou la clé du QR code (5 essais, puis nouveau code). L'arrêt de
// l'accès ferme le port et révoque toutes les tablettes.
using System;
using System.Collections.Generic;
using System.Collections.Specialized;
using System.IO;
using System.Net;
using System.Net.NetworkInformation;
using System.Net.Sockets;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;

class TabletServer
{
    public Func<object, string> ToJson;                    // sérialiseur JSON du lanceur
    public Func<string, int, string, object> Videohub;     // hôte, port, commandes (null = lecture)
    public object AtemLock = new object();
    public byte[] Page = new byte[0], Icon = new byte[0];
    public string KeyFile;                                 // clé du QR code, conservée d'une session à l'autre

    const int FirstPort = 47950, LastPort = 47969, MaxBody = 256 * 1024, MaxDevices = 10, MaxConnections = 64;
    int active;   // connexions tablette en cours
    readonly object L = new object();
    readonly RandomNumberGenerator Rng = RandomNumberGenerator.Create();

    class Dev { public string Name, Ip; public DateTime Last; }
    class Ev { public long Seq; public string Type, Dev, Data; }

    TcpListener listener;
    bool enabled, allowSend, allowRoute;
    readonly List<string> mvHosts = new List<string>();   // "ip:port" de chaque MultiView du projet ("" = modèle USB)
    int port;
    string pin = "", key = "", lastError = "";
    int fails;
    DateTime lockUntil = DateTime.MinValue;
    readonly Dictionary<string, Dev> sessions = new Dictionary<string, Dev>();

    string snap = "null", atemIp = "", gridIp = "";
    int gridPort = 9990;
    long snapRev, ack, seq;
    readonly List<Ev> events = new List<Ev>();
    DateTime pcSeen = DateTime.MinValue;
    int pcPolling;

    // =====================================================================
    //  Côté PC (appelé par le lanceur pour /api/tab/*, déjà protégé par le jeton X-Token)
    // =====================================================================
    public string HandlePc(string path, NameValueCollection q, byte[] body)
    {
        lock (L) pcSeen = DateTime.Now;
        switch (path)
        {
            case "/api/tab/status": return ToJson(Status());
            case "/api/tab/start": Start(q["send"] == "1"); lock (L) { allowRoute = q["route"] == "1"; Monitor.PulseAll(L); } return ToJson(Status());
            case "/api/tab/stop": Stop(); return ToJson(Status());
            case "/api/tab/config": lock (L) { allowSend = q["send"] == "1"; allowRoute = q["route"] == "1"; snapRev++; Monitor.PulseAll(L); } return ToJson(Status());
            case "/api/tab/revoke":
                lock (L) { sessions.Clear(); NewPin(); AddEvent("log", "", "Toutes les tablettes ont été déconnectées (le QR code reste le même)."); Monitor.PulseAll(L); }
                return ToJson(Status());
            case "/api/tab/newkey":
                lock (L) { sessions.Clear(); NewPin(); key = RandHex(16); SaveKey(); AddEvent("log", "", "Nouveau QR code : les tablettes doivent le scanner de nouveau."); Monitor.PulseAll(L); }
                return ToJson(Status());
            case "/api/tab/publish":
                lock (L)
                {
                    snap = body.Length > 0 ? Encoding.UTF8.GetString(body) : "null";
                    atemIp = (q["atem"] ?? "").Trim(); gridIp = (q["grid"] ?? "").Trim();
                    int gp; gridPort = int.TryParse(q["gport"], out gp) && gp > 0 && gp < 65536 ? gp : 9990;
                    mvHosts.Clear();
                    foreach (string h in (q["mvs"] ?? "").Split(',')) mvHosts.Add(Regex.IsMatch(h.Trim(), @"^[A-Za-z0-9.\-]+:\d{1,5}$") ? h.Trim() : "");
                    if (q["mvs"] == null || q["mvs"] == "") mvHosts.Clear();
                    long a; if (long.TryParse(q["ack"], out a)) ack = a;
                    snapRev++;
                    Monitor.PulseAll(L);
                    return ToJson(new Dictionary<string, object> { { "rev", snapRev } });
                }
            case "/api/tab/poll":
                {
                    long since; if (!long.TryParse(q["since"], out since)) since = 0;
                    lock (L)
                    {
                        pcPolling++;
                        try
                        {
                            DateTime end = DateTime.Now.AddSeconds(20);
                            while (enabled && seq <= since && DateTime.Now < end)
                                Monitor.Wait(L, Math.Max(1, (int)(end - DateTime.Now).TotalMilliseconds));
                        }
                        finally { pcPolling--; pcSeen = DateTime.Now; }
                        List<object> evs = new List<object>();
                        foreach (Ev e in events)
                            if (e.Seq > since)
                                evs.Add(new Dictionary<string, object> { { "seq", e.Seq }, { "type", e.Type }, { "dev", e.Dev }, { "data", e.Data } });
                        return ToJson(new Dictionary<string, object> { { "enabled", enabled }, { "seq", seq }, { "events", evs }, { "devices", DevList() } });
                    }
                }
        }
        return ToJson(new Dictionary<string, object> { { "error", "Commande tablette inconnue" } });
    }

    Dictionary<string, object> Status()
    {
        lock (L)
        {
            return new Dictionary<string, object> {
                { "enabled", enabled }, { "port", port }, { "ips", LocalIps() }, { "pin", enabled ? pin : "" }, { "key", enabled ? key : "" },
                { "allowSend", allowSend }, { "allowRoute", allowRoute }, { "seq", seq }, { "devices", DevList() }, { "error", lastError } };
        }
    }

    List<object> DevList()
    {
        List<object> l = new List<object>();
        foreach (Dev d in sessions.Values)
            l.Add(new Dictionary<string, object> { { "name", d.Name }, { "ip", d.Ip }, { "ago", (int)(DateTime.Now - d.Last).TotalSeconds } });
        return l;
    }

    void Start(bool send)
    {
        lock (L)
        {
            allowSend = send;
            if (enabled) return;
            lastError = "";
            for (int p = FirstPort; p <= LastPort; p++)
            {
                try { TcpListener t = new TcpListener(IPAddress.Any, p); t.Start(); listener = t; port = p; break; }
                catch { }
            }
            if (listener == null) { lastError = "Ports " + FirstPort + " à " + LastPort + " occupés : accès tablette impossible."; return; }
            enabled = true;
            fails = 0;
            NewPin();
            LoadKey();
            TcpListener l = listener;
            Thread th = new Thread(() => AcceptLoop(l));
            th.IsBackground = true;
            th.Start();
        }
    }

    void Stop()
    {
        lock (L)
        {
            enabled = false;
            if (listener != null) { try { listener.Stop(); } catch { } listener = null; }
            sessions.Clear();
            pin = ""; port = 0;
            Monitor.PulseAll(L);
        }
    }

    // Code à 6 chiffres : nouveau à chaque activation (saisie manuelle)
    void NewPin()
    {
        byte[] b = new byte[4];
        Rng.GetBytes(b);
        pin = ((BitConverter.ToUInt32(b, 0) % 1000000u)).ToString("000000");
    }

    // Clé du QR code : permanente (fichier du PC) tant qu'on ne demande pas un nouveau QR code
    void LoadKey()
    {
        if (key != "") return;
        try { if (KeyFile != null && File.Exists(KeyFile)) { string k = File.ReadAllText(KeyFile).Trim(); if (Regex.IsMatch(k, "^[0-9a-f]{32}$")) key = k; } } catch { }
        if (key == "") { key = RandHex(16); SaveKey(); }
    }

    void SaveKey()
    {
        try { if (KeyFile != null) File.WriteAllText(KeyFile, key); } catch { }
    }

    string RandHex(int bytes)
    {
        byte[] b = new byte[bytes];
        Rng.GetBytes(b);
        StringBuilder sb = new StringBuilder();
        foreach (byte x in b) sb.Append(x.ToString("x2"));
        return sb.ToString();
    }

    static bool SafeEq(string a, string b)
    {
        if (a == null || b == null || b.Length == 0 || a.Length != b.Length) return false;
        int d = 0;
        for (int i = 0; i < a.Length; i++) d |= a[i] ^ b[i];
        return d == 0;
    }

    void AddEvent(string type, string dev, string data)   // appelé sous verrou
    {
        seq++;
        Ev e = new Ev(); e.Seq = seq; e.Type = type; e.Dev = dev; e.Data = data;
        events.Add(e);
        if (events.Count > 500) events.RemoveRange(0, events.Count - 500);
        Monitor.PulseAll(L);
    }

    static List<object> LocalIps()
    {
        List<object> ips = new List<object>();
        try
        {
            foreach (NetworkInterface ni in NetworkInterface.GetAllNetworkInterfaces())
            {
                if (ni.OperationalStatus != OperationalStatus.Up || ni.NetworkInterfaceType == NetworkInterfaceType.Loopback) continue;
                foreach (UnicastIPAddressInformation a in ni.GetIPProperties().UnicastAddresses)
                {
                    if (a.Address.AddressFamily != AddressFamily.InterNetwork) continue;
                    string s = a.Address.ToString();
                    if (s.StartsWith("127.") || s.StartsWith("169.254.") || ips.Contains(s)) continue;
                    ips.Add(s);
                }
            }
        }
        catch { }
        return ips;
    }

    // =====================================================================
    //  Côté tablette : mini serveur HTTP sur le réseau local
    // =====================================================================
    void AcceptLoop(TcpListener l)
    {
        while (true)
        {
            TcpClient c;
            try { c = l.AcceptTcpClient(); } catch { return; }
            // Plafond de connexions simultanées : une machine du réseau ne peut pas épuiser les threads du PC
            if (Interlocked.Increment(ref active) > MaxConnections)
            {
                Interlocked.Decrement(ref active);
                try { c.Close(); } catch { }
                continue;
            }
            Thread th = new Thread(() => { try { Conn(c); } finally { Interlocked.Decrement(ref active); } });
            th.IsBackground = true;
            th.Start();
        }
    }

    void Conn(TcpClient c)
    {
        try
        {
            c.ReceiveTimeout = 15000; c.SendTimeout = 15000;
            NetworkStream ns = c.GetStream();
            MemoryStream hs = new MemoryStream();
            byte[] buf = new byte[8192];
            int hdrEnd = -1;
            while (hdrEnd < 0)
            {
                int n = ns.Read(buf, 0, buf.Length);
                if (n <= 0) return;
                hs.Write(buf, 0, n);
                if (hs.Length > 16384) return;
                hdrEnd = FindHeaderEnd(hs.GetBuffer(), (int)hs.Length);
            }
            byte[] all = hs.ToArray();
            string[] lines = Encoding.ASCII.GetString(all, 0, hdrEnd).Split(new[] { "\r\n" }, StringSplitOptions.None);
            string[] rl = lines[0].Split(' ');
            if (rl.Length < 3) return;
            Dictionary<string, string> h = new Dictionary<string, string>();
            for (int i = 1; i < lines.Length; i++)
            {
                int k = lines[i].IndexOf(':');
                if (k > 0) h[lines[i].Substring(0, k).Trim().ToLowerInvariant()] = lines[i].Substring(k + 1).Trim();
            }
            int len = 0;
            string cl;
            if (h.TryGetValue("content-length", out cl) && (!int.TryParse(cl, out len) || len < 0)) return;
            if (len > MaxBody) { Reply(ns, 413, "text/plain", Encoding.UTF8.GetBytes("Trop volumineux")); return; }
            byte[] body = new byte[len];
            int have = Math.Min(len, all.Length - (hdrEnd + 4));
            Array.Copy(all, hdrEnd + 4, body, 0, have);
            while (have < len) { int n = ns.Read(body, have, len - have); if (n <= 0) return; have += n; }

            string target = rl[1], path = target, query = "";
            int qi = target.IndexOf('?');
            if (qi >= 0) { path = target.Substring(0, qi); query = target.Substring(qi + 1); }
            string ip = "";
            try { ip = ((IPEndPoint)c.Client.RemoteEndPoint).Address.ToString(); } catch { }
            Route(ns, rl[0], path, ParseQuery(query), h, body, ip);
        }
        catch { }
        finally { try { c.Close(); } catch { } }
    }

    static int FindHeaderEnd(byte[] b, int n)
    {
        for (int i = 0; i + 3 < n; i++) if (b[i] == 13 && b[i + 1] == 10 && b[i + 2] == 13 && b[i + 3] == 10) return i;
        return -1;
    }

    static NameValueCollection ParseQuery(string s)
    {
        NameValueCollection q = new NameValueCollection();
        foreach (string part in s.Split('&'))
        {
            if (part == "") continue;
            int k = part.IndexOf('=');
            string a = k < 0 ? part : part.Substring(0, k), v = k < 0 ? "" : part.Substring(k + 1);
            try { q[Uri.UnescapeDataString(a.Replace('+', ' '))] = Uri.UnescapeDataString(v.Replace('+', ' ')); } catch { }
        }
        return q;
    }

    static void Reply(NetworkStream ns, int code, string type, byte[] data)
    {
        string reason = code == 200 ? "OK" : code == 401 ? "Unauthorized" : code == 403 ? "Forbidden" : code == 404 ? "Not Found" : code == 413 ? "Payload Too Large" : code == 503 ? "Service Unavailable" : "Error";
        string head = "HTTP/1.1 " + code + " " + reason + "\r\nContent-Type: " + type + "\r\nContent-Length: " + data.Length +
            "\r\nCache-Control: no-store\r\nX-Content-Type-Options: nosniff\r\nX-Frame-Options: DENY\r\nReferrer-Policy: no-referrer\r\nConnection: close\r\n\r\n";
        byte[] hb = Encoding.ASCII.GetBytes(head);
        ns.Write(hb, 0, hb.Length);
        if (data.Length > 0) ns.Write(data, 0, data.Length);
        ns.Flush();
    }

    void ReplyJson(NetworkStream ns, int code, object o) { Reply(ns, code, "application/json; charset=utf-8", Encoding.UTF8.GetBytes(ToJson(o))); }
    void ReplyErr(NetworkStream ns, int code, string msg) { ReplyJson(ns, code, new Dictionary<string, object> { { "error", msg } }); }

    void Route(NetworkStream ns, string method, string path, NameValueCollection q, Dictionary<string, string> h, byte[] body, string ip)
    {
        lock (L) if (!enabled) { ReplyErr(ns, 503, "Accès tablette désactivé sur le PC"); return; }
        if (method == "GET")
        {
            if (path == "/" || path == "/index.html") { Reply(ns, 200, "text/html; charset=utf-8", Page); return; }
            if (path == "/icon.svg") { Reply(ns, 200, "image/svg+xml", Icon); return; }
            if (path == "/manifest.webmanifest")
            {
                Reply(ns, 200, "application/manifest+json", Encoding.UTF8.GetBytes(
                    "{\"name\":\"RBMagic tablette\",\"short_name\":\"RBMagic\",\"start_url\":\"/\",\"display\":\"standalone\",\"orientation\":\"any\"," +
                    "\"background_color\":\"#151515\",\"theme_color\":\"#0f0f0f\",\"icons\":[{\"src\":\"/icon.svg\",\"sizes\":\"any\",\"type\":\"image/svg+xml\"}]}"));
                return;
            }
            Reply(ns, 404, "text/plain", Encoding.UTF8.GetBytes("Not found"));
            return;
        }
        if (method != "POST" || !path.StartsWith("/t/")) { Reply(ns, 404, "text/plain", Encoding.UTF8.GetBytes("Not found")); return; }

        if (path == "/t/pair") { Pair(ns, ParseQuery(Encoding.UTF8.GetString(body)), ip); return; }

        string tok; Dev dev;
        lock (L)
        {
            if (!h.TryGetValue("x-session", out tok) || !sessions.TryGetValue(tok, out dev)) dev = null;
            else { dev.Last = DateTime.Now; dev.Ip = ip; }
        }
        if (dev == null) { ReplyErr(ns, 401, "Tablette non appairée"); return; }

        switch (path)
        {
            case "/t/state":
                {
                    long since; if (!long.TryParse(q["since"], out since)) since = -1;
                    Dictionary<string, object> st = null;
                    lock (L)
                    {
                        DateTime end = DateTime.Now.AddSeconds(20);
                        while (enabled && sessions.ContainsKey(tok) && snapRev <= since && DateTime.Now < end)
                            Monitor.Wait(L, Math.Max(1, (int)(end - DateTime.Now).TotalMilliseconds));
                        if (sessions.ContainsKey(tok))
                            st = new Dictionary<string, object> {
                                { "rev", snapRev }, { "ack", ack }, { "pc", PcOnline() }, { "allowSend", allowSend }, { "allowRoute", allowRoute }, { "dev", dev.Name }, { "snap", snap } };
                    }
                    if (st == null) ReplyErr(ns, 401, "Tablette déconnectée depuis le PC");
                    else ReplyJson(ns, 200, st);
                    return;
                }
            case "/t/edit":
                {
                    if (body.Length == 0 || body.Length > 4096) { ReplyErr(ns, 400, "Modification invalide"); return; }
                    long s = -1;
                    lock (L)
                        if (PcOnline()) { AddEvent("edit", dev.Name, Encoding.UTF8.GetString(body)); s = seq; }
                    if (s < 0) ReplyErr(ns, 409, "Le PC ne répond pas : laissez RBMagic ouvert sur le PC.");
                    else ReplyJson(ns, 200, new Dictionary<string, object> { { "seq", s } });
                    return;
                }
            case "/t/atem": Atem(ns, body, dev); return;
            case "/t/videohub": Vh(ns, body, dev); return;
            case "/t/route": RouteGrid(ns, body, dev); return;
            case "/t/mv": RouteMv(ns, q, body, dev); return;
        }
        Reply(ns, 404, "text/plain", Encoding.UTF8.GetBytes("Not found"));
    }

    bool PcOnline() { return pcPolling > 0 || (DateTime.Now - pcSeen).TotalSeconds < 10; }

    void Pair(NetworkStream ns, NameValueCollection f, string ip)
    {
        lock (L)
        {
            if (DateTime.Now < lockUntil) { ReplyErr(ns, 403, "Trop d'essais : nouveau code affiché sur le PC, réessayez dans 30 secondes."); return; }
            string code = (f["code"] ?? "").Trim(), k = (f["key"] ?? "").Trim();
            bool ok = (k != "" && SafeEq(k, key)) || (code != "" && SafeEq(code, pin));
            if (!ok)
            {
                fails++;
                if (fails >= 5) { fails = 0; NewPin(); lockUntil = DateTime.Now.AddSeconds(30); AddEvent("log", "", "5 codes faux depuis " + ip + " : nouveau code à 6 chiffres (le QR code ne change pas)."); }
                ReplyErr(ns, 403, k != "" ? "QR code périmé : scannez le QR code affiché sur le PC." : "Code incorrect.");
                return;
            }
            fails = 0;
            string name = Regex.Replace(f["name"] ?? "", @"[\x00-\x1f<>]", "").Trim();
            if (name.Length > 40) name = name.Substring(0, 40);
            if (name == "") name = "Tablette " + ip;
            if (sessions.Count >= MaxDevices)
            {
                string oldest = null; DateTime t = DateTime.MaxValue;
                foreach (KeyValuePair<string, Dev> kv in sessions) if (kv.Value.Last < t) { t = kv.Value.Last; oldest = kv.Key; }
                if (oldest != null) sessions.Remove(oldest);
            }
            string tok = RandHex(24);
            Dev d = new Dev(); d.Name = name; d.Ip = ip; d.Last = DateTime.Now;
            sessions[tok] = d;
            AddEvent("log", name, "Tablette « " + name + " » connectée (" + ip + ").");
            ReplyJson(ns, 200, new Dictionary<string, object> { { "token", tok }, { "name", name }, { "key", key } });   // la tablette garde la clé pour se reconnecter seule
        }
    }

    // Labels vers l'ATEM : uniquement des commandes CInL (nom d'entrée / de sortie), vers l'IP du projet du PC
    void Atem(NetworkStream ns, byte[] body, Dev dev)
    {
        string host;
        lock (L)
        {
            if (!allowSend) { ReplyErr(ns, 403, "Envoi au matériel non autorisé : cochez l'option sur le PC (Tablette)."); return; }
            host = atemIp;
        }
        if (host == "") { ReplyErr(ns, 200, "Adresse IP du mélangeur non renseignée dans le projet du PC."); return; }
        List<byte[]> cmds = null;
        string text = Encoding.UTF8.GetString(body).Trim();
        if (text != "")
        {
            cmds = new List<byte[]>();
            foreach (string line in text.Split('\n'))
            {
                string s = line.Trim();
                if (s == "") continue;
                string[] p = s.Split(' ');
                byte[] d;
                try { d = p.Length == 2 ? Convert.FromBase64String(p[1]) : null; } catch { d = null; }
                if (p[0] != "CInL" || d == null || d.Length != 32 || cmds.Count >= 200) { ReplyErr(ns, 400, "Commande refusée : la tablette n'envoie que des noms."); return; }
                cmds.Add(AtemSession.BuildCommand("CInL", d));
            }
        }
        try
        {
            object r;
            lock (AtemLock)
                using (AtemSession a = new AtemSession(host, 9910, "_pin,_ver,InPr"))
                    r = a.Run(cmds);
            if (cmds != null) lock (L) AddEvent("log", dev.Name, "Tablette « " + dev.Name + " » : " + cmds.Count + " nom(s) envoyé(s) au mélangeur " + host + ".");
            ReplyJson(ns, 200, r);
        }
        catch (Exception e) { ReplyErr(ns, 200, e.Message); }
    }

    static readonly Regex VhLabelLine = new Regex(@"^\d{1,4}( [^\r\n]*)?$");

    // Labels vers le Videohub : uniquement les blocs INPUT LABELS / OUTPUT LABELS, vers l'IP du projet du PC
    void Vh(NetworkStream ns, byte[] body, Dev dev)
    {
        string host; int vport;
        lock (L)
        {
            if (!allowSend) { ReplyErr(ns, 403, "Envoi au matériel non autorisé : cochez l'option sur le PC (Tablette)."); return; }
            host = gridIp; vport = gridPort;
        }
        if (host == "") { ReplyErr(ns, 200, "Adresse IP de la grille non renseignée dans le projet du PC."); return; }
        string cmds = Encoding.UTF8.GetString(body).Replace("\r", "");
        if (cmds.Trim() == "") cmds = null;
        else
        {
            foreach (string block in Regex.Split(cmds.Trim(), @"\n\s*\n"))
            {
                string[] ls = block.Split('\n');
                string hd = ls[0].Trim();
                if (hd != "INPUT LABELS:" && hd != "OUTPUT LABELS:") { ReplyErr(ns, 400, "Commande refusée : la tablette n'envoie que des labels."); return; }
                for (int i = 1; i < ls.Length; i++) if (!VhLabelLine.IsMatch(ls[i])) { ReplyErr(ns, 400, "Ligne de label invalide."); return; }
            }
            cmds = cmds.Trim() + "\n\n";
        }
        try
        {
            object r = Videohub(host, vport, cmds);
            if (cmds != null) lock (L) AddEvent("log", dev.Name, "Tablette « " + dev.Name + " » : labels envoyés à la grille " + host + ".");
            ReplyJson(ns, 200, r);
        }
        catch (Exception e) { ReplyErr(ns, 200, e.Message); }
    }

    // =====================================================================
    //  Commutation depuis la tablette (autorisation « commutation » du PC)
    // =====================================================================
    static readonly Regex RouteLine = new Regex(@"^\d{1,4} \d{1,4}$");
    static readonly Regex LayoutLine = new Regex(@"^Layout: (2x2|3x3|4x4)$");

    // Vérifie que le corps ne contient que des blocs autorisés ; renvoie les commandes normalisées (null = lecture)
    static string CheckBlocks(string text, bool layoutAllowed, out string err)
    {
        err = null;
        string t = text.Replace("\r", "").Trim();
        if (t == "") return null;
        int lines = 0;
        foreach (string block in Regex.Split(t, @"\n\s*\n"))
        {
            string[] ls = block.Split('\n');
            string hd = ls[0].Trim();
            if (hd == "VIDEO OUTPUT ROUTING:") { for (int i = 1; i < ls.Length; i++) if (!RouteLine.IsMatch(ls[i].Trim())) { err = "Ligne de routage invalide."; return null; } }
            else if (hd == "CONFIGURATION:" && layoutAllowed) { for (int i = 1; i < ls.Length; i++) if (!LayoutLine.IsMatch(ls[i].Trim())) { err = "Seule la disposition (Layout) est modifiable."; return null; } }
            else { err = "Commande refusée : la tablette n'envoie que du routage."; return null; }
            lines += ls.Length;
            if (lines > 2000) { err = "Trop de lignes."; return null; }
        }
        return t + "\n\n";
    }

    // Extrait d'une réponse Videohub les blocs de routage (et la disposition) pour resynchroniser le PC
    static string RoutingFrom(string prelude, bool withLayout)
    {
        StringBuilder sb = new StringBuilder();
        foreach (string block in Regex.Split((prelude ?? "").Replace("\r", ""), @"\n\s*\n"))
        {
            string[] ls = block.Trim().Split('\n');
            string hd = ls[0].Trim();
            if (hd == "VIDEO OUTPUT ROUTING:") { sb.Append(block.Trim()).Append("\n\n"); }
            else if (withLayout && hd == "CONFIGURATION:")
                foreach (string l in ls) if (LayoutLine.IsMatch(l.Trim())) sb.Append("CONFIGURATION:\n").Append(l.Trim()).Append("\n\n");
        }
        return sb.ToString();
    }

    static string Field(object o, string name)
    {
        try { System.Reflection.PropertyInfo p = o.GetType().GetProperty(name); object v = p == null ? null : p.GetValue(o, null); return v == null ? "" : v.ToString(); }
        catch { return ""; }
    }

    // Grille : routage d'une ou plusieurs sorties (commutation, preset) ; corps vide = relecture de l'état réel
    void RouteGrid(NetworkStream ns, byte[] body, Dev dev)
    {
        string host; int vport;
        lock (L)
        {
            if (!allowRoute) { ReplyErr(ns, 403, "Commutation non autorisée : cochez l'option sur le PC (Tablette)."); return; }
            host = gridIp; vport = gridPort;
        }
        if (host == "") { ReplyErr(ns, 200, "Adresse IP de la grille non renseignée dans le projet du PC."); return; }
        string err, cmds = CheckBlocks(Encoding.UTF8.GetString(body), false, out err);
        if (err != null) { ReplyErr(ns, 400, err); return; }
        try
        {
            object r = Videohub(host, vport, cmds);
            string sync = cmds ?? RoutingFrom(Field(r, "prelude"), false);
            if (sync.Trim() != "") lock (L) AddEvent("route", dev.Name, sync);
            ReplyJson(ns, 200, r);
        }
        catch (Exception e) { ReplyErr(ns, 200, e.Message); }
    }

    // MultiView Blackmagic réseau (MultiView 16) : fenêtres et disposition ; ?m=index du multiview dans le projet
    void RouteMv(NetworkStream ns, NameValueCollection q, byte[] body, Dev dev)
    {
        int m; string hostPort;
        lock (L)
        {
            if (!allowRoute) { ReplyErr(ns, 403, "Commutation non autorisée : cochez l'option sur le PC (Tablette)."); return; }
            if (!int.TryParse(q["m"], out m) || m < 0 || m >= mvHosts.Count) { ReplyErr(ns, 400, "Multiview inconnu."); return; }
            hostPort = mvHosts[m];
        }
        if (hostPort == "") { ReplyErr(ns, 200, "Adresse IP du multiview non renseignée dans le projet du PC (ou modèle réglé en USB)."); return; }
        int c = hostPort.LastIndexOf(':');
        string host = hostPort.Substring(0, c); int port = int.Parse(hostPort.Substring(c + 1));
        string err, cmds = CheckBlocks(Encoding.UTF8.GetString(body), true, out err);
        if (err != null) { ReplyErr(ns, 400, err); return; }
        try
        {
            object r = Videohub(host, port, cmds);
            string sync = cmds ?? RoutingFrom(Field(r, "prelude"), true);
            if (sync.Trim() != "") lock (L) AddEvent("mv", dev.Name, m + "\n" + sync);
            ReplyJson(ns, 200, r);
        }
        catch (Exception e) { ReplyErr(ns, 200, e.Message); }
    }
}
