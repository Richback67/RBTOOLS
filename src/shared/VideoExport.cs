// Export vidéo de RBPattern, partagé par Windows et Mac (C# 5).
// L'interface rend chaque image de la mire (RGBA, 1:1) et l'envoie par /api/video/frame ;
// RBTools la passe à ffmpeg (entrée brute sur stdin), qui encode en HAP, ProRes 422 LT, ProRes 422, H.264 ou H.265.
// Les mires sonores (calage labial) envoient d'abord leur piste son (PCM 16 bits stéréo 48 kHz) par /api/video/audio.
// ffmpeg est fourni à part : un zip par plateforme joint aux releases GitHub (ffmpeg-windows.zip, ffmpeg-mac-x64.zip,
// ffmpeg-mac-arm64.zip), que le bouton « Installer ffmpeg » télécharge dans le dossier utilisateur de RBTools.
// Il est cherché à côté de l'application, dans ce dossier, puis dans le PATH et les emplacements habituels (winget, Homebrew).
using System;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.Collections.Specialized;
using System.Diagnostics;
using System.IO;
using System.IO.Compression;
using System.Text;

class VideoExport
{
    public Func<object, string> ToJson;
    public Func<string, string, string> AskPath;   // (nom proposé, extension) → chemin choisi, ou null si annulé
    public string AppDir = "";

    readonly object L = new object();
    Process proc; Stream input; string outPath, tmpPath, audioPath; int w, h; long frames;
    BlockingCollection<byte[]> queue; System.Threading.Thread writer; byte[] last; volatile string werr;
    byte[] audio;   // piste son en attente du prochain export
    readonly StringBuilder err = new StringBuilder();

    static bool IsWindows { get { return Environment.OSVersion.Platform == PlatformID.Win32NT; } }

