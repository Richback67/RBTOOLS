// Pont ATEM → caméras PTZ (C# 5, partagé par Windows et Mac).
// Le mélangeur ATEM diffuse à tous ses clients les réglages caméra (commandes CCdP) envoyés par un
// ATEM Camera Control Panel, ATEM Software Control ou RBMagic. Le pont les traduit pour les caméras
// qui ne reçoivent pas le contrôle caméra Blackmagic par le SDI :
//  - Panasonic (AW-UE / AW-HE…) : protocole « Integrated Camera » en HTTP (cgi-bin/aw_ptz, cgi-bin/aw_cam),
//    d'après « AW-UE150 / AW-HE145 Interface Specifications » (Panasonic, 2022).
// ID caméra ATEM = numéro d'entrée du mélangeur. Les commandes sont regroupées (seule la dernière valeur
// d'un réglage part), dédoublonnées et espacées de 130 ms par caméra, comme le demande Panasonic.
// Identifiant facultatif par caméra : authentification HTTP Basic ou Digest (négociée par la caméra).
using System;
using System.Collections.Generic;
using System.IO;
using System.Net;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;

class PtzCam
{
    public int Id;
    public string Host = "", Brand = "pana", User = "", Pass = "";
    public bool Focus, Zoom;            // mise au point et zoom : relayés seulement si cochés (le reste l'est toujours)
    // derniers réglages reçus du mélangeur (Panasonic n'a pas de gain vert : R et B sont relatifs au vert)
    public double[] Lift = { 0, 0, 0, 0 }, Gain = { 1, 1, 1, 1 };
    public int WbMode = -1;             // mode de balance des blancs envoyé (9 = VAR)
    public bool? AutoIris, AutoFocus;   // inconnus au départ
    public bool Legacy;                 // ancien jeu de commandes (gain R / B en ORI / OBI, pedestal master en OTP)
    public readonly HashSet<string> Unsupported = new HashSet<string>();   // commandes refusées par ce modèle (ER1)
    public readonly object Lk = new object();
    public readonly List<string> Order = new List<string>();
    public readonly Dictionary<string, string> Pending = new Dictionary<string, string>();   // réglage → commande
    public readonly Dictionary<string, string> Sent = new Dictionary<string, string>();      // dernière commande acceptée
    public volatile bool Stop;
}

class PtzHub
{
    public LiveHub Hub;
    readonly object lk = new object();
    // clé de la connexion ATEM → caméras reliées (par ID caméra)
    readonly Dictionary<string, Dictionary<int, PtzCam>> map = new Dictionary<string, Dictionary<int, PtzCam>>();
    static readonly Regex HostRx = new Regex(@"^[A-Za-z0-9.\-:]{1,253}$");
    const double FrameRate = 50;        // pour convertir un angle d'obturation en vitesse (ATEM en 50 Hz)

    static string B64(string s)
    {
        try { return s == null || s.Trim() == "" ? "" : Encoding.UTF8.GetString(Convert.FromBase64String(s.Trim())); } catch { return ""; }
    }

    // Configuration envoyée par l'interface : une caméra par ligne, « id|adresse|marque|options|identifiant|mot de passe »
    // (identifiant et mot de passe en base64). Options : f = mise au point, z = zoom. Remplace la configuration précédente.
    public void Configure(string atemKey, string body)
    {
        Dictionary<int, PtzCam> next = new Dictionary<int, PtzCam>();
        foreach (string raw in (body ?? "").Replace("\r", "").Split('\n'))
        {
            string[] f = raw.Trim().Split('|');
            if (f.Length < 4) continue;
            int id; if (!int.TryParse(f[0], out id) || id < 1 || id > 255) continue;
            string host = f[1].Trim(); if (host == "" || !HostRx.IsMatch(host)) continue;
            if (f[2] != "pana") continue;
            next[id] = new PtzCam { Id = id, Host = host, Brand = f[2], Focus = f[3].Contains("f"), Zoom = f[3].Contains("z"),
                                    User = f.Length > 4 ? B64(f[4]) : "", Pass = f.Length > 5 ? B64(f[5]) : "" };
        }
        lock (lk)
        {
            Dictionary<int, PtzCam> old;
            if (map.TryGetValue(atemKey, out old))
                foreach (PtzCam o in old.Values)
                {
                    PtzCam n;
                    // même caméra à la même adresse : on garde son état (valeurs relatives, file d'attente)
                    if (next.TryGetValue(o.Id, out n) && n.Host == o.Host && n.Brand == o.Brand)
                    { lock (o.Lk) { o.Focus = n.Focus; o.Zoom = n.Zoom; o.User = n.User; o.Pass = n.Pass; } next[o.Id] = o; }
                    else o.Stop = true;
                }
            if (next.Count == 0) map.Remove(atemKey); else map[atemKey] = next;
            foreach (PtzCam c in next.Values) if (old == null || !old.ContainsValue(c)) Start(atemKey, c);
        }
    }

