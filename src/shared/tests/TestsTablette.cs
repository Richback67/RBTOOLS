// Tests de l'accès tablette : canal chiffré, appairage, limites par adresse, droits (C# 5).
using System;
using System.Collections.Generic;
using System.Collections.Specialized;
using System.IO;
using System.Net;
using System.Net.Sockets;
using System.Security.Cryptography;
using System.Text;
using System.Threading;

static partial class Tests
{
    static partial void Suite(Dictionary<string, Action> l) { l["chiffrement (RFC)"] = Vecteurs; l["canal"] = CanalTests; l["tablette"] = Tablette; l["connexions lentes"] = Lentes; l["coffre"] = CoffreTests; l["caméras et tally"] = Cameras; }

    static void Vecteurs()
    {
        Func<string, byte[]> h = Securite.DeHex;
        Vrai("X25519 RFC 7748 § 5.2 (1)", Securite.Hex(Crypto.X25519(h("a546e36bf0527c9d3b16154b82465edd62144c0ac1fc5a18506a2244ba449ac4"), h("e6db6867583030db3594c1a424b15f7c726624ec26b3353b10a903a6d0ab1c4c"))) == "c3da55379de9c6908e94ea4df28d084f32eccf03491c71f754b4075577a28552");
        Vrai("X25519 RFC 7748 § 5.2 (2)", Securite.Hex(Crypto.X25519(h("4b66e9d4d1b4673c5ad22691957d6af5c11b6421e0ea01d42ca4169e7918ba0d"), h("e5210f12786811d3f4b7959d0538ae2c31dbe7106fc03c3efc4cd549c715a493"))) == "95cbde9476e8907d7aade45cb4b873f88b595a68799fa152e6f8f7647aac7957");
        byte[] a = h("77076d0a7318a57d3c16c17251b26645df4c2f92ebc0992ac177fba51db92c2a"), b = h("5dab087e624a8a4b79e17f8b83800ee66f3bb1292618b6fd1c2f8b27ff88e0eb");
        byte[] A = Crypto.X25519(a, Crypto.Base), B = Crypto.X25519(b, Crypto.Base);
        Vrai("X25519, clés publiques (vérifiées avec OpenSSL)", Securite.Hex(A) == "f8a9535a2d2ff605e8e144d54f4ef5c62313a2055dbb21fddd3fd9c299eb015d" && Securite.Hex(B) == "de9edb7d7b7dc1b4d35b61c2ece435373f8343c85b78674dadfc7e146f882b4f");
        Vrai("secret partagé (vérifié avec OpenSSL)", Securite.Hex(Crypto.X25519(a, B)) == "ec555394277877e3ef665c2af39d396d8572f112cc8ce2af0972cb6a3989406d" && Securite.Egal(Crypto.X25519(a, B), Crypto.X25519(b, A)));
        byte[] cle = new byte[32]; for (int i = 0; i < 32; i++) cle[i] = (byte)i;
        byte[] m = Encoding.ASCII.GetBytes("Ladies and Gentlemen of the class of '99: If I could offer you only one tip for the future, sunscreen would be it."), n = h("000000000000004a00000000");
        byte[] c = Crypto.ChaCha20(cle, n, 1, m);
        Vrai("ChaCha20 RFC 8439 § 2.4.2", Securite.Hex(c) == "6e2e359a2568f98041ba0728dd0d6981e97e7aec1d4360c20a27afccfd9fae0bf91b65c5524733ab8f593dabcd62b3571639d624e65152ab8f530c359f0861d807ca0dbf500d6a6156a38e088a22b65e52bc514d16ccf806818ce91ab77937365af90bbf74a35be6b40b8eedf2785e42874d");
        Vrai("ChaCha20 aller-retour", Encoding.ASCII.GetString(Crypto.ChaCha20(cle, n, 1, c)).StartsWith("Ladies"));
        Refuse("point d'ordre faible", () => new Canal(new byte[32], new byte[0]), "refusée");
    }

