// Mise à jour en un clic depuis les « Releases » GitHub du dépôt (C# 5, Windows et Mac).
// L'interface interroge /api/update/check (liste des versions publiées), puis /api/update/apply
// télécharge le fichier de la plateforme, vérifie son empreinte SHA-256 quand GitHub la fournit,
// remplace l'application et la relance. Le projet en cours est transmis à la nouvelle instance.
using System;
using System.Diagnostics;
using System.IO;
using System.Net;
using System.Security.Cryptography;
using System.Text;
using System.Threading;

static class Updater
{
    public static string Repo { get { return (AppInfo.Repo ?? "").Trim(); } }

    static HttpWebRequest Req(string url)
    {
        ServicePointManager.SecurityProtocol |= SecurityProtocolType.Tls12;
        HttpWebRequest r = (HttpWebRequest)WebRequest.Create(url);
        r.UserAgent = "RBTools-updater";
        r.Accept = "application/vnd.github+json";
        r.Timeout = 15000; r.ReadWriteTimeout = 60000;
        r.AllowAutoRedirect = true;
        return r;
    }

    // Texte JSON brut de l'API GitHub (analysé par l'interface)
    public static string Check()
    {
        if (Repo == "") throw new Exception("Mises à jour non configurées (dépôt GitHub absent de version.json)");
        using (WebResponse w = Req("https://api.github.com/repos/" + Repo + "/releases?per_page=15").GetResponse())
        using (StreamReader sr = new StreamReader(w.GetResponseStream(), Encoding.UTF8)) return sr.ReadToEnd();
    }

    static byte[] Download(string url, string sha256) { return Fetch(url, sha256, null); }

    // Fichier joint à une release du dépôt (et seulement de lui), avec la progression (octets reçus, taille totale ou -1)
    public static byte[] Fetch(string url, string sha256, Action<long, long> progress)
    {
        string allowed = "https://github.com/" + Repo + "/releases/download/";
        if (Repo == "" || !url.StartsWith(allowed, StringComparison.Ordinal)) throw new Exception("Adresse de téléchargement refusée");
        byte[] data;
        using (WebResponse w = Req(url).GetResponse())
        using (Stream s = w.GetResponseStream())
        using (MemoryStream ms = new MemoryStream())
        {
            long total = w.ContentLength; byte[] buf = new byte[81920]; int n;
            while ((n = s.Read(buf, 0, buf.Length)) > 0) { ms.Write(buf, 0, n); if (progress != null) progress(ms.Length, total); }
            data = ms.ToArray();
        }
        if (data.Length < 100000) throw new Exception("Fichier téléchargé incomplet");
        if (!string.IsNullOrEmpty(sha256))
        {
            string h;
            using (SHA256 sh = SHA256.Create()) h = BitConverter.ToString(sh.ComputeHash(data)).Replace("-", "").ToLowerInvariant();
            if (h != sha256.Replace("sha256:", "").Trim().ToLowerInvariant()) throw new Exception("Empreinte SHA-256 incorrecte : téléchargement corrompu, mise à jour annulée");
        }
        return data;
    }

    // Windows : RBTools.exe en cours d'exécution est renommé (autorisé par Windows), le nouveau prend sa place
    public static void ApplyWindows(string url, string sha256, string exe, string resumeFile, string resume)
    {
        byte[] data = Download(url, sha256);
        if (data[0] != 'M' || data[1] != 'Z') throw new Exception("Le fichier téléchargé n'est pas un programme Windows");
        string dir = Path.GetDirectoryName(exe), neu = exe + ".new", old = Path.Combine(dir, Path.GetFileNameWithoutExtension(exe) + ".old.exe");
        try { File.WriteAllBytes(neu, data); }
        catch (Exception e) { throw new Exception("Impossible d'écrire dans " + dir + " (" + e.Message + "). Déplacez RBTools.exe dans un dossier personnel (ex. Documents) puis réessayez."); }
        if (File.Exists(old)) File.Delete(old);
        File.Move(exe, old);
        try { File.Move(neu, exe); }
        catch { File.Move(old, exe); throw; }
        SaveResume(resumeFile, resume);
        Restart(exe, "--updated --wait " + Process.GetCurrentProcess().Id);
    }

