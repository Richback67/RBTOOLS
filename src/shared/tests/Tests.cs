// Tests des protections du lanceur (C# 5). Lancement : src\shared\tests\lancer-tests.ps1
// Aucun accès réseau ni fichier de l'utilisateur : tout se passe dans un dossier temporaire et sur 127.0.0.1.
using System;
using System.Collections.Generic;
using System.IO;
using System.IO.Compression;
using System.Net;
using System.Security.Cryptography;
using System.Text;
using System.Web.Script.Serialization;

static partial class Tests
{
    static int ok, ko;
    static string dossier;
    static readonly JavaScriptSerializer Json = new JavaScriptSerializer { MaxJsonLength = int.MaxValue };

    static void Vrai(string nom, bool c) { if (c) ok++; else { ko++; Console.WriteLine("ECHEC : " + nom); } }
    static void Refuse(string nom, Action a, string attendu = "")
    {
        try { a(); } catch (Exception e) { Vrai(nom + " (message : " + e.Message + ")", e.Message.Contains(attendu)); return; }
        Vrai(nom + " : accepté à tort", false);
    }

    static int Main(string[] args)
    {
        Console.OutputEncoding = Encoding.UTF8;
        Securite.DeJson = s => Json.DeserializeObject(s);
        Securite.EnJson = o => Json.Serialize(o);
        // tests.exe reseau <tag> : télécharge vraiment RBTools.exe de cette version, sans rien installer
        if (args.Length == 2 && args[0] == "reseau") { byte[] d = Updater.Fichier(args[1], "RBTools.exe", 100L << 20, null); Console.WriteLine("reçu et contrôlé : " + d.Length + " octets, " + (char)d[0] + (char)d[1]); return 0; }
        // tests.exe signature <liste> <signature> <cle publique> : contrôle une liste signée par build\release.ps1
        if (args.Length == 4 && args[0] == "signature") { Console.WriteLine("signature valide : " + Updater.SignatureValide(File.ReadAllBytes(args[1]), Convert.FromBase64String(File.ReadAllText(args[2])), File.ReadAllText(args[3]))); return 0; }
        dossier = Path.Combine(Path.GetTempPath(), "rbtools-tests-" + Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(dossier);
        try
        {
            Dictionary<string, Action> l = new Dictionary<string, Action> {
                { "mise à jour", MiseAJour }, { "archives", () => Archives(args.Length > 0 ? args[0] : null) }, { "lectures", Lectures }, { "mémoire", MemoireValide }, { "accès", AccesPage }, { "fichiers", FichiersConnus } };
            Suite(l);
            foreach (KeyValuePair<string, Action> t in l)
            {
                int avant = ok + ko;
                try { t.Value(); } catch (Exception e) { ko++; Console.WriteLine("ECHEC : " + t.Key + " : " + e); }
                Console.WriteLine("  " + t.Key + " : " + (ok + ko - avant) + " contrôles");
            }
        }
        finally { try { Directory.Delete(dossier, true); } catch (Exception) { } }
        Console.WriteLine(ko == 0 ? "OK : " + ok + " contrôles" : ko + " échec(s) sur " + (ok + ko));
        return ko == 0 ? 0 : 1;
    }
    static partial void Suite(Dictionary<string, Action> l);

    static string Rel(string digest, long taille, string tag = "v9.9.9", string nom = "RBTools.exe")
    {
        Dictionary<string, object> a = new Dictionary<string, object> { { "name", nom }, { "size", taille } };
        if (digest != "(absente)") a["digest"] = digest;
        return Json.Serialize(new Dictionary<string, object> { { "tag_name", tag }, { "draft", false }, { "assets", new[] { a } } });
    }

    static void MiseAJour()
    {
        byte[] data = Encoding.ASCII.GetBytes("MZ programme");
        string h; using (SHA256 s = SHA256.Create()) h = Securite.Hex(s.ComputeHash(data));
        foreach (string d in new[] { "(absente)", null, "", "sha256:", "sha256:abc", "sha256:" + h.Substring(1), "sha256:" + h + "0", "sha256:" + h.Substring(1) + "g", "sha1:" + h, h, "sha256:" + h + "\n" })
            Refuse("empreinte « " + (d ?? "null") + " »", () => Updater.Choisir(Rel(d, data.Length), "v9.9.9", "RBTools.exe", 1000), "Empreinte");
        Updater.Piece p = Updater.Choisir(Rel("sha256:" + h, data.Length), "v9.9.9", "RBTools.exe", 1000);
        Updater.Controler(data, p); Vrai("empreinte correcte", p.Empreinte == h);
        byte[] faux = (byte[])data.Clone(); faux[3] ^= 1;
        Refuse("contenu modifié", () => Updater.Controler(faux, p), "SHA-256 incorrecte");
        Refuse("contenu tronqué", () => Updater.Controler(new byte[3], p), "incomplet");
        Refuse("autre version", () => Updater.Choisir(Rel("sha256:" + h, 5), "v9.9.8", "RBTools.exe", 1000), "introuvable");
        Refuse("fichier absent", () => Updater.Choisir(Rel("sha256:" + h, 5, "v9.9.9", "autre.exe"), "v9.9.9", "RBTools.exe", 1000), "absent");
        Refuse("fichier trop gros", () => Updater.Choisir(Rel("sha256:" + h, 5000), "v9.9.9", "RBTools.exe", 1000), "Taille");
        Refuse("taille nulle", () => Updater.Choisir(Rel("sha256:" + h, 0), "v9.9.9", "RBTools.exe", 1000), "Taille");
        Refuse("tag avec chemin", () => Updater.Fichier("../x", "RBTools.exe", 1000, null), "invalide");
        Vrai("version plus récente", Updater.PlusRecente("v99.0.0") && !Updater.PlusRecente("v" + AppInfo.Version) && !Updater.PlusRecente("v1.0.0") && !Updater.PlusRecente("x"));

        foreach (string u in new[] { "http://github.com/a", "https://github.com.exemple.fr/a", "https://exemple.fr/", "https://github.com:8443/a", "https://moi@github.com/a", "file:///c:/a", "https://githubusercontent.com.x/a", "https://xgithubusercontent.com/a" })
            Vrai("adresse refusée " + u, !Updater.AdresseAdmise(new Uri(u), false));
        Vrai("adresses admises", Updater.AdresseAdmise(new Uri("https://github.com/a"), false) && Updater.AdresseAdmise(new Uri("https://release-assets.githubusercontent.com/a"), false));
        Vrai("API seulement", Updater.AdresseAdmise(new Uri("https://api.github.com/a"), true) && !Updater.AdresseAdmise(new Uri("https://github.com/a"), true));

        using (RSACryptoServiceProvider r = new RSACryptoServiceProvider(2048), autre = new RSACryptoServiceProvider(2048))
        {
            r.PersistKeyInCsp = false; autre.PersistKeyInCsp = false;
            Func<RSA, string> pub = x => { RSAParameters q = x.ExportParameters(false); return Convert.ToBase64String(q.Modulus) + "|" + Convert.ToBase64String(q.Exponent); };
            string txt = "# RBTools 9.9.9\n" + h + "  RBTools.exe\n";
            byte[] liste = Encoding.UTF8.GetBytes(txt), sig = r.SignData(liste, HashAlgorithmName.SHA256, RSASignaturePadding.Pkcs1);
            Vrai("signature valide", Updater.SignatureValide(liste, sig, pub(r)));
            Vrai("signature d'une autre clé", !Updater.SignatureValide(liste, sig, pub(autre)));
            liste[20] ^= 1; Vrai("liste modifiée", !Updater.SignatureValide(liste, sig, pub(r)));
            Vrai("liste conforme", Updater.ListeConfirme(txt, "v9.9.9", p));
            Vrai("liste d'une autre version", !Updater.ListeConfirme(txt, "v9.9.10", p));
            Vrai("autre empreinte", !Updater.ListeConfirme(txt.Replace(h, new string('0', 64)), "v9.9.9", p));
            Vrai("fichier non listé", !Updater.ListeConfirme(txt.Replace("RBTools.exe", "x.exe"), "v9.9.9", p));
        }
    }

    static byte[] Tar(params object[] entrees)   // nom, type, taille
    {
        using (MemoryStream m = new MemoryStream())
        {
            using (GZipStream g = new GZipStream(m, CompressionMode.Compress, true))
            {
                for (int i = 0; i < entrees.Length; i += 3)
                {
                    byte[] b = new byte[512]; byte[] n = Encoding.UTF8.GetBytes((string)entrees[i]); Array.Copy(n, b, n.Length);
                    long t = Convert.ToInt64(entrees[i + 2]);
                    Encoding.ASCII.GetBytes(Convert.ToString(t, 8).PadLeft(11, '0')).CopyTo(b, 124);
                    b[156] = (byte)(char)entrees[i + 1]; Encoding.ASCII.GetBytes("ustar").CopyTo(b, 257);
                    g.Write(b, 0, 512);
                    byte[] z = new byte[512]; for (long r = t; r > 0; r -= 512) g.Write(z, 0, 512);
                }
                g.Write(new byte[1024], 0, 1024);
            }
            return m.ToArray();
        }
    }
    static byte[] Zip(params object[] e)   // nom, taille
    {
        using (MemoryStream m = new MemoryStream())
        {
            using (ZipArchive z = new ZipArchive(m, ZipArchiveMode.Create, true))
                for (int i = 0; i < e.Length; i += 2) using (Stream s = z.CreateEntry((string)e[i]).Open()) { byte[] b = new byte[65536]; for (int r = (int)e[i + 1]; r > 0; r -= b.Length) s.Write(b, 0, Math.Min(r, b.Length)); }
            return m.ToArray();
        }
    }

    static void Archives(string vraieArchive)
    {
        Updater.VerifierTar(Tar("./RBTools.app", '5', 0, "./RBTools.app/Contents/MacOS/RBTools", '0', 700, "./LISEZMOI.txt", '0', 10));
        ok++;
        Refuse("tar : sortie du dossier", () => Updater.VerifierTar(Tar("RBTools.app/../../x", '0', 1)), "chemin");
        Refuse("tar : chemin absolu", () => Updater.VerifierTar(Tar("/etc/x", '0', 1)), "chemin");
        Refuse("tar : autre dossier", () => Updater.VerifierTar(Tar("Autre.app/x", '0', 1)), "chemin");
        Refuse("tar : lien symbolique", () => Updater.VerifierTar(Tar("RBTools.app/x", '2', 0)), "lien");
        Refuse("tar : lien physique", () => Updater.VerifierTar(Tar("RBTools.app/x", '1', 0)), "lien");
        Refuse("tar : taille annoncée énorme", () => Updater.VerifierTar(Tar("RBTools.app/x", '0', 1, "RBTools.app/y", '0', 0).Length > 0 ? TarMenteur() : null), "volumineuse");
        Refuse("tar : pas une archive", () => Updater.VerifierTar(new byte[] { 1, 2, 3, 4 }));
        if (vraieArchive != null && File.Exists(vraieArchive)) { Updater.VerifierTar(File.ReadAllBytes(vraieArchive)); ok++; Console.WriteLine("    archive réelle acceptée : " + vraieArchive); }

        Dictionary<string, byte[]> l = VideoExport.LireZip(Zip("ffmpeg/bin/ffmpeg.exe", 3000, "ffmpeg/LICENSE.txt", 10, "ffmpeg/doc/x.html", 10), "ffmpeg.exe");
        Vrai("zip ffmpeg", l.Count == 2 && l["ffmpeg.exe"].Length == 3000 && l.ContainsKey("LICENSE.txt"));
        Refuse("zip sans programme", () => VideoExport.LireZip(Zip("LICENSE.txt", 10), "ffmpeg.exe"), "ne contient pas");
        Refuse("zip : texte démesuré", () => VideoExport.LireZip(Zip("ffmpeg.exe", 10, "a.txt", 3 * 1024 * 1024), "ffmpeg.exe"), "volumineux");
        Refuse("zip : doublon", () => VideoExport.LireZip(Zip("a/ffmpeg.exe", 10, "b/ffmpeg.exe", 10), "ffmpeg.exe"), "double");
        List<object> nb = new List<object>(); for (int i = 0; i < 300; i++) { nb.Add("f" + i + ".txt"); nb.Add(1); }
        Refuse("zip : trop de fichiers", () => VideoExport.LireZip(Zip(nb.ToArray()), "ffmpeg.exe"), "trop");
    }
    static byte[] TarMenteur()   // en-tête seul, qui annonce 8 Go
    {
        using (MemoryStream m = new MemoryStream())
        {
            using (GZipStream g = new GZipStream(m, CompressionMode.Compress, true))
            {
                byte[] b = new byte[512]; Encoding.ASCII.GetBytes("RBTools.app/x").CopyTo(b, 0); Encoding.ASCII.GetBytes("77777777777").CopyTo(b, 124); b[156] = (byte)'0';
                g.Write(b, 0, 512);
            }
            return m.ToArray();
        }
    }

    class Lent : Stream   // flux sans fin
    {
        public int Pause;
        public override int Read(byte[] b, int o, int n) { if (Pause > 0) System.Threading.Thread.Sleep(Pause); return n > 4096 ? 4096 : n; }
        public override bool CanRead { get { return true; } } public override bool CanSeek { get { return false; } } public override bool CanWrite { get { return false; } }
        public override long Length { get { return 0; } } public override long Position { get { return 0; } set { } }
        public override void Flush() { } public override long Seek(long a, SeekOrigin b) { return 0; } public override void SetLength(long v) { } public override void Write(byte[] a, int b, int c) { }
    }
    static void Lectures()
    {
        Refuse("taille annoncée trop grande", () => Securite.LireFlux(new Lent(), 2000, 1000, 5, null), "volumineux");
        Refuse("taille inconnue, flux sans fin", () => Securite.LireFlux(new Lent(), -1, 100000, 5, null), "volumineux");
        Refuse("durée totale", () => Securite.LireFlux(new Lent { Pause = 200 }, -1, long.MaxValue, 1, null), "trop long");
        Vrai("lecture normale", Securite.LireFlux(new MemoryStream(new byte[5000]), 5000, 5000, 5, null).Length == 5000);
        Vrai("comparaison", Securite.Egal("abc", "abc") && !Securite.Egal("abc", "abd") && !Securite.Egal("abc", "ab") && !Securite.Egal(null, "a") && !Securite.Egal("a", null));
        string js = Securite.JsParse("{\"a\":\"</script>\u2028\"}");
        Vrai("insertion dans un script", js.IndexOf('<') < 0 && js.IndexOf('\u2028') < 0);
        string csp = Securite.Csp("abc"), script = csp.Substring(csp.IndexOf("script-src"), csp.IndexOf("; style-src") - csp.IndexOf("script-src"));
        Vrai("politique de contenu", script == "script-src 'nonce-abc'" && csp.Contains("default-src 'none'"));
        Vrai("nonce posé", Securite.PoserNonce(Securite.PreparerPage("<script>a</script><script type=\"text/plain\" id=\"x\"></script>"), "ab") == "<script nonce=ab>a</script><script type=\"text/plain\" id=\"x\"></script>");
    }

    static void MemoireValide()
    {
        string d = Path.Combine(dossier, "mem"); Directory.CreateDirectory(d);
        Action<string> enr = s => Memoire.Enregistrer(d, Encoding.UTF8.GetBytes(s));
        foreach (string s in new[] { "", "{}", "[]", "{\"at\":1,\"data\":{}};alert(1);{\"a\":{}}", "{\"at\":\"1\",\"data\":{}}", "{\"at\":1,\"data\":[]}", "{\"at\":1,\"data\":{\"a\":1}}", "{\"at\":1,\"data\":{\"a\":{}}}", "{\"at\":1,\"data\":{},\"x\":1}", "{\"at\":1,\"data\":{\"a\":\"b\"}" })
            Refuse("mémoire « " + s + " »", () => enr(s), "invalide");
        enr("{\"at\":1766000000000,\"data\":{\"a\":\"</script>é\"}}");
        IDictionary<string, object> o = (IDictionary<string, object>)Json.DeserializeObject(Memoire.Charger(d));
        Vrai("mémoire relue", Convert.ToInt64(o["at"]) == 1766000000000 && (string)((IDictionary<string, object>)o["data"])["a"] == "</script>é");
        File.WriteAllText(Path.Combine(d, "memoire.json"), "{\"at\":1,\"data\":{}};alert(1);{\"x\":{}}");
        Vrai("fichier trafiqué ignoré", Memoire.Charger(d) == null);
        string r = Path.Combine(d, "resume.json");
        File.WriteAllText(r, "{\"a\":\"b\"};alert(1)"); Vrai("reprise trafiquée ignorée", Updater.TakeResume(r) == null && !File.Exists(r));
        File.WriteAllText(r, "{\"a\":\"b\"}"); Vrai("reprise lue une fois", Updater.TakeResume(r) == "{\"a\":\"b\"}" && Updater.TakeResume(r) == null);
    }

    static void AccesPage()
    {
        string d = Path.Combine(dossier, "acces"); Directory.CreateDirectory(d);
        Acces.Demarrer(d, false);
        Func<string> code = () => { string u = Acces.Adresse(d, 47911); return u.Substring(u.IndexOf("acces=") + 6); };
        string c = code(), cookie = Acces.Echanger(c);
        Vrai("adresse d'ouverture", cookie != null && cookie.Contains("HttpOnly") && cookie.Contains("SameSite=Strict"));
        Vrai("usage unique", Acces.Echanger(c) == null);
        string v = cookie.Split(';')[0];
        Vrai("cookie reconnu", Acces.Autorise("x=1; " + v) && !Acces.Autorise("") && !Acces.Autorise(null) && !Acces.Autorise(v.Substring(0, v.Length - 1) + (v.EndsWith("0") ? "1" : "0")));
        Vrai("l'adresse ne sert pas de cookie", !Acces.Autorise("rbtools_acces=" + code()) && Acces.Echanger(v.Split('=')[1]) == null);
        Acces.Demarrer(d, true); Vrai("après une mise à jour, la fenêtre garde son accès", Acces.Autorise(v));
        Acces.Demarrer(d, false); Vrai("nouveau lancement, ancien accès périmé", !Acces.Autorise(v));
        Vrai("preuve", Acces.Repondre(new string('a', 32)).Length == 64 && Acces.Repondre("x") == "" && Acces.Repondre(null) == "");
        Vrai("page de refus sans secret", !Acces.Refus.Contains("token"));
    }

    static void FichiersConnus()
    {
        string d = Path.Combine(dossier, "fic"), prive = Path.Combine(d, "prive"); Directory.CreateDirectory(prive);
        Fichiers.CheminReel = (f, x) => Program_CheminReel(f);
        Fichiers.Demarrer(d);
        string a = Path.Combine(d, "a.json"), b = Path.Combine(d, "b.xml"), t = Path.Combine(d, "c.txt"), s = Path.Combine(prive, "s.json"), lu;
        foreach (string f in new[] { a, b, t, s }) File.WriteAllText(f, "{}");
        List<string> demandes = new List<string>(); bool reponse = false;
        Func<string, bool> q = f => { demandes.Add(f); return reponse; };
        Refuse("fichier inconnu", () => Fichiers.Relire(a, q, out lu), "refusée"); Vrai("confirmation demandée", demandes.Count == 1 && demandes[0] == a);
        Fichiers.Retenir(a); demandes.Clear();
        Fichiers.Relire(a, q, out lu); Vrai("fichier choisi relu sans question", demandes.Count == 0 && lu == a);
        Fichiers.Relire(Path.Combine(d, "x", "..", "a.json").ToUpperInvariant(), q, out lu); Vrai("chemin équivalent", demandes.Count == 0);
        Refuse("remontée de dossier", () => Fichiers.Relire(Path.Combine(d, "x", "..", "prive", "s.json"), q, out lu), "refusée");
        Refuse("autre type", () => Fichiers.Relire(t, q, out lu), "non pris en charge");
        Refuse("chemin réseau non contacté", () => Fichiers.Relire(@"\\10.255.255.1\x\y.json", q, out lu), "refusée");
        reponse = true; Fichiers.Relire(b, q, out lu); demandes.Clear(); reponse = false; Fichiers.Relire(b, q, out lu); Vrai("confirmé une fois", demandes.Count == 0);
        // Jonction : le dossier connu est remplacé par un lien vers un autre dossier
        string j = Path.Combine(d, "lien"), jf = Path.Combine(j, "s.json"); Directory.CreateDirectory(j); File.WriteAllText(jf, "{}"); Fichiers.Retenir(jf);
        Directory.Delete(j, true);
        using (System.Diagnostics.Process p = System.Diagnostics.Process.Start(new System.Diagnostics.ProcessStartInfo("cmd.exe", "/c mklink /J \"" + j + "\" \"" + prive + "\"") { UseShellExecute = false, CreateNoWindow = true, RedirectStandardOutput = true })) p.WaitForExit();
        demandes.Clear();
        Refuse("lien vers un fichier non choisi", () => Fichiers.Relire(jf, q, out lu), "refusée"); Vrai("la question porte sur le vrai fichier", demandes.Count == 1 && demandes[0] == s);
        Directory.Delete(j);
        Fichiers.Demarrer(d); demandes.Clear(); Fichiers.Relire(a, q, out lu); Vrai("liste gardée d'une session à l'autre", demandes.Count == 0);
    }

    [System.Runtime.InteropServices.DllImport("kernel32.dll", CharSet = System.Runtime.InteropServices.CharSet.Unicode, SetLastError = true)]
    static extern int GetFinalPathNameByHandle(Microsoft.Win32.SafeHandles.SafeFileHandle h, StringBuilder s, int n, int flags);
    static string Program_CheminReel(FileStream f) { StringBuilder s = new StringBuilder(2048); GetFinalPathNameByHandle(f.SafeFileHandle, s, s.Capacity, 0); return s.ToString().Substring(4); }
}
