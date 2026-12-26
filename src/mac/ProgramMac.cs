// RBTools pour macOS - lanceur (application RBMagic)
// Sert l'interface (app.html embarquée) sur http://127.0.0.1, l'ouvre dans Chrome/Edge en mode application (sinon Safari),
// fournit les fenêtres Ouvrir/Enregistrer du Mac (via osascript) et la connexion réseau ATEM (UDP 9910) / Videohub (TCP 9990).
// Fonctionne aussi sous Windows pour les tests (sans boîtes de dialogue).
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Net;
using System.Net.Sockets;
using System.Reflection;
using System.Text;
using System.Text.Json;
using System.Threading;

static class ProgramMac
{
    static string Token, Html, DataDir, LastDir;
    static DateTime LastPing = DateTime.Now;
    static readonly object DialogLock = new object(), AtemLock = new object();
    static readonly bool Mac = OperatingSystem.IsMacOS();
    static TabletServer Tab;
    static LiveHub Live;
    static NdiHub Ndi;
    static VideoExport Video;
    static HdHub Hd;
    static string Resume;
    static volatile bool PageServed;
    static int Port;
    const int IdleExitSeconds = 1200;  // arrêt automatique après 20 min sans activité de l'interface (fenêtre fermée) ; sinon bouton « Quitter »

    static void Main(string[] args)
    {
        string home = Environment.GetFolderPath(Environment.SpecialFolder.UserProfile);
        DataDir = Mac ? Path.Combine(home, "Library", "Application Support", "RBTools")
                      : Environment.GetEnvironmentVariable("RBTOOLS_DONNEES") ?? Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "RBToolsMacTest");
        Directory.CreateDirectory(DataDir);
        Securite.DeJson = Json;
        Securite.EnJson = o => JsonSerializer.Serialize(o);
        if (!OperatingSystem.IsWindows())
        {   // dossier et fichiers lisibles par ce compte seulement
            Securite.Prive = f => Droits(f, UnixFileMode.UserRead | UnixFileMode.UserWrite);
            try { Droits(DataDir, UnixFileMode.UserRead | UnixFileMode.UserWrite | UnixFileMode.UserExecute); } catch { }
        }
        Fichiers.CheminReel = CheminReel;
        string portFile = Path.Combine(DataDir, "port.txt"), dirFile = Path.Combine(DataDir, "lastdir.txt");
        try { if (File.Exists(dirFile)) LastDir = File.ReadAllText(dirFile).Trim(); } catch { }
        if (LastDir == null || !Directory.Exists(LastDir)) LastDir = Path.Combine(home, "Documents");
        Updater.AfterStart(args, Environment.ProcessPath);
        bool updated = Updater.HasFlag(args, "--updated");

        // Déjà lancé ? On rouvre simplement la fenêtre sur l'instance existante (qui doit prouver qu'elle est bien RBTools, lancé par ce compte).
        try
        {
            if (!updated && File.Exists(portFile) && int.TryParse(File.ReadAllText(portFile).Trim(), out int oldPort) && Alive(oldPort) && Acces.Reconnu(DataDir, oldPort))
            { LaunchUi(oldPort); return; }
        }
        catch { }
        Resume = Updater.TakeResume(Path.Combine(DataDir, "resume.json"));

