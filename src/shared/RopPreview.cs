// Preview ROP (C# 5, partagé par Windows et Mac) : appui PREVIEW d'un ROP Panasonic (AK-HRP1005 / 1010 / 1015) reçu par le
// réseau → commutation de l'écran de l'ingénieur vision (aux ATEM ou sortie Videohub), sans contact GPI.
// Le ROP annonce l'appui PREVIEW au mélangeur réglé dans son menu SWITCHER LINK (prévu pour l'AV-HS6000 et son plugin
// « CAM_Control », d'après « AK-HRP1005G Functions Added by Version Updates », Panasonic 2020). Panasonic ne publie pas le
// format du message : RBTools se met à la place du mélangeur, montre chaque message reçu dans un journal, et commute quand
// un message est identique à celui appris pour une caméra.
// Capture réelle (AK-HRP, 2026-12-18) : à l'appui, le ROP ouvre une connexion TCP vers le port 63000 de l'adresse réglée
// comme mélangeur (et non de l'UDP comme le menu le laisse croire). Le contenu n'est pas encore connu (connexion refusée
// pendant la capture). RBTools écoute donc le même port en TCP et en UDP, et note aussi l'ouverture et la fermeture des
// connexions. La commande passe par la connexion directe déjà ouverte vers le mélangeur ou la grille (LiveHub.SendTo).
using System;
using System.Collections.Generic;
using System.Net;
using System.Net.Sockets;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;

class RopRule { public string Id = "", Sig = ""; public int Input; }

class RopHub
{
    public LiveHub Hub;
    readonly object lk = new object();
    string owner;                       // clé de la connexion du mélangeur dont l'onglet Tally porte le réglage
    int port;
    object gen;                         // écoute en cours (null : arrêtée) ; un fil d'une ancienne écoute se tait
    UdpClient udp; TcpListener tcp;
    readonly List<TcpClient> clients = new List<TcpClient>();
    string destKind = "", destKey = ""; int destOut;
    List<RopRule> rules = new List<RopRule>();
    string lastHit = "", lastJournal = ""; DateTime lastHitAt, lastJournalAt;
    static readonly Regex HexRx = new Regex("^[0-9a-f]{2,4000}$");
    const int MaxShown = 1024;          // octets montrés au plus par message dans le journal

    // Corps : « port|destination (aux, vh ou vide)|sortie (0…)|clé de la connexion directe » (la clé contient des « | » : elle finit la ligne), puis une règle par ligne
    // « id|message appris en hexadécimal|entrée ». Corps vide : écoute arrêtée.
    public void Configure(string ownerKey, string body)
    {
        string[] l = (body ?? "").Replace("\r", "").Split('\n');
        lock (lk)
        {
            if (l[0].Trim() == "") { if (owner == ownerKey) { Close(); owner = null; } return; }
            string[] f = l[0].Split(new[] { '|' }, 4); int p;
            if (f.Length < 4 || !int.TryParse(f[0], out p) || p < 1 || p > 65535) throw new Exception("Port invalide");
            if (owner != null && owner != ownerKey && gen != null) throw new Exception("Preview ROP déjà actif sur un autre mélangeur de ce projet");
            owner = ownerKey;
            destKind = f[1] == "aux" || f[1] == "vh" ? f[1] : "";
            destKey = f[3].Trim();
            if (!int.TryParse(f[2], out destOut) || destOut < 0 || destOut > 255) destOut = 0;
            List<RopRule> r = new List<RopRule>();
            for (int i = 1; i < l.Length; i++)
            {
                string[] g = l[i].Split('|'); int inp;
                if (g.Length < 3) continue;
                string s = g[1].Trim().ToLowerInvariant();
                if (!HexRx.IsMatch(s) || s.Length % 2 != 0 || !int.TryParse(g[2], out inp) || inp < 0 || inp > 65535) continue;
                r.Add(new RopRule { Id = g[0], Sig = s, Input = inp });
            }
            rules = r;
            if (gen == null || port != p) { Close(); Open(p); }
        }
    }

    public void StopAll() { lock (lk) { Close(); owner = null; } }

    // sous lk
    void Close()
    {
        gen = null;
        if (udp != null) { try { udp.Close(); } catch { } udp = null; }
        if (tcp != null) { try { tcp.Stop(); } catch { } tcp = null; }
        foreach (TcpClient c in clients) try { c.Close(); } catch { }
        clients.Clear();
    }

    static string BindError(SocketException e, string proto, int p)
    {
        return e.SocketErrorCode == SocketError.AddressAlreadyInUse
            ? "port " + proto + " " + p + " déjà utilisé par un autre logiciel"
            : "écoute impossible sur le port " + proto + " " + p + " (" + e.SocketErrorCode + ")";
    }

