// Canal chiffré entre la tablette et RBTools (C# 5, Windows et Mac). Même protocole dans src/app/tablet.html.
// La page de la tablette est servie en HTTP sur le réseau local : le navigateur n'y propose pas de chiffrement tout fait
// (WebCrypto est réservé au HTTPS). Le canal est donc construit ici avec des briques normalisées :
//  - échange de clés X25519 (RFC 7748), neuf à chaque connexion ; dérivation par HMAC-SHA256 (principe HKDF, RFC 5869) ;
//  - ChaCha20 (RFC 8439) puis HMAC-SHA256 sur le message chiffré, une clé par usage et par sens ;
//  - la clé du QR code n'est jamais transmise : la tablette prouve qu'elle la connaît, et elle entre dans la dérivation.
// Ce que le canal ne couvre pas : la page elle-même arrive en HTTP ; une machine capable de la modifier au passage reste un risque.
using System;
using System.Collections.Generic;
using System.Numerics;
using System.Security.Cryptography;
using System.Text;

static class Crypto
{
    static readonly BigInteger P = BigInteger.Pow(2, 255) - 19;
    static BigInteger Mod(BigInteger a) { a = BigInteger.Remainder(a, P); return a.Sign < 0 ? a + P : a; }
    static BigInteger Lire(byte[] b) { byte[] x = new byte[33]; Array.Copy(b, x, 32); return new BigInteger(x); }

    // Point public ou secret partagé : échelle de Montgomery, RFC 7748 § 5
    public static byte[] X25519(byte[] secret, byte[] point)
    {
        if (secret.Length != 32 || point.Length != 32) throw new ArgumentException("X25519");
        byte[] k = (byte[])secret.Clone(), u = (byte[])point.Clone();
        k[0] &= 248; k[31] &= 127; k[31] |= 64; u[31] &= 127;
        BigInteger x1 = Mod(Lire(u)), x2 = 1, z2 = 0, x3 = x1, z3 = 1;
        int echange = 0;
        for (int t = 254; t >= 0; t--)
        {
            int bit = (k[t / 8] >> (t % 8)) & 1;
            if ((echange ^ bit) == 1) { BigInteger y = x2; x2 = x3; x3 = y; y = z2; z2 = z3; z3 = y; }
            echange = bit;
            BigInteger a = x2 + z2, b = x2 - z2, aa = Mod(a * a), bb = Mod(b * b), e = aa - bb, da = Mod((x3 - z3) * a), cb = Mod((x3 + z3) * b), s = da + cb, d = da - cb;
            x3 = Mod(s * s); z3 = Mod(x1 * Mod(d * d)); x2 = Mod(aa * bb); z2 = Mod(e * (aa + 121665 * e));
        }
        if (echange == 1) { x2 = x3; z2 = z3; }
        byte[] r = Mod(x2 * BigInteger.ModPow(z2, P - 2, P)).ToByteArray(), o = new byte[32];
        Array.Copy(r, o, Math.Min(32, r.Length));
        return o;
    }
    public static readonly byte[] Base = Point9();
    static byte[] Point9() { byte[] b = new byte[32]; b[0] = 9; return b; }

    static uint R(uint v, int n) { return (v << n) | (v >> (32 - n)); }
    static void Q(uint[] x, int a, int b, int c, int d)
    {
        x[a] += x[b]; x[d] = R(x[d] ^ x[a], 16); x[c] += x[d]; x[b] = R(x[b] ^ x[c], 12);
        x[a] += x[b]; x[d] = R(x[d] ^ x[a], 8); x[c] += x[d]; x[b] = R(x[b] ^ x[c], 7);
    }
    // Chiffre ou déchiffre (même opération), RFC 8439 § 2.4
    public static byte[] ChaCha20(byte[] cle, byte[] nonce, uint compteur, byte[] m)
    {
        uint[] s = new uint[16], x = new uint[16];
        s[0] = 0x61707865; s[1] = 0x3320646e; s[2] = 0x79622d32; s[3] = 0x6b206574;
        for (int i = 0; i < 8; i++) s[4 + i] = BitConverter.ToUInt32(cle, i * 4);
        for (int i = 0; i < 3; i++) s[13 + i] = BitConverter.ToUInt32(nonce, i * 4);
        byte[] o = new byte[m.Length];
        for (int p = 0; p < m.Length; p += 64)
        {
            s[12] = compteur++;
            Array.Copy(s, x, 16);
            for (int i = 0; i < 10; i++)
            {
                Q(x, 0, 4, 8, 12); Q(x, 1, 5, 9, 13); Q(x, 2, 6, 10, 14); Q(x, 3, 7, 11, 15);
                Q(x, 0, 5, 10, 15); Q(x, 1, 6, 11, 12); Q(x, 2, 7, 8, 13); Q(x, 3, 4, 9, 14);
            }
            for (int i = 0; i < 64 && p + i < m.Length; i++) o[p + i] = (byte)(m[p + i] ^ (byte)((x[i / 4] + s[i / 4]) >> (8 * (i % 4))));
        }
        return o;
    }