        using (Stream s = Assembly.GetExecutingAssembly().GetManifestResourceStream("app.html"))
        using (StreamReader r = new StreamReader(s, Encoding.UTF8)) Html = Securite.PreparerPage(r.ReadToEnd());
        Token = Securite.Hex(Securite.Alea(16));
        Acces.Demarrer(DataDir, updated);
        Fichiers.Demarrer(DataDir);
        Coffre.Chiffrer = b => CoffreAes(b, true);
        Coffre.Dechiffrer = b => CoffreAes(b, false);
        Coffre.Demarrer(DataDir);
        Tab = new TabletServer { ToJson = o => JsonSerializer.Serialize(o), Videohub = Videohub, AtemLock = AtemLock, Page = Res("tablet.html"), Icon = Res("logo.svg"), KeyFile = Path.Combine(DataDir, "tablet-key.txt") };
        if (Environment.GetEnvironmentVariable("RBTOOLS_NOUI") == "1") Tab.Ecoute = IPAddress.Loopback;
        Live = new LiveHub { ToJson = o => JsonSerializer.Serialize(o) };
        Ndi = new NdiHub { ToJson = o => JsonSerializer.Serialize(o) };
        Hd = new HdHub { ToJson = o => JsonSerializer.Serialize(o) };
        Video = new VideoExport { ToJson = o => JsonSerializer.Serialize(o), AskPath = AskSavePath, AppDir = AppContext.BaseDirectory };

        HttpListener listener = null; int port = 0;
        for (int p = 47911; p < 47941; p++)
        {
            try { listener = new HttpListener(); listener.Prefixes.Add("http://127.0.0.1:" + p + "/"); listener.Start(); port = p; break; }
            catch { try { listener?.Close(); } catch { } listener = null; }
        }
        if (listener == null) { Alert("Impossible de démarrer le serveur local (ports 47911-47940 occupés)."); return; }
        File.WriteAllText(portFile, port.ToString());
        Port = port;