    public void StopAll() { lock (lk) { foreach (Dictionary<int, PtzCam> m in map.Values) foreach (PtzCam c in m.Values) c.Stop = true; map.Clear(); } }

    // Commande CCdP reçue du mélangeur : caméra, catégorie, paramètre, type, puis les valeurs à partir de l'octet 16
    public void OnCcdp(string atemKey, byte[] d)
    {
        if (d.Length < 16) return;
        PtzCam c;
        lock (lk) { Dictionary<int, PtzCam> m; if (!map.TryGetValue(atemKey, out m) || !m.TryGetValue(d[0], out c)) return; }
        int cat = d[1], par = d[2], type = d[3];
        List<double> v = new List<double>();
        for (int o = 16; o < d.Length && v.Count < 4; )
        {
            if (type == 1) { v.Add((sbyte)d[o]); o += 1; }
            else if (type == 3) { if (o + 3 >= d.Length) break; v.Add((d[o] << 24) | (d[o + 1] << 16) | (d[o + 2] << 8) | d[o + 3]); o += 4; }
            else if (type == 2 || type == 128) { if (o + 1 >= d.Length) break; short s = (short)((d[o] << 8) | d[o + 1]); v.Add(type == 128 ? s / 2048.0 : s); o += 2; }
            else break;
        }
        if (c.Brand == "pana") lock (c.Lk) Panasonic(c, cat, par, v);
    }

    // ---------- Panasonic : traduction ----------
    static string H(int v, int digits, int min, int max) { return Math.Max(min, Math.Min(max, v)).ToString("X" + digits); }
    static int Lens(double v) { return 0x555 + (int)Math.Round(Math.Max(0, Math.Min(1, v)) * 0xAAA); }   // 555h → FFFh
    static int Clamp(double v, int lim) { return (int)Math.Max(-lim, Math.Min(lim, Math.Round(v))); }
    static readonly int[] ShutterSteps = { 60, 100, 120, 250, 500, 1000, 2000, 4000, 8000, 10000 };   // pas communs à tous les formats