    public static byte[] Joindre(params byte[][] l)
    {
        int n = 0; foreach (byte[] b in l) n += b.Length;
        byte[] r = new byte[n]; n = 0;
        foreach (byte[] b in l) { Array.Copy(b, 0, r, n, b.Length); n += b.Length; }
        return r;
    }
    public static byte[] Partie(byte[] b, int p, int n) { byte[] r = new byte[n]; Array.Copy(b, p, r, 0, n); return r; }
}

// Une connexion chiffrée. Chaque message porte un numéro qui ne sert qu'une fois ; la réponse reprend celui de la demande.
class Canal
{
    const int Fenetre = 2048;
    public readonly string Id;
    public readonly byte[] Public, Preuve;   // clé publique de RBTools pour cette connexion, et preuve qu'il a la même clé de QR code
    readonly byte[] idB, cleA, macA, cleR, macR;   // A : demandes de la tablette ; R : réponses
    ulong max; readonly HashSet<ulong> vus = new HashSet<ulong>();

    // cleQr : clé du QR code quand la tablette a prouvé qu'elle la connaît, sinon tableau vide (appairage par code)
    public Canal(byte[] publicTablette, byte[] cleQr) : this(publicTablette, cleQr, Securite.Alea(32), Securite.Alea(16)) { }
    public Canal(byte[] publicTablette, byte[] cleQr, byte[] secret, byte[] id)
    {
        idB = id; Id = Securite.Hex(id);
        Public = Crypto.X25519(secret, Crypto.Base);
        byte[] partage = Crypto.X25519(secret, publicTablette);
        if (Array.TrueForAll(partage, b => b == 0)) throw new Exception("clé publique refusée");
        byte[] sel;
        using (SHA256 h = SHA256.Create()) sel = h.ComputeHash(Crypto.Joindre(Encoding.ASCII.GetBytes("RBTools tablette v1"), publicTablette, Public, id));
        byte[] k = Securite.Hmac(sel, Crypto.Joindre(partage, cleQr));
        cleA = Securite.Hmac(k, "tablette chiffrement"); macA = Securite.Hmac(k, "tablette controle");
        cleR = Securite.Hmac(k, "pc chiffrement"); macR = Securite.Hmac(k, "pc controle");
        Preuve = Securite.Hmac(k, "pc preuve");
    }

    public static byte[] PreuveCle(byte[] cleQr, string publicTablette) { return Securite.Hmac(cleQr, "cle|" + publicTablette); }

    static byte[] Numero(ulong n) { byte[] b = new byte[8]; for (int i = 7; i >= 0; i--) { b[i] = (byte)n; n >>= 8; } return b; }
    static byte[] Nonce(byte[] num) { byte[] b = new byte[12]; Array.Copy(num, 0, b, 4, 8); return b; }

    // Message reçu : identifiant (16) | numéro (8) | texte chiffré | contrôle (32). null s'il est faux ou déjà vu
    public byte[] Ouvrir(byte[] m, out ulong num)
    {
        num = 0;
        if (m.Length < 56) return null;
        byte[] n = Crypto.Partie(m, 16, 8), corps = Crypto.Partie(m, 0, m.Length - 32);
        if (!Securite.Egal(Securite.Hmac(macA, corps), Crypto.Partie(m, m.Length - 32, 32))) return null;
        foreach (byte b in n) num = (num << 8) | b;
        lock (vus)
        {
            if (num == 0 || (max >= Fenetre && num <= max - Fenetre) || !vus.Add(num)) return null;
            if (num > max) max = num;
            if (vus.Count > 2 * Fenetre) vus.RemoveWhere(x => max >= Fenetre && x <= max - Fenetre);
        }
        return Crypto.ChaCha20(cleA, Nonce(n), 1, Crypto.Partie(m, 24, m.Length - 56));
    }
    // Réponse à la demande numéro num : texte chiffré | contrôle (32), le contrôle couvrant aussi l'identifiant et le numéro
    public byte[] Fermer(ulong num, byte[] clair)
    {
        byte[] n = Numero(num), c = Crypto.ChaCha20(cleR, Nonce(n), 1, clair);
        return Crypto.Joindre(c, Securite.Hmac(macR, Crypto.Joindre(idB, n, c)));
    }
}
