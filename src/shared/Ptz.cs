// Pont ATEM → caméras PTZ (C# 5, partagé par Windows et Mac).
// Le mélangeur ATEM diffuse à tous ses clients les réglages caméra (commandes CCdP) envoyés par un
// ATEM Camera Control Panel, ATEM Software Control ou RBMagic. Le pont les traduit pour les caméras
// qui ne reçoivent pas le contrôle caméra Blackmagic par le SDI :
//  - Panasonic (AW-UE / AW-HE…) : protocole « Integrated Camera » en HTTP (cgi-bin/aw_ptz, cgi-bin/aw_cam),
//    d'après « AW-UE150 / AW-HE145 Interface Specifications » (Panasonic, 2022).
//  - Sony (BRC / SRG) : VISCA over IP (UDP 52381), d'après « VISCA Command List E-042-100-12 »
//    (BRC-X400 / SRG-X400 / SRG-X120, Sony 2019). Pas de température de couleur ni de pedestal R / B en VISCA :
//    la température choisit le préréglage intérieur / extérieur, le gain couleur R / B passe en balance manuelle.
// ID caméra ATEM = numéro d'entrée du mélangeur. Les commandes sont regroupées (seule la dernière valeur
// d'un réglage part), dédoublonnées et espacées par caméra (130 ms Panasonic, réponse attendue en VISCA).
// Identifiant facultatif par caméra (Panasonic) : envoyé en HTTPS seulement, ou en HTTP Digest sur choix explicite (voir Get).
using System;
using System.Collections.Generic;
using System.IO;
using System.Net;
using System.Net.Sockets;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;

class PtzCam
{
    public int Id;
    public string Host = "", Brand = "pana", User = "", Pass = "";
    public string Lien = "", Cert = "";  // liaison HTTP et certificat accepté, voir PtzHub.Get
    public bool Focus, Zoom;            // mise au point et zoom : relayés seulement si cochés (le reste l'est toujours)
    // derniers réglages reçus du mélangeur (Panasonic n'a pas de gain vert : R et B sont relatifs au vert)
    public double[] Lift = { 0, 0, 0, 0 }, Gain = { 1, 1, 1, 1 };
    public int WbMode = -1;             // mode de balance des blancs envoyé (9 = VAR)
    public bool? AutoIris, AutoFocus;   // inconnus au départ
    public DateTime LastIris;           // dernier réglage d'iris reçu
    public bool Legacy;                 // ancien jeu de commandes (gain R / B en ORI / OBI, pedestal master en OTP)
    public readonly HashSet<string> Unsupported = new HashSet<string>();   // commandes refusées par ce modèle (ER1)
    public readonly object Lk = new object();
    public readonly List<string> Order = new List<string>();
    public readonly Dictionary<string, string> Pending = new Dictionary<string, string>();   // réglage → commande
    public readonly Dictionary<string, string> Sent = new Dictionary<string, string>();      // dernière commande acceptée
    public ViscaIp Visca;               // Sony : liaison UDP ouverte par le fil d'envoi
    public readonly Dictionary<string, int> Busy = new Dictionary<string, int>();   // essais refusés « occupée » par réglage
    public volatile bool Stop;
}

// VISCA over IP (Sony) : en-tête de 8 octets (type, longueur, numéro de séquence) puis le paquet VISCA.
// Une commande reçoit ACK (90 4z FF) puis fin d'exécution (90 5z FF) ou une erreur (90 6z ee FF).
class ViscaIp : IDisposable
{
    readonly UdpClient u = new UdpClient();
    uint seq; bool reset;
    public ViscaIp(string host) { u.Client.ReceiveTimeout = 700; u.Connect(host, 52381); }
    public void Dispose() { try { u.Close(); } catch { } }

    public static byte[] Hex(string s)
    {
        string[] p = s.Trim().Split(new[] { ' ' }, StringSplitOptions.RemoveEmptyEntries);
        byte[] b = new byte[p.Length]; for (int i = 0; i < p.Length; i++) b[i] = Convert.ToByte(p[i], 16); return b;
    }

    // inquiry : requête d'information (01 10) au lieu d'une commande (01 00). Renvoie le paquet de réponse VISCA.
    public byte[] Send(byte[] pl, bool inquiry)
    {
        if (!reset) { reset = true; seq = 0; try { Exchange(0x02, 0x00, new byte[] { 0x01 }); } catch { } }   // remise à zéro de la séquence
        byte[] p = Exchange(0x01, inquiry ? (byte)0x10 : (byte)0x00, pl);
        if (p.Length >= 2 && p[0] == 0x0F) { reset = false; throw new Exception("erreur de séquence VISCA, nouvel essai"); }
        return p;
    }

