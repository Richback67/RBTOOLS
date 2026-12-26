// Lecture d'une page web ou d'un PDF public, à la demande de l'utilisateur (C# 5, Windows et Mac).
// RBWire y lit les caractéristiques d'un équipement (src/cablage/fiche-web.js) : une page ne peut pas lire elle-même un autre site.
// Seule l'adresse indiquée est demandée ; aucune donnée du projet n'est envoyée.
using System;
using System.IO;
using System.Net;
using System.Net.Sockets;
using System.Text;
using System.Text.RegularExpressions;

static class PageWeb
{
    const int Max = 12 * 1024 * 1024;

    // Adresse publique d'Internet : ni cet ordinateur, ni le réseau local
    public static bool Publique(IPAddress a)
    {
        if (a.AddressFamily == AddressFamily.InterNetworkV6)
        {
            if (a.IsIPv4MappedToIPv6) return Publique(a.MapToIPv4());
            byte[] s = a.GetAddressBytes();
            return (s[0] & 0xE0) == 0x20;   // 2000::/3
        }
        byte[] b = a.GetAddressBytes();
        if (b.Length != 4) return false;
        if (b[0] == 0 || b[0] == 10 || b[0] == 127 || b[0] >= 224) return false;
        if (b[0] == 169 && b[1] == 254) return false;
        if (b[0] == 172 && b[1] >= 16 && b[1] <= 31) return false;
        if (b[0] == 192 && b[1] == 168) return false;
        if (b[0] == 100 && b[1] >= 64 && b[1] <= 127) return false;
        return true;
    }

    static Uri Verifier(Uri u)
    {
        if (u.Scheme != "http" && u.Scheme != "https") throw new Exception("Adresse refusée : elle doit commencer par http:// ou https://.");
        IPAddress[] l;
        try { l = Dns.GetHostAddresses(u.DnsSafeHost); }
        catch (Exception) { throw new Exception("Site introuvable : vérifiez l'adresse et la connexion Internet."); }
        if (l.Length == 0) throw new Exception("Site introuvable : vérifiez l'adresse et la connexion Internet.");
        foreach (IPAddress a in l) if (!Publique(a)) throw new Exception("Adresse refusée : elle ne mène pas à un site public.");
        return u;
    }

    // type : « pdf » ou « html » ; contenu : base64 du fichier (PDF) ou du texte en UTF-8 (page)
    public static void Lire(string adresse, out string finale, out string type, out string contenu)
    {
        adresse = (adresse ?? "").Trim();
        if (adresse.Length > 2000) throw new Exception("Adresse illisible.");
        if (!Regex.IsMatch(adresse, @"^[a-z][a-z0-9+.\-]*://", RegexOptions.IgnoreCase)) adresse = "https://" + adresse;
        Uri u;
        if (!Uri.TryCreate(adresse, UriKind.Absolute, out u)) throw new Exception("Adresse illisible.");
        ServicePointManager.SecurityProtocol |= SecurityProtocolType.Tls12;
        for (int saut = 0; saut < 6; saut++)
        {
            Verifier(u);
            HttpWebRequest r = (HttpWebRequest)WebRequest.Create(u);
            r.UserAgent = "Mozilla/5.0 (compatible; RBTools/" + AppInfo.Version + ")";
            r.Accept = "text/html,application/xhtml+xml,application/pdf,text/plain;q=0.8,*/*;q=0.5";
            r.Headers["Accept-Language"] = "en,fr;q=0.8";
            r.AutomaticDecompression = DecompressionMethods.GZip | DecompressionMethods.Deflate;
            r.AllowAutoRedirect = false;
            r.Timeout = 20000; r.ReadWriteTimeout = 20000;
            HttpWebResponse w;
            try { w = (HttpWebResponse)r.GetResponse(); }
            catch (WebException e)
            {
                HttpWebResponse x = e.Response as HttpWebResponse;
                if (x == null) throw new Exception("Page inaccessible : vérifiez l'adresse et la connexion Internet.");
                int code = (int)x.StatusCode; x.Close();
                if (code == 404 || code == 410) throw new Exception("Cette page n'existe pas (erreur " + code + ").");
                throw new Exception("Ce site refuse la lecture automatique (erreur " + code + ") : ouvrez la page, copiez son texte et collez-le.");
            }
            using (w)
            {
                int code = (int)w.StatusCode;
                if (code >= 300 && code < 400)
                {
                    string l = w.Headers["Location"];
                    Uri n;
                    if (string.IsNullOrEmpty(l) || !Uri.TryCreate(u, l, out n)) throw new Exception("Page inaccessible : vérifiez l'adresse et la connexion Internet.");
                    u = n;
                    continue;
                }
                MemoryStream m = new MemoryStream(); DateTime fin = DateTime.UtcNow.AddSeconds(60);
                using (Stream s = w.GetResponseStream())
                {
                    byte[] t = new byte[65536]; int lu;
                    while ((lu = s.Read(t, 0, t.Length)) > 0)
                    {
                        m.Write(t, 0, lu);
                        if (m.Length > Max) throw new Exception("Ce document est trop lourd (12 Mo au maximum).");
                        if (DateTime.UtcNow > fin) throw new Exception("Ce site répond trop lentement.");
                    }
                }
                byte[] o = m.ToArray();
                finale = u.AbsoluteUri;
                if (o.Length > 4 && o[0] == '%' && o[1] == 'P' && o[2] == 'D' && o[3] == 'F') { type = "pdf"; contenu = Convert.ToBase64String(o); return; }
                string ct = (w.ContentType ?? "").ToLowerInvariant();
                if (ct != "" && !ct.StartsWith("text/") && ct.IndexOf("html") < 0 && ct.IndexOf("xml") < 0) throw new Exception("Cette adresse ne mène ni à une page web, ni à un PDF.");
                type = "html"; contenu = Convert.ToBase64String(Encoding.UTF8.GetBytes(Texte(o, ct)));
                return;
            }
        }
        throw new Exception("Page inaccessible : trop de redirections.");
    }

    // Jeu de caractères annoncé par le serveur, sinon par la page, sinon UTF-8
    static string Texte(byte[] o, string ct)
    {
        Match m = Regex.Match(ct, @"charset\s*=\s*[""']?([\w\-]+)");
        if (!m.Success || m.Groups[1].Value == "none") m = Regex.Match(Encoding.ASCII.GetString(o, 0, Math.Min(o.Length, 4096)), @"charset\s*=\s*[""']?([\w\-]+)", RegexOptions.IgnoreCase);
        if (m.Success) try { return Encoding.GetEncoding(m.Groups[1].Value).GetString(o); } catch (ArgumentException) { }
        return Encoding.UTF8.GetString(o);
    }
}
