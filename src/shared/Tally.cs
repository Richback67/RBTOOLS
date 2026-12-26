// Tally du mélangeur ATEM vers les appareils du réseau (C# 5, partagé par Windows et Mac).
// L'état du mélangeur (bus, transitions, keyers, SuperSource) donne, pour chaque M/E, les sources à l'antenne (rouge)
// et en préparation (vert). Chaque appareil suit une entrée, sur les M/E choisis, et ne reçoit que les couleurs cochées :
//  - TSL UMD 5.0 en UDP (« TSL UMD Protocol », TSL Products) : caméras et CCU Panasonic (port 63000, INDEX NO de l'appareil,
//    d'après « TSL5.0 Tally Direct Connection Setup Guide », Panasonic) et tout récepteur TSL 5.0.
//  - Panasonic AW en HTTP (aw_cam TLR / TLG, « AW-UE150 Interface Specifications ») pour les tourelles sans TSL 5.0.
// L'UDP n'est pas acquitté : l'état est répété chaque seconde. Mélangeur perdu ou appareil retiré : tally éteint.
using System;
using System.Collections.Generic;
using System.Net.Sockets;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;

class TallyDev
{
    public string Id = "", Host = "", Proto = "tsl", Name = "", User = "", Pass = "", Lien = "", Cert = "";
    public int Port = 63000, Index = 1, Source;
    public bool Red, Green;
    public HashSet<int> Mes = new HashSet<int>();
    public volatile bool Stop, Quiet;                    // Quiet : remplacé par une nouvelle version du même appareil, rien à éteindre
    public bool Dirty;
    public readonly object Lk = new object();
    public int Test = -1; public DateTime TestEnd;      // couleur d'essai en cours
    public string Cfg = "";                              // ligne de configuration (inchangée : l'appareil garde son fil)
}

class TallyHub
{
    public LiveHub Hub;
    readonly object lk = new object();
    readonly Dictionary<string, Dictionary<string, TallyDev>> map = new Dictionary<string, Dictionary<string, TallyDev>>();
    // clé du mélangeur → M/E → { rouge, vert }
    readonly Dictionary<string, Dictionary<int, HashSet<int>[]>> colors = new Dictionary<string, Dictionary<int, HashSet<int>[]>>();
    static readonly Regex HostRx = new Regex(@"^[A-Za-z0-9.\-:]{1,253}$");
    public static readonly HashSet<string> Names = new HashSet<string> { "_ver", "PrgI", "PrvI", "TrSS", "TrPs", "TDpP", "KeOn", "KeBP", "DskS", "DskB", "SSBP" };

    static string B64(string s)
    {
        try { return string.IsNullOrEmpty(s) ? "" : Encoding.UTF8.GetString(Convert.FromBase64String(s.Trim())); } catch { return ""; }
    }

    // « id|adresse|protocole (tsl, aw)|port|index|entrée|couleurs (r, g)|M/E (0,1…)|nom|identifiant|mot de passe|liaison|certificat » ; nom, identifiant et mot de passe en base64
    static TallyDev Parse(string raw)
    {
        string[] f = (raw ?? "").Trim().Split('|');
        if (f.Length < 11) return null;
        TallyDev d = new TallyDev { Id = f[0], Host = f[1].Trim(), Proto = f[2], Name = B64(f[8]), User = B64(f[9]), Pass = B64(f[10]), Lien = f.Length > 11 ? f[11] : "", Cert = f.Length > 12 ? f[12] : "", Cfg = raw.Trim() };
        if (d.Id == "" || d.Host == "" || !HostRx.IsMatch(d.Host) || (d.Proto != "tsl" && d.Proto != "aw")) return null;
        if (!int.TryParse(f[3], out d.Port) || d.Port < 1 || d.Port > 65535) d.Port = 63000;
        if (!int.TryParse(f[4], out d.Index) || d.Index < 0 || d.Index > 65534) d.Index = 1;
        int.TryParse(f[5], out d.Source);
        d.Red = f[6].Contains("r"); d.Green = f[6].Contains("g");
        foreach (string m in f[7].Split(',')) { int n; if (int.TryParse(m, out n) && n >= 0 && n < 16) d.Mes.Add(n); }
        return d;
    }

