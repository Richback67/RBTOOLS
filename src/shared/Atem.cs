// Client minimal du protocole réseau ATEM (UDP 9910).
// Blackmagic ne publie pas ce protocole : la mise en paquets suit la documentation communautaire
// (atem-connection / Companion, libqatemcontrol, openswitcher).
//
// En-tête de paquet (12 octets) :
//   [0-1]  flags (5 bits hauts) | longueur totale (11 bits)
//   [2-3]  identifiant de session
//   [4-5]  n° du paquet distant acquitté (flag AckReply)
//   [10-11] n° de paquet local (flag AckRequest)
// Flags : 0x01 AckRequest (fiable), 0x02 Hello/NewSession, 0x04 Retransmission, 0x08 demande de retransmission, 0x10 AckReply
// Commande : [longueur u16][2 octets 0][nom 4 car.][données]
using System;
using System.Collections.Generic;
using System.Net;
using System.Net.NetworkInformation;
using System.Net.Sockets;
using System.Text;
using System.Threading;

class AtemSession : IDisposable
{
    const int F_ACKREQ = 0x01, F_HELLO = 0x02, F_RETRANSMIT = 0x04, F_ACKREPLY = 0x10;
    readonly UdpClient udp;
    readonly HashSet<string> want;
    ushort session = 0x53AB;
    int localId = 0;
    bool initDone = false;
    string product = "";
    readonly HashSet<int> acked = new HashSet<int>();
    readonly HashSet<int> seen = new HashSet<int>();
    readonly Dictionary<string, Dictionary<string, object>> state = new Dictionary<string, Dictionary<string, object>>();

    public AtemSession(string host, int port, string wantCsv)
    {
        host = host.Trim();
        if (host == "") throw new Exception("Adresse IP du mélangeur manquante");
        want = new HashSet<string>(wantCsv.Split(new[] { ',' }, StringSplitOptions.RemoveEmptyEntries));
        udp = new UdpClient();
        udp.Client.ReceiveTimeout = 100;
        udp.Connect(host, port);
    }

    public static byte[] BuildCommand(string name, byte[] data)
    {
        if (name.Length != 4) throw new Exception("Nom de commande invalide : " + name);
        byte[] b = new byte[8 + data.Length];
        b[0] = (byte)(b.Length >> 8); b[1] = (byte)b.Length;
        Encoding.ASCII.GetBytes(name, 0, 4, b, 4);
        Array.Copy(data, 0, b, 8, data.Length);
        return b;
    }

    public object Run(List<byte[]> commands)
    {
        Connect();
        int sent = 0, ok = 0;
        if (commands != null && commands.Count > 0)
        {
            // regroupe les commandes en paquets de ~1300 octets
            List<byte[]> packets = new List<byte[]>();
            List<byte> cur = new List<byte>();
            foreach (byte[] c in commands)
            {
                if (cur.Count + c.Length > 1300 && cur.Count > 0) { packets.Add(cur.ToArray()); cur.Clear(); }
                cur.AddRange(c);
            }
            if (cur.Count > 0) packets.Add(cur.ToArray());
            foreach (byte[] payload in packets)
            {
                sent++;
                if (SendReliable(payload)) ok++;
            }
            // laisse le mélangeur renvoyer l'état mis à jour
            Pump(800);
        }
        List<object> outCmds = new List<object>();
        foreach (Dictionary<string, object> v in state.Values) outCmds.Add(v);
        return new Dictionary<string, object> { { "product", product }, { "cmds", outCmds }, { "sent", sent }, { "acked", ok } };
    }

    void Connect()
    {
        byte[] hello = { 0x10, 0x14, 0x53, 0xAB, 0x00, 0x00, 0x00, 0x00, 0x00, 0x3A, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00 };
        DateTime start = DateTime.Now, lastHello = DateTime.MinValue;
        bool helloOk = false;
        while ((DateTime.Now - start).TotalMilliseconds < 3000)
        {
            if ((DateTime.Now - lastHello).TotalMilliseconds > 1000) { udp.Send(hello, hello.Length); lastHello = DateTime.Now; }
            byte[] p = Receive();
            if (p == null || p.Length < 12) continue;
            int flags = p[0] >> 3;
            if ((flags & F_HELLO) != 0)
            {
                if (p.Length >= 13 && p[12] == 0x03) throw new Exception("Le mélangeur refuse la connexion (trop de clients connectés)");
                helloOk = true;
                break;
            }
        }
        if (!helloOk) throw new Exception("Pas de réponse du mélangeur (UDP 9910). Vérifiez l'adresse IP et le réseau.");
        byte[] ans = { 0x80, 0x0C, 0x53, 0xAB, 0x00, 0x00, 0x00, 0x00, 0x00, 0x03, 0x00, 0x00 };
        udp.Send(ans, ans.Length);
        start = DateTime.Now;
        while (!initDone && (DateTime.Now - start).TotalMilliseconds < 12000)
        {
            byte[] p = Receive();
            if (p != null) Handle(p);
        }
        if (!initDone) throw new Exception("Connexion établie mais état initial incomplet (délai dépassé)");
    }