    // sous lk : TCP (ce qu'envoie le ROP) et UDP sur le même port ; l'un peut échouer sans l'autre
    void Open(int p)
    {
        port = p;
        object g = new object();
        List<string> ok = new List<string>(), err = new List<string>();
        try
        {
            TcpListener t = new TcpListener(IPAddress.Any, p);
            t.Server.SetSocketOption(SocketOptionLevel.Socket, SocketOptionName.ReuseAddress, false);
            t.Start();
            tcp = t; ok.Add("TCP");
            Thread th = new Thread(() => AcceptLoop(g, t)); th.IsBackground = true; th.Name = "rop tcp " + p; th.Start();
        }
        catch (SocketException e) { err.Add(BindError(e, "TCP", p)); }
        try
        {
            UdpClient u = new UdpClient();
            u.Client.SetSocketOption(SocketOptionLevel.Socket, SocketOptionName.ReuseAddress, false);
            u.Client.Bind(new IPEndPoint(IPAddress.Any, p));
            udp = u; ok.Add("UDP");
            Thread th = new Thread(() => UdpLoop(g, u)); th.IsBackground = true; th.Name = "rop udp " + p; th.Start();
        }
        catch (SocketException e) { err.Add(BindError(e, "UDP", p)); }
        if (ok.Count == 0) { Hub.Emit(owner, "ropst", "0\t" + string.Join(" ; ", err.ToArray())); return; }
        gen = g;
        Hub.Emit(owner, "ropst", "1\tÉcoute du port " + p + " (" + string.Join(" et ", ok.ToArray()) + ")"
            + (err.Count > 0 ? " · ⚠ " + string.Join(" ; ", err.ToArray()) : ""));
    }

    void UdpLoop(object g, UdpClient u)
    {
        IPEndPoint from = new IPEndPoint(IPAddress.Any, 0);
        while (true)
        {
            byte[] d;
            try { d = u.Receive(ref from); }
            catch (SocketException e) { if (e.SocketErrorCode == SocketError.ConnectionReset) continue; return; }
            catch { return; }   // écouteur fermé
            try { OnMessage(g, from + "", "UDP", d); } catch { }
        }
    }

    void AcceptLoop(object g, TcpListener t)
    {
        while (true)
        {
            TcpClient c;
            try { c = t.AcceptTcpClient(); } catch { return; }   // écouteur fermé
            lock (lk) { if (g != gen) { try { c.Close(); } catch { } return; } clients.Add(c); }
            TcpClient cc = c;
            Thread th = new Thread(() => TcpLoop(g, cc)); th.IsBackground = true; th.Name = "rop client"; th.Start();
        }
    }

    // Une connexion du ROP : chaque bloc reçu est un message (le ROP envoie de courts messages). Rien n'est répondu.
    void TcpLoop(object g, TcpClient c)
    {
        string src = "?";
        try { src = c.Client.RemoteEndPoint + ""; } catch { }
        Event(g, "ropcx", src + "\tconnexion TCP ouverte");
        string why = "connexion TCP fermée par le ROP";
        try
        {
            NetworkStream s = c.GetStream(); byte[] buf = new byte[4096];
            while (true)
            {
                int n = s.Read(buf, 0, buf.Length);
                if (n <= 0) break;
                byte[] d = new byte[n]; Buffer.BlockCopy(buf, 0, d, 0, n);
                OnMessage(g, src, "TCP", d);
            }
        }
        catch (Exception e) { why = "connexion TCP coupée (" + e.Message + ")"; }
        lock (lk) { clients.Remove(c); if (g != gen) return; }
        try { c.Close(); } catch { }
        Event(g, "ropcx", src + "\t" + why);
    }

    void Event(object g, string type, string text)
    {
        string ow; lock (lk) { if (g != gen) return; ow = owner; }
        Hub.Emit(ow, type, text);
    }

    static string Hex(byte[] d, int max)
    {
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < d.Length && i < max; i++) sb.Append(d[i].ToString("x2"));
        return sb.ToString();
    }

    void OnMessage(object g, string src, string proto, byte[] d)
    {
        string hex = Hex(d, d.Length), ow, kind, key;
        int outp; RopRule hit = null; bool skip;
        lock (lk)
        {
            if (g != gen) return;
            ow = owner; kind = destKind; key = destKey; outp = destOut;
            foreach (RopRule r in rules) if (r.Sig == hex) { hit = r; break; }
            DateTime now = DateTime.UtcNow;
            if (hit != null)
            {
                // un appui peut arriver en plusieurs exemplaires : une seule commutation
                skip = hex == lastHit && (now - lastHitAt).TotalMilliseconds < 400;
                lastHit = hex; lastHitAt = now;
            }
            else
            {
                // message répété à l'identique (maintien de liaison) : une ligne par seconde au plus
                string j = src + " " + hex;
                skip = j == lastJournal && (now - lastJournalAt).TotalMilliseconds < 1000;
                if (!skip) { lastJournal = j; lastJournalAt = now; }
                if (skip) return;
            }
        }
        string res = "";
        if (hit != null && skip) res = "doublon ignoré";
        else if (hit != null && kind == "") res = "aucune destination choisie";
        else if (hit != null)
        {
            try
            {
                Hub.SendTo(key, kind == "aux"
                    ? "CAuS " + Convert.ToBase64String(new byte[] { 1, (byte)outp, (byte)(hit.Input >> 8), (byte)hit.Input })
                    : "VIDEO OUTPUT ROUTING:\n" + outp + " " + hit.Input + "\n\n");
                res = "ok";
            }
            catch (Exception e) { res = e.Message; }
        }
        Hub.Emit(ow, "ropin", src + " " + proto + "\t" + d.Length + "\t" + Hex(d, MaxShown) + "\t" + (hit == null ? "" : hit.Id) + "\t" + res);
    }
}