    // Remplace la liste des appareils d'un mélangeur ; un appareil inchangé garde son fil, les autres s'éteignent.
    public void Configure(string atemKey, string body)
    {
        Dictionary<string, TallyDev> next = new Dictionary<string, TallyDev>();
        foreach (string raw in (body ?? "").Replace("\r", "").Split('\n')) { TallyDev d = Parse(raw); if (d != null) next[d.Id] = d; }
        lock (lk)
        {
            Dictionary<string, TallyDev> old;
            if (map.TryGetValue(atemKey, out old))
                foreach (TallyDev o in old.Values)
                {
                    TallyDev n;
                    if (next.TryGetValue(o.Id, out n) && n.Cfg == o.Cfg) next[o.Id] = o;
                    else
                    {
                        foreach (TallyDev x in next.Values) if (x.Host == o.Host && x.Port == o.Port && x.Proto == o.Proto && x.Index == o.Index) o.Quiet = true;
                        o.Stop = true; Wake(o);
                    }
                }
            if (next.Count == 0) map.Remove(atemKey); else map[atemKey] = next;
            foreach (TallyDev d in next.Values) if (old == null || !old.ContainsValue(d)) Start(atemKey, d);
        }
    }

    // Fermeture de RBTools : on laisse aux fils le temps d'éteindre les tallies
    public void StopAll()
    {
        bool any = false;
        lock (lk) { foreach (Dictionary<string, TallyDev> m in map.Values) foreach (TallyDev d in m.Values) { d.Stop = true; Wake(d); any = true; } map.Clear(); }
        if (any) Thread.Sleep(400);
    }

    // Attend un changement ; ne rien appeler d'autre sous ce verrou (pris après « lk » par Wake)
    static void Pause(TallyDev d, int ms) { lock (d.Lk) { if (!d.Dirty) Monitor.Wait(d.Lk, ms); d.Dirty = false; } }
    static void Wake(TallyDev d) { lock (d.Lk) { d.Dirty = true; Monitor.PulseAll(d.Lk); } }

    // Couleur d'essai pendant 3 s (corps : ligne de configuration, puis 1 = rouge ou 2 = vert)
    public void TestColor(string atemKey, string body)
    {
        string[] l = (body ?? "").Replace("\r", "").Split('\n');
        TallyDev d = Parse(l[0]); int c;
        if (d == null) throw new Exception("Adresse IP invalide");
        if (l.Length < 2 || !int.TryParse(l[1], out c) || c < 0 || c > 2) throw new Exception("Couleur inconnue");
        lock (lk)
        {
            Dictionary<string, TallyDev> m; TallyDev run;
            if (map.TryGetValue(atemKey, out m) && m.TryGetValue(d.Id, out run) && run.Cfg == d.Cfg)
            { lock (run.Lk) { run.Test = c; run.TestEnd = DateTime.UtcNow.AddSeconds(3); run.Dirty = true; Monitor.PulseAll(run.Lk); } return; }
        }
        using (Sender s = new Sender(d))   // mélangeur pas en direct : envoi ponctuel, puis extinction
        {
            for (int i = 0; i < 3; i++) { s.Send(c); Thread.Sleep(1000); }
            s.Send(0);
        }
    }

    // ---------- État du mélangeur → couleurs ----------
    public void OnState(string atemKey, List<KeyValuePair<string, byte[]>> raw)
    {
        Dictionary<int, HashSet<int>[]> c = Compute(raw);
        lock (lk)
        {
            colors[atemKey] = c;
            Dictionary<string, TallyDev> m;
            if (map.TryGetValue(atemKey, out m)) foreach (TallyDev d in m.Values) Wake(d);
        }
    }
    public void Forget(string atemKey) { lock (lk) colors.Remove(atemKey); }

    class Key { public bool On; public int Type = -1, Fill, Cut; }
    class Me { public int Pgm, Pvw, Style, Next = 1, Dip; public bool InTrans; public readonly SortedDictionary<int, Key> Usk = new SortedDictionary<int, Key>(); }

    static int U16(byte[] d, int o) { return o + 1 < d.Length ? (d[o] << 8) | d[o + 1] : 0; }
    static T At<T>(IDictionary<int, T> m, int k) where T : new() { T v; if (!m.TryGetValue(k, out v)) m[k] = v = new T(); return v; }