    byte[] Exchange(byte t0, byte t1, byte[] pl)
    {
        seq++;
        byte[] m = new byte[8 + pl.Length];
        m[0] = t0; m[1] = t1; m[2] = (byte)(pl.Length >> 8); m[3] = (byte)pl.Length;
        m[4] = (byte)(seq >> 24); m[5] = (byte)(seq >> 16); m[6] = (byte)(seq >> 8); m[7] = (byte)seq;
        Buffer.BlockCopy(pl, 0, m, 8, pl.Length);
        u.Send(m, m.Length);
        DateTime end = DateTime.UtcNow.AddMilliseconds(1500);
        while (DateTime.UtcNow < end)
        {
            IPEndPoint ep = null; byte[] r;
            try { r = u.Receive(ref ep); }
            catch (SocketException) { throw new Exception("pas de réponse VISCA (UDP 52381)"); }
            if (r.Length < 9) continue;
            uint rs = ((uint)r[4] << 24) | ((uint)r[5] << 16) | ((uint)r[6] << 8) | r[7];
            if (rs != seq) continue;                         // réponse en retard à un message précédent
            byte[] p = new byte[r.Length - 8]; Buffer.BlockCopy(r, 8, p, 0, p.Length);
            if (r[0] == 0x02) return p;                      // réponse de contrôle
            if (p.Length >= 2 && (p[1] & 0xF0) == 0x40) continue;   // ACK : on attend la fin d'exécution
            return p;
        }
        throw new Exception("pas de fin d'exécution VISCA");
    }
}

class PtzHub
{
    public LiveHub Hub;
    readonly object lk = new object();
    // clé de la connexion ATEM → caméras reliées (par ID caméra)
    readonly Dictionary<string, Dictionary<int, PtzCam>> map = new Dictionary<string, Dictionary<int, PtzCam>>();
    static readonly Regex HostRx = new Regex(@"^[A-Za-z0-9.\-:]{1,253}$");
    static readonly Regex ErrRx = new Regex(@"^[Ee][Rr]?([1-3])");
    const double FrameRate = 50;        // pour convertir un angle d'obturation en vitesse (ATEM en 50 Hz)

    static string B64(string s)
    {
        try { return s == null || s.Trim() == "" ? "" : Encoding.UTF8.GetString(Convert.FromBase64String(s.Trim())); } catch { return ""; }
    }

