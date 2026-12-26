// RBTools - lanceur Windows (application RBMagic)
// Sert l'interface (app.html embarquée) sur http://127.0.0.1, l'ouvre dans une fenêtre Edge/Chrome en mode application,
// fournit les boîtes de dialogue Ouvrir/Enregistrer natives et la connexion TCP aux grilles Videohub (port 9990).
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Net;
using System.Net.Sockets;
using System.Reflection;
using System.Text;
using System.Threading;
using System.Web.Script.Serialization;
using System.Windows.Forms;
using Microsoft.Win32;

[assembly: AssemblyTitle("RBTools")]
[assembly: AssemblyProduct("RBTools")]

static class Program
{
    static string Token;
    static string Html;
    static DateTime LastPing = DateTime.Now;
    static string LastDir = null;
    static readonly object DialogLock = new object();
    static readonly object AtemLock = new object();
    static readonly JavaScriptSerializer Json = new JavaScriptSerializer { MaxJsonLength = int.MaxValue };
    static TabletServer Tab;
    static LiveHub Live;
    static NdiHub Ndi;
    static VideoExport Video;
    static HdHub Hd;
    static string DataDir, Resume;
    static volatile bool PageServed;
    static int Port;

    [STAThread]
    static void Main(string[] args)
    {
        string dataDir = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "RBTools");
        string essai = NoUi ? Environment.GetEnvironmentVariable("RBTOOLS_DONNEES") : null;   // tests automatisés : dossier à part, à côté d'un RBTools ouvert
        if (!string.IsNullOrEmpty(essai)) dataDir = essai;
        DataDir = dataDir;
        Directory.CreateDirectory(dataDir);
        string portFile = Path.Combine(dataDir, "port.txt");
        string dirFile = Path.Combine(dataDir, "lastdir.txt");
        try { if (File.Exists(dirFile)) LastDir = File.ReadAllText(dirFile).Trim(); } catch { }
        Securite.DeJson = s => Json.DeserializeObject(s);
        Securite.EnJson = o => Json.Serialize(o);
        Fichiers.CheminReel = CheminReel;
        Updater.AfterStart(args, Application.ExecutablePath);
        bool updated = Updater.HasFlag(args, "--updated");
        Resume = Updater.TakeResume(Path.Combine(dataDir, "resume.json"));

        bool created;
        Mutex mutex = new Mutex(true, "RBTools_SingleInstance" + (string.IsNullOrEmpty(essai) ? "" : "_essai"), out created);
        if (!created)
        {
            int p;
            if (File.Exists(portFile) && int.TryParse(File.ReadAllText(portFile).Trim(), out p)) LaunchUi(p, dataDir);
            return;
        }

        using (Stream s = Assembly.GetExecutingAssembly().GetManifestResourceStream("app.html"))
        using (StreamReader r = new StreamReader(s, Encoding.UTF8)) Html = Securite.PreparerPage(r.ReadToEnd());
        Token = Securite.Hex(Securite.Alea(16));
        Acces.Demarrer(dataDir, updated);
        Fichiers.Demarrer(dataDir);
        // Coffre des mots de passe : chiffré par Windows (DPAPI) pour ce compte sur ce PC
        byte[] sel = Encoding.UTF8.GetBytes("RBTools coffre v1");
        Coffre.Chiffrer = b => System.Security.Cryptography.ProtectedData.Protect(b, sel, System.Security.Cryptography.DataProtectionScope.CurrentUser);
        Coffre.Dechiffrer = b => System.Security.Cryptography.ProtectedData.Unprotect(b, sel, System.Security.Cryptography.DataProtectionScope.CurrentUser);
        Coffre.Demarrer(dataDir);
        Tab = new TabletServer { ToJson = o => Json.Serialize(o), Videohub = Videohub, AtemLock = AtemLock, Page = Res("tablet.html"), Icon = Res("logo.svg"), KeyFile = Path.Combine(dataDir, "tablet-key.txt") };
        if (NoUi) Tab.Ecoute = IPAddress.Loopback;
        Live = new LiveHub { ToJson = o => Json.Serialize(o) };
        Ndi = new NdiHub { ToJson = o => Json.Serialize(o) };
        Hd = new HdHub { ToJson = o => Json.Serialize(o) };
        Video = new VideoExport { ToJson = o => Json.Serialize(o), AskPath = AskSavePath, AppDir = Path.GetDirectoryName(Application.ExecutablePath) };