    public static Dictionary<int, HashSet<int>[]> Compute(List<KeyValuePair<string, byte[]>> raw)
    {
        SortedDictionary<int, Me> mes = new SortedDictionary<int, Me>();
        SortedDictionary<int, Key> dsk = new SortedDictionary<int, Key>();
        Dictionary<int, Dictionary<int, int>> ss = new Dictionary<int, Dictionary<int, int>>();
        bool v8 = false;
        foreach (KeyValuePair<string, byte[]> x in raw) if (x.Key == "_ver") v8 = U16(x.Value, 0) > 2 || (U16(x.Value, 0) == 2 && U16(x.Value, 2) >= 27);
        foreach (KeyValuePair<string, byte[]> x in raw)
        {
            byte[] d = x.Value; if (d.Length < 4) continue;
            switch (x.Key)
            {
                case "PrgI": At(mes, d[0]).Pgm = U16(d, 2); break;
                case "PrvI": At(mes, d[0]).Pvw = U16(d, 2); break;
                case "TrSS": { Me m = At(mes, d[0]); m.Style = d[1]; m.Next = d[2]; } break;
                case "TrPs": At(mes, d[0]).InTrans = d[1] != 0; break;
                case "TDpP": At(mes, d[0]).Dip = U16(d, 2); break;
                case "KeOn": At(At(mes, d[0]).Usk, d[1]).On = d[2] != 0; break;
                case "KeBP": { Key k = At(At(mes, d[0]).Usk, d[1]); k.Type = d[2]; k.Fill = U16(d, 8); k.Cut = U16(d, 10); } break;
                case "DskS": At(dsk, d[0]).On = d[1] != 0 || d[2] != 0; break;
                case "DskB": { Key k = At(dsk, d[0]); k.Type = 0; k.Fill = U16(d, 2); k.Cut = U16(d, 4); } break;
                case "SSBP":
                    {
                        int o = v8 ? 1 : 0, n = v8 ? d[0] : 0; Dictionary<int, int> b;
                        if (!ss.TryGetValue(n, out b)) ss[n] = b = new Dictionary<int, int>();
                        if (d[o + 1] != 0) b[d[o]] = U16(d, v8 ? 4 : 2);
                    }
                    break;
            }
        }
        Dictionary<int, HashSet<int>[]> res = new Dictionary<int, HashSet<int>[]>();
        foreach (int m in mes.Keys)
        {
            HashSet<int> red = new HashSet<int>(), green = new HashSet<int>();
            foreach (int s in OnAir(m, mes[m], dsk)) Expand(s, red, mes, dsk, ss);
            foreach (int s in Ready(mes[m])) Expand(s, green, mes, dsk, ss);
            green.ExceptWith(red);
            res[m] = new[] { red, green };
        }
        return res;
    }

    static void AddKey(List<int> l, Key k) { if (k.Type < 0) return; l.Add(k.Fill); if (k.Type == 0) l.Add(k.Cut); }   // découpe : seulement en luma

    // Sources visibles à la sortie d'un M/E : programme, aperçu pendant la transition, keyers ; DSK sur le M/E 1
    static List<int> OnAir(int me, Me m, SortedDictionary<int, Key> dsk)
    {
        List<int> l = new List<int> { m.Pgm };
        if (m.InTrans && (m.Next & 1) != 0) { l.Add(m.Pvw); if (m.Style == 1) l.Add(m.Dip); }
        foreach (KeyValuePair<int, Key> k in m.Usk) if (k.Value.On || (m.InTrans && (m.Next & (2 << k.Key)) != 0)) AddKey(l, k.Value);
        if (me == 0) foreach (Key k in dsk.Values) if (k.On) AddKey(l, k);
        return l;
    }
    // Sources en préparation : aperçu, et keyers qui entreront à la prochaine transition
    static List<int> Ready(Me m)
    {
        List<int> l = new List<int> { m.Pvw };
        foreach (KeyValuePair<int, Key> k in m.Usk) if (!k.Value.On && (m.Next & (2 << k.Key)) != 0) AddKey(l, k.Value);
        return l;
    }
    // Une source composée (sortie d'un autre M/E, SuperSource) vaut aussi pour tout ce qu'elle montre
    static void Expand(int s, HashSet<int> into, SortedDictionary<int, Me> mes, SortedDictionary<int, Key> dsk, Dictionary<int, Dictionary<int, int>> ss)
    {
        if (!into.Add(s)) return;
        if (s >= 10010 && s < 10090 && s % 10 <= 1)   // 10010 = M/E 1 PGM, 10011 = M/E 1 PVW, 10020 = M/E 2 PGM…
        {
            int n = (s - 10010) / 10; Me m;
            if (mes.TryGetValue(n, out m)) foreach (int x in s % 10 == 0 ? OnAir(n, m, dsk) : Ready(m)) Expand(x, into, mes, dsk, ss);
        }
        else if (s >= 6000 && s < 6010)
        {
            Dictionary<int, int> b;
            if (ss.TryGetValue(s - 6000, out b)) foreach (int x in b.Values) Expand(x, into, mes, dsk, ss);
        }
    }

    // 0 = éteint, 1 = rouge, 2 = vert ; le rouge l'emporte
    public static int Pick(Dictionary<int, HashSet<int>[]> c, TallyDev d)
    {
        bool r = false, g = false;
        foreach (int m in d.Mes) { HashSet<int>[] x; if (c.TryGetValue(m, out x)) { r |= x[0].Contains(d.Source); g |= x[1].Contains(d.Source); } }
        return r ? (d.Red ? 1 : 0) : g && d.Green ? 2 : 0;
    }