    // Côté tablette du canal (même calcul que tablet.html)
    class Client
    {
        public byte[] Id, CleA, MacA, CleR, MacR, Preuve; public ulong N; public IPAddress Source = IPAddress.Loopback; public int Port;
        static byte[] Num(ulong n) { byte[] b = new byte[8]; for (int i = 7; i >= 0; i--) { b[i] = (byte)n; n >>= 8; } return b; }
        static byte[] Nonce(byte[] n) { return Crypto.Joindre(new byte[4], n); }
        public void Cles(byte[] a, byte[] A, byte[] B, byte[] id, string qr)
        {
            Id = id; byte[] sel; using (SHA256 s = SHA256.Create()) sel = s.ComputeHash(Crypto.Joindre(Encoding.ASCII.GetBytes("RBTools tablette v1"), A, B, id));
            byte[] k = Securite.Hmac(sel, Crypto.Joindre(Crypto.X25519(a, B), Encoding.ASCII.GetBytes(qr)));
            CleA = Securite.Hmac(k, "tablette chiffrement"); MacA = Securite.Hmac(k, "tablette controle"); CleR = Securite.Hmac(k, "pc chiffrement"); MacR = Securite.Hmac(k, "pc controle"); Preuve = Securite.Hmac(k, "pc preuve");
        }
        public byte[] Fermer(ulong n, string m) { byte[] t = Crypto.Joindre(Id, Num(n), Crypto.ChaCha20(CleA, Nonce(Num(n)), 1, Encoding.UTF8.GetBytes(m))); return Crypto.Joindre(t, Securite.Hmac(MacA, t)); }
        public string Ouvrir(ulong n, byte[] b)
        {
            byte[] c = Crypto.Partie(b, 0, b.Length - 32);
            return Securite.Egal(Securite.Hmac(MacR, Crypto.Joindre(Id, Num(n), c)), Crypto.Partie(b, b.Length - 32, 32)) ? Encoding.UTF8.GetString(Crypto.ChaCha20(CleR, Nonce(Num(n)), 1, c)) : null;
        }
        public byte[] Http(string chemin, byte[] corps, out int code, string methode = "POST")
        {
            using (TcpClient t = new TcpClient(new IPEndPoint(Source, 0)))
            {
                t.Connect(IPAddress.Loopback, Port); NetworkStream s = t.GetStream(); s.ReadTimeout = 25000;
                byte[] e = Encoding.ASCII.GetBytes(methode + " " + chemin + " HTTP/1.1\r\nHost: x\r\nContent-Length: " + corps.Length + "\r\n\r\n");
                s.Write(e, 0, e.Length); s.Write(corps, 0, corps.Length);
                MemoryStream m = new MemoryStream(); s.CopyTo(m); byte[] r = m.ToArray();
                string l = Encoding.GetEncoding(28591).GetString(r); code = l.Length < 12 ? 0 : int.Parse(l.Substring(9, 3)); int k = l.IndexOf("\r\n\r\n");
                return k < 0 ? new byte[0] : Crypto.Partie(r, k + 4, r.Length - k - 4);
            }
        }
        // Ouvre un canal ; renvoie "" ou le motif du refus
        public string Canal(string qr, string preuveFausse = null)
        {
            byte[] a = Securite.Alea(32), A = Crypto.X25519(a, Crypto.Base); string e = Securite.Hex(A); int code;
            string p = qr == "" ? "" : preuveFausse ?? Securite.Hex(Securite.Hmac(Encoding.ASCII.GetBytes(qr), "cle|" + e));
            IDictionary<string, object> j = (IDictionary<string, object>)Json.DeserializeObject(Encoding.UTF8.GetString(Http("/t/canal", Encoding.ASCII.GetBytes("v=1&e=" + e + "&p=" + p), out code)));
            if (code != 200) return code + " " + j["raison"];
            Cles(a, A, Securite.DeHex((string)j["e"]), Securite.DeHex((string)j["id"]), qr); N = 0;
            return Securite.Hex(Preuve) == (string)j["s"] ? "" : "preuve";
        }
        public string Appel(string chemin, string corps = "")
        {
            ulong n = ++N; int code; byte[] r = Http("/t/c", Fermer(n, chemin + "\n" + corps), out code);
            return code != 200 ? code + " " + ((IDictionary<string, object>)Json.DeserializeObject(Encoding.UTF8.GetString(r)))["raison"] : Ouvrir(n, r);
        }
    }

