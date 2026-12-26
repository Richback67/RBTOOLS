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
// Sécurité : rien n'écoute sur le réseau tant que l'accès n'est pas activé sur le PC. Tous les échanges passent par un canal
// chiffré (Canal.cs) ouvert par /t/canal ; les messages suivants arrivent sur /t/c. Une tablette doit s'appairer avec la clé du QR code
// (prouvée, jamais transmise) ou le code à 6 chiffres (envoyé dans le canal, valable une fois). Les essais ratés sont comptés par
// adresse : une machine qui se trompe se bloque elle-même, pas les autres. L'arrêt de l'accès ferme le port et révoque toutes les tablettes.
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
    public IPAddress Ecoute = IPAddress.Any;               // tests automatisés : cet ordinateur seulement

    const int FirstPort = 47950, LastPort = 47969, MaxBody = 256 * 1024, MaxDevices = 10;
    const int MaxConnections = 200, MaxParAdresse = 12;            // connexions simultanées, au total et par machine
    const int DelaiEntete = 5000, DelaiCorps = 10000;              // durée totale (ms) accordée pour recevoir l'en-tête, puis le corps
    const int MaxEnAttente = 40, OuverturesParMinute = 30;         // canaux non appairés ; nouvelles ouvertures par machine
    const int EssaisLibres = 5, EssaisParCode = 20;                // essais ratés avant d'attendre (par machine), avant de changer le code (tous)
    const int MinutesInactif = 15, HeuresMax = 12;                 // durée de vie d'une connexion ; la tablette en rouvre une seule
    int active;   // connexions tablette en cours
    readonly Dictionary<string, int> parAdresse = new Dictionary<string, int>();
    readonly object L = new object();
    readonly RandomNumberGenerator Rng = RandomNumberGenerator.Create();

    class Dev { public string Name, Ip, Id; public DateTime Last; }
    class Lien { public Canal Canal; public bool Cle; public string Ip; public DateTime Ouvert; public Dev Dev; }   // Dev : null tant que la tablette n'est pas appairée
    class Compte { public int Rates, Ouvertures; public DateTime Bloque = DateTime.MinValue, Vu, Minute; }
    // Réponse à une demande : dans le canal, avec le numéro de la demande
    class Sortie { public NetworkStream Ns; public Canal Canal; public ulong Num; }
    class Ev { public long Seq; public string Type, Dev, Data; }

    TcpListener listener;
    bool enabled, allowSend, allowRoute;
    readonly List<string> mvHosts = new List<string>();   // "ip:port" de chaque MultiView du projet ("" = modèle USB)
    int port;
    string pin = "", key = "", lastError = "";
    int fails;   // codes faux depuis le dernier changement de code, toutes machines confondues
    readonly Dictionary<string, Compte> comptes = new Dictionary<string, Compte>();
    readonly Dictionary<string, Lien> liens = new Dictionary<string, Lien>();
    readonly HashSet<string> direct = new HashSet<string>();   // listes de labels dont l'équipement est en mode direct sur le PC (ai, aa, gi, go, mi0…)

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
                lock (L) { liens.Clear(); NewPin(); AddEvent("log", "", "Toutes les tablettes ont été déconnectées (le QR code reste le même)."); Monitor.PulseAll(L); }
                return ToJson(Status());
            case "/api/tab/newkey":
                lock (L) { liens.Clear(); NewPin(); key = RandHex(16); SaveKey(); AddEvent("log", "", "Nouveau QR code : les tablettes doivent le scanner de nouveau."); Monitor.PulseAll(L); }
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
                    direct.Clear();
                    foreach (string v in (q["live"] ?? "").Split(',')) if (v != "") direct.Add(v);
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
        Perimer();
        foreach (Lien x in liens.Values) if (x.Dev != null)
            l.Add(new Dictionary<string, object> { { "name", x.Dev.Name }, { "ip", x.Dev.Ip }, { "ago", (int)(DateTime.Now - x.Dev.Last).TotalSeconds } });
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
                try { TcpListener t = new TcpListener(Ecoute, p); t.Start(); listener = t; port = p; break; }
                catch { }
            }
            if (listener == null) { lastError = "Ports " + FirstPort + " à " + LastPort + " occupés : accès tablette impossible."; return; }
            enabled = true;
            comptes.Clear();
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
            liens.Clear();
            pin = ""; port = 0;
            Monitor.PulseAll(L);
        }
    }

    // Code à 6 chiffres (saisie manuelle) : nouveau à chaque activation, après chaque tablette appairée avec lui, et après trop d'essais ratés
    void NewPin()
    {
        fails = 0;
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
        try { if (KeyFile != null) Securite.EcrirePrive(KeyFile, key); } catch { }
    }

    string RandHex(int bytes)
    {
        byte[] b = new byte[bytes];
        Rng.GetBytes(b);
        StringBuilder sb = new StringBuilder();
        foreach (byte x in b) sb.Append(x.ToString("x2"));
        return sb.ToString();
    }

    // Connexions trop vieilles, inactives, ou jamais appairées (sous verrou)
    void Perimer()
    {
        DateTime n = DateTime.Now;
        foreach (string id in new List<string>(liens.Keys))
        {
            Lien x = liens[id];
            if ((n - x.Ouvert).TotalHours > HeuresMax || (x.Dev == null ? (n - x.Ouvert).TotalMinutes > 5 : (n - x.Dev.Last).TotalMinutes > MinutesInactif)) liens.Remove(id);
        }
    }

    Compte CompteDe(string ip)   // sous verrou
    {
        Compte c;
        if (!comptes.TryGetValue(ip, out c))
        {
            if (comptes.Count >= 2000) foreach (string k in new List<string>(comptes.Keys)) if ((DateTime.Now - comptes[k].Vu).TotalMinutes > 60 && DateTime.Now > comptes[k].Bloque) comptes.Remove(k);
            c = new Compte();
            if (comptes.Count < 10000) comptes[ip] = c;
        }
        c.Vu = DateTime.Now;
        return c;
    }
    // Essai raté : les premiers sont libres, puis l'attente double, de 30 s à 15 min, pour cette machine seulement
    void Rate(Compte c)
    {
        c.Rates++;
        if (c.Rates >= EssaisLibres) c.Bloque = DateTime.Now.AddSeconds(Math.Min(900, 30 * Math.Pow(2, Math.Min(10, c.Rates - EssaisLibres))));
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
            // Plafonds de connexions simultanées : une machine du réseau ne peut ni épuiser les threads du PC, ni prendre la place des autres
            string ip = "";
            try { ip = ((IPEndPoint)c.Client.RemoteEndPoint).Address.ToString(); } catch { }
            bool admis;
            lock (parAdresse)
            {
                int n; parAdresse.TryGetValue(ip, out n);
                admis = active < MaxConnections && n < MaxParAdresse;
                if (admis) { active++; parAdresse[ip] = n + 1; }
            }
            if (!admis) { try { c.Close(); } catch { } continue; }
            Thread th = new Thread(() =>
            {
                try { Conn(c, ip); }
                finally { lock (parAdresse) { active--; if (--parAdresse[ip] <= 0) parAdresse.Remove(ip); } }
            });
            th.IsBackground = true;
            try { th.Start(); }
            catch (Exception) { lock (parAdresse) { active--; if (--parAdresse[ip] <= 0) parAdresse.Remove(ip); } try { c.Close(); } catch { } }
        }
    }

    // Lecture avec une échéance pour l'ensemble, et non un délai qui repart à chaque octet reçu
    static int LireAvant(NetworkStream ns, byte[] b, int off, int n, DateTime fin)
    {
        int reste = (int)(fin - DateTime.UtcNow).TotalMilliseconds;
        if (reste <= 0) return 0;
        ns.ReadTimeout = reste;
        return ns.Read(b, off, n);
    }

    void Conn(TcpClient c, string ip)
    {
        try
        {
            c.SendTimeout = 15000;
            NetworkStream ns = c.GetStream();
            DateTime fin = DateTime.UtcNow.AddMilliseconds(DelaiEntete);
            MemoryStream hs = new MemoryStream();
            byte[] buf = new byte[8192];
            int hdrEnd = -1;
            while (hdrEnd < 0)
            {
                int n = LireAvant(ns, buf, 0, buf.Length, fin);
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
            fin = DateTime.UtcNow.AddMilliseconds(DelaiCorps);
            while (have < len) { int n = LireAvant(ns, body, have, len - have, fin); if (n <= 0) return; have += n; }

            string path = rl[1];
            int qi = path.IndexOf('?');
            if (qi >= 0) path = path.Substring(0, qi);
            Route(ns, rl[0], path, body, ip);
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

    static void Reply(NetworkStream ns, int code, string type, byte[] data, string csp = "default-src 'none'")
    {
        string reason = code == 200 ? "OK" : code == 401 ? "Unauthorized" : code == 403 ? "Forbidden" : code == 404 ? "Not Found" : code == 413 ? "Payload Too Large" : code == 426 ? "Upgrade Required" : code == 429 ? "Too Many Requests" : code == 503 ? "Service Unavailable" : "Error";
        string head = "HTTP/1.1 " + code + " " + reason + "\r\nContent-Type: " + type + "\r\nContent-Length: " + data.Length +
            "\r\nCache-Control: no-store\r\nX-Content-Type-Options: nosniff\r\nX-Frame-Options: DENY\r\nReferrer-Policy: no-referrer\r\nContent-Security-Policy: " + csp + "\r\nConnection: close\r\n\r\n";
        byte[] hb = Encoding.ASCII.GetBytes(head);
        ns.Write(hb, 0, hb.Length);
        if (data.Length > 0) ns.Write(data, 0, data.Length);
        ns.Flush();
    }

    // Réponse en clair : seulement avant l'ouverture du canal, ou pour dire qu'il n'existe plus. raison : lue par la tablette
    void Clair(NetworkStream ns, int code, string raison, string msg) { Reply(ns, code, "application/json; charset=utf-8", Encoding.UTF8.GetBytes(ToJson(new Dictionary<string, object> { { "error", msg }, { "raison", raison } }))); }
    // Réponse dans le canal : code sur 3 chiffres, puis le JSON
    void ReplyJson(Sortie s, int code, object o) { Reply(s.Ns, 200, "application/octet-stream", s.Canal.Fermer(s.Num, Encoding.UTF8.GetBytes(code.ToString("000") + ToJson(o)))); }
    void ReplyErr(Sortie s, int code, string msg, string raison = "") { ReplyJson(s, code, new Dictionary<string, object> { { "error", msg }, { "raison", raison } }); }

    string pageNonce;
    void Route(NetworkStream ns, string method, string path, byte[] body, string ip)
    {
        lock (L) if (!enabled) { Clair(ns, 503, "arret", "Accès tablette désactivé sur le PC"); return; }
        if (method == "GET")
        {
            if (path == "/" || path == "/index.html")
            {
                if (pageNonce == null) pageNonce = Securite.PreparerPage(Encoding.UTF8.GetString(Page));
                string nonce = RandHex(16);
                Reply(ns, 200, "text/html; charset=utf-8", Encoding.UTF8.GetBytes(Securite.PoserNonce(pageNonce, nonce)), Securite.Csp(nonce));
                return;
            }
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

        if (path == "/t/canal") { OuvrirCanal(ns, ParseQuery(Encoding.UTF8.GetString(body)), ip); return; }
        // Page d'une version précédente, restée ouverte sur la tablette : elle parle en clair, on ne lui répond plus
        if (path != "/t/c") { Clair(ns, 426, "page", "RBTools a été mis à jour : rechargez cette page sur la tablette."); return; }

        Lien lien = null; ulong num; byte[] clair;
        if (body.Length >= 56) lock (L) { Perimer(); liens.TryGetValue(Securite.Hex(Crypto.Partie(body, 0, 16)), out lien); }
        if (lien == null || (clair = lien.Canal.Ouvrir(body, out num)) == null) { Clair(ns, 401, "canal", "Connexion à rouvrir"); return; }
        Demande(new Sortie { Ns = ns, Canal = lien.Canal, Num = num }, lien, clair, ip);
    }

    // Ouverture d'un canal. e : clé publique de la tablette ; p : preuve qu'elle connaît la clé du QR code (absente : appairage par code)
    void OuvrirCanal(NetworkStream ns, NameValueCollection f, string ip)
    {
        string e = f["e"] ?? "", p = f["p"] ?? "";
        if (f["v"] != "1" || !Regex.IsMatch(e, @"\A[0-9a-f]{64}\z") || !Regex.IsMatch(p, @"\A([0-9a-f]{64})?\z")) { Clair(ns, 400, "page", "Demande invalide : rechargez cette page sur la tablette."); return; }
        byte[] cle = new byte[0];
        lock (L)
        {
            Compte c = CompteDe(ip);
            if ((DateTime.Now - c.Minute).TotalSeconds > 60) { c.Minute = DateTime.Now; c.Ouvertures = 0; }
            if (++c.Ouvertures > OuverturesParMinute) { Clair(ns, 429, "attente", "Trop de connexions : patientez une minute."); return; }
            if (p != "")
            {
                // La clé du QR code est contrôlée en premier : les essais ratés d'une autre personne ne bloquent pas une tablette qui l'a
                if (!Securite.Egal(p, Securite.Hex(Canal.PreuveCle(Encoding.ASCII.GetBytes(key), e)))) { Clair(ns, 403, "cle", "QR code périmé : scannez le QR code affiché sur le PC."); return; }
                cle = Encoding.ASCII.GetBytes(key);
            }
            Perimer();
            int attente = 0; string vieux = null; DateTime t = DateTime.MaxValue;
            foreach (KeyValuePair<string, Lien> x in liens) if (x.Value.Dev == null) { attente++; if (x.Value.Ouvert < t) { t = x.Value.Ouvert; vieux = x.Key; } }
            if (attente >= MaxEnAttente) liens.Remove(vieux);
        }
        Canal k;
        try { k = new Canal(Securite.DeHex(e), cle); } catch (Exception) { Clair(ns, 400, "page", "Demande invalide : rechargez cette page sur la tablette."); return; }
        lock (L) if (enabled) liens[k.Id] = new Lien { Canal = k, Cle = cle.Length > 0, Ip = ip, Ouvert = DateTime.Now };
        Reply(ns, 200, "application/json; charset=utf-8", Encoding.UTF8.GetBytes(ToJson(new Dictionary<string, object> { { "id", k.Id }, { "e", Securite.Hex(k.Public) }, { "s", Securite.Hex(k.Preuve) } })));
    }

    // Demande reçue dans le canal : « chemin?paramètres », retour à la ligne, contenu
    void Demande(Sortie ns, Lien lien, byte[] clair, string ip)
    {
        int nl = Array.IndexOf(clair, (byte)'\n');
        if (nl < 0) { ReplyErr(ns, 400, "Demande invalide"); return; }
        string path = Encoding.UTF8.GetString(clair, 0, nl), query = "", tok = lien.Canal.Id;
        byte[] body = Crypto.Partie(clair, nl + 1, clair.Length - nl - 1);
        int qi = path.IndexOf('?');
        if (qi >= 0) { query = path.Substring(qi + 1); path = path.Substring(0, qi); }
        NameValueCollection q = ParseQuery(query);
        if (path == "/t/pair") { Pair(ns, lien, ParseQuery(Encoding.UTF8.GetString(body)), ip); return; }

        Dev dev;
        lock (L)
        {
            dev = liens.ContainsKey(tok) ? lien.Dev : null;
            if (dev != null) { dev.Last = DateTime.Now; dev.Ip = ip; }
        }
        if (dev == null) { ReplyErr(ns, 401, "Tablette non appairée"); return; }

        switch (path)
        {
            case "/t/bye": lock (L) { liens.Remove(tok); Monitor.PulseAll(L); } ReplyJson(ns, 200, new Dictionary<string, object> { { "ok", true } }); return;
            case "/t/state":
                {
                    long since; if (!long.TryParse(q["since"], out since)) since = -1;
                    Dictionary<string, object> st = null;
                    lock (L)
                    {
                        DateTime end = DateTime.Now.AddSeconds(20);
                        while (enabled && liens.ContainsKey(tok) && snapRev <= since && DateTime.Now < end)
                            Monitor.Wait(L, Math.Max(1, (int)(end - DateTime.Now).TotalMilliseconds));
                        if (liens.ContainsKey(tok))
                            st = new Dictionary<string, object> {
                                { "rev", snapRev }, { "ack", ack }, { "pc", PcOnline() }, { "allowSend", allowSend }, { "allowRoute", allowRoute }, { "dev", dev.Name }, { "snap", snap } };
                    }
                    if (st == null) ReplyErr(ns, 401, "Tablette déconnectée depuis le PC");
                    else ReplyJson(ns, 200, st);
                    return;
                }
            case "/t/edit":
                {
                    IDictionary<string, object> m = body.Length > 0 && body.Length <= 4096 ? Securite.Analyser(Encoding.UTF8.GetString(body)) as IDictionary<string, object> : null;
                    object liste;
                    if (m == null || !m.TryGetValue("k", out liste) || !(liste is string)) { ReplyErr(ns, 400, "Modification invalide"); return; }
                    long s = -1; bool refus;
                    lock (L)
                    {
                        // Équipement en mode direct sur le PC : modifier un label l'écrit aussitôt dans le matériel, ce que « envoi au matériel » autorise ou non
                        refus = !allowSend && direct.Contains((string)liste);
                        if (!refus && PcOnline()) { AddEvent("edit", dev.Name, Encoding.UTF8.GetString(body)); s = seq; }
                    }
                    if (refus) ReplyErr(ns, 403, "Cet équipement est en mode direct sur le PC et l'envoi au matériel n'est pas autorisé depuis la tablette (à cocher sur le PC : Tablette).");
                    else if (s < 0) ReplyErr(ns, 409, "Le PC ne répond pas : laissez RBMagic ouvert sur le PC.");
                    else ReplyJson(ns, 200, new Dictionary<string, object> { { "seq", s } });
                    return;
                }
            case "/t/atem": Atem(ns, body, dev); return;
            case "/t/videohub": Vh(ns, body, dev); return;
            case "/t/route": RouteGrid(ns, body, dev); return;
            case "/t/mv": RouteMv(ns, q, body, dev); return;
        }
        ReplyErr(ns, 404, "Commande inconnue");
    }

    bool PcOnline() { return pcPolling > 0 || (DateTime.Now - pcSeen).TotalSeconds < 10; }

    // Appairage, dans le canal : ouvert avec la clé du QR code, il l'est d'office ; sinon il faut le code à 6 chiffres affiché sur le PC
    void Pair(Sortie ns, Lien lien, NameValueCollection f, string ip)
    {
        lock (L)
        {
            if (!enabled || !liens.ContainsKey(lien.Canal.Id)) { ReplyErr(ns, 401, "Connexion à rouvrir"); return; }
            if (!lien.Cle)
            {
                Compte c = CompteDe(ip);
                if (DateTime.Now < c.Bloque) { ReplyErr(ns, 429, "Trop d'essais depuis cette tablette : réessayez dans " + Math.Ceiling((c.Bloque - DateTime.Now).TotalSeconds) + " secondes, ou scannez le QR code.", "attente"); return; }
                if (pin == "" || !Securite.Egal((f["code"] ?? "").Trim(), pin))
                {
                    Rate(c);
                    if (c.Rates == EssaisLibres) AddEvent("log", "", EssaisLibres + " codes faux depuis " + ip + " : cette adresse doit patienter avant de réessayer.");
                    if (++fails >= EssaisParCode) { NewPin(); AddEvent("log", "", "Trop de codes faux : nouveau code à 6 chiffres (le QR code ne change pas)."); }
                    ReplyErr(ns, 403, "Code incorrect.", "code");
                    return;
                }
                c.Rates = 0; c.Bloque = DateTime.MinValue;
            }
            string name = Regex.Replace(f["name"] ?? "", @"[\x00-\x1f<>]", "").Trim();
            if (name.Length > 40) name = name.Substring(0, 40);
            if (name == "") name = "Tablette " + ip;
            string appareil = Regex.IsMatch(f["dev"] ?? "", @"\A[0-9a-f]{32}\z") ? f["dev"] : "";
            // Même tablette qui se reconnecte (page rechargée) : sa connexion précédente est remplacée
            if (appareil != "") foreach (string id in new List<string>(liens.Keys)) if (liens[id] != lien && liens[id].Dev != null && liens[id].Dev.Id == appareil) liens.Remove(id);
            int nb = 0; string vieux = null; DateTime t = DateTime.MaxValue;
            foreach (KeyValuePair<string, Lien> kv in liens) if (kv.Value.Dev != null && kv.Value != lien) { nb++; if (kv.Value.Dev.Last < t) { t = kv.Value.Dev.Last; vieux = kv.Key; } }
            if (nb >= MaxDevices) liens.Remove(vieux);
            bool nouveau = lien.Dev == null;
            lien.Dev = new Dev { Name = name, Ip = ip, Id = appareil, Last = DateTime.Now };
            Dictionary<string, object> r = new Dictionary<string, object> { { "name", name } };
            if (!lien.Cle && nouveau)
            {
                // Première connexion par code : la tablette reçoit, dans le canal, la clé qui lui permettra de se reconnecter seule ; le code a servi, il change
                r["key"] = key;
                NewPin();
            }
            AddEvent("log", name, "Tablette « " + name + " » connectée (" + ip + ").");
            Monitor.PulseAll(L);
            ReplyJson(ns, 200, r);
        }
    }

    // Labels vers l'ATEM : uniquement des commandes CInL (nom d'entrée / de sortie), vers l'IP du projet du PC
    void Atem(Sortie ns, byte[] body, Dev dev)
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
    void Vh(Sortie ns, byte[] body, Dev dev)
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
    void RouteGrid(Sortie ns, byte[] body, Dev dev)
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
    void RouteMv(Sortie ns, NameValueCollection q, byte[] body, Dev dev)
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