        new Thread(() => Serve(listener)) { IsBackground = true }.Start();
        // Après une mise à jour, la fenêtre déjà ouverte se recharge seule ; sinon on en ouvre une
        if (updated) { for (int i = 0; i < 40 && !PageServed; i++) Thread.Sleep(250); }
        if (!PageServed) LaunchUi(port);
        LastPing = DateTime.Now;
        while ((DateTime.Now - LastPing).TotalSeconds < IdleExitSeconds) Thread.Sleep(2000);
        try { listener.Stop(); } catch { }
        Live.StopAll();
        Ndi.Stop();
        Video.Cancel();
        Hd.StopAll();
    }

    static void Droits(string f, UnixFileMode m) { if (!OperatingSystem.IsWindows()) File.SetUnixFileMode(f, m); }

    static byte[] Res(string name)
    {
        using Stream s = Assembly.GetExecutingAssembly().GetManifestResourceStream(name);
        if (s == null) return Array.Empty<byte>();
        using var ms = new MemoryStream(); s.CopyTo(ms); return ms.ToArray();
    }

    static bool Alive(int port)
    {
        try
        {
            using var c = new TcpClient();
            var ar = c.BeginConnect("127.0.0.1", port, null, null);
            return ar.AsyncWaitHandle.WaitOne(500) && c.Connected;
        }
        catch { return false; }
    }

    // ---------- Navigateur en mode application ----------
    static void LaunchUi(int port)
    {
        if (Environment.GetEnvironmentVariable("RBTOOLS_NOUI") == "1") return;   // tests automatisés
        string url = Acces.Adresse(DataDir, port);   // adresse signée, à usage unique
        try
        {
            if (Mac)
            {
                string[] apps = { "Google Chrome", "Microsoft Edge", "Brave Browser", "Chromium" };
                foreach (string a in apps)
                {
                    if (Directory.Exists("/Applications/" + a + ".app") ||
                        Directory.Exists(Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.UserProfile), "Applications", a + ".app")))
                    {
                        var psi = new ProcessStartInfo("/usr/bin/open") { UseShellExecute = false };
                        foreach (string x in new[] { "-na", a, "--args", "--app=" + url, "--user-data-dir=" + Path.Combine(DataDir, "ui"),
                                                     "--no-first-run", "--no-default-browser-check", "--window-size=1440,920",
                                                     "--disable-background-timer-throttling", "--disable-renderer-backgrounding", "--disable-backgrounding-occluded-windows" }) psi.ArgumentList.Add(x);
                        Process.Start(psi);
                        return;
                    }
                }
                var safari = new ProcessStartInfo("/usr/bin/open") { UseShellExecute = false };
                safari.ArgumentList.Add(url);
                Process.Start(safari);
            }
            else Process.Start(new ProcessStartInfo(url) { UseShellExecute = true });
        }
        catch { }
    }

    // ---------- Serveur HTTP local ----------
    static void Serve(HttpListener l)
    {
        while (l.IsListening)
        {
            HttpListenerContext c;
            try { c = l.GetContext(); } catch { break; }
            ThreadPool.QueueUserWorkItem(_ => Handle(c));
        }
    }

    static void Handle(HttpListenerContext c)
    {
        try
        {
            var req = c.Request;
            string path = req.Url.AbsolutePath;
            // Serveur réservé à l'interface locale : refus des noms d'hôte étrangers (DNS rebinding)
            // et des appels venus d'une autre page (Origin différente)
            string origin = req.Headers["Origin"];
            if ((req.Url.Host != "127.0.0.1" && req.Url.Host != "localhost") ||
                (!string.IsNullOrEmpty(origin) && origin != "http://127.0.0.1:" + Port && origin != "http://localhost:" + Port))
            { Send(c, 403, "text/plain", Encoding.UTF8.GetBytes("Forbidden")); return; }
            if (path == "/preuve") { Send(c, 200, "text/plain", Encoding.ASCII.GetBytes(Acces.Repondre(req.QueryString["q"]))); return; }
            if (path == "/" || path == "/index.html")
            {
                // La page contient le jeton et la mémoire de l'interface : seulement pour la fenêtre ouverte par RBTools
                string code = req.QueryString["acces"];
                if (code != null && !Acces.Autorise(req.Headers["Cookie"]))
                {
                    // Sur Mac, les arguments d'un programme sont visibles des autres comptes : l'adresse n'est acceptée que d'un navigateur de ce compte
                    string cookie = ClientDeCeCompte(req.RemoteEndPoint.Port) ? Acces.Echanger(code) : null;
                    if (cookie == null) { Send(c, 403, "text/html; charset=utf-8", Encoding.UTF8.GetBytes(Acces.Refus)); return; }
                    c.Response.Headers["Set-Cookie"] = cookie;
                }
                else if (!Acces.Autorise(req.Headers["Cookie"])) { Send(c, 403, "text/html; charset=utf-8", Encoding.UTF8.GetBytes(Acces.Refus)); return; }
                if (code != null) { c.Response.RedirectLocation = "/"; Send(c, 302, "text/plain", Array.Empty<byte>()); return; }   // le code ne reste pas dans l'adresse
                LastPing = DateTime.Now;
                string resume = Interlocked.Exchange(ref Resume, null);
                string nonce = Securite.Hex(Securite.Alea(16));
                string native = "window.NATIVE=" + Securite.JsParse(JsonSerializer.Serialize(new { token = Token, version = AppInfo.Version, stage = AppInfo.Stage, platform = Mac ? "mac" : "win", updates = Updater.Repo != "" && Mac })) + ";";
                string page = Securite.PoserNonce(Html, nonce).Replace("/*NATIVE_TOKEN*/", native + (resume != null ? "window.RB_RESUME=" + Securite.JsParse(resume) + ";" : "") + MemoireJs());
                c.Response.Headers["Content-Security-Policy"] = Securite.Csp(nonce);
                Send(c, 200, "text/html; charset=utf-8", Encoding.UTF8.GetBytes(page));
                PageServed = true;
                return;
            }
            if (!path.StartsWith("/api/")) { Send(c, 404, "text/plain", Encoding.UTF8.GetBytes("Not found")); return; }
            if (req.HttpMethod != "POST" || !Securite.Egal(req.Headers["X-Token"], Token)) { Send(c, 403, "text/plain", Encoding.UTF8.GetBytes("Forbidden")); return; }
            LastPing = DateTime.Now;
            byte[] body = Securite.LireCorps(req, Securite.CorpsMax(path), out int refus);
            if (body == null) { Send(c, refus, "application/json; charset=utf-8", JsonSerializer.SerializeToUtf8Bytes(new { error = refus == 413 ? "Contenu trop volumineux pour RBTools" : "Taille du contenu non annoncée" })); return; }
            if (path.StartsWith("/api/tab/")) { Send(c, 200, "application/json; charset=utf-8", Encoding.UTF8.GetBytes(Tab.HandlePc(path, req.QueryString, body))); return; }
            if (path.StartsWith("/api/live/")) { Send(c, 200, "application/json; charset=utf-8", Encoding.UTF8.GetBytes(Live.HandlePc(path, req.QueryString, body))); return; }
            if (path.StartsWith("/api/ndi/")) { Send(c, 200, "application/json; charset=utf-8", Encoding.UTF8.GetBytes(Ndi.HandlePc(path, req.QueryString, body))); return; }
            if (path.StartsWith("/api/video/")) { Send(c, 200, "application/json; charset=utf-8", Encoding.UTF8.GetBytes(Video.Handle(path, req.QueryString, body))); return; }
            if (path.StartsWith("/api/hd/")) { Send(c, 200, "application/json; charset=utf-8", Encoding.UTF8.GetBytes(Hd.Handle(path, req.QueryString, body))); return; }

            object result;
            switch (path)
            {
                case "/api/ping": result = new { ok = true }; break;
                case "/api/coffre/ecrire": Coffre.Ecrire(Encoding.UTF8.GetString(body)); result = new { ok = true }; break;
                case "/api/coffre/lire": result = new { text = Coffre.Lire(Encoding.UTF8.GetString(body)) }; break;
                case "/api/update/check": result = new { text = Updater.Check() }; break;
                case "/api/update/apply":
                    if (!Mac) throw new Exception("Mise à jour automatique disponible sur Mac uniquement pour cette version");
                    Updater.ApplyMac(req.QueryString["tag"] ?? "", Environment.ProcessPath, Path.Combine(DataDir, "resume.json"), Encoding.UTF8.GetString(body));
                    result = new { ok = true };
                    break;
                case "/api/feedback":
                    {
                        using var fb = JsonDocument.Parse(body);
                        string G(string k) => fb.RootElement.ValueKind == JsonValueKind.Object && fb.RootElement.TryGetProperty(k, out var v) && v.ValueKind == JsonValueKind.String ? v.GetString() : "";
                        Feedback.Send(G("name"), G("email"), G("tool"), G("message"), AppInfo.Version, Mac ? "mac" : "win", G("lang"), G("fiche"));
                        result = new { ok = true };
                    }
                    break;
                case "/api/page":
                    {
                        string finale, genre, contenu;
                        PageWeb.Lire(Encoding.UTF8.GetString(body), out finale, out genre, out contenu);
                        result = new { url = finale, type = genre, contenu = contenu };
                    }
                    break;
                case "/api/open": result = OpenFile(); break;
                case "/api/save": result = SaveFile(req.QueryString["name"] ?? "fichier", req.QueryString["ext"] ?? "", body); break;
                case "/api/memoire": Memoire.Enregistrer(DataDir, body); result = new { ok = true }; break;
                case "/api/projets": result = Memoire.Chercher(ProjectDirs()); break;
                case "/api/read": result = Fichiers.Relire(req.QueryString["path"] ?? "", ConfirmerLecture, out string lu); RememberDir(lu); break;
                case "/api/scan": result = NetScan.Run(req.QueryString["subnets"] ?? ""); break;
                case "/api/reach": result = Reach.Ping(req.QueryString["host"] ?? ""); break;
                case "/api/quit":
                    SendJson(c, new { ok = true });
                    new Thread(() => { Thread.Sleep(300); Environment.Exit(0); }).Start();
                    return;
                case "/api/videohub":
                    if (!int.TryParse(req.QueryString["port"], out int vport)) vport = 9990;
                    result = Videohub(req.QueryString["host"] ?? "", vport, body.Length > 0 ? Encoding.UTF8.GetString(body) : null);
                    break;
                case "/api/atem":
                    List<byte[]> cmds = null;
                    if (body.Length > 0)
                    {
                        cmds = new List<byte[]>();
                        using var doc = JsonDocument.Parse(body);
                        foreach (var cm in doc.RootElement.GetProperty("cmds").EnumerateArray())
                            cmds.Add(AtemSession.BuildCommand(cm.GetProperty("n").GetString(), Convert.FromBase64String(cm.GetProperty("d").GetString())));
                    }
                    lock (AtemLock)
                    {
                        using var a = new AtemSession(req.QueryString["host"] ?? "", 9910, req.QueryString["want"] ?? "");
                        result = a.Run(cmds);
                    }
                    break;
                default: Send(c, 404, "text/plain", Encoding.UTF8.GetBytes("Not found")); return;
            }
            if (result == null) { Send(c, 204, "text/plain", Array.Empty<byte>()); return; }
            SendJson(c, result);
        }
        catch (Exception e)
        {
            try { SendJson(c, new { error = e.Message }); } catch { }
        }
    }

    // JSON → objets simples (dictionnaires, listes, textes, nombres), comme le fait le lanceur Windows
    static object Json(string s) { using var d = JsonDocument.Parse(s, new JsonDocumentOptions { MaxDepth = 128 }); return Objet(d.RootElement); }
    static object Objet(JsonElement e)
    {
        switch (e.ValueKind)
        {
            case JsonValueKind.Object: { var d = new Dictionary<string, object>(); foreach (var p in e.EnumerateObject()) d[p.Name] = Objet(p.Value); return d; }
            case JsonValueKind.Array: { var l = new List<object>(); foreach (var x in e.EnumerateArray()) l.Add(Objet(x)); return l; }
            case JsonValueKind.String: return e.GetString();
            case JsonValueKind.Number: return e.TryGetInt64(out long n) ? n : e.GetDouble();
            case JsonValueKind.True: return true;
            case JsonValueKind.False: return false;
            default: return null;
        }
    }

    // Le client de cette connexion locale est-il un programme de ce compte ? lsof ne montre à un compte que ses propres programmes.
    // S'il ne répond pas (absent, ou incapable de montrer notre propre port), la signature de l'adresse décide seule.
    static bool ClientDeCeCompte(int clientPort)
    {
        if (!Mac) return true;
        try
        {
            var psi = new ProcessStartInfo("/usr/sbin/lsof") { RedirectStandardOutput = true, RedirectStandardError = true, UseShellExecute = false };
            foreach (string a in new[] { "-nP", "-a", "-u", Environment.UserName, "-iTCP@127.0.0.1:" + Port }) psi.ArgumentList.Add(a);
            using var p = Process.Start(psi);
            p.ErrorDataReceived += (s, e) => { };
            p.BeginErrorReadLine();
            var lecture = p.StandardOutput.ReadToEndAsync();
            if (!p.WaitForExit(5000)) { try { p.Kill(); } catch { } return true; }
            string o = lecture.Result;
            if (!o.Contains("127.0.0.1:" + Port + " (LISTEN)")) return true;
            return o.Contains("127.0.0.1:" + clientPort + "->127.0.0.1:" + Port);
        }
        catch { return true; }
    }
    static void SendJson(HttpListenerContext c, object o) => Send(c, 200, "application/json; charset=utf-8", JsonSerializer.SerializeToUtf8Bytes(o));
    static void Send(HttpListenerContext c, int code, string type, byte[] data)
    {
        c.Response.StatusCode = code;
        c.Response.ContentType = type;
        c.Response.Headers["Cache-Control"] = "no-store";
        c.Response.Headers["X-Content-Type-Options"] = "nosniff";
        c.Response.Headers["X-Frame-Options"] = "DENY";
        c.Response.Headers["Referrer-Policy"] = "no-referrer";
        c.Response.ContentLength64 = data.Length;
        if (data.Length > 0) c.Response.OutputStream.Write(data, 0, data.Length);
        c.Response.Close();
    }

    // ---------- Coffre des mots de passe : AES-256-GCM, clé gardée par le Trousseau ----------
    static byte[] CleCoffre;
    static byte[] CoffreAes(byte[] b, bool chiffrer)
    {
        CleCoffre ??= LireCleCoffre();
        using var aes = new System.Security.Cryptography.AesGcm(CleCoffre, 16);
        if (chiffrer)
        {
            byte[] r = new byte[12 + 16 + b.Length], nonce = Securite.Alea(12);
            nonce.CopyTo(r, 0);
            aes.Encrypt(nonce, b, r.AsSpan(28), r.AsSpan(12, 16));
            return r;
        }
        if (b.Length < 28) throw new InvalidDataException("coffre abîmé");
        byte[] clair = new byte[b.Length - 28];
        aes.Decrypt(b.AsSpan(0, 12), b.AsSpan(28), b.AsSpan(12, 16), clair);
        return clair;
    }
    static byte[] LireCleCoffre()
    {
        if (!Mac)   // essais hors Mac : clé dans un fichier réservé à ce compte
        {
            string f = Path.Combine(DataDir, "coffre.cle");
            if (!File.Exists(f)) Securite.EcrirePrive(f, Securite.Hex(Securite.Alea(32)));
            return Securite.DeHex(File.ReadAllText(f).Trim());
        }
        string hex = Trousseau(null, out int code, "find-generic-password", "-a", "RBTools", "-s", "RBTools coffre", "-w");
        if (code == 44)   // 44 : pas encore de clé. Elle passe par l'entrée standard, pas par la ligne de commande que les autres programmes voient
        {
            hex = Securite.Hex(Securite.Alea(32));
            Trousseau("add-generic-password -a RBTools -s \"RBTools coffre\" -w " + hex + "\n", out _, "-i");
            hex = Trousseau(null, out code, "find-generic-password", "-a", "RBTools", "-s", "RBTools coffre", "-w");
        }
        hex = (hex ?? "").Trim();
        // Trousseau verrouillé ou accès refusé : pas de clé de secours en clair, les mots de passe seront à ressaisir
        if (code != 0 || !System.Text.RegularExpressions.Regex.IsMatch(hex, @"^[0-9a-f]{64}\z")) throw new IOException("le Trousseau du Mac n'a pas donné la clé du coffre (code " + code + ")");
        return Securite.DeHex(hex);
    }
    static string Trousseau(string entree, out int code, params string[] args)
    {
        var psi = new ProcessStartInfo("/usr/bin/security") { RedirectStandardInput = true, RedirectStandardOutput = true, RedirectStandardError = true, UseShellExecute = false };
        foreach (string a in args) psi.ArgumentList.Add(a);
        using var p = Process.Start(psi);
        p.ErrorDataReceived += (s, e) => { };
        p.BeginErrorReadLine();
        if (entree != null) p.StandardInput.Write(entree);
        p.StandardInput.Close();
        string o = p.StandardOutput.ReadToEnd();
        p.WaitForExit();
        code = p.ExitCode;
        return o;
    }

    // ---------- Fenêtres Ouvrir / Enregistrer du Mac (AppleScript) ----------
    static string Osa(string[] script, params string[] args)
    {
        var psi = new ProcessStartInfo("/usr/bin/osascript") { RedirectStandardOutput = true, RedirectStandardError = true, UseShellExecute = false };
        foreach (string line in script) { psi.ArgumentList.Add("-e"); psi.ArgumentList.Add(line); }
        foreach (string a in args) psi.ArgumentList.Add(a);
        using var p = Process.Start(psi);
        string o = p.StandardOutput.ReadToEnd();
        p.StandardError.ReadToEnd();
        p.WaitForExit();
        return p.ExitCode == 0 ? o.Trim() : null;   // annulation = code -128
    }

    static void Alert(string msg)
    {
        if (!Mac) { Console.Error.WriteLine(msg); return; }
        try { Osa(new[] { "on run argv", "activate", "display alert \"RBTools\" message (item 1 of argv) as critical", "end run" }, msg); } catch { }
    }

    static void RememberDir(string file)
    {
        try { LastDir = Path.GetDirectoryName(file); File.WriteAllText(Path.Combine(DataDir, "lastdir.txt"), LastDir); } catch { }
    }

    // Dossier proposé par Ouvrir/Enregistrer : le dernier utilisé s'il existe encore (clé USB retirée, dossier renommé…),
    // sinon Documents. Un dossier disparu ferait échouer AppleScript sans message : le clic semblerait ne rien faire.
    static string StartDir()
    {
        if (LastDir != null && Directory.Exists(LastDir)) return LastDir;
        string home = Environment.GetFolderPath(Environment.SpecialFolder.UserProfile);
        string docs = Path.Combine(home, "Documents");
        return Directory.Exists(docs) ? docs : home;
    }

    static object OpenFile()
    {
        if (!Mac) throw new Exception("Fenêtre Ouvrir disponible uniquement sur Mac (glissez-déposez le fichier)");
        string file;
        lock (DialogLock)
            file = Osa(new[] {
                "on run argv", "activate",
                "set f to choose file with prompt (item 1 of argv) of type {\"xml\", \"json\", \"public.xml\", \"public.json\"} default location (POSIX file (item 2 of argv))",
                "return POSIX path of f", "end run" },
                "Ouvrir un XML ATEM, un projet RBMagic, RBLED ou RBWire, ou un pattern RBPattern", StartDir());
        if (string.IsNullOrEmpty(file)) return null;
        RememberDir(file);
        if (new FileInfo(file).Length > 64L * 1024 * 1024) throw new Exception("Fichier trop volumineux (64 Mo au maximum)");
        Fichiers.Retenir(file);
        return new { name = Path.GetFileName(file), path = file, text = File.ReadAllText(file, Encoding.UTF8) };
    }

    static string MemoireJs() { string m = Memoire.Charger(DataDir); return m != null ? "window.RB_MEMOIRE=" + Securite.JsParse(m) + ";" : ""; }
    static string[] ProjectDirs()
    {
        string home = Environment.GetFolderPath(Environment.SpecialFolder.UserProfile);
        return new[] { LastDir, Path.Combine(home, "Documents"), Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory), Path.Combine(home, "Downloads") };
    }

    // Projets récents : un fichier déjà ouvert ou enregistré est relu sans boîte de dialogue (voir Fichiers) ; pour tout autre chemin,
    // c'est macOS qui pose la question, avec le chemin réel
    static bool ConfirmerLecture(string file)
    {
        if (!Mac || Environment.GetEnvironmentVariable("RBTOOLS_NOUI") == "1") return false;
        lock (DialogLock)
            return Osa(new[] {
                "on run argv", "activate",
                "set r to display dialog (item 1 of argv) with title \"RBTools\" buttons {\"Ouvrir\", \"Annuler\"} default button \"Annuler\" cancel button \"Annuler\" with icon caution",
                "return button returned of r", "end run" },
                "RBTools n'a pas encore ouvert ce fichier sur cet ordinateur :\n\n" + file + "\n\nL'ouvrir ? Annulez si vous ne venez pas de choisir ce projet.") == "Ouvrir";
    }

    // Chemin réel d'un fichier (liens symboliques résolus par le système)
    [System.Runtime.InteropServices.DllImport("libc", SetLastError = true)] static extern IntPtr realpath(byte[] chemin, byte[] resolu);
    static string CheminReel(FileStream f, string demande)
    {
        if (OperatingSystem.IsWindows()) return Path.GetFullPath(demande);   // essais du lanceur Mac sous Windows
        byte[] b = new byte[4096 + 1];
        if (realpath(Encoding.UTF8.GetBytes(demande + "\0"), b) == IntPtr.Zero) throw new Exception("Chemin du fichier illisible");
        return Encoding.UTF8.GetString(b, 0, Array.IndexOf(b, (byte)0));
    }

    static object SaveFile(string name, string ext, byte[] data)
    {
        string file = AskSavePath(name, ext);
        if (file == null) return null;
        File.WriteAllBytes(file, data);
        Fichiers.Retenir(file);
        return new { path = file };
    }

    // Fenêtre Enregistrer : chemin choisi (dossier mémorisé), ou null si annulé
    static string AskSavePath(string name, string ext)
    {
        if (!Mac) throw new Exception("Fenêtre Enregistrer disponible uniquement sur Mac");
        string file;
        lock (DialogLock)
            file = Osa(new[] {
                "on run argv", "activate",
                "set f to choose file name with prompt (item 1 of argv) default name (item 2 of argv) default location (POSIX file (item 3 of argv))",
                "return POSIX path of f", "end run" },
                "Enregistrer", name, StartDir());
        if (string.IsNullOrEmpty(file)) return null;
        if (ext != "" && !file.EndsWith("." + ext, StringComparison.OrdinalIgnoreCase)) file += "." + ext;
        RememberDir(file);
        return file;
    }

    // ---------- Videohub (protocole Ethernet Blackmagic, TCP 9990) ----------
    static object Videohub(string host, int port, string commands)
    {
        if (host.Trim() == "") throw new Exception("Adresse IP manquante");
        using var cl = new TcpClient();
        var ar = cl.BeginConnect(host.Trim(), port, null, null);
        if (!ar.AsyncWaitHandle.WaitOne(3000)) throw new Exception("Pas de réponse de " + host + ":" + port + " (délai dépassé)");
        cl.EndConnect(ar);
        var ns = cl.GetStream();
        var dec = Encoding.UTF8.GetDecoder();
        string prelude = ReadUntilIdle(ns, dec, 6000, 700, "END PRELUDE:");
        string response = "";
        if (commands != null)
        {
            byte[] b = Encoding.UTF8.GetBytes(commands.Replace("\r\n", "\n"));
            ns.Write(b, 0, b.Length);
            ns.Flush();
            response = ReadUntilIdle(ns, dec, 8000, 1200, null);
        }
        return new { prelude, response };
    }

    static string ReadUntilIdle(NetworkStream ns, Decoder dec, int maxMs, int idleMs, string endMarker)
    {
        var sb = new StringBuilder();
        byte[] buf = new byte[65536];
        char[] cbuf = new char[65536 * 2];
        DateTime start = DateTime.Now, last = DateTime.Now;
        while ((DateTime.Now - start).TotalMilliseconds < maxMs)
        {
            if (ns.DataAvailable)
            {
                int n = ns.Read(buf, 0, buf.Length);
                if (n <= 0) break;
                sb.Append(cbuf, 0, dec.GetChars(buf, 0, n, cbuf, 0));
                if (sb.Length > 4000000) throw new Exception("Réponse trop longue de l'équipement");
                last = DateTime.Now;
                if (endMarker != null && sb.ToString().Contains(endMarker))
                {
                    Thread.Sleep(150);
                    while (ns.DataAvailable) { n = ns.Read(buf, 0, buf.Length); sb.Append(cbuf, 0, dec.GetChars(buf, 0, n, cbuf, 0)); }
                    break;
                }
            }
            else
            {
                if (sb.Length > 0 && (DateTime.Now - last).TotalMilliseconds > idleMs) break;
                Thread.Sleep(40);
            }
        }
        return sb.ToString();
    }
}