    static void CanalTests()
    {
        byte[] a = Securite.Alea(32), A = Crypto.X25519(a, Crypto.Base);
        Canal s = new Canal(A, Encoding.ASCII.GetBytes("abc")); Client c = new Client();
        c.Cles(a, A, s.Public, Securite.DeHex(s.Id), "abc");
        ulong n; byte[] m1 = c.Fermer(1, "bonjour é");
        Vrai("aller", Encoding.UTF8.GetString(s.Ouvrir(m1, out n)) == "bonjour é" && n == 1);
        Vrai("rejeu refusé", s.Ouvrir(m1, out n) == null);
        Vrai("retour", c.Ouvrir(1, s.Fermer(1, Encoding.UTF8.GetBytes("ok"))) == "ok" && c.Ouvrir(2, s.Fermer(1, Encoding.UTF8.GetBytes("ok"))) == null);
        for (int i = 0; i < m1.Length; i++) { byte[] x = c.Fermer(5, "abc"); if (i >= x.Length) break; x[i] ^= 1; if (s.Ouvrir(x, out n) != null) Vrai("octet " + i + " modifié", false); }
        Vrai("ordre libre", s.Ouvrir(c.Fermer(9, "x"), out n) != null && s.Ouvrir(c.Fermer(7, "x"), out n) != null && s.Ouvrir(c.Fermer(7, "x"), out n) == null);
        Vrai("numéro trop ancien", s.Ouvrir(c.Fermer(9000, "x"), out n) != null && s.Ouvrir(c.Fermer(8, "x"), out n) == null);
        Vrai("message trop court", s.Ouvrir(new byte[10], out n) == null);
        Client f = new Client(); f.Cles(a, A, s.Public, Securite.DeHex(s.Id), "autre"); Vrai("sans la bonne clé de QR code", s.Ouvrir(f.Fermer(20, "x"), out n) == null);
    }

    static TabletServer Serveur(out int port, out string cle, List<string> envois = null)
    {
        string d = Path.Combine(dossier, "tab" + Guid.NewGuid().ToString("N")); Directory.CreateDirectory(d);
        TabletServer t = new TabletServer { ToJson = o => Json.Serialize(o), Ecoute = IPAddress.Loopback, KeyFile = Path.Combine(d, "cle.txt"), Page = Encoding.UTF8.GetBytes("<html><script>1</script></html>"),
            Videohub = (h, p, c) => { if (envois != null) envois.Add(h + ":" + p + " " + c); return new { prelude = "", response = "" }; } };
        IDictionary<string, object> st = Pc(t, "/api/tab/start"); port = (int)st["port"]; cle = (string)st["key"];
        return t;
    }
    static IDictionary<string, object> Pc(TabletServer t, string chemin, string params_ = "", string corps = "")
    {
        NameValueCollection q = new NameValueCollection();
        foreach (string p in params_.Split('&')) if (p != "") q[p.Split('=')[0]] = Uri.UnescapeDataString(p.Substring(p.IndexOf('=') + 1));
        return (IDictionary<string, object>)Json.DeserializeObject(t.HandlePc(chemin, q, Encoding.UTF8.GetBytes(corps)));
    }

