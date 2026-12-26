// Tests du coffre des mots de passe et des envois aux caméras (C# 5). Lancement : src\shared\tests\lancer-tests.ps1
using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Net;
using System.Net.Security;
using System.Net.Sockets;
using System.Security.Authentication;
using System.Security.Cryptography;
using System.Security.Cryptography.X509Certificates;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;

static partial class Tests
{
    static string B(string s) { return Convert.ToBase64String(Encoding.UTF8.GetBytes(s)); }

    static void CoffreTests()
    {
        string d = Path.Combine(dossier, "coffre"); Directory.CreateDirectory(d);
        byte[] sel = Encoding.UTF8.GetBytes("RBTools coffre v1");
        Coffre.Chiffrer = b => ProtectedData.Protect(b, sel, DataProtectionScope.CurrentUser);
        Coffre.Dechiffrer = b => ProtectedData.Unprotect(b, sel, DataProtectionScope.CurrentUser);
        Coffre.Demarrer(d);
        string r1 = Securite.Hex(Securite.Alea(16)), r2 = Securite.Hex(Securite.Alea(16)), secret = "FAUX-secret-é|\n-123", f = Path.Combine(d, "coffre.dat");
        Coffre.Ecrire(r1 + "|" + B("aw|10.0.0.1") + "|" + B(secret) + "\n" + r2 + "|" + B("wp|10.0.0.9") + "|" + B("FAUSSE-CLE"));
        string brut = File.ReadAllText(f), octets = Encoding.UTF8.GetString(Convert.FromBase64String(brut));
        Vrai("rien de lisible dans le fichier", new[] { "FAUX", "FAUSSE", r1, B(secret), "10.0.0.1" }.All(x => !brut.Contains(x) && !octets.Contains(x)));
        Coffre.Demarrer(d);   // relancement
        Vrai("secret relu", Coffre.Lire(r1 + "|" + B("aw|10.0.0.1")) == r1 + "|" + B(secret) + "\n");
        Vrai("autre appareil : refusé", Coffre.Lire(r1 + "|" + B("aw|10.0.0.66")) == "" && Coffre.Lire(r1) == "" && Coffre.Lire(r1 + "|") == "");
        Vrai("référence inconnue", Coffre.Lire(Securite.Hex(Securite.Alea(16)) + "|" + B("aw|10.0.0.1")) == "");
        Coffre.Ecrire(r1 + "|" + B("aw|10.0.0.66") + "|" + B("vol"));
        Vrai("une référence ne se réécrit pas", Coffre.Lire(r1 + "|" + B("aw|10.0.0.1")) == r1 + "|" + B(secret) + "\n");
        Refuse("référence mal formée", () => Coffre.Ecrire("../x|" + B("a") + "|" + B("b")), "invalide");
        Refuse("secret trop long", () => Coffre.Ecrire(Securite.Hex(Securite.Alea(16)) + "|" + B("a") + "|" + B(new string('x', 5000))), "trop long");
        Coffre.Max = 3;
        for (int i = 0; i < 5; i++) Coffre.Ecrire(Securite.Hex(Securite.Alea(16)) + "|" + B("a") + "|" + B("b" + i));
        Coffre.Max = 4000;
        Vrai("taille bornée", Encoding.UTF8.GetString(Coffre.Dechiffrer(Convert.FromBase64String(File.ReadAllText(f)))).Split('\n').Length == 4);
        File.WriteAllText(f, "AAAA"); Coffre.Demarrer(d);
        Vrai("coffre illisible : mis de côté", Coffre.Lire(r1 + "|" + B("aw|10.0.0.1")) == "" && File.ReadAllText(f + ".illisible") == "AAAA");
        Coffre.Ecrire(r1 + "|" + B("aw|10.0.0.1") + "|" + B("neuf"));
        Vrai("coffre reparti", Coffre.Lire(r1 + "|" + B("aw|10.0.0.1")) != "");
    }