    // Configuration envoyée par l'interface : une caméra par ligne, « id|adresse|marque|options|identifiant|mot de passe|liaison|certificat »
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
            if (f[2] != "pana" && f[2] != "sony") continue;
            next[id] = new PtzCam { Id = id, Host = host, Brand = f[2], Focus = f[3].Contains("f"), Zoom = f[3].Contains("z"),
                                    User = f.Length > 4 ? B64(f[4]) : "", Pass = f.Length > 5 ? B64(f[5]) : "",
                                    Lien = f.Length > 6 ? f[6].Trim() : "", Cert = f.Length > 7 ? f[7].Trim() : "" };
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
                    { lock (o.Lk) { o.Focus = n.Focus; o.Zoom = n.Zoom; o.User = n.User; o.Pass = n.Pass; o.Lien = n.Lien; o.Cert = n.Cert; } next[o.Id] = o; }
                    else o.Stop = true;
                }
            if (next.Count == 0) map.Remove(atemKey); else map[atemKey] = next;
            foreach (PtzCam c in next.Values) if (old == null || !old.ContainsValue(c)) Start(atemKey, c);
        }
    }

    public void StopAll() { lock (lk) { foreach (Dictionary<int, PtzCam> m in map.Values) foreach (PtzCam c in m.Values) c.Stop = true; map.Clear(); } }

    // Type de donnée des paramètres du protocole Blackmagic Camera Control (0 = aucun, 1 = int8, 2 = int16, 3 = int32, 128 = virgule fixe 5.11).
    // Sert en priorité : l'octet de type de la commande CCdP n'est pas au même endroit selon les versions du mélangeur.
    static int KnownType(int cat, int par)
    {
        if (cat == 0) return par == 1 || par == 5 || par == 6 ? 0 : par == 4 ? 2 : 128;   // objectif : virgule fixe, auto = sans valeur, iris par crans = int16
        if (cat == 8) return par == 7 ? 0 : 128;                            // correction couleur
        if (cat == 1)
            switch (par)
            {
                case 1: case 13: return 1;                                  // gain (ISO ancien), gain en dB
                case 2: return 2;                                           // balance des blancs K, teinte
                case 3: return 0;                                           // AWB
                case 5: case 11: case 12: case 14: return 3;                // exposition µs, angle, vitesse, ISO
                case 16: return 128;                                        // filtre ND
            }
        return -1;
    }
    static bool ValidType(int t) { return t == 0 || t == 1 || t == 2 || t == 3 || t == 128; }

    readonly Dictionary<string, DateTime> lastIn = new Dictionary<string, DateTime>();

    // Commande CCdP reçue du mélangeur : caméra, catégorie, paramètre, puis les valeurs à partir de l'octet 16
    public void OnCcdp(string atemKey, byte[] d)
    {
        if (d.Length < 16) return;
        int cat = d[1], par = d[2], type = KnownType(cat, par);
        if (type < 0) type = ValidType(d[3]) && d[3] != 0 ? d[3] : ValidType(d[4]) ? d[4] : d[3];
        List<double> v = new List<double>();
        // nombre de valeurs annoncé (comme dans CCmd : int8 en 7, int16 / virgule fixe en 9, int32 en 11), sinon jusqu'à 4
        int cnt = type == 1 ? d[7] : type == 3 ? d[11] : d[9]; if (cnt < 1 || cnt > 4) cnt = 4;
        for (int o = 16; o < d.Length && v.Count < cnt && type != 0; )
        {
            if (type == 1) { v.Add((sbyte)d[o]); o += 1; }
            else if (type == 3) { if (o + 3 >= d.Length) break; v.Add((d[o] << 24) | (d[o + 1] << 16) | (d[o + 2] << 8) | d[o + 3]); o += 4; }
            else if (type == 2 || type == 128) { if (o + 1 >= d.Length) break; short s = (short)((d[o] << 8) | d[o + 1]); v.Add(type == 128 ? s / 2048.0 : s); o += 2; }
            else break;
        }
        PtzCam c = null;
        lock (lk) { Dictionary<int, PtzCam> m; if (map.TryGetValue(atemKey, out m)) m.TryGetValue(d[0], out c); }
        // témoin de réception pour l'interface (au plus 4 par seconde et par caméra) : montre que le mélangeur annonce bien les réglages
        if (Hub != null)
        {
            bool emit; DateTime now = DateTime.UtcNow; string k = atemKey + "|" + d[0];
            lock (lastIn) { DateTime t; emit = !lastIn.TryGetValue(k, out t) || (now - t).TotalMilliseconds > 250; if (emit) lastIn[k] = now; }
            if (emit)
            {
                StringBuilder sb = new StringBuilder();
                foreach (double x in v) { if (sb.Length > 0) sb.Append(' '); sb.Append(Math.Round(x, 3).ToString(System.Globalization.CultureInfo.InvariantCulture)); }
                Hub.Emit(atemKey, "ptzin", d[0] + "\t" + cat + "." + par + "\t" + sb + "\t" + (c == null ? "" : c.Brand + " " + c.Host));
            }
        }
        if (c == null) return;
        // iris donné en ouverture (AV : f = √2^AV) → iris normalisé, F1.6 (AV 1,4) = ouvert … F11 (AV 8) = fermé côté tourelle
        if (cat == 0 && par == 2 && v.Count >= 1) { par = 3; v[0] = Math.Max(0, Math.Min(1, 1 - (v[0] - 1.4) / 6.6)); }
        if (c.Brand == "pana") lock (c.Lk) Panasonic(c, cat, par, v);
        else if (c.Brand == "sony") lock (c.Lk) Sony(c, cat, par, v);
    }

    // ---------- Sony (VISCA) : traduction ----------
    // emplacement « vis:81 01 04 4B » + valeur « 00 00 01 05 FF » ; un octet de valeur se code en deux quartets 0p 0q
    static void V(PtzCam c, string slot, string val, bool force = false) { Q(c, "vis:" + slot + " ", val, force); }
    static string N2(int v) { return ((v >> 4) & 15).ToString("X2") + " " + (v & 15).ToString("X2"); }
    static string N4(int v) { return N2((v >> 8) & 0xFF) + " " + N2(v & 0xFF); }
    static int Lim(double v, int min, int max) { return (int)Math.Max(min, Math.Min(max, Math.Round(v))); }
    // obturation 50 Hz (1080/50p, 50i, 720/50p, 2160/25p) : code 21h = 1/10000 … 06h = 1/1
    static readonly double[] SonyShut = { 10000, 6000, 3500, 2500, 1750, 1250, 1000, 600, 425, 300, 215, 150, 120, 100, 60, 50, 30, 25, 20, 15, 12, 8, 6, 4, 3, 2, 1.5, 1 };
    static readonly string[] SonyExpo = { "81 01 04 4B", "81 01 04 4C", "81 01 04 4A" };   // iris, gain, obturation

    // iris, gain et obturation ne s'appliquent qu'en exposition manuelle
    static void SonyManual(PtzCam c)
    {
        if (c.AutoIris == false) return;
        V(c, "81 01 04 39", "03 FF"); c.AutoIris = false;
        foreach (string s in SonyExpo) c.Sent.Remove("vis:" + s + " ");   // la caméra a pu changer ces valeurs en auto
    }

    void Sony(PtzCam c, int cat, int par, List<double> v)
    {
        double a = v.Count > 0 ? v[0] : 0;
        switch (cat * 100 + par)
        {
            // --- Objectif ---
            case 3:     // iris : 05h = F11 … 19h = F2.0 (ouvert)
                if (v.Count < 1) return;
                SonyManual(c); V(c, "81 01 04 4B", "00 00 " + N2(Lim(5 + a * 20, 5, 0x19)) + " FF"); break;
            case 5: V(c, "81 01 04 39", "00 FF"); c.AutoIris = true; break;   // iris auto → exposition automatique
            case 0:     // mise au point : 1000h = infini … F000h = 8 cm (ATEM : 0 = près, 1 = loin)
                if (!c.Focus || v.Count < 1) return;
                if (c.AutoFocus != false) { V(c, "81 01 04 38", "03 FF"); c.AutoFocus = false; }
                V(c, "81 01 04 48", N4(Lim(0xF000 - a * 0xE000, 0x1000, 0xF000)) + " FF"); break;
            case 1: if (c.Focus) { V(c, "81 01 04 38", "02 FF"); c.AutoFocus = true; } break;
            case 8: if (c.Zoom && v.Count >= 1) V(c, "81 01 04 47", N4(Lim(a * 0x4000, 0, 0x4000)) + " FF"); break;   // zoom optique 0000h → 4000h
            case 9:     // zoom continu : 2p = télé, 3p = grand angle (p = vitesse 0 → 7), 00 = arrêt
                if (!c.Zoom || v.Count < 1) return;
                {
                    int sp = Lim(Math.Abs(a) * 7, 0, 7);
                    V(c, "81 01 04 07", (a > 0.02 ? "2" + sp.ToString("X") : a < -0.02 ? "3" + sp.ToString("X") : "00") + " FF");
                }
                break;

            // --- Capteur ---
            case 113: if (v.Count >= 1) SonyGain(c, a); break;
            case 101: if (v.Count >= 1 && a > 0) SonyGain(c, 6 * Math.Log(a, 2)); break;
            case 102:   // température : VISCA n'a que les préréglages intérieur (3200 K) et extérieur (5800 K)
                if (v.Count < 1) return;
                { int m = a < 4300 ? 1 : 2; if (c.WbMode != m) { V(c, "81 01 04 35", "0" + m + " FF"); c.WbMode = m; } }
                break;
            case 103:   // AWB : balance « one push » puis déclenchement
                V(c, "81 01 04 35", "03 FF"); c.WbMode = 3; V(c, "81 01 04 10", "05 FF", true); break;
            case 105: if (v.Count >= 1 && a > 0) SonyShutter(c, 1e6 / a); break;
            case 112: if (v.Count >= 1) SonyShutter(c, a); break;
            case 111: if (v.Count >= 1 && a > 0) SonyShutter(c, FrameRate * 36000 / a); break;

            // --- Correction couleur ---
            case 800:   // lift luminance → niveau de noir (00h → 60h, 30h au neutre) ; pas de pedestal R / B en VISCA
                if (v.Count >= 4) { for (int i = 0; i < 4; i++) c.Lift[i] = v[i]; V(c, "81 01 7E 04 45", N2(Lim(0x30 + c.Lift[3] * 96, 0, 0x60)) + " FF"); }
                break;
            case 802: if (v.Count >= 4) { for (int i = 0; i < 4; i++) c.Gain[i] = v[i]; SonyRb(c); } break;
            case 801:   // gamma (luminance) → niveau de gamma 00h → 0Eh (07h au neutre)
                if (v.Count >= 4) V(c, "81 01 7E 01 71", N2(Lim(7 + v[3] * 3.5, 0, 14)) + " FF"); break;
            case 804:   // contraste → niveau de black gamma 00h → 0Eh
                if (v.Count >= 2) V(c, "81 01 7E 01 72", N2(Lim(7 + (1 - v[1]) * 14, 0, 14)) + " FF"); break;
            case 806:   // teinte → phase 0 → E (7 au neutre) ; saturation → niveau de couleur 0 → E (4 au neutre)
                if (v.Count < 2) return;
                V(c, "81 01 04 4F", "00 00 00 " + Lim(7 + v[0] * 7, 0, 14).ToString("X2") + " FF");
                V(c, "81 01 04 49", "00 00 00 " + (v[1] <= 1 ? Lim(v[1] * 4, 0, 4) : Lim(4 + (v[1] - 1) * 10, 4, 14)).ToString("X2") + " FF"); break;
            case 807:   // réinitialisation de la couleur
                c.Lift = new double[] { 0, 0, 0, 0 }; c.Gain = new double[] { 1, 1, 1, 1 };
                V(c, "81 01 7E 04 45", N2(0x30) + " FF"); V(c, "81 01 7E 01 71", N2(7) + " FF"); V(c, "81 01 7E 01 72", N2(7) + " FF");
                V(c, "81 01 04 4F", "00 00 00 07 FF"); V(c, "81 01 04 49", "00 00 00 04 FF");
                if (c.WbMode == 5) { V(c, "81 01 04 43", "00 00 " + N2(0x80) + " FF"); V(c, "81 01 04 44", "00 00 " + N2(0x80) + " FF"); }
                break;
        }
    }

    // gain : 01h = 0 dB, 3 dB par pas, 0Dh = 36 dB (0Eh → 11h = 39 → 48 dB en haute sensibilité)
    static void SonyGain(PtzCam c, double db) { SonyManual(c); V(c, "81 01 04 4C", "00 00 " + N2(Lim(1 + db / 3, 1, 0x11)) + " FF"); }

    // obturation : la vitesse la plus proche du tableau 50 Hz (comparaison en écart logarithmique)
    static void SonyShutter(PtzCam c, double s)
    {
        if (s <= 0) return;
        int best = 0; for (int i = 1; i < SonyShut.Length; i++) if (Math.Abs(Math.Log(SonyShut[i] / s)) < Math.Abs(Math.Log(SonyShut[best] / s))) best = i;
        SonyManual(c); V(c, "81 01 04 4A", "00 00 " + N2(0x21 - best) + " FF");
    }

    // gain couleur R / B (relatifs au vert) → balance manuelle, gain R et B 00h → FFh (80h au neutre)
    static void SonyRb(PtzCam c)
    {
        double[] g = c.Gain; if (g[1] < 0.01) return;
        if (c.WbMode != 5) { V(c, "81 01 04 35", "05 FF"); c.WbMode = 5; }
        V(c, "81 01 04 43", "00 00 " + N2(Lim(0x80 + (g[0] / g[1] - 1) * 256, 0, 0xFF)) + " FF");
        V(c, "81 01 04 44", "00 00 " + N2(Lim(0x80 + (g[2] / g[1] - 1) * 256, 0, 0xFF)) + " FF");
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
                // iris manuel redemandé au début de chaque manipulation (la caméra a pu repasser en auto depuis son menu)
                if (c.AutoIris != false || (DateTime.UtcNow - c.LastIris).TotalSeconds > 3) { Q(c, "ptz:#D3", "0", true); c.AutoIris = false; }
                c.LastIris = DateTime.UtcNow;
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
        if (c.Brand == "sony") { try { SonyWorker(atemKey, c); } finally { if (c.Visca != null) c.Visca.Dispose(); } return; }
        while (!c.Stop)
        {
            string cmd, slot, user, pass, lien, cert;
            lock (c.Lk)
            {
                while (c.Order.Count == 0 && !c.Stop) Monitor.Wait(c.Lk, 500);
                if (c.Stop) return;
                slot = c.Order[0]; c.Order.RemoveAt(0);
                cmd = c.Pending[slot]; c.Pending.Remove(slot);
                user = c.User; pass = c.Pass; lien = c.Lien; cert = c.Cert;
            }
            string err = null, res = ""; int wait = 130;
            try { res = Get(c.Host, cmd, user, pass, lien, cert).Trim(); }
            catch (Exception e) { err = e.Message; wait = 1000; }   // caméra injoignable : on ralentit
            // erreurs Panasonic : « ER1 / ER2 / ER3 » (aw_cam) ou « eR1… / E1… » (aw_ptz) = non pris en charge / occupée ou verrouillée / hors plage
            Match em = err == null ? ErrRx.Match(res) : Match.Empty;
            lock (c.Lk)
            {
                if (em.Success && em.Groups[1].Value == "1")
                {
                    // commande inconnue de ce modèle : ancien jeu de commandes si possible, sinon on ne la renvoie plus
                    if (!c.Legacy && (slot == "cam:OSG:39:" || slot == "cam:OSG:3A:" || slot == "cam:OSJ:0F:"))
                    { c.Legacy = true; err = "ancien modèle, commandes ORI / OBI / OTP"; Lift(c); GainRb(c); }
                    else { c.Unsupported.Add(slot); err = "non pris en charge par ce modèle (" + res + ")"; }
                }
                else if (em.Success && em.Groups[1].Value == "2")
                {
                    // occupée, ou réglage verrouillé par le mode de la caméra (Full Auto, iris auto, balance ATW…) : 2 nouveaux essais au plus
                    int n; c.Busy.TryGetValue(slot, out n); c.Busy[slot] = ++n;
                    if (n <= 2) { err = "caméra occupée, nouvel essai"; if (!c.Pending.ContainsKey(slot)) { c.Order.Add(slot); c.Pending[slot] = cmd; } wait = 300; }
                    else { c.Busy.Remove(slot); err = "refusé par la caméra (" + res + ") : réglage verrouillé dans son mode actuel — passez-la en manuel (Full Auto OFF, balance AWB A / B ou VAR)"; }
                }
                else if (em.Success) err = "valeur refusée (" + res + ")";
                if (err == null) { c.Sent[slot] = cmd; c.Busy.Remove(slot); }
                else
                {
                    c.Sent.Remove(slot);
                    // le changement de mode n'a pas eu lieu : il sera redemandé au prochain réglage
                    if (slot == "ptz:#D3") c.AutoIris = null; else if (slot == "ptz:#D1") c.AutoFocus = null; else if (slot == "cam:OAW:") c.WbMode = -1;
                }
            }
            if (Hub != null) Hub.Emit(atemKey, "ptz", c.Id + "\t" + c.Host + "\t" + cmd.Substring(4) + "\t" + (err ?? ""));
            Thread.Sleep(wait);
        }
    }

    // Sony : une commande à la fois, la suivante part après la fin d'exécution (ou l'erreur) de la précédente
    void SonyWorker(string atemKey, PtzCam c)
    {
        while (!c.Stop)
        {
            string cmd, slot;
            lock (c.Lk)
            {
                while (c.Order.Count == 0 && !c.Stop) Monitor.Wait(c.Lk, 500);
                if (c.Stop) return;
                slot = c.Order[0]; c.Order.RemoveAt(0);
                cmd = c.Pending[slot]; c.Pending.Remove(slot);
            }
            string err = null; int wait = 20; byte[] p = null;
            try
            {
                if (c.Visca == null) c.Visca = new ViscaIp(c.Host);
                p = c.Visca.Send(ViscaIp.Hex(cmd.Substring(4)), false);
            }
            catch (Exception e) { err = e.Message; wait = 1000; if (c.Visca != null) { c.Visca.Dispose(); c.Visca = null; } }
            lock (c.Lk)
            {
                if (err == null && p != null && p.Length >= 3 && (p[1] & 0xF0) == 0x60)
                {
                    if (p[2] == 0x02) { c.Unsupported.Add(slot); err = "non pris en charge par ce modèle (erreur de syntaxe VISCA)"; }
                    else if (p[2] == 0x03)   // mémoire de commandes pleine : on réessaie, sauf si une valeur plus récente attend
                    { err = "caméra occupée, nouvel essai"; if (!c.Pending.ContainsKey(slot)) { c.Order.Add(slot); c.Pending[slot] = cmd; } wait = 300; }
                    else if (p[2] == 0x41) err = "impossible dans le mode actuel de la caméra";
                    else err = "refusé (code " + p[2].ToString("X2") + ")";
                }
                if (err == null) c.Sent[slot] = cmd; else c.Sent.Remove(slot);
            }
            if (Hub != null) Hub.Emit(atemKey, "ptz", c.Id + "\t" + c.Host + "\t" + cmd.Substring(4) + "\t" + (err ?? ""));
            Thread.Sleep(wait);
        }
    }

    // « ptz:#AXI800 » → http://hôte/cgi-bin/aw_ptz?cmd=%23AXI800&res=1 ; « cam:OGU:08 » → cgi-bin/aw_cam
    // Liaison choisie pour la caméra :
    //   ""       HTTP. L'identifiant n'est jamais envoyé : si la caméra en demande un, la commande est refusée avec une explication ;
    //   "https"  HTTPS, Basic ou Digest. Certificat reconnu par le système, ou certificat propre à la caméra accepté par
    //            l'utilisateur (cert : son empreinte SHA-256) ;
    //   "digest" HTTP Digest, choix explicite pour les caméras sans HTTPS : le mot de passe ne circule pas, mais le reste est lisible.
    //            Basic, qui l'enverrait en clair, reste refusé.
    internal static string Get(string host, string cmd, string user, string pass, string lien, string cert)
    {
        bool https = lien == "https", compte = !string.IsNullOrEmpty(user);
        string racine = (https ? "https://" : "http://") + host + "/";
        ServicePointManager.SecurityProtocol |= SecurityProtocolType.Tls12;
        HttpWebRequest rq = (HttpWebRequest)WebRequest.Create(racine + "cgi-bin/" + (cmd.StartsWith("ptz:") ? "aw_ptz" : "aw_cam") + "?cmd=" + cmd.Substring(4).Replace("#", "%23") + "&res=1");
        rq.Timeout = https ? 4000 : 1500; rq.ReadWriteTimeout = 1500; rq.Proxy = null; rq.KeepAlive = true; rq.AllowAutoRedirect = false;
        string inconnu = null;
        if (https)
        {
            string attendu = (cert ?? "").Replace(":", "").ToLowerInvariant();
            rq.ConnectionGroupName = "aw" + attendu;   // une connexion ouverte avec un autre certificat accepté n'est pas réutilisée
            rq.ServerCertificateValidationCallback = (o, c, chaine, erreurs) =>
            {
                if (c == null) return false;
                if (erreurs == System.Net.Security.SslPolicyErrors.None) return true;
                string e; using (System.Security.Cryptography.SHA256 h = System.Security.Cryptography.SHA256.Create()) e = Securite.Hex(h.ComputeHash(c.GetRawCertData()));
                if (attendu != "" && Securite.Egal(e, attendu)) return true;
                inconnu = e; return false;
            };
        }
        if (compte && (https || lien == "digest"))
        {
            CredentialCache cc = new CredentialCache(); NetworkCredential nc = new NetworkCredential(user, pass ?? "");
            Uri u = new Uri(racine);
            cc.Add(u, "Digest", nc); if (https) cc.Add(u, "Basic", nc);
            rq.Credentials = cc; rq.PreAuthenticate = true;
        }
        try
        {
            using (HttpWebResponse r = (HttpWebResponse)rq.GetResponse())
            {
                if ((int)r.StatusCode >= 300) throw new Exception(!https && (r.Headers["Location"] ?? "").StartsWith("https:", StringComparison.OrdinalIgnoreCase) ? "la caméra demande HTTPS : choisissez la liaison HTTPS" : "HTTP " + (int)r.StatusCode);
                using (Stream s = r.GetResponseStream()) return Encoding.ASCII.GetString(Securite.LireFlux(s, r.ContentLength, 65536, 5, null));
            }
        }
        catch (WebException e)
        {
            if (inconnu != null)
                throw new Exception((string.IsNullOrEmpty(cert) ? "certificat HTTPS de l'appareil à accepter" : "le certificat HTTPS de l'appareil a changé") + ", faites un test (empreinte SHA-256 " + inconnu + ")");
            using (HttpWebResponse r = e.Response as HttpWebResponse)
            {
                if (r != null && r.StatusCode == HttpStatusCode.Unauthorized)
                {
                    if (!compte) throw new Exception("la caméra demande un identifiant");
                    if (https) throw new Exception("identifiant ou mot de passe refusé par la caméra");
                    if (lien != "digest") throw new Exception("la caméra demande un identifiant, que RBTools n'envoie pas en HTTP : choisissez la liaison HTTPS, ou HTTP Digest si la caméra n'a pas HTTPS");
                    if ((r.Headers["WWW-Authenticate"] ?? "").IndexOf("Digest", StringComparison.OrdinalIgnoreCase) < 0)
                        throw new Exception("la caméra n'accepte que l'authentification Basic, qui enverrait le mot de passe en clair : activez HTTPS ou Digest dans la caméra");
                    throw new Exception("identifiant ou mot de passe refusé par la caméra");
                }
                if (r != null) throw new Exception("HTTP " + (int)r.StatusCode);
            }
            throw new Exception(e.Status == WebExceptionStatus.TrustFailure || e.Status == WebExceptionStatus.SecureChannelFailure ? "liaison HTTPS impossible avec la caméra" : "caméra injoignable (" + e.Status + ")");
        }
    }

    // Actions directes depuis l'interface (sans attendre le mélangeur). Corps : adresse, marque, identifiant (base64), mot de passe (base64),
    // action : test (lit le modèle), awb (balance des blancs auto), abb (balance des noirs auto), puis liaison et certificat (voir Get)
    public string Direct(string body)
    {
        string[] f = (body ?? "").Replace("\r", "").Split('\n');
        string host = f.Length > 0 ? f[0].Trim() : "", user = f.Length > 2 ? B64(f[2]) : "", pass = f.Length > 3 ? B64(f[3]) : "", act = f.Length > 4 ? f[4].Trim() : "test",
               lien = f.Length > 5 ? f[5].Trim() : "", cert = f.Length > 6 ? f[6].Trim() : "";
        if (host == "" || !HostRx.IsMatch(host)) throw new Exception("Adresse IP invalide");
        if (f.Length > 1 && f[1].Trim() == "sony") return SonyDirect(host, act);
        if (act == "test")
        {
            string r = Get(host, "cam:QID", user, pass, lien, cert).Trim();
            if (!r.StartsWith("OID:")) throw new Exception("Réponse inattendue : " + (r.Length > 60 ? r.Substring(0, 60) : r));
            string txt = r.Substring(4);
            // modes qui bloquent le relais : iris (#GI → gi + position + mode) et balance des blancs (QAW → OAW:n)
            try
            {
                string gi = Get(host, "ptz:#GI", user, pass, lien, cert).Trim();
                if (gi.StartsWith("gi", StringComparison.OrdinalIgnoreCase) && gi.Length >= 6)
                    txt += gi[5] == '1' ? " · iris AUTO (repassé en manuel au premier réglage d'iris)" : " · iris manuel";
            }
            catch { }
            try
            {
                string aw = Get(host, "cam:QAW", user, pass, lien, cert).Trim();
                if (aw.StartsWith("OAW:"))
                {
                    string m = aw.Substring(4);
                    txt += m == "0" ? " · balance ATW (gain R / B non réglable : passez en AWB A / B)" : m == "1" ? " · balance AWB A" : m == "2" ? " · balance AWB B" : m == "4" ? " · balance 3200 K" : m == "5" ? " · balance 5600 K" : m == "9" ? " · balance VAR" : " · balance mode " + m;
                }
            }
            catch { }
            return txt;
        }
        if (act != "awb" && act != "abb") throw new Exception("Action inconnue");
        if (act == "awb") Get(host, "cam:OAW:1", user, pass, lien, cert);   // AWB A : l'exécution AWB n'agit pas en ATW ni en VAR
        string res = Get(host, act == "awb" ? "cam:OWS" : "cam:OAS", user, pass, lien, cert).Trim();
        if (res.StartsWith("ER")) throw new Exception("refusé par la caméra (" + res + (act == "awb" ? ", AWB indisponible en mode nuit" : "") + ")");
        // la caméra a changé de mode de balance des blancs : le pont devra repasser en VAR au prochain réglage de température
        lock (lk) foreach (Dictionary<int, PtzCam> m in map.Values) foreach (PtzCam c in m.Values)
            if (c.Host == host) lock (c.Lk) { if (act == "awb") { c.WbMode = 1; c.Sent.Remove("cam:OAW:"); } }
        return act == "awb" ? "Balance des blancs faite" : "Balance des noirs lancée";
    }

    string SonyDirect(string host, string act)
    {
        if (act == "abb") throw new Exception("pas de balance des noirs automatique en VISCA");
        if (act != "test" && act != "awb") throw new Exception("Action inconnue");
        using (ViscaIp v = new ViscaIp(host))
        {
            if (act == "test")
            {
                // CAM_VersionInq → y0 50 vendeur(2) modèle(2) ROM(2) socket FF
                byte[] p = v.Send(ViscaIp.Hex("81 09 00 02 FF"), true);
                if (p.Length >= 9 && p[1] == 0x50)
                    return "VISCA OK · " + (p[2] == 0 && p[3] == 1 ? "Sony" : "fabricant " + p[2].ToString("X2") + p[3].ToString("X2")) + " · modèle " + p[4].ToString("X2") + p[5].ToString("X2") + " · version " + p[6].ToString("X2") + p[7].ToString("X2");
                if (p.Length >= 2 && p[1] == 0x50) return "VISCA OK";
                throw new Exception("Réponse inattendue : " + BitConverter.ToString(p));
            }
            byte[] r = v.Send(ViscaIp.Hex("81 01 04 35 03 FF"), false);
            if (r.Length < 2 || (r[1] & 0xF0) != 0x60) r = v.Send(ViscaIp.Hex("81 01 04 10 05 FF"), false);
            if (r.Length >= 3 && (r[1] & 0xF0) == 0x60) throw new Exception("refusé par la caméra (code " + r[2].ToString("X2") + ")");
        }
        lock (lk) foreach (Dictionary<int, PtzCam> m in map.Values) foreach (PtzCam c in m.Values)
            if (c.Host == host) lock (c.Lk) { c.WbMode = 3; c.Sent.Remove("vis:81 01 04 35 "); }
        return "Balance des blancs faite (one push)";
    }
}