    static void Tablette()
    {
        int port, code; string cle; List<string> envois = new List<string>();
        TabletServer t = Serveur(out port, out cle, envois);
        try
        {
            Client a = new Client { Port = port };
            // En clair : plus rien
            Vrai("ancienne page", Encoding.UTF8.GetString(a.Http("/t/pair", Encoding.ASCII.GetBytes("key=" + cle), out code)).Contains("\"page\"") && code == 426);
            Vrai("état en clair refusé", a.Http("/t/state", new byte[0], out code) != null && code == 426);
            string page = Encoding.UTF8.GetString(a.Http("/", new byte[0], out code, "GET")); Vrai("page servie avec nonce", code == 200 && page.Contains("<script nonce=") && !page.Contains("__RBNONCE__"));
            // Clé du QR code
            Vrai("mauvaise clé", a.Canal(new string('0', 32)) == "403 cle");
            Vrai("QR code", a.Canal(cle) == ""); string r = a.Appel("/t/pair", "name=Tab<b>&dev=" + new string('a', 32));
            Vrai("appairage par QR code, sans renvoi de la clé : " + r, r.StartsWith("200") && r.Contains("Tabb") && !r.Contains(cle));
            Pc(t, "/api/tab/publish", "grid=10.0.0.5&live=gi", "{\"title\":\"x\"}");
            r = a.Appel("/t/state?since=-1"); Vrai("état reçu", r.StartsWith("200") && r.Contains("title"));
            // Labels et mode direct
            Vrai("label d'un équipement en direct, envoi non autorisé", a.Appel("/t/edit", "{\"k\":\"gi\",\"id\":\"0\",\"l\":\"X\"}").StartsWith("403"));
            Vrai("label hors direct", a.Appel("/t/edit", "{\"k\":\"go\",\"id\":\"0\",\"l\":\"X\"}").StartsWith("200"));
            Vrai("modification illisible", a.Appel("/t/edit", "gi").StartsWith("400"));
            int edits = 0; foreach (object e in (object[])Pc(t, "/api/tab/poll", "since=0")["events"]) if ((string)((IDictionary<string, object>)e)["type"] == "edit") edits++;
            Vrai("une seule modification transmise au PC", edits == 1);
            Vrai("envoi des labels refusé", a.Appel("/t/videohub", "INPUT LABELS:\n0 X").StartsWith("403") && envois.Count == 0);
            Pc(t, "/api/tab/config", "send=1");
            Vrai("label en direct, envoi autorisé", a.Appel("/t/edit", "{\"k\":\"gi\",\"id\":\"0\",\"l\":\"X\"}").StartsWith("200"));
            Vrai("envoi des labels autorisé", a.Appel("/t/videohub", "INPUT LABELS:\n0 X").StartsWith("200") && envois.Count == 1 && envois[0].StartsWith("10.0.0.5:9990"));
            Vrai("commutation toujours refusée", a.Appel("/t/route", "VIDEO OUTPUT ROUTING:\n0 1").StartsWith("403"));
            // Reconnexion de la même tablette : une seule entrée ; départ volontaire
            Client a2 = new Client { Port = port }; a2.Canal(cle); a2.Appel("/t/pair", "name=T&dev=" + new string('a', 32));
            Vrai("pas de doublon", ((object[])Pc(t, "/api/tab/status")["devices"]).Length == 1 && a.Appel("/t/state?since=-1") == "401 canal");
            Vrai("départ", a2.Appel("/t/bye").StartsWith("200") && ((object[])Pc(t, "/api/tab/status")["devices"]).Length == 0);

            // Codes faux depuis une machine : elle seule attend ; la clé et le code restent valables ailleurs
            string pin = (string)Pc(t, "/api/tab/status")["pin"], faux = pin == "111111" ? "222222" : "111111";
            Client m = new Client { Port = port, Source = IPAddress.Parse("127.0.0.2") }; string dernier = "";
            for (int i = 0; i < 8; i++) { m.Canal(""); dernier = m.Appel("/t/pair", "code=" + faux); }
            Vrai("machine bloquée : " + dernier, dernier.StartsWith("429") && dernier.Contains("attente"));
            m.Canal(""); Vrai("même le bon code attend", m.Appel("/t/pair", "code=" + pin).StartsWith("429"));
            Vrai("le code n'a pas changé", (string)Pc(t, "/api/tab/status")["pin"] == pin);
            Client b = new Client { Port = port }; b.Canal(""); r = b.Appel("/t/pair", "name=B&code=" + pin);
            Vrai("une autre tablette s'appaire pendant ce temps", r.StartsWith("200") && r.Contains(cle));
            Vrai("code à usage unique", (string)Pc(t, "/api/tab/status")["pin"] != pin);
            Vrai("la machine bloquée passe avec la clé du QR code", m.Canal(cle) == "" && m.Appel("/t/pair", "name=M").StartsWith("200"));
            // Trop de codes faux au total : le code change
            pin = (string)Pc(t, "/api/tab/status")["pin"]; faux = pin == "111111" ? "222222" : "111111";
            for (int i = 3; i < 8; i++) for (int k = 0; k < 4; k++) { Client x = new Client { Port = port, Source = IPAddress.Parse("127.0.0." + i) }; x.Canal(""); x.Appel("/t/pair", "code=" + faux); }
            Vrai("code changé après 20 essais", (string)Pc(t, "/api/tab/status")["pin"] != pin);
            // Ouvertures en rafale : limitées par machine
            Client y = new Client { Port = port, Source = IPAddress.Parse("127.0.0.9") }; string q = ""; for (int i = 0; i < 31; i++) q = y.Canal("");
            Vrai("rafale : " + q, q == "429 attente"); Vrai("les autres ne sont pas touchées", b.Appel("/t/state?since=-1").StartsWith("200"));
            // Révocation et nouveau QR code
            Pc(t, "/api/tab/newkey"); Vrai("nouveau QR code", b.Appel("/t/state?since=-1") == "401 canal" && b.Canal(cle) == "403 cle");
            Pc(t, "/api/tab/stop");
        }
        finally { Pc(t, "/api/tab/stop"); }
    }