    byte[] Receive()
    {
        try { IPEndPoint ep = null; return udp.Receive(ref ep); }
        catch (SocketException) { return null; }
    }

    void Pump(int ms)
    {
        DateTime start = DateTime.Now;
        while ((DateTime.Now - start).TotalMilliseconds < ms) { byte[] p = Receive(); if (p != null) Handle(p); }
    }

    void Handle(byte[] p)
    {
        if (p.Length < 12) return;
        int flags = p[0] >> 3;
        int len = Math.Min(((p[0] & 0x07) << 8) | p[1], p.Length);
        session = (ushort)((p[2] << 8) | p[3]);
        int remoteId = (p[10] << 8) | p[11];
        if ((flags & F_ACKREPLY) != 0) acked.Add((p[4] << 8) | p[5]);
        if ((flags & F_ACKREQ) != 0)
        {
            SendAck(remoteId);
            if (seen.Contains(remoteId)) return;
            seen.Add(remoteId);
        }
        int off = 12;
        while (off + 8 <= len)
        {
            int cl = (p[off] << 8) | p[off + 1];
            if (cl < 8 || off + cl > len) break;
            string name = Encoding.ASCII.GetString(p, off + 4, 4);
            if (name == "InCm") initDone = true;
            if (name == "_pin") product = Encoding.ASCII.GetString(p, off + 8, cl - 8).Split('\0')[0].Trim();
            if (want.Contains(name))
            {
                byte[] d = new byte[cl - 8];
                Array.Copy(p, off + 8, d, 0, d.Length);
                // garde le dernier état par clé (nom + 2 premiers octets = identifiant de l'objet)
                int kl = (name == "_pin" || name == "_ver" || name == "_top") ? 0 : (name == "MvPr" ? 1 : 2);
                string key = name + ":" + (kl > 0 && d.Length > 0 ? d[0] : 0) + ":" + (kl > 1 && d.Length > 1 ? d[1] : 0);
                state[key] = new Dictionary<string, object> { { "n", name }, { "d", Convert.ToBase64String(d) } };
            }
            off += cl;
        }
    }

    void SendAck(int remoteId)
    {
        byte[] a = new byte[12];
        a[0] = 0x80; a[1] = 0x0C;
        a[2] = (byte)(session >> 8); a[3] = (byte)session;
        a[4] = (byte)(remoteId >> 8); a[5] = (byte)remoteId;
        udp.Send(a, a.Length);
    }

    bool SendReliable(byte[] payload)
    {
        localId = (localId + 1) & 0x7FFF;
        int id = localId;
        byte[] pk = new byte[12 + payload.Length];
        Array.Copy(payload, 0, pk, 12, payload.Length);
        for (int attempt = 0; attempt < 6; attempt++)
        {
            int flags = F_ACKREQ | (attempt > 0 ? F_RETRANSMIT : 0);
            int word = (flags << 11) | pk.Length;
            pk[0] = (byte)(word >> 8); pk[1] = (byte)word;
            pk[2] = (byte)(session >> 8); pk[3] = (byte)session;
            pk[10] = (byte)(id >> 8); pk[11] = (byte)id;
            udp.Send(pk, pk.Length);
            DateTime t = DateTime.Now;
            while ((DateTime.Now - t).TotalMilliseconds < 300)
            {
                byte[] r = Receive();
                if (r != null) Handle(r);
                if (acked.Contains(id)) return true;
            }
        }
        return false;
    }

    public void Dispose() { try { udp.Close(); } catch { } }
}

// Recherche des équipements Blackmagic sur les réseaux locaux (mode « sur le chantier ») :
//   ATEM : réponse au paquet Hello en UDP 9910 ; Videohub et MultiView : port TCP 9990 ouvert ;
//   Web Presenter / Streaming Encoder : port TCP 9977 ouvert.
// Balaye le /24 de chaque interface réseau active (et les préfixes « a.b.c » demandés), 8 réseaux au plus.
// Le modèle et la configuration sont lus ensuite par /api/atem et /api/videohub.
static class NetScan
{
    public static object Run(string subnetsCsv)
    {
        List<string> prefixes = new List<string>();
        foreach (string s in (subnetsCsv ?? "").Split(new[] { ',', ';', ' ' }, StringSplitOptions.RemoveEmptyEntries))
        {
            string[] parts = s.Trim().TrimEnd('.').Split('.');
            if (parts.Length < 3) continue;
            string p = parts[0] + "." + parts[1] + "." + parts[2];
            IPAddress tmp;
            if (IPAddress.TryParse(p + ".1", out tmp) && !prefixes.Contains(p)) prefixes.Add(p);
        }
        List<string> self = new List<string>();
        foreach (NetworkInterface ni in NetworkInterface.GetAllNetworkInterfaces())
        {
            if (ni.OperationalStatus != OperationalStatus.Up || ni.NetworkInterfaceType == NetworkInterfaceType.Loopback) continue;
            foreach (UnicastIPAddressInformation ua in ni.GetIPProperties().UnicastAddresses)
            {
                if (ua.Address.AddressFamily != AddressFamily.InterNetwork) continue;
                byte[] b = ua.Address.GetAddressBytes();
                if (b[0] == 127 || (b[0] == 169 && b[1] == 254)) continue;
                self.Add(ua.Address.ToString());
                string p = b[0] + "." + b[1] + "." + b[2];
                if (!prefixes.Contains(p)) prefixes.Add(p);
            }
        }
        if (prefixes.Count > 8) prefixes = prefixes.GetRange(0, 8);
        List<string> hosts = new List<string>();
        foreach (string p in prefixes) for (int i = 1; i < 255; i++) { string h = p + "." + i; if (!self.Contains(h)) hosts.Add(h); }