    void Panasonic(PtzCam c, int cat, int par, List<double> v)
    {
        double a = v.Count > 0 ? v[0] : 0;
        switch (cat * 100 + par)
        {
            // --- Objectif ---
            case 3:     // iris (0 = fermé, 1 = ouvert) : passe l'iris en manuel
                if (v.Count < 1) return;
                if (c.AutoIris != false) { Q(c, "ptz:#D3", "0"); c.AutoIris = false; }
                Q(c, "ptz:#AXI", H(Lens(a), 3, 0x555, 0xFFF)); break;
            case 5: Q(c, "ptz:#D3", "1"); c.AutoIris = true; break;          // iris auto
            case 0:     // mise au point (0 = près, 1 = loin)
                if (!c.Focus || v.Count < 1) return;
                if (c.AutoFocus != false) { Q(c, "ptz:#D1", "0"); c.AutoFocus = false; }
                Q(c, "ptz:#AXF", H(Lens(a), 3, 0x555, 0xFFF)); break;
            case 1: if (c.Focus) { Q(c, "ptz:#D1", "1"); c.AutoFocus = true; } break;   // mise au point auto
            case 8: if (c.Zoom && v.Count >= 1) Q(c, "ptz:#AXZ", H(Lens(a), 3, 0x555, 0xFFF)); break;   // zoom (0 = grand angle)
            case 9: if (c.Zoom && v.Count >= 1) Q(c, "ptz:#Z", (50 + Clamp(a * 49, 49)).ToString("D2")); break;   // zoom continu (vitesse)

            // --- Capteur ---
            case 113: if (v.Count >= 1) Gain(c, a); break;                     // gain en dB
            case 101: if (v.Count >= 1 && a > 0) Gain(c, 6 * Math.Log(a, 2)); break;   // gain ISO (anciens mélangeurs : 1, 2, 4… = 0, 6, 12 dB)
            case 102:   // balance des blancs (K) : mode VAR, température libre 2000 → 15000 K
                if (v.Count < 1) return;
                if (c.WbMode != 9) { Q(c, "cam:OAW:", "9"); c.WbMode = 9; }
                Q(c, "cam:OSI:20:", H((int)Math.Round(a), 5, 2000, 15000)); break;
            case 103:   // balance des blancs auto (AWB) : mode AWB A puis exécution
                Q(c, "cam:OAW:", "1"); c.WbMode = 1; Q(c, "cam:OWS", "", true); break;
            case 105: if (v.Count >= 1 && a > 0) Shutter(c, 1e6 / a); break;  // temps d'exposition (µs)
            case 112: if (v.Count >= 1) Shutter(c, a); break;                  // vitesse d'obturation (1/x)
            case 111: if (v.Count >= 1 && a > 0) Shutter(c, FrameRate * 36000 / a); break;   // angle d'obturation (× 100)
            case 116:   // filtre ND (diaphs) : traversant, 1/4 (2), 1/16 (4), 1/64 (6)
                if (v.Count >= 1) Q(c, "cam:OFT:", (a < 1 ? 0 : a < 3 ? 1 : a < 5 ? 2 : 3).ToString()); break;

            // --- Correction couleur ---
            case 800: if (v.Count >= 4) { for (int i = 0; i < 4; i++) c.Lift[i] = v[i]; Lift(c); } break;   // lift R, V, B, luminance
            case 802: if (v.Count >= 4) { for (int i = 0; i < 4; i++) c.Gain[i] = v[i]; GainRb(c); } break;  // gain R, V, B
            case 801:   // gamma (luminance) → gamma master 0,30 → 0,75 (0,45 au neutre), pas de 0,01
                if (v.Count >= 4) Q(c, "cam:OSA:6A:", H(0x80 + (int)Math.Round((0.45 + v[3] * 0.1 - 0.55) * 100), 2, 0x67, 0x94)); break;
            case 804:   // contraste → black gamma (plus de contraste = noirs plus denses), -8 → +8
                if (v.Count >= 2) Q(c, "cam:OSA:07:", H(0x80 + Clamp((1 - v[1]) * 16, 8), 2, 0x78, 0x88)); break;
            case 806:   // teinte et saturation → phase chroma (-31 → +31) et niveau de chroma (OFF, -99 % → +99 %)
                if (v.Count < 2) return;
                Q(c, "cam:OSJ:0B:", H(0x80 + Clamp(v[0] * 31, 31), 2, 0x61, 0x9F));
                Q(c, "cam:OSD:B0:", v[1] < 0.005 ? "00" : H(0x80 + Clamp((v[1] - 1) * 100, 99), 2, 0x1D, 0xE3)); break;
            case 807:   // réinitialisation de la couleur
                c.Lift = new double[] { 0, 0, 0, 0 }; c.Gain = new double[] { 1, 1, 1, 1 }; Lift(c); GainRb(c);
                Q(c, "cam:OSA:6A:", "76"); Q(c, "cam:OSA:07:", "80"); Q(c, "cam:OSJ:0B:", "80"); Q(c, "cam:OSD:B0:", "80"); break;
        }
    }

    // gain : 05h = -3 dB, 08h = 0 dB, 1 pas par dB, 32h = 42 dB (au-delà de 36 dB, Super Gain doit être actif)
    static void Gain(PtzCam c, double db) { Q(c, "cam:OGU:", H(0x08 + Clamp(db, 42), 2, 0x05, 0x32)); }

    // obturation : coupée (≤ 1/50), pas standard, ou synchro scan au dixième de Hz (jusqu'à 7200 Hz)
    static void Shutter(PtzCam c, double s)
    {
        if (s <= 0) return;
        if (s <= 50.5) { Q(c, "cam:OSJ:03:", "0"); return; }
        foreach (int st in ShutterSteps)
            if (Math.Abs(s - st) <= st * 0.03) { Q(c, "cam:OSJ:03:", "1"); Q(c, "cam:OSJ:06:", H(st, 4, 1, 0x2710)); return; }
        Q(c, "cam:OSJ:03:", "2"); Q(c, "cam:OSJ:09:", H((int)Math.Round(Math.Min(s, 7200) * 10), 5, 0, 0x186A0));
    }

