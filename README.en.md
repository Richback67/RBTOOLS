<p align="center"><img src="src/assets/logo-wordmark.svg" alt="RBTools" width="600"></p>

# RBTools

🇬🇧 English · 🇫🇷 [Version française](README.md)

A suite of utilities for video control rooms, for **Windows** and **macOS**.

| Tool | Status | Purpose |
|---|---|---|
| **RBMagic** | Available | Blackmagic workflow: configuration of **ATEM** switchers, **Videohub** routers, **MultiView**, **Web Presenter** and **HyperDeck** units, **Smart Control Pro / Master Control Pro** panels, block diagram, labels and switching from a tablet |
| **RBPattern** | Available | Standards-compliant test patterns for switchers, monitors, projectors, LED walls and media servers, with video loop export |
| **RBLED** | Available | LED wall job preparation: data and power cabling, layer, NovaStar processors and CVTs, power distros, weight and rigging, equipment list, technical file, editable databases |
| **RBWire** | New | Wiring diagrams: devices from an equipment database, port-to-port links checked live, areas, title block, A4 to A0 printing and PDF; rack plans: database of 19-inch and other racks, front, side and rear views; quote import (PDF, Excel, CSV); technical report (IP addresses, equipment, cables) |

On launch, RBTools shows a home screen to choose the tool. The **RBTOOLS** logo, top left, brings you back to it at any time. Each tool has its own home page: new project, open, the tool's recent projects and resume the current project (**Home** button in the RBLED, RBPattern and RBWire title bar).

**Language**: French or English, with the flags at the top of the window. By default RBTools follows the computer's language (French if the system is in French, English otherwise); the choice made with the flags is remembered. Everything is translated: interface, messages, text drawn on the patterns, printed documents, the tablet poster, and the tablet page itself (which follows the PC's language, passed through the QR code). English translations live in the `rbI18nEn` table at the top of `src/app/app.html` and `src/app/tablet.html` (one `French text¦English text` line per displayed text).

**Suggestions**: at the bottom of the home screen, the **Suggestions** button sends an idea or a bug report straight to the author by e-mail (name and address optional). Sending goes through the FormSubmit service, with no password embedded in the application; in the browser version, or if sending fails, the computer's mail client opens with the message ready.

**Clean start**: each launch of RBTools starts from a neutral state (no project reopened automatically). Only reloading the window (Ctrl+R / Cmd+R) brings back the work in progress. Remember to save your projects. Exception: RBWire keeps a copy of the current project, offered on its home page (**Resume**).

**Recent projects**: the home screen lists saved or opened projects (RBMagic, RBPattern, RBLED, RBWire), with a per-tool filter and search. A click reopens the file where it was; ✕ removes it from the list without deleting the file. Empty or incomplete list (new computer, clean-up): **Find my projects** looks for them in the usual folders. The application copies the list, libraries and settings to disk and restores them if the browser storage is erased.

**Version and updates**: the version number is shown on the home screen. RBTools checks GitHub at launch, then every 6 hours. When a new version is published, a banner appears at the top of the home screen with the main new features (of every missed version) and full details. **Download and install** downloads it, replaces the application, restarts it and reopens the current projects. Version history: [CHANGELOG.md](CHANGELOG.md) (in French).

---

## RBMagic: features

**Working mode** (chosen at start-up, can be changed from the home page)
- **OFFLINE**: preparation before the job, without hardware. Choice of devices and quantities, labels, multiviews, routing, export of XML configurations. Functions that need the hardware (network, live mode, Switcher, Media, Audio, Cameras, router routing and panel) are hidden.
- **ONLINE**: on site, hardware connected. **Detect hardware on the network** finds ATEMs (UDP 9910), Videohubs and MultiViews (TCP 9990), Web Presenters (TCP 9977) on the computer's networks, reads their model, count and configuration, and prepares the project with them.

**Project**
- From the first page: the project's devices by type, model and **quantity**.
- A project holds **as many switchers, routers, multiviews, Web Presenters and HyperDecks as needed**, in any combination. Devices can be added, changed or removed at any time (home page, "Current project").
- Project information (title, client, venue, date, author, notes) as in RBLED, reused in the block diagram.
- The drop-down top right of each device page chooses the device shown; clicking a device in the top bar opens it too.
- Each router is linked to a switcher (fed inputs, AUX returns) and each multiview to a router.
- Default configuration of each model (factory names), or **reading the hardware's current configuration** straight from the home page.
- IP address of each device with a **Test** button that detects the model.
- Projects saved as `.json`, which open on Windows and Mac. Projects from previous versions still open.