    int Wanted(string atemKey, TallyDev d)
    {
        if (d.Test >= 0) { if (DateTime.UtcNow < d.TestEnd) return d.Test; d.Test = -1; }
        if (d.Stop || !Hub.IsConnected(atemKey)) return 0;
        lock (lk) { Dictionary<int, HashSet<int>[]> c; return colors.TryGetValue(atemKey, out c) ? Pick(c, d) : 0; }
    }

    // ---------- Envoi : un fil par appareil (un appareil éteint ne retarde pas les autres) ----------
    void Start(string atemKey, TallyDev d)
    {
        Thread t = new Thread(() =>
        {
            int last = -1; string lastErr = null; DateTime at = DateTime.MinValue;
            using (Sender s = new Sender(d))
            {
                while (true)
                {
                    bool stop = d.Stop; if (stop && d.Quiet) return;
                    int c = Wanted(atemKey, d);
                    if (c != last || (DateTime.UtcNow - at).TotalMilliseconds >= s.RepeatMs)
                    {
                        string err = "";
                        try { s.Send(c); } catch (Exception e) { err = e.Message; }
                        at = DateTime.UtcNow;
                        if ((c != last || err != lastErr) && !stop) Hub.Emit(atemKey, "tally", d.Id + "\t" + c + "\t" + err);
                        last = err == "" ? c : -1; lastErr = err;
                        if (err != "" && !stop) { Pause(d, 1000); continue; }
                    }
                    if (stop) return;
                    Pause(d, 250);
                }
            }
        });
        t.IsBackground = true; t.Name = "tally " + d.Host; t.Start();
    }

    // Paquet TSL UMD 5.0 : PBC (octets qui suivent), version 0, drapeaux 0 (ASCII), écran 0, puis INDEX, CONTROL, longueur et texte.
    // CONTROL : voyant droit (bits 0-1), texte (2-3), voyant gauche (4-5), luminosité (6-7) ; 0 éteint, 1 rouge, 2 vert. Petit-boutiste.
    public static byte[] Tsl5(int index, int color, string name)
    {
        StringBuilder a = new StringBuilder();
        foreach (char ch in (name ?? "").Normalize(NormalizationForm.FormD)) if (ch >= 32 && ch < 127 && a.Length < 16) a.Append(ch);
        byte[] t = Encoding.ASCII.GetBytes(a.ToString()), p = new byte[12 + t.Length];
        int ctl = color | (color << 2) | (color << 4) | (3 << 6), n = p.Length - 2;
        p[0] = (byte)n; p[1] = (byte)(n >> 8);
        p[6] = (byte)index; p[7] = (byte)(index >> 8);
        p[8] = (byte)ctl; p[9] = (byte)(ctl >> 8);
        p[10] = (byte)t.Length; p[11] = (byte)(t.Length >> 8);
        Buffer.BlockCopy(t, 0, p, 12, t.Length);
        return p;
    }

    class Sender : IDisposable
    {
        readonly TallyDev d; UdpClient u; int red = -1, green = -1;
        public int RepeatMs { get { return d.Proto == "aw" ? 10000 : 1000; } }
        public Sender(TallyDev dev) { d = dev; }
        public void Dispose() { if (u != null) try { u.Close(); } catch { } }
        public void Send(int c)
        {
            if (d.Proto == "aw")
            {
                // éteindre une couleur avant d'allumer l'autre
                int r = c == 1 ? 1 : 0, g = c == 2 ? 1 : 0; bool rep = red == r && green == g;
                if (r == 0 && (red != 0 || rep)) { Aw("TLR:0"); red = 0; }
                if (g == 0 && d.Green && (green != 0 || rep)) { Aw("TLG:0"); green = 0; }
                if (r == 1) { Aw("TLR:1"); red = 1; }
                if (g == 1) { Aw("TLG:1"); green = 1; }
                if (!d.Green) green = 0;
                return;
            }
            try
            {
                if (u == null) { u = new UdpClient(); u.Connect(d.Host, d.Port); }
                byte[] p = Tsl5(d.Index, c, d.Name);
                u.Send(p, p.Length);
            }
            catch (SocketException e)
            {
                Dispose(); u = null;
                // refus ICMP du paquet précédent : l'adresse répond mais rien n'écoute sur ce port
                throw new Exception(e.SocketErrorCode == SocketError.ConnectionReset || e.SocketErrorCode == SocketError.ConnectionRefused
                    ? "aucun récepteur TSL sur ce port (UDP " + d.Port + ")" : "envoi impossible (" + e.SocketErrorCode + ")");
            }
        }
        void Aw(string cmd)
        {
            string r = PtzHub.Get(d.Host, "cam:" + cmd, d.User, d.Pass, d.Lien, d.Cert).Trim();
            if (Regex.IsMatch(r, @"^[Ee][Rr]?[1-3]")) throw new Exception("commande " + cmd + " refusée par l'appareil (" + r + ")");
        }
    }
}
