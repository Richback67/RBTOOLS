// Mise à jour en un clic depuis les « Releases » GitHub du dépôt (C# 5, Windows et Mac).
// L'interface interroge /api/update/check (liste des versions publiées), puis demande une version par son numéro : le lanceur retrouve
// lui-même cette version sur GitHub, choisit le fichier de la plateforme et exige son empreinte SHA-256 avant la moindre écriture.
// Si une clé publique est inscrite à la compilation (AppInfo.CleMaj), la liste des empreintes doit aussi être signée par RBTools.
// Le projet en cours est transmis à la nouvelle instance.
using System;
using System.Collections;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.IO.Compression;
using System.Net;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;

static class Updater
{
    public static string Repo { get { return (AppInfo.Repo ?? "").Trim(); } }

    const long Mo = 1024 * 1024;

    // Adresses suivies : l'API de GitHub, ou github.com et son stockage de fichiers. Chaque redirection est contrôlée avant d'être suivie.
    public static bool AdresseAdmise(Uri u, bool api)
    {
        if (u.Scheme != "https" || !u.IsDefaultPort || u.UserInfo != "") return false;
        string h = u.Host.ToLowerInvariant();
        return api ? h == "api.github.com" : h == "github.com" || h.EndsWith(".githubusercontent.com", StringComparison.Ordinal);
    }

    static byte[] Lire(string url, bool api, long max, int secondes, Action<long, long> suivi)
    {
        ServicePointManager.SecurityProtocol |= SecurityProtocolType.Tls12;
        Uri u = new Uri(url);
        for (int saut = 0; saut < 6; saut++)
        {
            if (!AdresseAdmise(u, api)) throw new Exception("Adresse de téléchargement refusée : " + u.Host);
            HttpWebRequest r = (HttpWebRequest)WebRequest.Create(u);
            r.UserAgent = "RBTools-updater";
            r.Accept = api ? "application/vnd.github+json" : "*/*";
            r.Timeout = 15000; r.ReadWriteTimeout = 60000;
            r.AllowAutoRedirect = false;
            using (HttpWebResponse w = (HttpWebResponse)r.GetResponse())
            {
                int code = (int)w.StatusCode;
                if (code >= 300 && code < 400)
                {
                    Uri n;
                    if (string.IsNullOrEmpty(w.Headers["Location"]) || !Uri.TryCreate(u, w.Headers["Location"], out n)) throw new Exception("Redirection illisible");
                    u = n; continue;
                }
                using (Stream s = w.GetResponseStream()) return Securite.LireFlux(s, w.ContentLength, max, secondes, suivi);
            }
        }
        throw new Exception("Trop de redirections");
    }

    // Texte JSON brut de l'API GitHub (analysé par l'interface, pour l'affichage seulement)
    public static string Check()
    {
        if (Repo == "") throw new Exception("Mises à jour non configurées (dépôt GitHub absent de version.json)");
        return Encoding.UTF8.GetString(Lire("https://api.github.com/repos/" + Repo + "/releases?per_page=15", true, 8 * Mo, 45, null));
    }

    public class Piece { public string Nom, Empreinte; public long Taille; }

    // Fichier d'une release, d'après la réponse de l'API : nom exact, taille connue et empreinte SHA-256 complète, sinon refus
    public static Piece Choisir(string json, string tag, string nom, long max)
    {
        IDictionary<string, object> rel = Securite.Analyser(json) as IDictionary<string, object>;
        object v;
        if (rel == null || !rel.TryGetValue("tag_name", out v) || !tag.Equals(v)) throw new Exception("Version introuvable sur GitHub");
        if (rel.TryGetValue("draft", out v) && true.Equals(v)) throw new Exception("Cette version n'est pas publiée");
        IEnumerable l = rel.TryGetValue("assets", out v) ? v as IEnumerable : null;
        if (l != null && !(v is string)) foreach (object o in l)
        {
            IDictionary<string, object> a = o as IDictionary<string, object>;
            if (a == null || !a.TryGetValue("name", out v) || !nom.Equals(v)) continue;
            object d, t;
            Match m = Regex.Match((a.TryGetValue("digest", out d) ? d as string : null) ?? "", @"\Asha256:([0-9a-fA-F]{64})\z");
            if (!m.Success) throw new Exception("Empreinte SHA-256 absente ou illisible pour " + nom + " : téléchargement refusé");
            long taille = 0;
            if (a.TryGetValue("size", out t) && (t is int || t is long || t is decimal || t is double)) taille = Convert.ToInt64(t);
            if (taille <= 0 || taille > max) throw new Exception("Taille inattendue pour " + nom + " : téléchargement refusé");
            return new Piece { Nom = nom, Taille = taille, Empreinte = m.Groups[1].Value.ToLowerInvariant() };
        }
        throw new Exception(nom + " est absent de cette version");
    }

