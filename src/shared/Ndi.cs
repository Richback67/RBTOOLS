// Sortie NDI de RB Pattern, partagée par Windows et Mac (C# 5).
// Le runtime NDI n'est pas livré avec RBTools : il est chargé à la demande depuis l'installation de NDI Tools
// (Windows : NDI_RUNTIME_DIR_V6 / V5 ; Mac : libndi.dylib). Sans runtime, la sortie NDI est simplement indisponible.
// L'interface envoie les images de la mire (RGBX, 1:1) par /api/ndi/frame ; un fil d'envoi les passe à NDI à la cadence
// demandée (horloge NDI). Mire fixe : la dernière image est répétée. Mire animée : file de quelques images d'avance ;
// si la file se vide, l'image précédente est répétée (comptée dans « images répétées »).
// Son (calage labial) : PCM float 48 kHz planaire, stéréo, joint à chaque image ; silence quand une image est répétée.
// NDI® est une marque déposée de Vizrt NDI AB.
using System;
using System.Collections.Generic;
using System.Collections.Specialized;
using System.IO;
using System.Runtime.InteropServices;
using System.Threading;

class NdiFrame { public int W, H, Samples; public long N; public bool Anim; public byte[] Data; public float[] Audio; }

class NdiHub
{
    public Func<object, string> ToJson;

    // ---------- Chargement du runtime ----------
    [UnmanagedFunctionPointer(CallingConvention.Cdecl)] [return: MarshalAs(UnmanagedType.U1)] delegate bool FnInit();
    [UnmanagedFunctionPointer(CallingConvention.Cdecl)] delegate IntPtr FnCreate(IntPtr settings);
    [UnmanagedFunctionPointer(CallingConvention.Cdecl)] delegate void FnDestroy(IntPtr inst);
    [UnmanagedFunctionPointer(CallingConvention.Cdecl)] delegate void FnSend(IntPtr inst, IntPtr frame);
    [UnmanagedFunctionPointer(CallingConvention.Cdecl)] delegate int FnConns(IntPtr inst, uint timeoutMs);
    [UnmanagedFunctionPointer(CallingConvention.Cdecl)] delegate IntPtr FnVersion();

    [DllImport("kernel32", CharSet = CharSet.Unicode, SetLastError = true)] static extern IntPtr LoadLibraryEx(string path, IntPtr file, uint flags);
    [DllImport("kernel32", CharSet = CharSet.Ansi)] static extern IntPtr GetProcAddress(IntPtr lib, string name);
    [DllImport("/usr/lib/libSystem.dylib")] static extern IntPtr dlopen(string path, int mode);
    [DllImport("/usr/lib/libSystem.dylib")] static extern IntPtr dlsym(IntPtr lib, string name);

    static readonly object LoadLock = new object();
    static bool tried; static string loadError = "", libPath = "", version = "";
    static FnCreate create; static FnDestroy destroy; static FnSend sendVideo, sendAudio; static FnConns conns;

    static bool IsWindows { get { return Environment.OSVersion.Platform == PlatformID.Win32NT; } }