    // Mac : le paquet RBTools.app est remplacé en entier (archive .tar.gz de la release)
    public static void ApplyMac(string url, string sha256, string exe, string resumeFile, string resume)
    {
        byte[] data = Download(url, sha256);
        // exe = …/RBTools.app/Contents/MacOS/RBTools
        string app = Path.GetDirectoryName(Path.GetDirectoryName(Path.GetDirectoryName(exe)));
        if (app == null || !app.EndsWith(".app")) throw new Exception("RBTools.app introuvable (lancez RBTools depuis le paquet .app)");
        string parent = Path.GetDirectoryName(app), work = Path.Combine(parent, ".RBTools-maj");
        try
        {
            if (Directory.Exists(work)) Directory.Delete(work, true);
            Directory.CreateDirectory(work);
            File.WriteAllBytes(Path.Combine(work, "maj.tar.gz"), data);
        }
        catch (Exception e) { throw new Exception("Impossible d'écrire dans " + parent + " (" + e.Message + ")"); }
        Run("/usr/bin/tar", "-xzf", Path.Combine(work, "maj.tar.gz"), "-C", work);
        string fresh = Path.Combine(work, "RBTools.app");
        if (!File.Exists(Path.Combine(fresh, "Contents", "MacOS", "RBTools"))) throw new Exception("Archive de mise à jour invalide");
        string old = app + ".old";
        if (Directory.Exists(old)) Directory.Delete(old, true);
        Directory.Move(app, old);
        try { Directory.Move(fresh, app); }
        catch { Directory.Move(old, app); throw; }
        try { Run("/bin/chmod", "755", Path.Combine(app, "Contents", "MacOS", "RBTools")); Run("/usr/bin/xattr", "-cr", app); } catch { }
        try { Directory.Delete(work, true); Directory.Delete(old, true); } catch { }
        SaveResume(resumeFile, resume);
        Restart("/usr/bin/open", "-n \"" + app + "\" --args --updated --wait " + Process.GetCurrentProcess().Id);
    }

    static void SaveResume(string file, string resume)
    {
        try { if (!string.IsNullOrEmpty(resume)) File.WriteAllText(file, resume, new UTF8Encoding(false)); } catch { }
    }

    public static void Run(string exe, params string[] args)
    {
        StringBuilder a = new StringBuilder();
        foreach (string x in args) a.Append('"').Append(x.Replace("\"", "\\\"")).Append("\" ");
        ProcessStartInfo psi = new ProcessStartInfo(exe, a.ToString()) { UseShellExecute = false, CreateNoWindow = true };
        using (Process p = Process.Start(psi)) { p.WaitForExit(60000); if (p.ExitCode != 0) throw new Exception(Path.GetFileName(exe) + " a échoué"); }
    }

    static void Restart(string exe, string args)
    {
        new Thread(() =>
        {
            Thread.Sleep(400);   // laisse partir la réponse HTTP
            try { Process.Start(new ProcessStartInfo(exe, args) { UseShellExecute = false }); } catch { }
            Environment.Exit(0);
        }) { IsBackground = false }.Start();
    }

    // Au démarrage de la nouvelle version : attend la fin de l'ancienne instance et fait le ménage
    public static void AfterStart(string[] args, string exe)
    {
        for (int i = 0; i < args.Length - 1; i++)
            if (args[i] == "--wait")
            {
                int pid;
                if (int.TryParse(args[i + 1], out pid))
                    try { Process.GetProcessById(pid).WaitForExit(15000); } catch { }
            }
        try
        {
            if (exe != null && exe.EndsWith(".exe", StringComparison.OrdinalIgnoreCase))
            {
                string old = Path.Combine(Path.GetDirectoryName(exe), Path.GetFileNameWithoutExtension(exe) + ".old.exe");
                for (int k = 0; k < 10 && File.Exists(old); k++) { try { File.Delete(old); } catch { Thread.Sleep(300); } }
            }
        }
        catch { }
    }

    public static bool HasFlag(string[] args, string f) { return Array.IndexOf(args, f) >= 0; }

    // Projet en cours transmis par l'ancienne instance (lu une seule fois)
    public static string TakeResume(string file)
    {
        try { if (!File.Exists(file)) return null; string s = File.ReadAllText(file, Encoding.UTF8); File.Delete(file); return s; }
        catch { return null; }
    }
}