    public static void Controler(byte[] data, Piece p)
    {
        if (data.Length != p.Taille) throw new Exception("Fichier téléchargé incomplet");
        string h;
        using (SHA256 sh = SHA256.Create()) h = Securite.Hex(sh.ComputeHash(data));
        if (!Securite.Egal(h, p.Empreinte)) throw new Exception("Empreinte SHA-256 incorrecte : téléchargement corrompu ou modifié, rien n'a été installé");
    }

    // Liste des empreintes (SHA256.txt) signée avec la clé privée de RBTools ; cle : « module|exposant » en base64
    public static bool SignatureValide(byte[] liste, byte[] signature, string cle)
    {
        string[] k = cle.Split('|');
        using (RSA rsa = RSA.Create())
        {
            rsa.ImportParameters(new RSAParameters { Modulus = Convert.FromBase64String(k[0]), Exponent = Convert.FromBase64String(k[1]) });
            return rsa.VerifyData(liste, signature, HashAlgorithmName.SHA256, RSASignaturePadding.Pkcs1);
        }
    }
    // La liste signée doit être celle de cette version et donner la même empreinte que l'API
    public static bool ListeConfirme(string liste, string tag, Piece p)
    {
        bool version = false, fichier = false;
        foreach (string x in liste.Replace("\r", "").Split('\n'))
        {
            if (x.Trim() == "# RBTools " + tag.TrimStart('v', 'V')) version = true;
            Match m = Regex.Match(x, @"\A([0-9a-f]{64})  (.+)\z");
            if (m.Success && m.Groups[2].Value == p.Nom) fichier = m.Groups[1].Value == p.Empreinte;
        }
        return version && fichier;
    }

    static string Lien(string tag, string nom) { return "https://github.com/" + Repo + "/releases/download/" + Uri.EscapeDataString(tag) + "/" + Uri.EscapeDataString(nom); }

    // Fichier joint à une version du dépôt (et seulement de lui), contrôlé ; suivi : octets reçus, taille totale ou -1
    public static byte[] Fichier(string tag, string nom, long max, Action<long, long> suivi)
    {
        if (Repo == "") throw new Exception("Mises à jour non configurées (dépôt GitHub absent de version.json)");
        if (!Regex.IsMatch(tag ?? "", @"\A[A-Za-z0-9][A-Za-z0-9._\-]{0,60}\z")) throw new Exception("Numéro de version invalide");
        Piece p = Choisir(Encoding.UTF8.GetString(Lire("https://api.github.com/repos/" + Repo + "/releases/tags/" + tag, true, 8 * Mo, 45, null)), tag, nom, max);
        if (AppInfo.CleMaj != "")
        {
            byte[] liste, sig;
            try
            {
                liste = Lire(Lien(tag, "SHA256.txt"), false, 65536, 45, null);
                sig = Convert.FromBase64String(Encoding.ASCII.GetString(Lire(Lien(tag, "SHA256.txt.sig"), false, 8192, 45, null)).Trim());
            }
            catch (Exception) { throw new Exception("Signature de la version " + tag + " introuvable : téléchargement refusé"); }
            if (!SignatureValide(liste, sig, AppInfo.CleMaj) || !ListeConfirme(Encoding.UTF8.GetString(liste), tag, p)) throw new Exception("La version " + tag + " n'est pas signée par RBTools : téléchargement refusé");
        }
        byte[] data = Lire(Lien(tag, nom), false, p.Taille, 1800, suivi);
        Controler(data, p);
        return data;
    }

    // Numéro de version comparable ; -1 si le tag n'en est pas un
    static long Numero(string tag)
    {
        Match m = Regex.Match(tag ?? "", @"\A[vV]?(\d{1,4})\.(\d{1,4})\.(\d{1,4})");
        return m.Success ? long.Parse(m.Groups[1].Value) * 100000000 + long.Parse(m.Groups[2].Value) * 10000 + long.Parse(m.Groups[3].Value) : -1;
    }
    public static bool PlusRecente(string tag) { return Numero(tag) > Numero(AppInfo.Version); }
    static void ExigerPlusRecente(string tag) { if (!PlusRecente(tag)) throw new Exception("Cette version n'est pas plus récente que celle installée"); }