**Live mode** (**Go live** button, top right of each device page)
- RBTools keeps a connection open with the device: labels, routing, multiview windows and layout, M/E buses are sent **immediately**, without a "Send" button.
- Anything changed on the device by other means (panel, ATEM Software Control, Videohub Control, tablet, another RBTools) **comes back continuously** into the project.
- When going live, choose: take the device's state into the project (recommended on air), or send the project to the device.
- Network drop or device restart: automatic reconnection, the actual state is read back. Only differences are sent; a setting refused by the device (locked output…) is not resent in a loop.

**ATEM switcher** (whole range: Mini, SDI, Television Studio, Production / Broadcast Studio, Constellation HD / 4K / 8K)
1. Labels: shared **Labels** page (router on the left, switcher on the right: inputs, AUX outputs, internal sources)
2. Multiview configuration (layout, sources, VU meters, safe area markers)
3. Routing: crosspoint of AUX outputs and multiview windows
4. **Switcher**, ATEM Software Control style (live mode): program / preview of each M/E, CUT, AUTO, **T-bar**, transition style and duration (Mix, Dip, Wipe, DVE, Stinger), next transition, transition preview, upstream keyers, DSK (TIE, ON AIR, AUTO), fade to black, media players, SuperSource, macros
5. **Media** (live): sending stills and clips to the media pool, choice of what each media player plays
6. **Audio** (live): Fairlight or classic mixer, faders, OFF / ON / AFV, balance, master
7. **Cameras** (live): control of Blackmagic cameras (iris, focus, zoom, gain, white balance, lift / gamma / gain, contrast, saturation)
   - **Camera type per input**: Blackmagic (settings received over the SDI return), **Panasonic PTZ** or **Sony PTZ**. An ATEM Camera Control Panel (or ATEM Software Control) then controls the PTZ like a Blackmagic camera: Panasonic HTTP commands (`aw_ptz` / `aw_cam`) or Sony VISCA over IP (UDP 52381). Camera ID = ATEM input number.
   - Optional **username and password** per camera, with a choice of **link**: *HTTPS* (recommended; on the first test, RBTools shows the camera's certificate and asks whether to accept it), *HTTP without username*, or *HTTP Digest* for a camera without HTTPS. RBTools never sends a username over HTTP Basic. Same setting for Panasonic AW tally.
   - Passwords and stream keys are not in the project file: see [Passwords and keys](#passwords-and-keys).
8. **Tally** (live): the switcher's red (on air) and green (preview) are sent over the network to cameras, CCUs and ROPs. For each device: IP address, followed input, colours taken and M/Es that count. TSL UMD 5.0 over UDP (Panasonic AK-UCX100, AK-UCU700 / 710, AK-HRP1010, recent AW-UE, or any TSL 5.0 receiver) or Panasonic AW HTTP commands. Keyers, transitions, SuperSource and an M/E used in another one are taken into account. Test buttons for each device.
9. Export & send: XML for ATEM Software Control, CSV list, network send (UDP 9910)

**Videohub router** (whole range: Videohub 12G, Smart, CleanSwitch, Micro, Compact, Universal, Enterprise…)
1. Input and output labels (**Labels** page); **Cabling** tab for links with the switcher
2. Videohub Control-style routing: **TAKE mode**, **output locks**, **salvos**, **routing states** (presets)
3. Dante Controller-style crosspoint
4. **Panel**: customisable destination / source / salvo buttons, several routers side by side
- Read and send over the network (TCP 9990), or live mode

**Blackmagic MultiViews** (MultiView 4, MultiView 4 HD, MultiView 16)
1. Labels & cabling: label of each input and the router output feeding it
2. Windows & routing: layout (2×2, 3×3, 4×4 on the MultiView 16) and source of each window
- **Network (IP) control** for all models (Videohub Ethernet protocol, TCP 9990): read, send and live mode
- **USB control** possible per device: RBMagic then switches each window through the router output feeding it

**Web Presenter / Streaming Encoder** (HD and 4K)
- Source: router output or switcher AUX feeding it, and choice of the source sent to the stream
- Streaming settings: video format, platform, server, quality, key, SRT password, custom URL; prepared OFFLINE in the project, sent in live mode (Blackmagic protocol, TCP 9977)
- Broadcast: start / stop the stream, status, duration, bitrate, cache

**HyperDeck** (Studio HD Mini / Plus / Pro, Studio 4K Pro, Studio Mini / Plus / Pro / 12G, Extreme 4K / 8K HDR, Shuttle HD)
- OFFLINE: the project's devices (name, model, IP address, recorded source, output), shown in the block diagram.
- ONLINE (HyperDeck Ethernet protocol, TCP 9993): **live status** of each unit (large **timecode**, transport, current clip, slot and media, recording time left, video format, input) and **full control**: play, stop, record (with clip name, confirmation required), previous / next clip, fast forward and rewind, frame by frame, playback speed, loop, single clip, go to timecode, clip start / end, input preview, video input and slot selection, clip list with direct access, command log. Overview of all the project's HyperDecks.

**Router panels** (Videohub Smart Control Pro, Videohub Master Control Pro)
- Blackmagic does not publish the panels' setup protocol: RBMagic prepares their settings from the router ports, checks them and prints them to enter in **Blackmagic Videohub Hardware Panel Setup**.
- **Network** (USB setup only): DHCP or static IP, subnet mask, gateway, and **remote Videohub IP** (by default the controlled router's). Checks: IP already used by another project device, Videohub outside the subnet with no gateway, network or broadcast address, static IP required when plugged directly without a switch. In ONLINE, a **Test the connection** button (ping).
- **Smart Control Pro** (48 buttons in 2 rows of 24): clickable front panel, 1 destination = **Cut-Bus**, 2 to 24 = **XY** (gold destinations), **macros** (0 to 10, 16 routes each), **Take** button, single, dual or quad link (Router SDI A to D), RS-422 Router Remote, backlight. Hardware Panel Setup rules are checked (each destination, macro or Take replaces a source, ports missing from the router…). **Test** mode: the buttons switch the router like the real panel.
- **Master Control Pro** (36 buttons, 21 assignable): label of each button, with the router ports it selects, or a 16-route macro.
- **Printing**: a setup sheet per panel (every setting to copy), **button labels** to slip under the keycaps (adjustable size). Panels appear in the block diagram.

**Block diagram**
- Sources → switcher → destinations, multiviews, router, Blackmagic MultiViews, Web Presenters and HyperDecks, router panels, with the links between them.
- Title block: title, client, venue, date, author.
- **Printing**: one A4 landscape page per device, with title, client, venue and date in the header. SVG or PNG export.

**Interface**: dark (console-style), light or automatic theme.

### RBMagic on a tablet (Android, iPad or phone)

During cabling, rename ATEM and Videohub inputs and outputs from a tablet, without going back to the PC. The tablet edits **the project open on the PC**, which updates live.

1. On the PC, in RBMagic, click **Tablet** (top), then **Enable tablet access**. Tick **Allow sending labels to the hardware** if needed.
2. On the tablet, on the **same network** as the PC: scan the **QR code** with the camera, or open the address shown (http://<PC IP>:47950/) in Chrome and enter the **6-digit code**.
3. Tap a port to rename it. **Next port** mode moves on after each confirmation, the **No.** button opens a port by its number, the search field filters by name.
4. Tablet **⋯** menu: send labels to the switcher or router (**with confirmation**), full screen, disconnect.

**Switching** (if the PC allows it: Tablet › "Allow switching"): routing of the router (optional **TAKE**), recalling presets, multiview windows and layout, reading back the actual state.

**Security**: nothing listens on the network until access is enabled on the PC; tablets must be paired (permanent QR code or 6-digit code); the 6-digit code works only once and a device that gets it wrong 5 times must wait; sending to hardware and switching are off by default and have their own permissions; exchanges with the tablet are encrypted, but the page itself is served over plain HTTP: use it on the production network, not on public Wi-Fi. After updating RBTools, reload the page on the tablets.

**Printable poster**: in the Tablet window, enter the Wi-Fi name and password, then **Print the poster**: an A4 page with the Wi-Fi QR code, the RBMagic QR code and instructions, in the RBTools language.

---

## RBPattern: features

**Format**
- Broadcast: SD 576 / 486 (ITU-R BT.601, non-square pixels), HD 720 (SMPTE ST 296), HD 1080 (SMPTE ST 274), UHD 4K / 8K (SMPTE ST 2036-1).
- DCI 2K / 4K cinema, computer and projector formats (XGA → 5K), wide canvases for media servers, LED wall calculated from cabinets, or free size.
- Frame rate (23.98 → 120, including 1000/1001 rates), p / i / PsF scan.
- **Legal range 16–235** or **full range 0–255**.

**Patterns**: SMPTE RP 219 bars (with PLUGE), EBU 75 % / 100 % bars, ITU-R BT.814 PLUGE, grey scale, R/G/B/grey ramps, solid colour, geometry grid, projector convergence, bouncing balls, bouncing DVD logo (the vintage DVD player logo changes colour at every bounce and hits a corner exactly about every 2 min), lip sync (synchronised flash and beep), ANSI checkerboard, multiburst, LED wall map, output identification.

**Just for fun: the panel installer**: a little technician brings each LED panel, climbs the ladder (ground-stacked wall) or abseils down (flown wall), clips it in, runs off for the next one and comments on his work. Wall size, ground-stacked or flown, starting corner and pace are adjustable.

**Quote banks** for the installer: RBTools stage jokes and **cult punchlines** from film and pop culture (Les Bronzés, OSS 117, Kaamelott, Star Wars, The Godfather…). Each quote stays on screen long enough to read it, depending on its length. Create, edit, import (`.json` or text, one quote per line) and export banks. Play one bank or **the whole database**; each quote is played only once until the whole bank has been played. French film quotes stay in French; English-language ones are shown in their original version.

**Position & canvas**: pattern anchor point (9 points) and X / Y offset. **Several patterns on one canvas**, each at its own offset.

**Overlays**: frame, centre cross, circles, pixel rulers, LED cabinet frames, multi-projector blend zones, info blocks (as many as needed, position and pixel offset, size, free text), motion + frame counter + timecode.

**Output**
- Full screen, or **output window on an external screen** (screen detection in Chrome / Edge, automatically full screen on the external display; on Mac or in a browser, one click in the output), `F` or double-click to leave or go back to full screen. An **output log** records unplugged displays, size changes and late frames.
- Pixel for pixel (1:1) or fitted. `←` `→` switch between library patterns directly on the output.
- **NDI output** (Windows / Mac application): the pattern becomes an NDI source on the network, at the pattern's format and frame rate. Requires the NDI runtime from **NDI Tools** (free, ndi.video/tools), not shipped with RBTools. NDI® is a registered trademark of Vizrt NDI AB.

**Export**: lossless PNG at the exact resolution, `.json` pattern, exportable / importable pattern library.

**Video export** (Windows / Mac application): a **5 or 10 s loop** in **HAP**, **Apple ProRes 422 LT**, **ProRes 422**, **H.264** or **H.265**, at the pattern's size and frame rate, rendered frame by frame exactly like the 1:1 output. Non-looping patterns (panel installer) are exported over the full time it takes to build the wall. Lip sync is exported **with its sound** (48 kHz PCM in .mov, AAC in .mp4). Encoding uses **ffmpeg**, provided with RBTools: if it is missing, the **Install ffmpeg** button in the export window downloads it from the releases page (`ffmpeg-windows.zip`, `ffmpeg-mac-x64.zip`, `ffmpeg-mac-arm64.zip`, free software under the GPL v3, shipped unmodified). You can also use your own ffmpeg ([ffmpeg.org](https://ffmpeg.org/download.html); Windows: `winget install Gyan.FFmpeg`; Mac: `brew install ffmpeg`), or place `ffmpeg` next to RBTools.

---

## RBLED: features

**Project**: one or more screens (main wall, sides…), saved as `.json`, with project information (title, client, venue, date, author).

**Screens & panels**
- Database of common panels (ROE Visual, Absen, Unilumin, INFiLED and more): size, resolution, weight, max / average power, rigging family. Each value is marked **sheet** (from a data sheet) or **indicative**.
- Mixed screens (main panel plus strips of other panels). Panels with no manufacturer are filed under **Miscellaneous**.

**Databases** (RBLED home › Databases, or the "Database…" button in Setup)
- Panels, processors, CVTs, power distros and bumpers: open, edit, duplicate, create or delete any item.
- **Your changes are kept when RBTools is updated** (stored separately; "Restore the original" returns to the supplied version).
- **Import a manufacturer document** (PDF, text or saved web page, or pasted text): RBLED picks out the specifications (size, pitch, resolution, weight, power, ports, capacity…) and creates the item, to be checked before saving.
- **Configuration files per panel** (NovaLCT `.rcfgx` / `.scr`, calibration, firmware, PDF sheet…) attached to the panel and found again on every job.
- Export / import of all your data as `.json`.

**Signal & layer**: client signal, media ratio, fit / fill / stretch / pixel-for-pixel / free scale, alignment; shared feeds carrying several walls. RBLED gives the layer position and size, and the input crop.

**Data & processors**: NovaStar processors (MCTRL, VX, VX Pro, NovaPro, COEX, H series), load per port, backup loop or backup processor, RJ45 or fibre output with CVT converters. Number of processors, ports and CVTs calculated.

**Power**: typical show distros (P17 32 / 63 / 125 A, Powerlock, Harting and PC16 outputs) or custom. Panels per circuit, circuits on Harting and phases, current per phase, kW, kVA, BTU/h.

**Weight & rigging**: flying or ground bumpers, load per point, hoist WLL, rear supports and ballast, max height.

**Block diagrams**: principle diagram, data and power cabling of each wall, front or rear view.

**Exports**: equipment prep sheet (print / PDF, CSV, HTML), data cabling sheet (one page per screen: drawing and panel-by-panel chaining of each port, to tick off during the build; print / PDF, HTML), full technical file, NovaStar configuration (CSV or JSON), wall map sent to RBPattern.

---

## Installation

Download the latest version from the repository's **Releases** page. After that, RBTools updates itself.

On Windows, keep `RBTools.exe` in a personal folder (Desktop, Documents…): the update replaces the file in place, which is not possible in `C:\Program Files` without administrator rights.

### Windows 10 / 11
1. Download `RBTools.exe` and run it: nothing to install.
2. The interface opens in a dedicated window using Microsoft Edge, included with Windows.

`RBMagic (navigateur).html` is a version that opens in any browser, **without network connection** to the hardware.

### macOS 12 or later (Intel, and Apple Silicon via Rosetta)
1. Download `RBTools-mac.tar.gz`, double-click it, then drag **RBTools.app** into Applications.
2. First launch: **right-click > Open**, because the application is not signed by Apple. If macOS blocks it: *System Settings > Privacy & Security > Open Anyway*. Do not use a Terminal command to get around this check.
3. On Apple Silicon, accept the **Rosetta** installation if macOS offers it.
4. Allow **local network access** when macOS asks: it is needed to reach the switcher and the router.

The application opens in Chrome or Edge if installed (recommended), otherwise in Safari. It has no Dock icon: to close it, use **Quit RBTools** on the home screen. Otherwise it closes by itself 20 minutes after its window is closed.

---

## Passwords and keys

Camera passwords, stream keys and SRT passwords are not written in projects. The file only holds a reference; the secret is kept in a vault encrypted by the system (Windows: DPAPI; Mac: key in the Keychain), on the computer where it was typed.

- **On another computer**, type them again once.
- **Old projects**: their unencrypted passwords are read when opened and removed from the file the next time you save. Copies already sent or backed up still contain them: change those passwords if the files have circulated.
- **Web Presenter**: its network protocol is not encrypted. RBTools asks for your agreement, per device and at each launch, before sending a key or password. Otherwise, type them over USB with Blackmagic Web Presenter Setup.
- The browser version does not save keys or passwords.

---

## Building from source

Both versions are built **from Windows**, at the repository root.

**Windows**: no prerequisites (the .NET Framework C# compiler ships with Windows).
```powershell
powershell -ExecutionPolicy Bypass -File build\build-windows.ps1
```

**macOS**: requires the [.NET 8 SDK](https://dotnet.microsoft.com/download/dotnet/8.0).
```powershell
powershell -ExecutionPolicy Bypass -File build\build-mac.ps1
```

**Release**: `build\release.ps1` builds both and gathers the files to attach to the GitHub release in `dist\release-x.y.z\`.

---

## Warnings

- **ATEM protocol**: Blackmagic Design does not publish the ATEM network protocol. RBMagic follows the documentation of open-source projects (Companion, atem-connection…). **Always do a first test off air.**
- **Sending to hardware**: network sends, live mode and HyperDeck control act on the devices immediately, including on air. Confirmation is asked before each send, when going live and before recording.
- **Independent project**: RBTools is neither affiliated with nor endorsed by Blackmagic Design. ATEM, Videohub, HyperDeck and Blackmagic Design are trademarks of Blackmagic Design Pty. Ltd.

## Licence

Released under the **MIT** licence: see [LICENSE](LICENSE). The software is provided "as is", without warranty.