        // Videohub / MultiView : TCP 9990 ; Web Presenter / Streaming Encoder : TCP 9977
        List<string> vh = TcpOpen(hosts, 9990), wp = TcpOpen(hosts, 9977);

        // ATEM : Hello UDP 9910 envoyé à toutes les adresses, on garde celles qui répondent
        List<string> atem = new List<string>();
        byte[] hello = { 0x10, 0x14, 0x53, 0xAB, 0x00, 0x00, 0x00, 0x00, 0x00, 0x3A, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00 };
        using (UdpClient u = new UdpClient(0))
        {
            u.Client.ReceiveTimeout = 100;
            // Windows : ignore les « port inaccessible » ICMP, qui feraient échouer les réceptions suivantes
            try { u.Client.IOControl(-1744830452, new byte[] { 0, 0, 0, 0 }, null); } catch { }
            for (int round = 0; round < 2; round++)
            {
                foreach (string h in hosts) { try { u.Send(hello, hello.Length, new IPEndPoint(IPAddress.Parse(h), 9910)); } catch { } }
                DateTime t0 = DateTime.Now;
                while ((DateTime.Now - t0).TotalMilliseconds < 800)
                {
                    try
                    {
                        IPEndPoint ep = null; byte[] p = u.Receive(ref ep);
                        if (p != null && p.Length >= 12 && ((p[0] >> 3) & 0x02) != 0) { string ip = ep.Address.ToString(); if (!atem.Contains(ip)) atem.Add(ip); }
                    }
                    catch (SocketException) { }
                    catch (ObjectDisposedException) { break; }
                }
            }
        }
        return new Dictionary<string, object> { { "atem", atem }, { "videohub", vh }, { "webpresenter", wp }, { "subnets", prefixes } };
    }

    // Adresses dont le port TCP est ouvert (connexions lancées par lots de 256, 600 ms par lot)
    static List<string> TcpOpen(List<string> hosts, int port)
    {
        List<string> found = new List<string>();
        for (int k = 0; k < hosts.Count; k += 256)
        {
            int n = Math.Min(256, hosts.Count - k);
            Socket[] socks = new Socket[n]; IAsyncResult[] ars = new IAsyncResult[n];
            for (int j = 0; j < n; j++)
            {
                try { socks[j] = new Socket(AddressFamily.InterNetwork, SocketType.Stream, ProtocolType.Tcp); ars[j] = socks[j].BeginConnect(IPAddress.Parse(hosts[k + j]), port, null, null); }
                catch { socks[j] = null; }
            }
            DateTime t0 = DateTime.Now;
            for (int j = 0; j < n; j++)
            {
                if (socks[j] == null || ars[j] == null) continue;
                int left = 600 - (int)(DateTime.Now - t0).TotalMilliseconds;
                bool done = ars[j].IsCompleted || (left > 0 && ars[j].AsyncWaitHandle.WaitOne(left));
                if (done) { try { socks[j].EndConnect(ars[j]); if (socks[j].Connected) found.Add(hosts[k + j]); } catch { } }
                try { socks[j].Close(); } catch { }
            }
        }
        return found;
    }
}

// Déports Videohub (Smart Control Pro, Master Control Pro) : ils ne répondent à aucun protocole documenté,
// RBMagic vérifie seulement qu'ils sont joignables (ping ICMP). Adresse IPv4 littérale uniquement.
static class Reach
{
    public static object Ping(string host)
    {
        IPAddress ip;
        host = (host ?? "").Trim();
        if (!IPAddress.TryParse(host, out ip) || ip.AddressFamily != AddressFamily.InterNetwork)
            return new { ok = false, error = "adresse IP invalide" };
        try
        {
            using (System.Net.NetworkInformation.Ping p = new System.Net.NetworkInformation.Ping())
            {
                for (int i = 0; i < 2; i++)
                {
                    System.Net.NetworkInformation.PingReply r = p.Send(ip, 1000);
                    if (r.Status == System.Net.NetworkInformation.IPStatus.Success) return new { ok = true, ms = r.RoundtripTime };
                }
            }
            return new { ok = false, error = "pas de réponse" };
        }
        catch (Exception e) { return new { ok = false, error = e.Message }; }
    }
}
