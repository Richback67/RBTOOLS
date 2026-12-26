// Protections communes aux lanceurs Windows et Mac (C# 5) : accès à l'interface, fichiers relus sans boîte de dialogue,
// tailles et durées maximales des lectures, insertion de données dans la page.
using System;
using System.Collections;
using System.Collections.Generic;
using System.IO;
using System.Net;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;

static class Securite
{
    // Fournis par le lanceur : JSON du framework (objet = IDictionary<string, object>, tableau = IEnumerable) et droits « ce compte seulement »
    public static Func<string, object> DeJson;
    public static Func<object, string> EnJson;
    public static Action<string> Prive = null;

    public static byte[] Alea(int n) { byte[] b = new byte[n]; using (RandomNumberGenerator r = RandomNumberGenerator.Create()) r.GetBytes(b); return b; }
    public static string Hex(byte[] b) { return BitConverter.ToString(b).Replace("-", "").ToLowerInvariant(); }
    public static byte[] DeHex(string s) { byte[] b = new byte[s.Length / 2]; for (int i = 0; i < b.Length; i++) b[i] = Convert.ToByte(s.Substring(i * 2, 2), 16); return b; }
    public static byte[] Hmac(byte[] cle, string m) { return Hmac(cle, Encoding.UTF8.GetBytes(m)); }
    public static byte[] Hmac(byte[] cle, byte[] m) { using (HMACSHA256 h = new HMACSHA256(cle)) return h.ComputeHash(m); }

    // Comparaisons à durée constante : le temps de réponse ne dit rien du secret attendu
    public static bool Egal(byte[] a, byte[] b)
    {
        if (a == null || b == null || a.Length != b.Length) return false;
        int d = 0; for (int i = 0; i < a.Length; i++) d |= a[i] ^ b[i];
        return d == 0;
    }
    public static bool Egal(string a, string b) { return a != null && b != null && Egal(Encoding.UTF8.GetBytes(a), Encoding.UTF8.GetBytes(b)); }

    // Petit fichier réservé à ce compte, écrit d'un bloc (jamais à moitié)
    public static void EcrirePrive(string fichier, string texte)
    {
        string tmp = fichier + ".tmp";
        if (File.Exists(tmp)) File.Delete(tmp);
        File.WriteAllBytes(tmp, new byte[0]);
        if (Prive != null) Prive(tmp);   // droits posés avant le contenu
        File.WriteAllText(tmp, texte, new UTF8Encoding(false));
        if (File.Exists(fichier)) File.Delete(fichier);
        File.Move(tmp, fichier);
    }

    // Texte JSON transmis à la page : sérialisé en chaîne par le framework puis relu par JSON.parse, jamais collé tel quel dans le script
    public static string JsParse(string json)
    {
        string s = EnJson(json).Replace("<", "\\u003c").Replace("\u2028", "\\u2028").Replace("\u2029", "\\u2029");
        return "(()=>{try{return JSON.parse(" + s + ")}catch(e){return null}})()";
    }

    // Objet JSON dont toutes les valeurs sont des textes (stockage du navigateur), ou null
    public static IDictionary<string, object> ObjetTextes(object o)
    {
        IDictionary<string, object> d = o as IDictionary<string, object>;
        if (d == null) return null;
        foreach (KeyValuePair<string, object> k in d) if (!(k.Value is string) && !(k.Value is DateTime)) return null;
        return d;
    }
    public static object Analyser(string json) { try { return DeJson(json); } catch (Exception) { return null; } }

    // ---------- Politique de contenu ----------
    // Seuls les scripts livrés avec l'application s'exécutent (nonce tiré à chaque chargement) : un texte de projet affiché
    // par erreur comme du HTML ne peut ni lancer un script, ni appeler un autre site.
    const string Marque = "__RBNONCE__";
    public static string PreparerPage(string html) { return Regex.Replace(html, "<script(?=>)", "<script nonce=" + Marque); }
    public static string PoserNonce(string html, string nonce) { return html.Replace(Marque, nonce); }
    public static string Csp(string nonce)
    {
        return "default-src 'none'; script-src 'nonce-" + nonce + "'; style-src 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' data: blob:; " +
               "font-src 'self' data:; connect-src 'self' data: blob:; frame-src 'self' blob:; worker-src blob:; manifest-src 'self' data:; " +
               "object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";
    }

