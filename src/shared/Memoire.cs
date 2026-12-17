using System;
using System.Collections.Generic;
using System.IO;
using System.Text;
using System.Text.RegularExpressions;

// Mémoire de l'interface (projets récents, bibliothèques, dalles et répliques personnelles, réglages) recopiée sur disque.
// Le navigateur la garde dans son propre stockage, qu'un nettoyage du PC peut effacer : sans copie, tout était perdu.
// Le fichier est {"at":<date ms>,"data":{clé:valeur…}} ; la page le reprend au démarrage s'il est plus récent que son stockage.
static class Memoire
{
    static readonly object Lk = new object();
    static string Fichier(string dir) { return Path.Combine(dir, "memoire.json"); }

    static string Lire(string f)
    {
        try
        {
            if (!File.Exists(f)) return null;
            string s = File.ReadAllText(f, Encoding.UTF8).Trim();
            return s.StartsWith("{\"at\":") && s.EndsWith("}}") ? s : null;   // fichier tronqué : ignoré
        }
        catch { return null; }
    }

    // Contenu JSON de la copie (la précédente si la dernière est illisible), ou null
    public static string Charger(string dir) { lock (Lk) return Lire(Fichier(dir)) ?? Lire(Fichier(dir) + ".bak"); }

    public static void Enregistrer(string dir, byte[] corps)
    {
        string s = Encoding.UTF8.GetString(corps).Trim();
        if (!s.StartsWith("{\"at\":") || !s.EndsWith("}}")) throw new Exception("Copie des réglages invalide");
        lock (Lk)
        {
            string f = Fichier(dir), tmp = f + ".tmp";
            File.WriteAllText(tmp, s, new UTF8Encoding(false));
            if (Lire(f) != null) { File.Copy(f, f + ".bak", true); }
            if (File.Exists(f)) File.Delete(f);
            File.Move(tmp, f);
        }
    }

    static readonly Regex Signature = new Regex("\"tool\"\\s*:\\s*\"RB(Magic|LED|Pattern)\"|\"format\"\\s*:\\s*\"rbtools\\.rbwire\"|\"(atems|grids|bmvs)\"\\s*:\\s*\\[");

    // Retrouve les projets RBTools enregistrés dans les dossiers donnés, les plus récents d'abord
    public static object Chercher(IEnumerable<string> dossiers)
    {
        DateTime fin = DateTime.UtcNow.AddSeconds(20);
        HashSet<string> vus = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        List<FileInfo> l = new List<FileInfo>();
        int nuage = 0; bool complet = true;
        Stack<KeyValuePair<string, int>> pile = new Stack<KeyValuePair<string, int>>();
        foreach (string d in dossiers) if (!string.IsNullOrEmpty(d) && Directory.Exists(d)) pile.Push(new KeyValuePair<string, int>(d, 0));
        while (pile.Count > 0)
        {
            if (DateTime.UtcNow > fin) { complet = false; break; }
            KeyValuePair<string, int> e = pile.Pop();
            if (!vus.Add(Path.GetFullPath(e.Key).TrimEnd('\\', '/'))) continue;
            try
            {
                foreach (FileInfo f in new DirectoryInfo(e.Key).GetFiles("*.json"))
                {
                    if (f.Length < 20 || f.Length > 20L * 1024 * 1024) continue;
                    // fichier présent seulement en ligne (OneDrive) : l'ouvrir le téléchargerait
                    if (((int)f.Attributes & (0x1000 | 0x400000 | 0x40000)) != 0) { nuage++; continue; }
                    l.Add(f);
                }
                if (e.Value >= 7) continue;
                foreach (DirectoryInfo d in new DirectoryInfo(e.Key).GetDirectories())
                {
                    if (d.Name.StartsWith(".") || d.Name == "node_modules" || d.Name == "AppData" || d.Name == "Library" || (d.Attributes & FileAttributes.Hidden) != 0) continue;
                    pile.Push(new KeyValuePair<string, int>(d.FullName, e.Value + 1));
                }
            }
            catch { }
        }
        l.Sort((a, b) => b.LastWriteTimeUtc.CompareTo(a.LastWriteTimeUtc));
        List<object> r = new List<object>(); long total = 0;
        char[] tete = new char[4096];
        foreach (FileInfo f in l)
        {
            if (r.Count >= 40 || total > 30L * 1024 * 1024) break;
            if (DateTime.UtcNow > fin.AddSeconds(10)) { complet = false; break; }
            try
            {
                int n;
                using (StreamReader s = new StreamReader(f.FullName, Encoding.UTF8)) n = s.ReadBlock(tete, 0, tete.Length);
                if (!Signature.IsMatch(new string(tete, 0, n))) continue;
                total += f.Length;
                r.Add(new { name = f.Name, path = f.FullName, at = (long)(f.LastWriteTimeUtc - new DateTime(1970, 1, 1, 0, 0, 0, DateTimeKind.Utc)).TotalMilliseconds, text = File.ReadAllText(f.FullName, Encoding.UTF8) });
            }
            catch { }
        }
        return new { files = r, nuage = nuage, complet = complet };
    }
}