    // Fausse caméra Panasonic : garde tout ce qu'elle reçoit. mode : libre, basic, digest ; cert : HTTPS
    class Camera : IDisposable
    {
        readonly TcpListener l = new TcpListener(IPAddress.Loopback, 0); readonly string mode; readonly X509Certificate2 cert; volatile bool fini;
        public readonly List<string> Recu = new List<string>(); public readonly string Hote;
        public Camera(string m, X509Certificate2 c = null)
        {
            mode = m; cert = c; l.Start(); Hote = "127.0.0.1:" + ((IPEndPoint)l.LocalEndpoint).Port;
            new Thread(() => { while (!fini) try { TcpClient t = l.AcceptTcpClient(); new Thread(() => Servir(t)) { IsBackground = true }.Start(); } catch (Exception) { } }) { IsBackground = true }.Start();
        }
        public void Dispose() { fini = true; l.Stop(); }
        public string Tout { get { lock (Recu) return string.Join("\n", Recu); } }
        void Servir(TcpClient t)
        {
            try
            {
                using (t)
                {
                    Stream s = t.GetStream();
                    if (cert != null) { SslStream x = new SslStream(s); x.AuthenticateAsServer(cert, false, SslProtocols.Tls12, false); s = x; }
                    StreamReader r = new StreamReader(s, Encoding.ASCII);
                    for (;;)
                    {
                        string q = "", h; while (!string.IsNullOrEmpty(h = r.ReadLine())) q += h + "\n";
                        if (q == "") return;
                        lock (Recu) Recu.Add(q);
                        bool bon = mode == "libre" || Regex.IsMatch(q, @"^Authorization: " + mode, RegexOptions.IgnoreCase | RegexOptions.Multiline);
                        string corps = bon ? "OID:AW-UE150" : "non";
                        byte[] o = Encoding.ASCII.GetBytes("HTTP/1.1 " + (bon ? "200 OK" : "401 Unauthorized") + "\r\n" + (bon ? "" : mode == "basic" ? "WWW-Authenticate: Basic realm=\"cam\"\r\n" : "WWW-Authenticate: Digest realm=\"cam\", nonce=\"abc123\", qop=\"auth\"\r\n") + "Content-Type: text/plain\r\nContent-Length: " + corps.Length + "\r\n\r\n" + corps);
                        s.Write(o, 0, o.Length); s.Flush();
                    }
                }
            }
            catch (Exception) { }
        }
    }
    static X509Certificate2 CertificatEssai(string nom)
    {
        using (RSA k = RSA.Create(2048))
        {
            CertificateRequest q = new CertificateRequest("CN=" + nom, k, HashAlgorithmName.SHA256, RSASignaturePadding.Pkcs1);
            using (X509Certificate2 c = q.CreateSelfSigned(DateTimeOffset.UtcNow.AddDays(-1), DateTimeOffset.UtcNow.AddDays(1))) return new X509Certificate2(c.Export(X509ContentType.Pfx, "x"), "x");
        }
    }
    static string Empreinte(X509Certificate2 c) { using (SHA256 h = SHA256.Create()) return Securite.Hex(h.ComputeHash(c.RawData)); }

    static void Cameras()
    {
        const string U = "admin", P = "FAUX-mdp-42"; string basic = B(U + ":" + P);
        Action<string, Camera> muet = (n, c) => Vrai(n + " : ni identifiant ni mot de passe reçus", c.Recu.Count > 0 && c.Tout.IndexOf("Authorization", StringComparison.OrdinalIgnoreCase) < 0 && !c.Tout.Contains(P) && !c.Tout.Contains(basic));
        using (Camera c = new Camera("libre")) { Vrai("HTTP sans identifiant", PtzHub.Get(c.Hote, "cam:QID", "", "", "", "") == "OID:AW-UE150"); Vrai("HTTP, caméra ouverte", PtzHub.Get(c.Hote, "ptz:#GI", U, P, "", "") == "OID:AW-UE150" && c.Tout.Contains("aw_ptz?cmd=%23GI&res=1")); muet("HTTP libre", c); }
        foreach (string m in new[] { "basic", "digest" })
            using (Camera c = new Camera(m)) { Refuse("HTTP " + m + " : refusé", () => PtzHub.Get(c.Hote, "cam:QID", U, P, "", ""), "n'envoie pas en HTTP"); muet("HTTP " + m, c); }
        using (Camera c = new Camera("basic")) { Refuse("HTTP Digest choisi, caméra en Basic", () => PtzHub.Get(c.Hote, "cam:QID", U, P, "digest", ""), "Basic"); muet("Basic refusé", c); }
        using (Camera c = new Camera("digest")) { Vrai("HTTP Digest choisi", PtzHub.Get(c.Hote, "cam:QID", U, P, "digest", "") == "OID:AW-UE150"); Vrai("mot de passe absent en Digest", c.Tout.Contains("Digest") && !c.Tout.Contains(P) && !c.Tout.Contains(basic)); }
        X509Certificate2 k1 = CertificatEssai("camera"), k2 = CertificatEssai("intrus"); string e1 = Empreinte(k1);
        foreach (string m in new[] { "basic", "digest" })
            using (Camera c = new Camera(m, k1))
            {
                Refuse("HTTPS " + m + ", certificat inconnu", () => PtzHub.Get(c.Hote, "cam:QID", U, P, "https", ""), e1);
                Vrai("rien envoyé avant d'accepter le certificat", c.Recu.Count == 0);
                Vrai("HTTPS " + m + ", certificat accepté", PtzHub.Get(c.Hote, "cam:QID", U, P, "https", e1) == "OID:AW-UE150");
            }
        using (Camera c = new Camera("basic", k2)) { Refuse("certificat remplacé", () => PtzHub.Get(c.Hote, "cam:QID", U, P, "https", e1), "a changé"); Vrai("rien envoyé à l'intrus", c.Recu.Count == 0); }
        // le tally Panasonic passe par la même liaison
        TallyHub t = new TallyHub();
        using (Camera c = new Camera("basic")) { Refuse("tally en HTTP", () => t.TestColor("x", "id|" + c.Hote + "|aw|0|0|1|r|0|" + B("n") + "|" + B(U) + "|" + B(P) + "||\n1"), "n'envoie pas en HTTP"); muet("tally HTTP", c); }
    }
}