    // ---------- Lectures bornées ----------
    // Lecture avec un nombre d'octets et une durée totale maximum (annonce : taille déclarée, -1 si inconnue)
    public static byte[] LireFlux(Stream s, long annonce, long max, int secondes, Action<long, long> suivi)
    {
        if (annonce > max) throw new Exception("Fichier trop volumineux (" + Mo(annonce) + ", maximum " + Mo(max) + ")");
        DateTime fin = DateTime.UtcNow.AddSeconds(secondes);
        using (MemoryStream m = new MemoryStream())
        {
            byte[] t = new byte[81920]; int n;
            while ((n = s.Read(t, 0, t.Length)) > 0)
            {
                if (m.Length + n > max) throw new Exception("Fichier trop volumineux (maximum " + Mo(max) + ")");
                m.Write(t, 0, n);
                if (suivi != null) suivi(m.Length, annonce);
                if (DateTime.UtcNow > fin) throw new Exception("Transfert trop long, interrompu");
            }
            return m.ToArray();
        }
    }
    static string Mo(long o) { return (o + 1048575) / 1048576 + " Mo"; }

    // Taille maximale du corps d'un appel de la page, selon ce qu'il transporte
    public static long CorpsMax(string chemin)
    {
        if (chemin == "/api/ndi/frame" || chemin == "/api/video/frame") return 16384L * 16384 * 4 + 4 * 1024 * 1024;   // une image RGBA et son bloc audio
        if (chemin == "/api/save" || chemin == "/api/video/audio") return 512L * 1024 * 1024;
        if (chemin == "/api/live/upload" || chemin == "/api/update/apply" || chemin == "/api/memoire") return 128L * 1024 * 1024;
        return 16L * 1024 * 1024;
    }
    // Corps d'une requête de la page. La taille doit être annoncée ; code : 0, 411 (taille inconnue) ou 413 (trop gros)
    public static byte[] LireCorps(HttpListenerRequest req, long max, out int code)
    {
        code = 0;
        long len = req.ContentLength64;
        if (len < 0) { if (!req.HasEntityBody) return new byte[0]; code = 411; return null; }
        if (len > max) { code = 413; return null; }
        byte[] b = new byte[len]; int off = 0, n;
        while (off < len && (n = req.InputStream.Read(b, off, (int)Math.Min(len - off, 1 << 20))) > 0) off += n;
        if (off != len) Array.Resize(ref b, off);
        return b;
    }
}

// Accès à la page : elle porte le jeton des appels et la mémoire de l'interface, elle n'est donc remise qu'à la fenêtre que RBTools
// ouvre lui-même. Le lanceur signe l'adresse d'ouverture avec une clé que seul ce compte peut lire (fichier du dossier de données) ;
// l'adresse sert une fois, dans les 3 minutes, et donne à la fenêtre un cookie qu'aucun script ne peut lire.
static class Acces
{
    const string NomCookie = "rbtools_acces";
    static byte[] cle;
    static readonly Dictionary<string, DateTime> utilises = new Dictionary<string, DateTime>();
    static string Fichier(string dir) { return Path.Combine(dir, "acces.txt"); }
    static long Maintenant() { return (long)(DateTime.UtcNow - new DateTime(1970, 1, 1, 0, 0, 0, DateTimeKind.Utc)).TotalSeconds; }

    static byte[] LireCle(string dir)
    {
        try { string s = File.ReadAllText(Fichier(dir)).Trim(); return Regex.IsMatch(s, "^[0-9a-f]{64}$") ? Securite.DeHex(s) : null; }
        catch (Exception) { return null; }
    }

    // Instance principale. garder : redémarrage après une mise à jour, la fenêtre déjà ouverte garde son accès
    public static void Demarrer(string dir, bool garder)
    {
        cle = garder ? LireCle(dir) : null;
        if (cle != null) return;
        cle = Securite.Alea(32);
        Securite.EcrirePrive(Fichier(dir), Securite.Hex(cle));
    }

    // Adresse d'ouverture à usage unique (aussi demandée par un second lancement, qui lit la même clé)
    public static string Adresse(string dir, int port)
    {
        string url = "http://127.0.0.1:" + port + "/";
        byte[] k = LireCle(dir);
        if (k == null) return url;
        string t = Maintenant().ToString(), n = Securite.Hex(Securite.Alea(16));
        return url + "?acces=" + t + "-" + n + "-" + Securite.Hex(Securite.Hmac(k, "ouverture|" + t + "|" + n));
    }