    static List<string> Candidates()
    {
        List<string> l = new List<string>();
        string[] envs = { "NDI_RUNTIME_DIR_V6", "NDI_RUNTIME_DIR_V5" };
        string file = IsWindows ? "Processing.NDI.Lib.x64.dll" : "libndi.dylib";
        foreach (string e in envs) { string d = Environment.GetEnvironmentVariable(e); if (!string.IsNullOrEmpty(d)) l.Add(Path.Combine(d, file)); }
        if (IsWindows)
        {
            string pf = Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles);
            l.Add(Path.Combine(pf, @"NDI\NDI 6 Tools\Runtime\" + file));
            l.Add(Path.Combine(pf, @"NDI\NDI 6 Runtime\v6\" + file));
            l.Add(Path.Combine(pf, @"NDI\NDI 5 Runtime\v5\" + file));
        }
        else
        {
            l.Add("/usr/local/lib/libndi.dylib");
            l.Add("/opt/homebrew/lib/libndi.dylib");
            l.Add("/Library/NDI SDK for Apple/lib/macOS/libndi.dylib");
            l.Add("/Library/NDI SDK for Apple/lib/macOS/libndi_advanced.dylib");
        }
        return l;
    }

    static T Fn<T>(IntPtr lib, string name) where T : class
    {
        IntPtr p = IsWindows ? GetProcAddress(lib, name) : dlsym(lib, name);
        if (p == IntPtr.Zero) throw new Exception("fonction " + name + " absente du runtime NDI");
        return Marshal.GetDelegateForFunctionPointer(p, typeof(T)) as T;
    }

    static bool Load()
    {
        lock (LoadLock)
        {
            if (tried) return create != null;
            tried = true;
            if (IntPtr.Size != 8) { loadError = "La sortie NDI demande la version 64 bits de RBTools."; return false; }
            IntPtr lib = IntPtr.Zero;
            foreach (string c in Candidates())
            {
                if (!File.Exists(c)) continue;
                try { lib = IsWindows ? LoadLibraryEx(c, IntPtr.Zero, 0x8) : dlopen(c, 2); } catch { lib = IntPtr.Zero; }
                if (lib != IntPtr.Zero) { libPath = c; break; }
            }
            if (lib == IntPtr.Zero) { loadError = "Runtime NDI introuvable : installez NDI Tools (ndi.video/tools), puis relancez RBTools."; return false; }
            try
            {
                FnInit init = Fn<FnInit>(lib, "NDIlib_initialize");
                FnVersion ver = Fn<FnVersion>(lib, "NDIlib_version");
                create = Fn<FnCreate>(lib, "NDIlib_send_create");
                destroy = Fn<FnDestroy>(lib, "NDIlib_send_destroy");
                sendVideo = Fn<FnSend>(lib, "NDIlib_send_send_video_v2");
                sendAudio = Fn<FnSend>(lib, "NDIlib_send_send_audio_v2");
                conns = Fn<FnConns>(lib, "NDIlib_send_get_no_connections");
                if (!init()) { create = null; loadError = "Le runtime NDI refuse de démarrer (processeur non pris en charge ?)."; return false; }
                IntPtr v = ver(); version = v == IntPtr.Zero ? "" : Marshal.PtrToStringAnsi(v);
                return true;
            }
            catch (Exception e) { create = null; loadError = "Runtime NDI inutilisable : " + e.Message; return false; }
        }
    }

    // ---------- Émetteur ----------
    readonly object L = new object(), StartLock = new object();
    readonly List<NdiFrame> queue = new List<NdiFrame>();
    NdiFrame last;
    long lastN = -1;
    IntPtr inst = IntPtr.Zero;
    Thread th;
    volatile bool run;
    string name = "";
    int fpsN = 50000, fpsD = 1000, nConns;
    long sent, repeats, received;
    DateTime started, touched = DateTime.Now;

    const int MaxQueue = 4, AudioRate = 48000;

    public string HandlePc(string path, NameValueCollection q, byte[] body)
    {
        touched = DateTime.Now;
        try
        {
            switch (path)
            {
                case "/api/ndi/status": return ToJson(Status());
                case "/api/ndi/start":
                    {
                        int n, d;
                        if (!int.TryParse(q["n"], out n) || n <= 0) n = 50000;
                        if (!int.TryParse(q["d"], out d) || d <= 0) d = 1000;
                        lock (StartLock) Start((q["name"] ?? "").Trim(), n, d);
                        return ToJson(Status());
                    }
                case "/api/ndi/stop": lock (StartLock) Stop(); return ToJson(Status());
                case "/api/ndi/frame":
                    {
                        int w, h, a;
                        if (!int.TryParse(q["w"], out w) || !int.TryParse(q["h"], out h) || w < 16 || h < 16 || w > 16384 || h > 16384) throw new Exception("taille d'image invalide");
                        int.TryParse(q["a"], out a); if (a < 0 || a > AudioRate) a = 0;
                        int vb = w * h * 4;
                        if (body.Length != vb + a * 2 * 4) throw new Exception("image incomplète (" + body.Length + " octets)");
                        long fn; long.TryParse(q["n"], out fn);
                        NdiFrame f = new NdiFrame { W = w, H = h, Samples = a, Data = body, N = fn, Anim = q["s"] != "1" };
                        if (a > 0) { f.Audio = new float[a * 2]; Buffer.BlockCopy(body, vb, f.Audio, 0, a * 2 * 4); }
                        int qn;
                        lock (L)
                        {
                            if (!f.Anim) { queue.Clear(); last = f; lastN = -1; }
                            else if (f.N > lastN)
                            {
                                // Plusieurs images arrivent en parallèle : rangées par numéro, les plus anciennes sautent si la file déborde
                                int i = queue.Count; while (i > 0 && queue[i - 1].N > f.N) i--;
                                if (i == 0 || queue[i - 1].N != f.N) queue.Insert(i, f);
                                while (queue.Count > MaxQueue) queue.RemoveAt(0);
                            }
                            received++; qn = queue.Count;
                        }
                        return ToJson(new { ok = true, queue = qn, conns = nConns, running = run });
                    }
                default: throw new Exception("commande NDI inconnue");
            }
        }
        catch (Exception e) { return ToJson(new { error = e.Message }); }
    }

    object Status()
    {
        bool ok = Load();
        double secs = run ? (DateTime.Now - started).TotalSeconds : 0;
        return new
        {
            available = ok, error = ok ? "" : loadError, version = version, running = run, name = name,
            conns = nConns, sent = sent, repeats = repeats, received = received,
            fps = secs > 1 ? Math.Round(sent / secs, 2) : 0
        };
    }

    void Start(string n, int fn, int fd)
    {
        if (!Load()) throw new Exception(loadError);
        Stop();
        if (n == "") n = "RB Pattern";
        IntPtr pName = Marshal.StringToHGlobalAnsi(n);
        IntPtr settings = Marshal.AllocHGlobal(24);
        try
        {
            // NDIlib_send_create_t : p_ndi_name, p_groups, clock_video (bool), clock_audio (bool)
            for (int i = 0; i < 24; i++) Marshal.WriteByte(settings, i, 0);
            Marshal.WriteIntPtr(settings, 0, pName);
            Marshal.WriteByte(settings, 16, 1);
            inst = create(settings);
        }
        finally { Marshal.FreeHGlobal(settings); Marshal.FreeHGlobal(pName); }
        if (inst == IntPtr.Zero) throw new Exception("NDI : impossible de créer la source « " + n + " ».");
        name = n; fpsN = fn; fpsD = fd; sent = repeats = received = 0; nConns = 0;
        lock (L) { queue.Clear(); last = null; lastN = -1; }
        started = touched = DateTime.Now; run = true;
        th = new Thread(Loop) { IsBackground = true, Name = "NDI", Priority = ThreadPriority.AboveNormal };
        th.Start();
    }

    public void Stop()
    {
        run = false;
        Thread t = th; th = null;
        if (t != null) t.Join(3000);   // le fil d'envoi détruit la source en sortant
        lock (L) { queue.Clear(); last = null; }
        nConns = 0;
    }

    void Loop()
    {
        IntPtr vf = Marshal.AllocHGlobal(72), af = Marshal.AllocHGlobal(56);
        long frameNo = 0; float[] silence = new float[0];
        DateTime lastConn = DateTime.MinValue;
        try
        {
            while (run)
            {
                NdiFrame f; bool fresh = false;
                lock (L)
                {
                    if (queue.Count > 0) { f = queue[0]; queue.RemoveAt(0); last = f; lastN = f.N; fresh = true; }
                    else f = last;
                }
                // Interface fermée ou figée : plus de nouvelles depuis 15 s, la source NDI s'arrête
                if ((DateTime.Now - touched).TotalSeconds > 15) break;
                if (f == null) { Thread.Sleep(10); continue; }
                if (!fresh && f.Anim) repeats++;

                // NDIlib_video_frame_v2_t (72 octets)
                Marshal.WriteInt32(vf, 0, f.W); Marshal.WriteInt32(vf, 4, f.H);
                Marshal.WriteInt32(vf, 8, 0x58424752);            // FourCC RGBX
                Marshal.WriteInt32(vf, 12, fpsN); Marshal.WriteInt32(vf, 16, fpsD);
                Marshal.WriteInt32(vf, 20, BitConverter.ToInt32(BitConverter.GetBytes((float)f.W / f.H), 0));
                Marshal.WriteInt32(vf, 24, 1);                     // progressif
                Marshal.WriteInt32(vf, 28, 0);
                Marshal.WriteInt64(vf, 32, long.MaxValue);         // timecode synthétisé par NDI
                Marshal.WriteInt32(vf, 48, f.W * 4); Marshal.WriteInt32(vf, 52, 0);
                Marshal.WriteIntPtr(vf, 56, IntPtr.Zero); Marshal.WriteInt64(vf, 64, 0);
                GCHandle hv = GCHandle.Alloc(f.Data, GCHandleType.Pinned);
                try { Marshal.WriteIntPtr(vf, 40, hv.AddrOfPinnedObject()); sendVideo(inst, vf); }
                finally { hv.Free(); }

                // Son : la piste de l'image, ou du silence de même durée si l'image est répétée
                if (f.Samples > 0)
                {
                    float[] pcm = f.Audio;
                    if (!fresh)
                    {
                        long s0 = frameNo * AudioRate * fpsD / fpsN, s1 = (frameNo + 1) * AudioRate * fpsD / fpsN;
                        int ns = (int)(s1 - s0);
                        if (silence.Length != ns * 2) silence = new float[ns * 2];
                        pcm = silence;
                    }
                    int samples = pcm.Length / 2;
                    if (samples > 0)
                    {
                        Marshal.WriteInt32(af, 0, AudioRate); Marshal.WriteInt32(af, 4, 2); Marshal.WriteInt32(af, 8, samples); Marshal.WriteInt32(af, 12, 0);
                        Marshal.WriteInt64(af, 16, long.MaxValue);
                        Marshal.WriteInt32(af, 32, samples * 4); Marshal.WriteInt32(af, 36, 0);
                        Marshal.WriteIntPtr(af, 40, IntPtr.Zero); Marshal.WriteInt64(af, 48, 0);
                        GCHandle ha = GCHandle.Alloc(pcm, GCHandleType.Pinned);
                        try { Marshal.WriteIntPtr(af, 24, ha.AddrOfPinnedObject()); sendAudio(inst, af); }
                        finally { ha.Free(); }
                    }
                }
                sent++; frameNo++;
                if ((DateTime.Now - lastConn).TotalMilliseconds > 500) { lastConn = DateTime.Now; try { nConns = conns(inst, 0); } catch { } }
            }
        }
        catch (Exception) { }
        finally
        {
            run = false;
            if (inst != IntPtr.Zero) { try { destroy(inst); } catch { } inst = IntPtr.Zero; }
            Marshal.FreeHGlobal(vf); Marshal.FreeHGlobal(af);
        }
    }
}
