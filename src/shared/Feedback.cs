// Suggestions envoyées depuis l'écran d'accueil (C# 5, Windows et Mac).
// L'interface appelle /api/feedback ; le message part par HTTPS vers le service FormSubmit, qui le transfère
// par e-mail à l'auteur de RBTools. Aucun identifiant ni mot de passe n'est embarqué dans l'application.
// Le premier envoi déclenche un e-mail d'activation (une seule fois) à l'adresse de destination.
using System;
using System.IO;
using System.Net;
using System.Text;
using System.Text.RegularExpressions;

static class Feedback
{
    const string To = "richardloubieres.pro@outlook.fr";
    const string Endpoint = "https://formsubmit.co/ajax/" + To;
    const int MaxPerRun = 20;
    static readonly object L = new object();
    static DateTime last = DateTime.MinValue;
    static int count;

    // Texte sans caractères de contrôle (sauf retours à la ligne et tabulations), longueur bornée
    static string Clean(string s, int max)
    {
        s = Regex.Replace(s ?? "", @"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]", "").Trim();
        return s.Length > max ? s.Substring(0, max) : s;
    }

    public static void Send(string name, string email, string tool, string message, string version, string platform, string lang, string fiche = "")
    {
        // Proposition d'équipement : code « RBT1.… » produit par la base (src/cablage/proposition.js)
        fiche = (fiche ?? "").Trim();
        if (fiche != "" && !Regex.IsMatch(fiche, @"^RBT[01]\.[A-Za-z0-9_\-]{1,60000}\.$")) throw new Exception("Fiche d'équipement illisible.");
        message = Clean(message, 5000);
        name = Clean(name, 80).Replace("\n", " ");
        email = Clean(email, 120);
        tool = Clean(tool, 40);
        if (message.Length < 3) throw new Exception("Écrivez votre message avant d'envoyer.");
        if (email != "" && !Regex.IsMatch(email, @"^[^\s@<>""]+@[^\s@<>""]+\.[^\s@<>""]+$")) throw new Exception("Adresse e-mail invalide.");
        lock (L)
        {
            if ((DateTime.Now - last).TotalSeconds < 20) throw new Exception("Patientez quelques secondes avant d'envoyer une autre suggestion.");
            if (count >= MaxPerRun) throw new Exception("Trop de suggestions envoyées : relancez RBTools pour en envoyer d'autres.");
            last = DateTime.Now; count++;
        }

        StringBuilder f = new StringBuilder();
        Action<string, string> add = (k, v) => { if (f.Length > 0) f.Append('&'); f.Append(Uri.EscapeDataString(k)).Append('=').Append(Uri.EscapeDataString(v ?? "")); };
        add("_subject", fiche != "" ? "RBTools · Proposition d'équipement" : "RBTools · Suggestion (" + (tool == "" ? "RBTools" : tool) + ")");
        add("_template", "table");
        add("_captcha", "false");
        add("Nom", name == "" ? "(anonyme)" : name);
        if (email != "") add("email", email);   // FormSubmit s'en sert comme adresse de réponse
        add("Outil", tool);
        add("Version", "RBTools " + Clean(version, 20) + " · " + Clean(platform, 10) + " · " + Clean(lang, 5));
        add("Message", message);
        if (fiche != "") add("Fiche", fiche);
        byte[] body = Encoding.UTF8.GetBytes(f.ToString());

        string text;
        try
        {
            ServicePointManager.SecurityProtocol |= SecurityProtocolType.Tls12;
            HttpWebRequest r = (HttpWebRequest)WebRequest.Create(Endpoint);
            r.Method = "POST";
            r.ContentType = "application/x-www-form-urlencoded";
            r.Accept = "application/json";
            r.UserAgent = "RBTools/" + AppInfo.Version;
            r.Referer = "https://github.com/" + (AppInfo.Repo == "" ? "Richback67/RBTOOLS" : AppInfo.Repo);
            r.Timeout = 15000; r.ReadWriteTimeout = 15000;
            r.ContentLength = body.Length;
            using (Stream s = r.GetRequestStream()) s.Write(body, 0, body.Length);
            using (WebResponse w = r.GetResponse())
            using (Stream s = w.GetResponseStream()) text = Encoding.UTF8.GetString(Securite.LireFlux(s, w.ContentLength, 1 << 20, 20, null));
        }
        catch (WebException e)
        {
            text = null;
            try { if (e.Response != null) using (Stream s = e.Response.GetResponseStream()) text = Encoding.UTF8.GetString(Securite.LireFlux(s, e.Response.ContentLength, 1 << 20, 20, null)); } catch { }
            if (text == null) { lock (L) { count--; last = DateTime.MinValue; } throw new Exception("Pas de connexion Internet ou service d'envoi indisponible."); }
        }
        if (Regex.IsMatch(text, @"""success""\s*:\s*(true|""true"")")) return;
        lock (L) { count--; last = DateTime.MinValue; }
        if (Regex.IsMatch(text, "activat", RegexOptions.IgnoreCase))
            throw new Exception("Le service d'envoi doit d'abord être activé par l'auteur de RBTools. Utilisez votre messagerie en attendant.");
        Match m = Regex.Match(text, @"""message""\s*:\s*""([^""]{1,200})""");
        throw new Exception(m.Success ? m.Groups[1].Value : "Pas de connexion Internet ou service d'envoi indisponible.");
    }
}