    static bool Signe(string valeur, string usage, long duree, out string id)
    {
        id = null;
        Match m = Regex.Match(valeur ?? "", "^([0-9]{1,12})-([0-9a-f]{32})-([0-9a-f]{64})$");
        if (cle == null || !m.Success) return false;
        if (!Securite.Egal(m.Groups[3].Value, Securite.Hex(Securite.Hmac(cle, usage + "|" + m.Groups[1].Value + "|" + m.Groups[2].Value)))) return false;
        long age = Maintenant() - long.Parse(m.Groups[1].Value);
        if (age < -60 || age > duree) return false;
        id = m.Groups[2].Value;
        return true;
    }

    // Échange l'adresse d'ouverture contre le cookie de la fenêtre ; null si elle est fausse, périmée ou déjà utilisée
    public static string Echanger(string code)
    {
        string id;
        if (!Signe(code, "ouverture", 180, out id)) return null;
        lock (utilises)
        {
            foreach (string k in new List<string>(utilises.Keys)) if ((DateTime.UtcNow - utilises[k]).TotalMinutes > 10) utilises.Remove(k);
            if (utilises.ContainsKey(id)) return null;
            utilises[id] = DateTime.UtcNow;
        }
        string t = Maintenant().ToString(), n = Securite.Hex(Securite.Alea(16));
        return NomCookie + "=" + t + "-" + n + "-" + Securite.Hex(Securite.Hmac(cle, "fenetre|" + t + "|" + n)) + "; Path=/; HttpOnly; SameSite=Strict";
    }

    public static bool Autorise(string cookies)
    {
        foreach (string c in (cookies ?? "").Split(';'))
        {
            string s = c.Trim(), id;
            if (s.StartsWith(NomCookie + "=", StringComparison.Ordinal) && Signe(s.Substring(NomCookie.Length + 1), "fenetre", 30 * 86400L, out id)) return true;
        }
        return false;
    }

    // Preuve que le programme qui répond sur ce port est bien RBTools lancé par ce compte (question : 32 chiffres hexadécimaux)
    public static string Repondre(string question)
    {
        if (cle == null || !Regex.IsMatch(question ?? "", "^[0-9a-f]{32}$")) return "";
        return Securite.Hex(Securite.Hmac(cle, "preuve|" + question));
    }
    public static bool Reconnu(string dir, int port)
    {
        byte[] k = LireCle(dir);
        if (k == null) return false;
        string q = Securite.Hex(Securite.Alea(16));
        try
        {
            HttpWebRequest r = (HttpWebRequest)WebRequest.Create("http://127.0.0.1:" + port + "/preuve?q=" + q);
            r.Timeout = 1500; r.ReadWriteTimeout = 1500; r.AllowAutoRedirect = false; r.Proxy = null;
            using (WebResponse w = r.GetResponse())
            using (Stream s = w.GetResponseStream())
                return Securite.Egal(Encoding.ASCII.GetString(Securite.LireFlux(s, w.ContentLength, 200, 3, null)).Trim(), Securite.Hex(Securite.Hmac(k, "preuve|" + q)));
        }
        catch (Exception) { return false; }
    }

    // Page donnée sans accès : aucun jeton, aucune donnée
    public const string Refus = "<!DOCTYPE html><html lang=\"fr\"><meta charset=\"utf-8\"><title>RBTools</title><body style=\"margin:28vh auto;max-width:460px;text-align:center;font:15px system-ui;color:#777;background:#151515\">" +
        "<p>Cette page ne s'ouvre que dans la fenêtre lancée par RBTools. Si une nouvelle fenêtre RBTools vient de s'ouvrir, vous pouvez fermer celle-ci ; sinon, relancez RBTools.</p>" +
        "<p>This page only opens in the window started by RBTools. If a new RBTools window has just opened, you can close this one; otherwise, start RBTools again.</p></body></html>";
}