    // lift → pedestal R, V, B (-100 → +100, centre 096h) et master (-200 → +200, centre 800h)
    static void Lift(PtzCam c)
    {
        double[] l = c.Lift;
        Q(c, "cam:ORP:", H(0x96 + Clamp(l[0] * 200, 100), 3, 0x32, 0xFA));
        Q(c, "cam:OSJ:10:", H(0x96 + Clamp(l[1] * 200, 100), 3, 0x32, 0xFA));
        Q(c, "cam:OBP:", H(0x96 + Clamp(l[2] * 200, 100), 3, 0x32, 0xFA));
        if (c.Legacy) Q(c, "cam:OTP:", H(0x96 + Clamp(l[3] * 300, 150), 3, 0, 0x12C));
        else Q(c, "cam:OSJ:0F:", H(0x800 + Clamp(l[3] * 400, 200), 3, 0x738, 0x8C8));
    }

    // gain couleur → gain R et B relatifs au vert (-200 → +200, centre 800h ; ancien jeu ORI / OBI : centre 096h)
    static void GainRb(PtzCam c)
    {
        double[] g = c.Gain; if (g[1] < 0.01) return;
        double r = g[0] / g[1] - 1, b = g[2] / g[1] - 1;
        if (c.Legacy) { Q(c, "cam:ORI:", H(0x96 + Clamp(r * 300, 150), 3, 0, 0x12C)); Q(c, "cam:OBI:", H(0x96 + Clamp(b * 300, 150), 3, 0, 0x12C)); }
        else { Q(c, "cam:OSG:39:", H(0x800 + Clamp(r * 400, 200), 3, 0x738, 0x8C8)); Q(c, "cam:OSG:3A:", H(0x800 + Clamp(b * 400, 200), 3, 0x738, 0x8C8)); }
    }

    // ---------- File d'envoi par caméra (appelée sous c.Lk) ----------
    // slot : commande sans sa valeur (« cam:OGU: », « ptz:#AXI ») ; force : renvoyer même si la valeur n'a pas changé
    static void Q(PtzCam c, string slot, string val, bool force = false)
    {
        if (c.Unsupported.Contains(slot)) return;
        string cmd = slot + val, last;
        if (!force && !c.Pending.ContainsKey(slot) && c.Sent.TryGetValue(slot, out last) && last == cmd) return;
        if (!c.Pending.ContainsKey(slot)) c.Order.Add(slot);
        c.Pending[slot] = cmd;
        Monitor.PulseAll(c.Lk);
    }

    void Start(string atemKey, PtzCam c)
    {
        Thread t = new Thread(() => Worker(atemKey, c)); t.IsBackground = true; t.Name = "ptz " + c.Host; t.Start();
    }

    void Worker(string atemKey, PtzCam c)
    {
        while (!c.Stop)
        {
            string cmd, slot, user, pass;
            lock (c.Lk)
            {
                while (c.Order.Count == 0 && !c.Stop) Monitor.Wait(c.Lk, 500);
                if (c.Stop) return;
                slot = c.Order[0]; c.Order.RemoveAt(0);
                cmd = c.Pending[slot]; c.Pending.Remove(slot);
                user = c.User; pass = c.Pass;
            }
            string err = null, res = ""; int wait = 130;
            try { res = Get(c.Host, cmd, user, pass).Trim(); }
            catch (Exception e) { err = e.Message; wait = 1000; }   // caméra injoignable : on ralentit
            lock (c.Lk)
            {
                if (err == null && res.StartsWith("ER1"))
                {
                    // commande inconnue de ce modèle : ancien jeu de commandes si possible, sinon on ne la renvoie plus
                    if (!c.Legacy && (slot == "cam:OSG:39:" || slot == "cam:OSG:3A:" || slot == "cam:OSJ:0F:"))
                    { c.Legacy = true; err = "ancien modèle, commandes ORI / OBI / OTP"; Lift(c); GainRb(c); }
                    else { c.Unsupported.Add(slot); err = "non pris en charge par ce modèle (" + res + ")"; }
                }
                else if (err == null && res.StartsWith("ER2"))   // caméra occupée : on réessaie, sauf si une valeur plus récente attend
                { err = "caméra occupée, nouvel essai"; if (!c.Pending.ContainsKey(slot)) { c.Order.Add(slot); c.Pending[slot] = cmd; } wait = 300; }
                else if (err == null && res.StartsWith("ER")) err = "valeur refusée (" + res + ")";
                if (err == null) c.Sent[slot] = cmd; else c.Sent.Remove(slot);
            }
            if (Hub != null) Hub.Emit(atemKey, "ptz", c.Id + "\t" + c.Host + "\t" + cmd.Substring(4) + "\t" + (err ?? ""));
            Thread.Sleep(wait);
        }
    }