        HttpListener listener = null;
        int port = 0;
        for (int p = 47911; p < 47941; p++)
        {
            try { listener = new HttpListener(); listener.Prefixes.Add("http://127.0.0.1:" + p + "/"); listener.Start(); port = p; break; }
            catch { listener = null; }
        }
        if (listener == null) { MessageBox.Show("Impossible de démarrer le serveur local (ports 47911-47940 occupés).", "RBTools"); return; }
        File.WriteAllText(portFile, port.ToString());
        Port = port;

        Thread t = new Thread(() => Serve(listener));
        t.IsBackground = true;
        t.Start();

        // Après une mise à jour, la fenêtre déjà ouverte se recharge seule sur ce port ; sinon on en ouvre une
        Process ui = null;
        if (updated) { for (int i = 0; i < 40 && !PageServed; i++) Thread.Sleep(250); }
        if (!PageServed) ui = LaunchUi(port, dataDir);
        LastPing = DateTime.Now;
        while (true)
        {
            Thread.Sleep(2000);
            bool alive = false;
            try { alive = ui != null && !ui.HasExited; } catch { }
            if (!alive && (DateTime.Now - LastPing).TotalSeconds > 25) break;
        }
        try { listener.Stop(); } catch { }
        Live.StopAll();
        Ndi.Stop();
        Video.Cancel();
        Hd.StopAll();
        GC.KeepAlive(mutex);
    }

    static byte[] Res(string name)
    {
        using (Stream s = Assembly.GetExecutingAssembly().GetManifestResourceStream(name))
            return s == null ? new byte[0] : ReadAll(s);
    }

    // ---------- Navigateur en mode application ----------
    static Process LaunchUi(int port, string dataDir)
    {
        if (NoUi) return null;   // tests automatisés
        string url = Acces.Adresse(dataDir, port);   // adresse signée, à usage unique
        string exe = FindBrowser();
        try
        {
            if (exe != null)
            {
                ProcessStartInfo psi = new ProcessStartInfo(exe,
                    "--app=" + url + " --user-data-dir=\"" + Path.Combine(dataDir, "ui") + "\" --no-first-run --no-default-browser-check --disable-features=Translate --window-size=1440,920" +
                    " --disable-background-timer-throttling --disable-renderer-backgrounding --disable-backgrounding-occluded-windows" +
                    // Sortie RBPattern : en plein écran, le navigateur confie l'image à un plan matériel de la carte graphique, ce qui peut faire
                    // resynchroniser la liaison vidéo (coupures noires sur le mur LED). Sans composition directe, l'image passe par le bureau Windows.
                    " --disable-direct-composition");
                psi.UseShellExecute = false;
                return Process.Start(psi);
            }
        }
        catch { }
        try { Process.Start(url); } catch { }
        return null;
    }

    static bool NoUi { get { return Environment.GetEnvironmentVariable("RBTOOLS_NOUI") == "1"; } }

    static string FindBrowser()
    {
        string[] names = { "msedge.exe", "chrome.exe" };
        foreach (string n in names)
        {
            foreach (RegistryKey hive in new[] { Registry.LocalMachine, Registry.CurrentUser })
            {
                try
                {
                    using (RegistryKey k = hive.OpenSubKey(@"SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\" + n))
                    {
                        if (k == null) continue;
                        string v = k.GetValue("") as string;
                        if (v != null) { v = v.Trim('"'); if (File.Exists(v)) return v; }
                    }
                }
                catch { }
            }
        }
        string[] candidates = {
            Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86) + @"\Microsoft\Edge\Application\msedge.exe",
            Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles) + @"\Microsoft\Edge\Application\msedge.exe",
            Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles) + @"\Google\Chrome\Application\chrome.exe",
            Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86) + @"\Google\Chrome\Application\chrome.exe",
            Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData) + @"\Google\Chrome\Application\chrome.exe"
        };
        foreach (string c in candidates) if (File.Exists(c)) return c;
        return null;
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
            HttpListenerRequest req = c.Request;
            string path = req.Url.AbsolutePath;
            // Serveur réservé à l'interface locale : refus des noms d'hôte étrangers (DNS rebinding)
            // et des appels venus d'une autre page (Origin différente)
            if (!LocalRequest(req)) { Send(c, 403, "text/plain", Encoding.UTF8.GetBytes("Forbidden")); return; }
            if (path == "/preuve") { Send(c, 200, "text/plain", Encoding.ASCII.GetBytes(Acces.Repondre(req.QueryString["q"]))); return; }
            if (path == "/" || path == "/index.html")
            {
                // La page contient le jeton et la mémoire de l'interface : seulement pour la fenêtre ouverte par RBTools
                string code = req.QueryString["acces"];
                if (code != null && !Acces.Autorise(req.Headers["Cookie"]))
                {
                    string cookie = Acces.Echanger(code);
                    if (cookie == null) { Send(c, 403, "text/html; charset=utf-8", Encoding.UTF8.GetBytes(Acces.Refus)); return; }
                    c.Response.Headers["Set-Cookie"] = cookie;
                }
                else if (!Acces.Autorise(req.Headers["Cookie"])) { Send(c, 403, "text/html; charset=utf-8", Encoding.UTF8.GetBytes(Acces.Refus)); return; }
                if (code != null) { c.Response.RedirectLocation = "/"; Send(c, 302, "text/plain", new byte[0]); return; }   // le code ne reste pas dans l'adresse
                string resume = Interlocked.Exchange(ref Resume, null);
                string nonce = Securite.Hex(Securite.Alea(16));
                string page = Securite.PoserNonce(Html, nonce).Replace("/*NATIVE_TOKEN*/", NativeJs("win") + (resume != null ? "window.RB_RESUME=" + Securite.JsParse(resume) + ";" : "") + MemoireJs());
                c.Response.Headers["Content-Security-Policy"] = Securite.Csp(nonce);
                Send(c, 200, "text/html; charset=utf-8", Encoding.UTF8.GetBytes(page));
                PageServed = true; LastPing = DateTime.Now;
                return;
            }
            if (!path.StartsWith("/api/")) { Send(c, 404, "text/plain", Encoding.UTF8.GetBytes("Not found")); return; }
            if (req.HttpMethod != "POST" || !Securite.Egal(req.Headers["X-Token"], Token)) { Send(c, 403, "text/plain", Encoding.UTF8.GetBytes("Forbidden")); return; }
            LastPing = DateTime.Now;
            int refus;
            byte[] body = Securite.LireCorps(req, Securite.CorpsMax(path), out refus);
            if (body == null) { Send(c, refus, "application/json; charset=utf-8", Encoding.UTF8.GetBytes(Json.Serialize(new { error = refus == 413 ? "Contenu trop volumineux pour RBTools" : "Taille du contenu non annoncée" }))); return; }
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
                    Updater.ApplyWindows(req.QueryString["tag"] ?? "", Application.ExecutablePath, Path.Combine(DataDir, "resume.json"), Encoding.UTF8.GetString(body));
                    result = new { ok = true };
                    break;
                case "/api/feedback":
                    {
                        Dictionary<string, object> j = Json.Deserialize<Dictionary<string, object>>(Encoding.UTF8.GetString(body));
                        Func<string, string> g = k => { object v; return j != null && j.TryGetValue(k, out v) && v != null ? v.ToString() : ""; };
                        Feedback.Send(g("name"), g("email"), g("tool"), g("message"), AppInfo.Version, "win", g("lang"), g("fiche"));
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
                case "/api/outfull": result = new { ok = OutputFullscreen() }; break;
                case "/api/open": result = OpenFile(); break;
                case "/api/save": result = SaveFile(req.QueryString["name"] ?? "fichier", req.QueryString["ext"] ?? "", body); break;
                case "/api/memoire": Memoire.Enregistrer(DataDir, body); result = new { ok = true }; break;
                case "/api/projets": result = Memoire.Chercher(ProjectDirs()); break;
                case "/api/read": { string lu; result = Fichiers.Relire(req.QueryString["path"] ?? "", ConfirmerLecture, out lu); RememberDir(lu); } break;
                case "/api/scan": result = NetScan.Run(req.QueryString["subnets"] ?? ""); break;
                case "/api/reach": result = Reach.Ping(req.QueryString["host"] ?? ""); break;
                case "/api/videohub":
                    int vport; if (!int.TryParse(req.QueryString["port"], out vport)) vport = 9990;
                    result = Videohub(req.QueryString["host"] ?? "", vport, body.Length > 0 ? Encoding.UTF8.GetString(body) : null);
                    break;
                case "/api/atem":
                    List<byte[]> cmds = new List<byte[]>();
                    if (body.Length > 0)
                    {
                        Dictionary<string, object> j = Json.Deserialize<Dictionary<string, object>>(Encoding.UTF8.GetString(body));
                        foreach (object o in (System.Collections.ArrayList)j["cmds"])
                        {
                            Dictionary<string, object> cm = (Dictionary<string, object>)o;
                            cmds.Add(AtemSession.BuildCommand((string)cm["n"], Convert.FromBase64String((string)cm["d"])));
                        }
                    }
                    lock (AtemLock)
                    {
                        using (AtemSession a = new AtemSession(req.QueryString["host"] ?? "", 9910, req.QueryString["want"] ?? ""))
                            result = a.Run(body.Length > 0 ? cmds : null);
                    }
                    break;
                default: Send(c, 404, "text/plain", Encoding.UTF8.GetBytes("Not found")); return;
            }
            if (result == null) { Send(c, 204, "text/plain", new byte[0]); return; }
            SendJson(c, result);
        }
        catch (Exception e)
        {
            try { SendJson(c, new { error = e.Message }); } catch { }
        }
    }

    static string NativeJs(string platform)
    {
        return "window.NATIVE=" + Securite.JsParse(Json.Serialize(new { token = Token, version = AppInfo.Version, stage = AppInfo.Stage, platform = platform, updates = Updater.Repo != "" })) + ";";
    }

    // Ressource de l'application (jamais un contenu reçu)
    static byte[] ReadAll(Stream s)
    {
        using (MemoryStream ms = new MemoryStream()) { s.CopyTo(ms); return ms.ToArray(); }
    }
    static void SendJson(HttpListenerContext c, object o)
    {
        Send(c, 200, "application/json; charset=utf-8", Encoding.UTF8.GetBytes(Json.Serialize(o)));
    }
    static bool LocalRequest(HttpListenerRequest req)
    {
        string host = req.Url.Host;
        if (host != "127.0.0.1" && host != "localhost") return false;
        string origin = req.Headers["Origin"];
        return string.IsNullOrEmpty(origin) || origin == "http://127.0.0.1:" + Port || origin == "http://localhost:" + Port;
    }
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

    // ---------- Boîtes de dialogue natives ----------
    static T OnSta<T>(Func<Form, T> f)
    {
        lock (DialogLock)
        {
            T res = default(T);
            Exception ex = null;
            Thread th = new Thread(() =>
            {
                Form owner = new Form();
                owner.TopMost = true; owner.ShowInTaskbar = false; owner.FormBorderStyle = FormBorderStyle.None;
                owner.StartPosition = FormStartPosition.CenterScreen; owner.Size = new System.Drawing.Size(1, 1); owner.Opacity = 0;
                owner.Show(); ForceForeground(owner.Handle); owner.Activate();
                try { res = f(owner); } catch (Exception e) { ex = e; }
                owner.Close(); owner.Dispose();
            });
            th.SetApartmentState(ApartmentState.STA);
            th.Start(); th.Join();
            if (ex != null) throw ex;
            return res;
        }
    }

    // Windows refuse qu'un programme en arrière-plan (RBTools.exe : c'est le navigateur qui a le focus) passe au premier plan :
    // sans ça, la boîte Ouvrir/Enregistrer s'ouvre derrière les autres fenêtres et le clic semble ne rien faire.
    // On s'attache un instant à la file d'entrée de la fenêtre active, ce qui autorise SetForegroundWindow.
    [System.Runtime.InteropServices.DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
    [System.Runtime.InteropServices.DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, IntPtr pid);
    [System.Runtime.InteropServices.DllImport("kernel32.dll")] static extern uint GetCurrentThreadId();
    [System.Runtime.InteropServices.DllImport("user32.dll")] static extern bool AttachThreadInput(uint from, uint to, bool attach);
    [System.Runtime.InteropServices.DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr h);
    [System.Runtime.InteropServices.DllImport("user32.dll")] static extern bool BringWindowToTop(IntPtr h);

    static void ForceForeground(IntPtr h)
    {
        try
        {
            uint me = GetCurrentThreadId();
            uint fg = GetWindowThreadProcessId(GetForegroundWindow(), IntPtr.Zero);
            bool attached = fg != 0 && fg != me && AttachThreadInput(me, fg, true);
            BringWindowToTop(h);
            SetForegroundWindow(h);
            if (attached) AttachThreadInput(me, fg, false);
        }
        catch { }
    }

    // ---------- Sortie RBPattern en plein écran ----------
    // Une page web ne peut pas se mettre en plein écran sans un geste de l'utilisateur. On envoie donc une touche F24
    // (absente des claviers) à la fenêtre de sortie, et à elle seule : la page y répond en passant en plein écran.
    delegate bool EnumProc(IntPtr h, IntPtr l);
    [System.Runtime.InteropServices.DllImport("user32.dll")] static extern bool EnumWindows(EnumProc cb, IntPtr l);
    [System.Runtime.InteropServices.DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
    [System.Runtime.InteropServices.DllImport("user32.dll", CharSet = System.Runtime.InteropServices.CharSet.Unicode)] static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
    [System.Runtime.InteropServices.DllImport("user32.dll", CharSet = System.Runtime.InteropServices.CharSet.Unicode)] static extern int GetClassName(IntPtr h, StringBuilder s, int n);
    [System.Runtime.InteropServices.DllImport("user32.dll")] static extern bool PostMessage(IntPtr h, uint m, IntPtr w, IntPtr l);

    static bool OutputFullscreen()
    {
        IntPtr found = IntPtr.Zero;
        EnumWindows((h, l) =>
        {
            if (!IsWindowVisible(h)) return true;
            StringBuilder c = new StringBuilder(64), t = new StringBuilder(256);
            GetClassName(h, c, c.Capacity);
            if (!c.ToString().StartsWith("Chrome_WidgetWin")) return true;
            GetWindowText(h, t, t.Capacity);
            if (!t.ToString().StartsWith("RBPattern · ")) return true;
            found = h;
            return false;
        }, IntPtr.Zero);
        if (found == IntPtr.Zero) return false;
        const int VK_F24 = 0x87, SCAN = 0x76;
        ForceForeground(found);
        PostMessage(found, 0x100, (IntPtr)VK_F24, (IntPtr)(1 | (SCAN << 16)));
        PostMessage(found, 0x101, (IntPtr)VK_F24, (IntPtr)unchecked((int)(0xC0000001u | ((uint)SCAN << 16))));
        return true;
    }

    static void RememberDir(string file)
    {
        try
        {
            LastDir = Path.GetDirectoryName(file);
            File.WriteAllText(Path.Combine(DataDir, "lastdir.txt"), LastDir);
        }
        catch { }
    }

    static object OpenFile()
    {
        string file = OnSta<string>(owner =>
        {
            using (OpenFileDialog d = new OpenFileDialog())
            {
                d.Title = "Ouvrir un XML ATEM, un projet RBMagic, RBLED ou RBWire, ou un pattern RBPattern";
                d.Filter = "Fichiers RBTools (*.xml;*.json)|*.xml;*.json|XML ATEM (*.xml)|*.xml|Projet RBMagic, RBLED, RBWire ou RBPattern (*.json)|*.json|Tous les fichiers (*.*)|*.*";
                if (LastDir != null && Directory.Exists(LastDir)) d.InitialDirectory = LastDir;
                return d.ShowDialog(owner) == DialogResult.OK ? d.FileName : null;
            }
        });
        if (file == null) return null;
        RememberDir(file);
        if (new FileInfo(file).Length > 64L * 1024 * 1024) throw new Exception("Fichier trop volumineux (64 Mo au maximum)");
        Fichiers.Retenir(file);
        return new { name = Path.GetFileName(file), path = file, text = File.ReadAllText(file, Encoding.UTF8) };
    }

    static string MemoireJs() { string m = Memoire.Charger(DataDir); return m != null ? "window.RB_MEMOIRE=" + Securite.JsParse(m) + ";" : ""; }
    static string[] ProjectDirs()
    {
        string home = Environment.GetFolderPath(Environment.SpecialFolder.UserProfile);
        return new[] { LastDir, Environment.GetFolderPath(Environment.SpecialFolder.MyDocuments), Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory), Path.Combine(home, "Downloads") };
    }

    // Projets récents : un fichier déjà ouvert ou enregistré est relu sans boîte de dialogue (voir Fichiers) ; pour tout autre chemin,
    // c'est Windows qui pose la question, avec le chemin réel
    static bool ConfirmerLecture(string file)
    {
        if (NoUi) return false;
        return OnSta<bool>(owner => MessageBox.Show(owner, "RBTools n'a pas encore ouvert ce fichier sur cet ordinateur :\n\n" + file + "\n\nL'ouvrir ? Répondez Non si vous ne venez pas de choisir ce projet.",
            "RBTools", MessageBoxButtons.YesNo, MessageBoxIcon.Question, MessageBoxDefaultButton.Button2) == DialogResult.Yes);
    }

    // Chemin réel d'un fichier ouvert (liens et jonctions résolus par Windows, à partir du fichier lui-même)
    [System.Runtime.InteropServices.DllImport("kernel32.dll", CharSet = System.Runtime.InteropServices.CharSet.Unicode, SetLastError = true)]
    static extern int GetFinalPathNameByHandle(Microsoft.Win32.SafeHandles.SafeFileHandle h, StringBuilder s, int n, int flags);
    static string CheminReel(FileStream f, string demande)
    {
        StringBuilder s = new StringBuilder(1024);
        int n = GetFinalPathNameByHandle(f.SafeFileHandle, s, s.Capacity, 0);
        if (n > s.Capacity) { s = new StringBuilder(n + 1); n = GetFinalPathNameByHandle(f.SafeFileHandle, s, s.Capacity, 0); }
        if (n <= 0 || n > s.Capacity) throw new Exception("Chemin du fichier illisible");
        string p = s.ToString();
        if (p.StartsWith(@"\\?\UNC\")) return @"\\" + p.Substring(8);
        return p.StartsWith(@"\\?\") ? p.Substring(4) : p;
    }

    static readonly Dictionary<string, string> Filters = new Dictionary<string, string> {
        { "xml", "Profil ATEM (*.xml)|*.xml" }, { "json", "Projet / presets (*.json)|*.json" }, { "csv", "Liste CSV (*.csv)|*.csv" },
        { "svg", "Image SVG (*.svg)|*.svg" }, { "png", "Image PNG (*.png)|*.png" }, { "txt", "Texte (*.txt)|*.txt" },
        { "html", "Page HTML (*.html)|*.html" }
    };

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
        string file = OnSta<string>(owner =>
        {
            using (SaveFileDialog d = new SaveFileDialog())
            {
                d.Title = "Enregistrer";
                string f;
                d.Filter = (Filters.TryGetValue(ext, out f) ? f + "|" : "") + "Tous les fichiers (*.*)|*.*";
                d.FileName = name;
                if (ext != "") d.DefaultExt = ext;
                d.AddExtension = true;
                d.OverwritePrompt = true;
                if (LastDir != null && Directory.Exists(LastDir)) d.InitialDirectory = LastDir;
                return d.ShowDialog(owner) == DialogResult.OK ? d.FileName : null;
            }
        });
        if (file != null) RememberDir(file);
        return file;
    }

    // ---------- Videohub (protocole Ethernet Blackmagic, TCP 9990) ----------
    static object Videohub(string host, int port, string commands)
    {
        if (host.Trim() == "") throw new Exception("Adresse IP manquante");
        using (TcpClient cl = new TcpClient())
        {
            IAsyncResult ar = cl.BeginConnect(host.Trim(), port, null, null);
            if (!ar.AsyncWaitHandle.WaitOne(3000)) throw new Exception("Pas de réponse de " + host + ":" + port + " (délai dépassé)");
            cl.EndConnect(ar);
            NetworkStream ns = cl.GetStream();
            Decoder dec = Encoding.UTF8.GetDecoder();
            string prelude = ReadUntilIdle(ns, dec, 6000, 700, "END PRELUDE:");
            string response = "";
            if (commands != null)
            {
                byte[] b = Encoding.UTF8.GetBytes(commands.Replace("\r\n", "\n"));
                ns.Write(b, 0, b.Length);
                ns.Flush();
                response = ReadUntilIdle(ns, dec, 8000, 1200, null);
            }
            return new { prelude = prelude, response = response };
        }
    }

    static string ReadUntilIdle(NetworkStream ns, Decoder dec, int maxMs, int idleMs, string endMarker)
    {
        StringBuilder sb = new StringBuilder();
        byte[] buf = new byte[65536];
        char[] cbuf = new char[65536 * 2];
        DateTime start = DateTime.Now, last = DateTime.Now;
        while ((DateTime.Now - start).TotalMilliseconds < maxMs)
        {
            if (ns.DataAvailable)
            {
                int n = ns.Read(buf, 0, buf.Length);
                if (n <= 0) break;
                int cn = dec.GetChars(buf, 0, n, cbuf, 0);
                sb.Append(cbuf, 0, cn);
                if (sb.Length > 4000000) throw new Exception("Réponse trop longue de l'équipement");
                last = DateTime.Now;
                if (endMarker != null && sb.ToString().Contains(endMarker))
                {
                    Thread.Sleep(150);
                    while (ns.DataAvailable) { n = ns.Read(buf, 0, buf.Length); cn = dec.GetChars(buf, 0, n, cbuf, 0); sb.Append(cbuf, 0, cn); }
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
