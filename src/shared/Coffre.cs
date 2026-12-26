using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Text;
using System.Text.RegularExpressions;

// Coffre des mots de passe : identifiants des caméras, clés de diffusion, mots de passe SRT.
// Le projet et la fenêtre n'enregistrent qu'une référence tirée au hasard ; le secret reste ici, dans un fichier chiffré par le
// système pour ce compte (Windows : DPAPI ; Mac : clé gardée par le Trousseau, voir ProgramMac.cs).
// Chaque secret est lié à l'appareil auquel il est destiné : un projet reçu qui reprendrait la référence avec une autre
// adresse ne l'obtient pas. Une référence n'est jamais réécrite : changer un mot de passe en crée une nouvelle.
public static class Coffre
{
    class Entree { public string Lien, Secret; public long Jour; }

    public static Func<byte[], byte[]> Chiffrer, Dechiffrer;
    public static int Max = 4000;
    static readonly object lk = new object();
    static readonly Regex RefRx = new Regex(@"^[0-9a-f]{32}\z");
    static string fichier;
    static Dictionary<string, Entree> tout;

    public static void Demarrer(string dir) { lock (lk) { fichier = Path.Combine(dir, "coffre.dat"); tout = null; } }

    static string B64(string s) { return Convert.ToBase64String(Encoding.UTF8.GetBytes(s ?? "")); }
    static string DeB64(string s) { try { return Encoding.UTF8.GetString(Convert.FromBase64String(s.Trim())); } catch (FormatException) { return ""; } }
    static long Jour() { return DateTime.UtcNow.Ticks / TimeSpan.TicksPerDay; }
    static IEnumerable<string[]> Lignes(string t) { return (t ?? "").Replace("\r", "").Split('\n').Where(l => l != "").Select(l => l.Split('|')); }

    static void Ouvrir()
    {
        if (tout != null) return;
        Dictionary<string, Entree> d = new Dictionary<string, Entree>();
        if (File.Exists(fichier))
        {
            string clair = null;
            try { clair = Encoding.UTF8.GetString(Dechiffrer(Convert.FromBase64String(File.ReadAllText(fichier).Trim()))); }
            catch (IOException) { throw; }
            catch (UnauthorizedAccessException) { throw; }
            catch (Exception)
            {
                // Chiffré par un autre compte ou un autre PC, ou abîmé : mis de côté, on repart d'un coffre vide
                string vieux = fichier + ".illisible";
                if (File.Exists(vieux)) File.Delete(vieux);
                File.Move(fichier, vieux);
            }
            foreach (string[] f in Lignes(clair))
            {
                long j;
                if (f.Length == 4 && RefRx.IsMatch(f[0]) && long.TryParse(f[1], out j)) d[f[0]] = new Entree { Jour = j, Lien = DeB64(f[2]), Secret = DeB64(f[3]) };
            }
        }
        tout = d;
    }

    static void Enregistrer()
    {
        if (tout.Count > Max)
            foreach (string r in tout.OrderBy(x => x.Value.Jour).Take(tout.Count - Max).Select(x => x.Key).ToList()) tout.Remove(r);
        StringBuilder b = new StringBuilder();
        foreach (KeyValuePair<string, Entree> e in tout)
            b.Append(e.Key).Append('|').Append(e.Value.Jour).Append('|').Append(B64(e.Value.Lien)).Append('|').Append(B64(e.Value.Secret)).Append('\n');
        Securite.EcrirePrive(fichier, Convert.ToBase64String(Chiffrer(Encoding.UTF8.GetBytes(b.ToString()))));
    }

    // Corps : une ligne par secret, « référence|appareil (base64)|secret (base64) »
    public static void Ecrire(string corps)
    {
        lock (lk)
        {
            Ouvrir(); bool change = false;
            foreach (string[] f in Lignes(corps))
            {
                if (f.Length != 3 || !RefRx.IsMatch(f[0])) throw new Exception("Référence de mot de passe invalide");
                string lien = DeB64(f[1]), secret = DeB64(f[2]);
                if (secret == "" || secret.Length > 4000 || lien.Length > 300) throw new Exception("Mot de passe trop long ou vide");
                if (tout.ContainsKey(f[0])) continue;
                tout[f[0]] = new Entree { Lien = lien, Secret = secret, Jour = Jour() }; change = true;
            }
            if (change) try { Enregistrer(); } catch (Exception) { tout = null; throw; }
        }
    }

    // Corps : une ligne par référence, « référence|appareil (base64) » ; réponse : « référence|secret (base64) » pour celles qui existent
    public static string Lire(string corps)
    {
        lock (lk)
        {
            Ouvrir(); StringBuilder b = new StringBuilder(); bool change = false;
            foreach (string[] f in Lignes(corps))
            {
                Entree e;
                if (f.Length != 2 || !tout.TryGetValue(f[0], out e) || !Securite.Egal(e.Lien, DeB64(f[1]))) continue;
                b.Append(f[0]).Append('|').Append(B64(e.Secret)).Append('\n');
                if (e.Jour != Jour()) { e.Jour = Jour(); change = true; }
            }
            if (change) try { Enregistrer(); } catch (Exception) { }   // date d'usage seulement
            return b.ToString();
        }
    }
}
