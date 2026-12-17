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
                      : Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "RBToolsMacTest");
        Directory.CreateDirectory(DataDir);
        string portFile = Path.Combine(DataDir, "port.txt"), dirFile = Path.Combine(DataDir, "lastdir.txt");
        try { if (File.Exists(dirFile)) LastDir = File.ReadAllText(dirFile).Trim(); } catch { }
        if (LastDir == null || !Directory.Exists(LastDir)) LastDir = Path.Combine(home, "Documents");
        Updater.AfterStart(args, Environment.ProcessPath);
        bool updated = Updater.HasFlag(args, "--updated");

        // Déjà lancé ? On rouvre simplement la fenêtre sur l'instance existante.
        try
        {
            if (!updated && File.Exists(portFile) && int.TryParse(File.ReadAllText(portFile).Trim(), out int oldPort) && Alive(oldPort))
            { LaunchUi(oldPort); return; }
        }
        catch { }
        Resume = Updater.TakeResume(Path.Combine(DataDir, "resume.json"));

        using (Stream s = Assembly.GetExecutingAssembly().GetManifestResourceStream("app.html"))
        using (StreamReader r = new StreamReader(s, Encoding.UTF8)) Html = r.ReadToEnd();
        Token = Guid.NewGuid().ToString("N");
        Tab = new TabletServer { ToJson = o => JsonSerializer.Serialize(o), Videohub = Videohub, AtemLock = AtemLock, Page = Res("tablet.html"), Icon = Res("logo.svg"), KeyFile = Path.Combine(DataDir, "tablet-key.txt") };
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
        string url = "http://127.0.0.1:" + port + "/";
        if (Environment.GetEnvironmentVariable("RBTOOLS_NOUI") == "1") return;   // tests automatisés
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
            if (path == "/" || path == "/index.html")
            {
                LastPing = DateTime.Now;
                string resume = Resume; Resume = null;
                string native = "window.NATIVE={token:'" + Token + "',version:'" + AppInfo.Version + "',stage:" + SafeJs(JsonSerializer.Serialize(AppInfo.Stage)) +
                                ",platform:'" + (Mac ? "mac" : "win") + "',updates:" + (Updater.Repo != "" && Mac ? "true" : "false") + "};";
                string page = Html.Replace("/*NATIVE_TOKEN*/", native + (resume != null ? "window.RB_RESUME=" + SafeJs(resume) + ";" : "") + MemoireJs());
                Send(c, 200, "text/html; charset=utf-8", Encoding.UTF8.GetBytes(page));
                PageServed = true;
                return;
            }
            if (!path.StartsWith("/api/")) { Send(c, 404, "text/plain", Encoding.UTF8.GetBytes("Not found")); return; }
            if (req.HttpMethod != "POST" || req.Headers["X-Token"] != Token) { Send(c, 403, "text/plain", Encoding.UTF8.GetBytes("Forbidden")); return; }
            LastPing = DateTime.Now;
            byte[] body;
            long blen = req.ContentLength64;
            if (blen > 0 && blen <= 512L * 1024 * 1024)
            {   // taille connue (images NDI : plusieurs Mo) : lecture d'un bloc
                body = new byte[blen]; int off = 0, n;
                while (off < blen && (n = req.InputStream.Read(body, off, (int)Math.Min(blen - off, 1 << 20))) > 0) off += n;
                if (off != blen) Array.Resize(ref body, off);
            }
            else using (var ms = new MemoryStream()) { req.InputStream.CopyTo(ms); body = ms.ToArray(); }
            if (path.StartsWith("/api/tab/")) { Send(c, 200, "application/json; charset=utf-8", Encoding.UTF8.GetBytes(Tab.HandlePc(path, req.QueryString, body))); return; }
            if (path.StartsWith("/api/live/")) { Send(c, 200, "application/json; charset=utf-8", Encoding.UTF8.GetBytes(Live.HandlePc(path, req.QueryString, body))); return; }
            if (path.StartsWith("/api/ndi/")) { Send(c, 200, "application/json; charset=utf-8", Encoding.UTF8.GetBytes(Ndi.HandlePc(path, req.QueryString, body))); return; }
            if (path.StartsWith("/api/video/")) { Send(c, 200, "application/json; charset=utf-8", Encoding.UTF8.GetBytes(Video.Handle(path, req.QueryString, body))); return; }
            if (path.StartsWith("/api/hd/")) { Send(c, 200, "application/json; charset=utf-8", Encoding.UTF8.GetBytes(Hd.Handle(path, req.QueryString, body))); return; }

            object result;
            switch (path)
            {
                case "/api/ping": result = new { ok = true }; break;
                case "/api/update/check": result = new { text = Updater.Check() }; break;
                case "/api/update/apply":
                    if (!Mac) throw new Exception("Mise à jour automatique disponible sur Mac uniquement pour cette version");
                    Updater.ApplyMac(req.QueryString["url"] ?? "", req.QueryString["sha"] ?? "", Environment.ProcessPath, Path.Combine(DataDir, "resume.json"), Encoding.UTF8.GetString(body));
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
                case "/api/read": result = ReadProject(req.QueryString["path"] ?? ""); break;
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

    static string SafeJs(string json) => json.Replace("</", "<\\/").Replace("\u2028", "\\u2028").Replace("\u2029", "\\u2029");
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
        return new { name = Path.GetFileName(file), path = file, text = File.ReadAllText(file, Encoding.UTF8) };
    }

    static string MemoireJs() { string m = Memoire.Charger(DataDir); return m != null ? "window.RB_MEMOIRE=" + SafeJs(m) + ";" : ""; }
    static string[] ProjectDirs()
    {
        string home = Environment.GetFolderPath(Environment.SpecialFolder.UserProfile);
        return new[] { LastDir, Path.Combine(home, "Documents"), Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory), Path.Combine(home, "Downloads") };
    }

    // Projets récents : relit un projet (.json) ou un XML ATEM déjà ouvert ou enregistré, sans boîte de dialogue
    static object ReadProject(string file)
    {
        string ext = Path.GetExtension(file).ToLowerInvariant();
        if (ext != ".json" && ext != ".xml") throw new Exception("Type de fichier non pris en charge");
        if (!File.Exists(file)) throw new Exception("Fichier introuvable (déplacé, renommé ou supprimé) :\n" + file);
        RememberDir(file);
        return new { name = Path.GetFileName(file), path = file, text = File.ReadAllText(file, Encoding.UTF8) };
    }

    static object SaveFile(string name, string ext, byte[] data)
    {
        string file = AskSavePath(name, ext);
        if (file == null) return null;
        File.WriteAllBytes(file, data);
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