// Fichiers que la page peut relire sans boîte de dialogue (projets récents) : ceux choisis dans une fenêtre Ouvrir ou Enregistrer, ou
// retrouvés par la recherche de projets. Tout autre chemin demande une confirmation native, une fois.
static class Fichiers
{
    const int Max = 500;
    const long TailleMax = 64L * 1024 * 1024;
    static readonly object L = new object();
    static readonly List<string> connus = new List<string>();
    static string liste;
    // Chemin réel du fichier ouvert, liens résolus (fourni par le lanceur : l'appel système dépend de la plateforme)
    public static Func<FileStream, string, string> CheminReel;

    public static void Demarrer(string dir)
    {
        liste = Path.Combine(dir, "fichiers.txt");
        lock (L)
        {
            connus.Clear();
            try { if (File.Exists(liste)) foreach (string l in File.ReadAllLines(liste, Encoding.UTF8)) if (l.Trim() != "" && connus.Count < Max) connus.Add(l.Trim()); }
            catch (Exception) { }
        }
    }

    static bool Connu(string chemin) { lock (L) return connus.Exists(c => string.Equals(c, chemin, StringComparison.OrdinalIgnoreCase)); }
    static bool Projet(string chemin) { string e = Path.GetExtension(chemin).ToLowerInvariant(); return e == ".json" || e == ".xml"; }

    static void Ajouter(params string[] chemins)
    {
        lock (L)
        {
            bool neuf = false;
            foreach (string c in chemins)
            {
                if (string.IsNullOrEmpty(c) || c.IndexOfAny(new[] { '\r', '\n' }) >= 0 || !Projet(c) || Connu(c)) continue;
                connus.Insert(0, c); neuf = true;
            }
            if (!neuf || liste == null) return;
            if (connus.Count > Max) connus.RemoveRange(Max, connus.Count - Max);
            try { Securite.EcrirePrive(liste, string.Join("\n", connus.ToArray())); } catch (Exception) { }
        }
    }

    // Fichier choisi par l'utilisateur dans une fenêtre du système, ou projet retrouvé par la recherche
    public static void Retenir(string chemin)
    {
        try
        {
            string plein = Path.GetFullPath(chemin);
            if (!Projet(plein)) return;
            using (FileStream f = Ouvrir(plein)) Ajouter(plein, CheminReel(f, plein));
        }
        catch (Exception) { }
    }

    static FileStream Ouvrir(string f) { return new FileStream(f, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete); }

    static void Demander(string chemin, Func<string, bool> confirmer)
    {
        if (!confirmer(chemin)) throw new Exception("Lecture refusée : ce fichier n'a pas encore été ouvert dans RBTools sur cet ordinateur. Ouvrez-le avec « Ouvrir ».");
    }

    // confirmer : fenêtre du système, hors de portée de la page (le chemin affiché est celui qui sera lu)
    public static object Relire(string chemin, Func<string, bool> confirmer, out string plein)
    {
        try { plein = Path.GetFullPath(chemin); } catch (Exception) { throw new Exception("Chemin de fichier invalide"); }
        if (!Projet(plein)) throw new Exception("Type de fichier non pris en charge");
        // Un chemin réseau inconnu n'est même pas contacté avant la confirmation
        bool connu = Connu(plein), reseau = plein.StartsWith("\\\\", StringComparison.Ordinal) || plein.StartsWith("//", StringComparison.Ordinal);
        if (!connu && reseau) { Demander(plein, confirmer); connu = true; reseau = false; }
        if (!File.Exists(plein)) throw new Exception("Fichier introuvable (déplacé, renommé ou supprimé) :\n" + chemin);
        if (!connu) Demander(plein, confirmer);
        string texte, reel;
        using (FileStream f = Ouvrir(plein))
        {
            reel = CheminReel(f, plein);
            if (!Projet(reel)) throw new Exception("Type de fichier non pris en charge");
            // Lien vers un autre fichier que celui annoncé : la confirmation porte sur le vrai
            if (!string.Equals(reel, plein, StringComparison.OrdinalIgnoreCase) && !Connu(reel)) Demander(reel, confirmer);
            if (f.Length > TailleMax) throw new Exception("Fichier trop volumineux (64 Mo au maximum)");
            using (StreamReader r = new StreamReader(f, Encoding.UTF8)) texte = r.ReadToEnd();
        }
        Ajouter(plein, reel);
        return new { name = Path.GetFileName(plein), path = plein, text = texte };
    }
}