    // « ptz:#AXI800 » → http://hôte/cgi-bin/aw_ptz?cmd=%23AXI800&res=1 ; « cam:OGU:08 » → cgi-bin/aw_cam
    static string Get(string host, string cmd, string user, string pass)
    {
        string url = "http://" + host + "/cgi-bin/" + (cmd.StartsWith("ptz:") ? "aw_ptz" : "aw_cam") + "?cmd=" + cmd.Substring(4).Replace("#", "%23") + "&res=1";
        HttpWebRequest rq = (HttpWebRequest)WebRequest.Create(url);
        rq.Timeout = 1500; rq.ReadWriteTimeout = 1500; rq.Proxy = null; rq.KeepAlive = true;
        if (!string.IsNullOrEmpty(user))
        {
            // Basic ou Digest, selon ce que la caméra demande
            CredentialCache cc = new CredentialCache(); NetworkCredential nc = new NetworkCredential(user, pass ?? "");
            Uri u = new Uri("http://" + host + "/");
            cc.Add(u, "Digest", nc); cc.Add(u, "Basic", nc);
            rq.Credentials = cc; rq.PreAuthenticate = true;
        }
        try
        {
            using (HttpWebResponse r = (HttpWebResponse)rq.GetResponse())
            using (StreamReader sr = new StreamReader(r.GetResponseStream(), Encoding.ASCII)) return sr.ReadToEnd();
        }
        catch (WebException e)
        {
            HttpWebResponse r = e.Response as HttpWebResponse;
            if (r != null && r.StatusCode == HttpStatusCode.Unauthorized)
                throw new Exception(string.IsNullOrEmpty(user) ? "la caméra demande un identifiant" : "identifiant ou mot de passe refusé par la caméra");
            if (r != null) throw new Exception("HTTP " + (int)r.StatusCode);
            throw new Exception("caméra injoignable (" + e.Status + ")");
        }
    }

    // Actions directes depuis l'interface (sans attendre le mélangeur). Corps : adresse, marque, identifiant (base64),
    // mot de passe (base64), action : test (lit le modèle), awb (balance des blancs auto), abb (balance des noirs auto)
    public string Direct(string body)
    {
        string[] f = (body ?? "").Replace("\r", "").Split('\n');
        string host = f.Length > 0 ? f[0].Trim() : "", user = f.Length > 2 ? B64(f[2]) : "", pass = f.Length > 3 ? B64(f[3]) : "", act = f.Length > 4 ? f[4].Trim() : "test";
        if (host == "" || !HostRx.IsMatch(host)) throw new Exception("Adresse IP invalide");
        if (act == "test")
        {
            string r = Get(host, "cam:QID", user, pass).Trim();
            if (r.StartsWith("OID:")) return r.Substring(4);
            throw new Exception("Réponse inattendue : " + (r.Length > 60 ? r.Substring(0, 60) : r));
        }
        if (act != "awb" && act != "abb") throw new Exception("Action inconnue");
        if (act == "awb") Get(host, "cam:OAW:1", user, pass);   // AWB A : l'exécution AWB n'agit pas en ATW ni en VAR
        string res = Get(host, act == "awb" ? "cam:OWS" : "cam:OAS", user, pass).Trim();
        if (res.StartsWith("ER")) throw new Exception("refusé par la caméra (" + res + (act == "awb" ? ", AWB indisponible en mode nuit" : "") + ")");
        // la caméra a changé de mode de balance des blancs : le pont devra repasser en VAR au prochain réglage de température
        lock (lk) foreach (Dictionary<int, PtzCam> m in map.Values) foreach (PtzCam c in m.Values)
            if (c.Host == host) lock (c.Lk) { if (act == "awb") { c.WbMode = 1; c.Sent.Remove("cam:OAW:"); } }
        return act == "awb" ? "Balance des blancs faite" : "Balance des noirs lancée";
    }
}