    // Windows : RBTools.exe en cours d'exécution est renommé (autorisé par Windows), le nouveau prend sa place
    public static void ApplyWindows(string tag, string exe, string resumeFile, string resume)
    {
        ExigerPlusRecente(tag);
        byte[] data = Fichier(tag, "RBTools.exe", 100 * Mo, null);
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
    public static void ApplyMac(string tag, string exe, string resumeFile, string resume)
    {
        ExigerPlusRecente(tag);
        byte[] data = Fichier(tag, "RBTools-mac.tar.gz", 300 * Mo, null);
        VerifierTar(data);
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
        try { Run("/bin/chmod", "755", Path.Combine(app, "Contents", "MacOS", "RBTools")); } catch { }
        try { Directory.Delete(work, true); Directory.Delete(old, true); } catch { }
        SaveResume(resumeFile, resume);
        Restart("/usr/bin/open", "-n \"" + app + "\" --args --updated --wait " + Process.GetCurrentProcess().Id);
    }

    // Contenu de l'archive Mac avant extraction : seulement des fichiers et des dossiers de RBTools.app (et la notice), taille totale bornée
    public static void VerifierTar(byte[] gz)
    {
        const long max = 800 * Mo;
        long total = 0; int entrees = 0; byte[] t = new byte[512];
        using (MemoryStream ms = new MemoryStream(gz))
        using (GZipStream s = new GZipStream(ms, CompressionMode.Decompress))
            while (Bloc(s, t))
            {
                if (Array.TrueForAll(t, b => b == 0)) break;
                if (++entrees > 2000) throw new Exception("Archive de mise à jour invalide (trop de fichiers)");
                string nom = Champ(t, 0, 100), prefixe = Encoding.ASCII.GetString(t, 257, 5) == "ustar" ? Champ(t, 345, 155) : "";
                if (prefixe != "") nom = prefixe + "/" + nom;
                if (nom.StartsWith("./", StringComparison.Ordinal)) nom = nom.Substring(2);
                char type = (char)t[156];
                long taille;
                try { taille = Convert.ToInt64("0" + Champ(t, 124, 12).Trim(), 8); } catch (Exception) { throw new Exception("Archive de mise à jour invalide"); }
                bool attributs = type == 'x' || type == 'g';   // dates et droits étendus
                if (attributs ? taille > 65536 : type != '0' && type != '\0' && type != '5') throw new Exception("Archive de mise à jour invalide (lien ou fichier spécial)");
                if (!attributs && nom != "" && nom != "LISEZMOI.txt" && nom != "RBTools.app" && !nom.StartsWith("RBTools.app/", StringComparison.Ordinal) || Array.IndexOf(nom.Split('/', '\\'), "..") >= 0)
                    throw new Exception("Archive de mise à jour invalide (chemin inattendu)");
                total += taille;
                if (total > max) throw new Exception("Archive de mise à jour trop volumineuse");
                StringBuilder pax = attributs ? new StringBuilder() : null;
                for (long reste = taille; reste > 0; reste -= 512)
                {
                    if (!Bloc(s, t)) throw new Exception("Archive de mise à jour incomplète");
                    if (pax != null) pax.Append(Encoding.UTF8.GetString(t, 0, (int)Math.Min(512, reste)));
                }
                // Un attribut étendu peut remplacer le nom ou la cible annoncés : aucun n'est attendu ici
                if (pax != null && Regex.IsMatch(pax.ToString(), @"(^|\n)\d+ (path|linkpath|size)=")) throw new Exception("Archive de mise à jour invalide (nom étendu)");
            }
        if (entrees == 0) throw new Exception("Archive de mise à jour vide");
    }
    static bool Bloc(Stream s, byte[] t)
    {
        int off = 0, n;
        while (off < 512 && (n = s.Read(t, off, 512 - off)) > 0) off += n;
        return off == 512;
    }
    static string Champ(byte[] t, int p, int n) { string x = Encoding.UTF8.GetString(t, p, n); int z = x.IndexOf('\0'); return z >= 0 ? x.Substring(0, z) : x; }

    // Travail en cours : un objet JSON de textes (stockage de la fenêtre), vérifié à l'écriture et à la relecture
    static bool RepriseValide(string s) { return Securite.ObjetTextes(Securite.Analyser(s)) != null; }
    static void SaveResume(string file, string resume)
    {
        try { if (!string.IsNullOrEmpty(resume) && RepriseValide(resume)) Securite.EcrirePrive(file, resume); } catch { }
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
        try
        {
            if (!File.Exists(file)) return null;
            string s = new FileInfo(file).Length <= 256 * Mo ? File.ReadAllText(file, Encoding.UTF8) : null;
            File.Delete(file);
            return s != null && RepriseValide(s) ? s : null;
        }
        catch { return null; }
    }
}
