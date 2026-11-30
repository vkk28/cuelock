# CueLock — #BuildHybridAI 2026 Demo Video Script (Target: 2:45 / Max 3:00)

> **Recording Checklist (before hitting Record):**
> 1. Chrome desktop window at `1440×900` (100% zoom), profile logged into `kashyap.varun2808@gmail.com`, CueLock unpacked extension (`apps/chrome-extension/dist`) reloaded in `chrome://extensions` and pinned to the toolbar.
> 2. Tab 1: `https://cuelock-1369a.web.app` (freshly loaded, ready to click **Enable On-Device Nano**).
> 3. Tab 2: YouTube video of *Tears of Steel* (with captions ON, paused near `1:30`) — OR any YouTube video with captions ON to show Rolling Memory auto-switch.
> 4. Tab 3: *The Count of Monte Cristo* on Project Gutenberg (`https://www.gutenberg.org/ebooks/1184`) scrolled to `Chapter XXVI`.
> 5. Optional Phone / Android Emulator window ready with `app-debug.apk` installed, showing **CueLock Companion** and **Quick Ask overlay**.

---

## Shot-by-Shot Storyboard (2 minutes 45 seconds)

### 0:00 – 0:20 · The Hook (Problem & Idea)
- **Visual:** Start on `https://cuelock-1369a.web.app` (*Tears of Steel* hero banner, Cast Cards, Lore Map, Ask CueLock).
- **Narration:**
  > "Have you ever paused a show, novel, or lecture because you forgot who a character was—only for Google autocomplete or ChatGPT to immediately spoil the ending? Meet **CueLock**: an open-source, spoiler-bounded AI companion powered by **Firebase AI Logic Hybrid Inference** that literally only knows what you've experienced so far."

### 0:20 – 0:55 · Live Hybrid AI & True Offline On-Device Proof (Technological Implementation)
- **Visual:**
  1. Click **Enable On-Device Nano** in the top bar → watch it turn bright green **`✓ Nano ready`**.
  2. Switch to **MIT OCW · Peak Finding** (highlight the 3D terrain hero + `7:00` boundary).
  3. Toggle **Inspector** ON, check **Force device-only (test offline Nano)** (notice `Device-only` badge & `No cloud calls` footer).
  4. Click **"What is a one-dimensional peak?"** → show instant grounded answer + Inspector telemetry (`ON_DEVICE`, `Gemini Nano (Chrome)`, TTFT/total latency).
  5. Click **"What is the 2D divide-and-conquer complexity?"** → show instant **`Not yet revealed up to this point`** (`Temporal Guard`) with **zero cloud calls**.
- **Narration:**
  > "Watch Firebase AI Logic Hybrid Inference in action. One click initializes warm Gemini Nano sessions in Chrome. I'll flip CueLock into strict **Device-only** mode right in the Inspector—zero cloud calls. Asking about a 1D peak taught before minute 7 runs completely **on-device** on Gemini Nano. Asking about the 2D theorem taught later is short-circuited locally by our non-oracle **Temporal Guard**—zero spoilers, zero cloud tokens."

### 0:55 – 1:30 · Persona Fusion, Page-Number Sync & Non-Oracle Guard (Design & Core Innovation)
- **Visual:**
  1. Uncheck **Force device-only** (back to `Hybrid`).
  2. Switch to **The Count of Monte Cristo** (Château d'If hero banner).
  3. Type **`255`** in the `Page / 400` box → click **Go** → maps cleanly to **Ch. 26**. Point to *Abbé Busoni* and *Edmond Dantès* separated on the **Lore Map** and `Future aliases locked`.
  4. Click **"Is Abbé Busoni secretly Edmond Dantès?"** → returns canonical **`Temporal Guard`** refusal (identical for true or false secret probes—cannot be gamed as an oracle!).
  5. Enter Page **`340`** → click **Go** (**Ch. 34**) → show the **`Identity revealed: Abbé Busoni → Edmond Dantès`** banner and animated Lore Map fusion!
- **Narration:**
  > "Reading a physical novel? Enter your exact page number—page 255 maps straight to Chapter 26. Here, Abbé Busoni and Edmond Dantès stay separate entities. Ask if they're the same person, and our 5-step firewall + 2-boolean Cloud Gemini adjudicator fails closed without acting as a yes/no spoiler oracle. Advance to Chapter 34 past the reveal—and watch the Lore Map fuse their identities live."

### 1:30 – 2:05 · Frictionless Chrome MV3 Side Panel (Real-World Consumer UX)
- **Visual:**
  1. Switch to the **YouTube *Tears of Steel*** tab (or any video with CC enabled) and press **`Alt+Shift+C`** (or click the lime CueLock toolbar icon).
  2. Show CueLock **auto-matching** the title (`Auto-matched Tears of Steel`) and following `<video>.currentTime` live with `−30 s / +30 s` nudges and Cast Cards (or on any uncompiled YouTube video, show it auto-switching to **Watched captions · Rolling Memory** with live buffered caption count + DRM privacy toggle).
  3. Switch to the **Project Gutenberg *Monte Cristo*** tab scrolled to `Chapter XXVI` → show CueLock **auto-detecting `Ch. 26`** right from the page heading!
- **Narration:**
  > "For everyday consumers, CueLock lives where you watch and read. Press **Alt+Shift+C** on a video tab, and our Chrome MV3 side panel auto-matches the title, tracks the exact timestamp, and keeps DRM captions on-device. Watching an uncompiled video? It automatically switches to ephemeral **Rolling Memory** over live captions. Reading a web book? It detects the visible chapter right on the page."

### 2:05 – 2:35 · Multi-Platform Scale: Android Background Companion, Compiler Studio & Sync Rooms (Grand Prize Multiplier)
- **Visual:**
  1. Show **Android Companion** (`app-debug.apk` or brief clip/screenshots): highlight **Keep in notification shade**, **Quick Settings Tile**, **Enable Now Playing sync** (`MediaSessionManager`), **Launch Quick Ask overlay** floating cleanly over apps, plus **Match TV audio** (1D Hough) and **Scan book page** (CameraX + ML Kit OCR).
  2. Return briefly to Web Studio → click **Compiler Studio** → click **Try sample scene (.vtt)** (highlight local EPUB/PDF/VTT/SRT parsing + `ONLY_IN_CLOUD` Gemini map-reduce compiling into a $\le 64\text{ KiB}$ Firestore Lore Graph).
  3. Click **Sync rooms** (highlight **Slowest-Viewer Sync** protecting everyone in a watch party).
- **Narration:**
  > "On mobile, our Kotlin Jetpack Compose companion shares the exact same deterministic core and Firebase AI Logic hybrid stack—adding a Quick Settings Tile, persistent notification, floating **Quick Ask overlay**, optional **Now Playing** auto-sync, TV audio matching, and camera page OCR. And anyone can compile their own ebooks or subtitles once in **Compiler Studio** or watch with friends in a **Slowest-Viewer Sync Room**."

### 2:35 – 2:45 · Closing & Architecture Summary
- **Visual:** End back on `https://cuelock-1369a.web.app` showing **Tears of Steel** + clean closing slide / overlay with live URL & GitHub link.
- **Narration:**
  > "Built on the full Firebase Spark free tier—Firebase AI Logic, App Check, Firestore, Anonymous Auth, Remote Config, and Hosting—CueLock is Apache 2.0 open source and live right now at **cuelock-1369a.web.app**. Enjoy the story without the spoilers."