    public string FindFfmpeg()
    {
        string exe = IsWindows ? "ffmpeg.exe" : "ffmpeg";
        List<string> l = new List<string>();
        if (AppDir != "") { l.Add(Path.Combine(AppDir, exe)); l.Add(Path.Combine(Path.Combine(AppDir, "ffmpeg"), exe)); l.Add(Path.Combine(Path.Combine(Path.Combine(AppDir, "ffmpeg"), "bin"), exe)); }
        l.Add(Path.Combine(FfDir, exe));
        foreach (string d in (Environment.GetEnvironmentVariable("PATH") ?? "").Split(Path.PathSeparator))
            if (d.Trim() != "") try { l.Add(Path.Combine(d.Trim().Trim('"'), exe)); } catch (ArgumentException) { }
        if (IsWindows)
        {
            string la = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
            l.Add(Path.Combine(la, @"Microsoft\WinGet\Links\ffmpeg.exe"));
            l.Add(@"C:\ffmpeg\bin\ffmpeg.exe");
            l.Add(Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), @"ffmpeg\bin\ffmpeg.exe"));
        }
        else { l.Add("/opt/homebrew/bin/ffmpeg"); l.Add("/usr/local/bin/ffmpeg"); l.Add("/opt/local/bin/ffmpeg"); }
        foreach (string p in l) if (File.Exists(p)) return p;
        return null;
    }

    public string Handle(string path, NameValueCollection q, byte[] body)
    {
        try
        {
            switch (path)
            {
                case "/api/video/status": { string f = FindFfmpeg(); return ToJson(new { ffmpeg = f ?? "", ok = f != null, asset = Asset, inst = new { run = instRun, got = instGot, total = instTotal, err = instErr ?? "" } }); }
                case "/api/video/install": Install(q["tag"] ?? ""); return ToJson(new { ok = true });
                case "/api/video/audio": lock (L) audio = body != null && body.Length > 0 ? body : null; return ToJson(new { ok = true });
                case "/api/video/start": return ToJson(Start(q));
                case "/api/video/frame": Frame(body, q["same"] == "1"); return ToJson(new { ok = true, n = frames });
                case "/api/video/end": return ToJson(End());
                case "/api/video/cancel": Cancel(); return ToJson(new { ok = true });
            }
            throw new Exception("commande inconnue");
        }
        catch (Exception e) { return ToJson(new { error = e.Message }); }
    }

    static string Q(string s) { return "\"" + s.Replace("\"", "\\\"") + "\""; }

    object Start(NameValueCollection q)
    {
        lock (L)
        {
            if (proc != null) Cancel();
            string ff = FindFfmpeg();
            if (ff == null) throw new Exception(IsWindows
                ? "ffmpeg est introuvable. Installez-le (par exemple : winget install Gyan.FFmpeg) ou placez ffmpeg.exe à côté de RBTools.exe, puis relancez l'export."
                : "ffmpeg est introuvable. Installez-le (par exemple : brew install ffmpeg), puis relancez l'export.");
            int n, d;
            if (!int.TryParse(q["w"], out w) || !int.TryParse(q["h"], out h) || w < 16 || h < 16 || w > 16384 || h > 16384) throw new Exception("taille d'image invalide");
            if (!int.TryParse(q["n"], out n) || n <= 0) n = 50; if (!int.TryParse(q["d"], out d) || d <= 0) d = 1;
            string codec = q["codec"] ?? "h264", matrix = q["sd"] == "1" ? "bt601" : "bt709", inRange = q["legal"] == "1" ? "pc" : "tv";
            string tag = matrix == "bt601" ? "-colorspace smpte170m -color_primaries smpte170m -color_trc smpte170m" : "-colorspace bt709 -color_primaries bt709 -color_trc bt709";
            // RGB → YUV : matrice 601 / 709 ; mire déjà en niveaux légaux → recopie sans recompression des niveaux
            string yuv = "-vf scale=out_color_matrix=" + matrix + ":out_range=" + inRange + ":flags=accurate_rnd+full_chroma_int " + tag + " -color_range tv";
            string args, ext;
            switch (codec)
            {
                case "hap":
                    if (w % 4 != 0 || h % 4 != 0) throw new Exception("HAP demande une largeur et une hauteur multiples de 4 (ici " + w + " × " + h + ").");
                    args = "-c:v hap -format hap -chunks 4"; ext = "mov"; break;
                case "prores_lt": args = yuv + " -c:v prores_ks -profile:v 1 -pix_fmt yuv422p10le -vendor apl0"; ext = "mov"; break;
                case "prores": args = yuv + " -c:v prores_ks -profile:v 2 -pix_fmt yuv422p10le -vendor apl0"; ext = "mov"; break;
                case "h265":
                    if (w % 2 != 0 || h % 2 != 0) throw new Exception("H.265 demande une largeur et une hauteur paires.");
                    args = yuv + " -c:v libx265 -preset medium -crf 14 -pix_fmt yuv420p -tag:v hvc1 -movflags +faststart"; ext = "mp4"; break;
                default:
                    if (w % 2 != 0 || h % 2 != 0) throw new Exception("H.264 demande une largeur et une hauteur paires.");
                    args = yuv + " -c:v libx264 -preset medium -crf 12 -pix_fmt yuv420p -movflags +faststart"; ext = "mp4"; break;
            }
            string name = (q["name"] ?? "pattern").Trim(); if (name == "") name = "pattern";
            foreach (char c in Path.GetInvalidFileNameChars()) name = name.Replace(c, '-');
            string chosen = AskPath(name + "." + ext, ext);
            if (string.IsNullOrEmpty(chosen)) return new { cancelled = true };
            if (!chosen.EndsWith("." + ext, StringComparison.OrdinalIgnoreCase)) chosen += "." + ext;
            outPath = chosen;
            // encodage dans un fichier temporaire, renommé à la fin : un export annulé ne laisse pas de fichier à moitié écrit
            tmpPath = Path.Combine(Path.GetDirectoryName(chosen), "." + Path.GetFileNameWithoutExtension(chosen) + ".rbtools-tmp." + ext);
            // piste son : PCM brut (16 bits, stéréo, 48 kHz) écrit à côté, en seconde entrée ; PCM dans le .mov, AAC dans le .mp4
            string aIn = "", aOut = "-an";
            TryDelete(audioPath); audioPath = null;
            byte[] snd = audio; audio = null;
            if (q["audio"] == "1" && snd != null)
            {
                audioPath = Path.Combine(Path.GetTempPath(), "rbtools-audio-" + Guid.NewGuid().ToString("N") + ".pcm");
                File.WriteAllBytes(audioPath, snd);
                aIn = " -f s16le -ar 48000 -ac 2 -i " + Q(audioPath);
                aOut = "-map 0:v -map 1:a " + (ext == "mp4" ? "-c:a aac -b:a 256k" : "-c:a pcm_s16le");
            }
            ProcessStartInfo psi = new ProcessStartInfo(ff,
                "-hide_banner -loglevel error -y -f rawvideo -pix_fmt rgba -s " + w + "x" + h + " -framerate " + n + "/" + d + " -i -" + aIn + " " + aOut + " " + args + " " + Q(tmpPath));
            psi.UseShellExecute = false; psi.RedirectStandardInput = true; psi.RedirectStandardError = true; psi.RedirectStandardOutput = true; psi.CreateNoWindow = true;
            err.Length = 0; frames = 0;
            proc = new Process(); proc.StartInfo = psi;
            proc.ErrorDataReceived += (s, e) => { if (e.Data != null) lock (err) { if (err.Length < 8000) err.AppendLine(e.Data); } };
            proc.OutputDataReceived += (s, e) => { };
            proc.Start(); proc.BeginErrorReadLine(); proc.BeginOutputReadLine();
            input = proc.StandardInput.BaseStream;
            werr = null; last = null;
            BlockingCollection<byte[]> qq = queue = new BlockingCollection<byte[]>(new ConcurrentQueue<byte[]>(), Math.Max(2, Math.Min(8, (64 << 20) / (w * h * 4))));
            Stream s0 = input;
            writer = new System.Threading.Thread(() => Writer(qq, s0)) { IsBackground = true, Name = "ffmpeg-stdin" };
            writer.Start();
            return new { ok = true, path = outPath, ffmpeg = ff };
        }
    }

    // Les images passent par une file vers un fil d'écriture : la réponse HTTP part sans attendre ffmpeg,
    // l'interface prépare l'image suivante pendant que ffmpeg encode (la file pleine ralentit l'envoi).
    // same=1 : même image que la précédente, sans la renvoyer (mire fixe : une seule image transmise).
    void Frame(byte[] body, bool same)
    {
        byte[] img; BlockingCollection<byte[]> qq;
        lock (L)
        {
            if (proc == null) throw new Exception("aucun export en cours");
            if (werr != null || proc.HasExited) throw new Exception("ffmpeg s'est arrêté : " + ErrText());
            img = same ? last : body;
            if (img == null || img.Length != w * h * 4) throw new Exception("image incomplète (" + (img == null ? 0 : img.Length) + " octets)");
            last = img; qq = queue; frames++;
        }
        try { while (!qq.TryAdd(img, 500)) if (werr != null) break; }
        catch (InvalidOperationException) { throw new Exception("export interrompu"); }   // file fermée ou libérée (annulation)
        if (werr != null) throw new Exception("ffmpeg s'est arrêté : " + ErrText());
    }

    void Writer(BlockingCollection<byte[]> qq, Stream s)
    {
        foreach (byte[] f in qq.GetConsumingEnumerable())
        {
            if (werr != null) continue;   // on vide la file sans écrire, pour ne bloquer personne
            try { s.Write(f, 0, f.Length); } catch (Exception e) { werr = e.Message; }
        }
    }

    void StopWriter()
    {
        if (queue == null) return;
        try { queue.CompleteAdding(); } catch (Exception) { }
        if (writer != null) writer.Join();
        queue.Dispose(); queue = null; writer = null; last = null;
    }

    object End()
    {
        lock (L)
        {
            if (proc == null) throw new Exception("aucun export en cours");
            StopWriter();
            try { input.Flush(); input.Close(); } catch (IOException) { }
            bool done = proc.WaitForExit(15 * 60 * 1000);
            int code = done ? proc.ExitCode : -1;
            if (!done) try { proc.Kill(); } catch (Exception) { }
            proc.Dispose(); proc = null; TryDelete(audioPath); audioPath = null;
            if (code != 0) { TryDelete(tmpPath); throw new Exception("échec de l'encodage ffmpeg : " + ErrText()); }
            if (File.Exists(outPath)) File.Delete(outPath);
            File.Move(tmpPath, outPath);
            return new { ok = true, path = outPath, frames = frames, size = new FileInfo(outPath).Length };
        }
    }

    public void Cancel()
    {
        lock (L)
        {
            if (proc == null) return;
            try { if (queue != null) queue.CompleteAdding(); } catch (Exception) { }
            try { if (!proc.HasExited) proc.Kill(); } catch (Exception) { }
            StopWriter();
            try { proc.WaitForExit(5000); } catch (Exception) { }
            proc.Dispose(); proc = null; TryDelete(tmpPath); TryDelete(audioPath); audioPath = null;
        }
    }

    string ErrText() { lock (err) { string s = err.ToString().Trim(); return s == "" ? "erreur inconnue" : (s.Length > 600 ? s.Substring(s.Length - 600) : s); } }
    static void TryDelete(string p) { try { if (p != null && File.Exists(p)) File.Delete(p); } catch (Exception) { } }
    // ---- ffmpeg fourni par RBTools ----
    // Dossier utilisateur : %LOCALAPPDATA%\RBTools\ffmpeg (Windows), ~/Library/Application Support/RBTools/ffmpeg (Mac).
    // Hors du paquet de l'application : la mise à jour de RBTools.app ne l'efface pas, et RBTools.exe peut être déplacé.
    static string FfDir
    {
        get
        {
            string b = IsWindows ? Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData)
                : Path.Combine(Path.Combine(Environment.GetEnvironmentVariable("HOME") ?? "", "Library"), "Application Support");
            return Path.Combine(Path.Combine(b, "RBTools"), "ffmpeg");
        }
    }

    // Nom du zip de la release pour cet ordinateur (Mac : version native Apple Silicon, même si RBTools tourne sous Rosetta)
    static string asset;
    static string Asset
    {
        get
        {
            if (asset != null) return asset;
            if (IsWindows) return asset = "ffmpeg-windows.zip";
            bool arm = false;
            try
            {
                ProcessStartInfo psi = new ProcessStartInfo("/usr/sbin/sysctl", "-n hw.optional.arm64") { UseShellExecute = false, RedirectStandardOutput = true, CreateNoWindow = true };
                using (Process p = Process.Start(psi)) { arm = p.StandardOutput.ReadToEnd().Trim() == "1"; p.WaitForExit(5000); }
            }
            catch (Exception) { }
            return asset = arm ? "ffmpeg-mac-arm64.zip" : "ffmpeg-mac-x64.zip";
        }
    }

    volatile bool instRun; long instGot, instTotal; string instErr;

    // Téléchargement en arrière-plan ; l'interface suit la progression par /api/video/status
    void Install(string tag)
    {
        lock (L)
        {
            if (instRun) return;
            instRun = true; instGot = 0; instTotal = -1; instErr = null;
        }
        new System.Threading.Thread(() =>
        {
            try { InstallZip(Updater.Fichier(tag, Asset, 300L * 1024 * 1024, (g, t) => { instGot = g; instTotal = t; })); }
            catch (Exception e) { instErr = e.Message; }
            finally { instRun = false; }
        }) { IsBackground = true }.Start();
    }

    void InstallZip(byte[] data)
    {
        string exe = IsWindows ? "ffmpeg.exe" : "ffmpeg", dir = FfDir, bin = Path.Combine(dir, exe);
        Dictionary<string, byte[]> l = LireZip(data, exe);   // tout est lu et contrôlé avant d'écrire quoi que ce soit
        Directory.CreateDirectory(dir);
        foreach (KeyValuePair<string, byte[]> e in l)
        {
            string dst = Path.Combine(dir, e.Key), part = dst + ".part";
            File.WriteAllBytes(part, e.Value);
            if (File.Exists(dst)) File.Delete(dst);
            File.Move(part, dst);
        }
        if (!IsWindows) Updater.Run("/bin/chmod", "755", bin);
        // contrôle : ffmpeg doit démarrer sur cet ordinateur
        ProcessStartInfo psi = new ProcessStartInfo(bin, "-hide_banner -version") { UseShellExecute = false, RedirectStandardOutput = true, RedirectStandardError = true, CreateNoWindow = true };
        using (Process p = Process.Start(psi))
        {
            p.StandardOutput.ReadToEnd();
            if (!p.WaitForExit(20000) || p.ExitCode != 0) throw new Exception("ffmpeg installé mais il ne démarre pas sur cet ordinateur");
        }
    }

    // Programme et textes de licence d'un zip ffmpeg (nom seul, jamais de chemin), avec un nombre d'entrées et des tailles bornés
    public static Dictionary<string, byte[]> LireZip(byte[] data, string exe)
    {
        Dictionary<string, byte[]> l = new Dictionary<string, byte[]>(StringComparer.OrdinalIgnoreCase);
        using (MemoryStream ms = new MemoryStream(data))
        using (ZipArchive z = new ZipArchive(ms, ZipArchiveMode.Read))
        {
            if (z.Entries.Count > 200) throw new Exception("zip ffmpeg inattendu : trop de fichiers");
            foreach (ZipArchiveEntry e in z.Entries)
            {
                string n = e.FullName.Substring(e.FullName.LastIndexOfAny(new[] { '/', '\\' }) + 1);
                bool isExe = n.Equals(exe, StringComparison.OrdinalIgnoreCase);
                if (!isExe && (!n.EndsWith(".txt", StringComparison.OrdinalIgnoreCase) || n.IndexOfAny(Path.GetInvalidFileNameChars()) >= 0)) continue;
                if (l.ContainsKey(n) || l.Count >= 20) throw new Exception("zip ffmpeg inattendu : fichiers en double ou trop nombreux");
                using (Stream s = e.Open()) l[isExe ? exe : n] = Securite.LireFlux(s, e.Length, isExe ? 500L * 1024 * 1024 : 2L * 1024 * 1024, 300, null);
            }
        }
        if (!l.ContainsKey(exe)) throw new Exception("le zip ne contient pas " + exe);
        return l;
    }
}