    static void Lentes()
    {
        int port; string cle; TabletServer t = Serveur(out port, out cle);
        List<TcpClient> l = new List<TcpClient>();
        try
        {
            for (int i = 0; i < 64; i++)
            {
                TcpClient c = new TcpClient(new IPEndPoint(IPAddress.Parse("127.0.0.2"), 0));
                try { c.Connect(IPAddress.Loopback, port); byte[] b = Encoding.ASCII.GetBytes("GET / HT"); c.GetStream().Write(b, 0, b.Length); } catch (Exception) { }
                l.Add(c);
            }
            Thread.Sleep(300);
            int code; DateTime d = DateTime.UtcNow; new Client { Port = port }.Http("/", new byte[0], out code, "GET");
            Vrai("64 clients lents d'une machine, une autre est servie", code == 200 && (DateTime.UtcNow - d).TotalSeconds < 2);
            // Un octet toutes les 800 ms : l'échéance porte sur l'en-tête entier
            using (TcpClient c = new TcpClient(new IPEndPoint(IPAddress.Parse("127.0.0.3"), 0)))
            {
                c.Connect(IPAddress.Loopback, port); d = DateTime.UtcNow; bool ferme = false; NetworkStream s = c.GetStream();
                while (!ferme && (DateTime.UtcNow - d).TotalSeconds < 12) { try { s.WriteByte((byte)'A'); Thread.Sleep(800); if (c.Client.Poll(0, SelectMode.SelectRead) && c.Client.Available == 0) ferme = true; } catch (Exception) { ferme = true; } }
                double t0 = (DateTime.UtcNow - d).TotalSeconds; Vrai("goutte à goutte coupé en " + t0.ToString("0.0") + " s", ferme && t0 < 8);
            }
            int c2; new Client { Port = port, Source = IPAddress.Parse("127.0.0.2") }.Http("/", new byte[0], out c2, "GET"); Vrai("places rendues", c2 == 200);
        }
        finally { foreach (TcpClient c in l) c.Close(); Pc(t, "/api/tab/stop"); }
    }
}
