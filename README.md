<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/brand/vrem-wordmark-dark.svg" />
    <source media="(prefers-color-scheme: light)" srcset="docs/brand/vrem-wordmark-light.svg" />
    <img src="docs/brand/vrem-wordmark-dark.svg" alt="VREM EEW — Alerta Sísmica · Venezuela" width="420" />
  </picture>
</p>

<p align="center">
  <a href="https://github.com/xdfkenny/VREM-Client/actions/workflows/ci.yml"><img src="https://github.com/xdfkenny/VREM-Client/actions/workflows/ci.yml/badge.svg" alt="CI" /></a>
  <a href="https://v2.tauri.app/"><img src="https://img.shields.io/badge/Tauri-2-FFC131.svg" alt="Tauri 2" /></a>
  <a href="https://react.dev/"><img src="https://img.shields.io/badge/React-19-61DAFB.svg" alt="React 19" /></a>
  <a href="https://www.typescriptlang.org/"><img src="https://img.shields.io/badge/TypeScript-6.0-3178C6.svg" alt="TypeScript 6.0" /></a>
  <a href="https://www.rust-lang.org/"><img src="https://img.shields.io/badge/Rust-stable-dea584.svg" alt="Rust" /></a>
</p>

> Desktop and installable-PWA earthquake early-warning (EEW) console for Venezuela, built with Tauri 2, React 19, TypeScript, and MapLibre GL.

**VREM EEW** is a _renderer_, not a detector. A GlobalQuake-compatible proxy (`gqproxy` / VREM-Proxy) handles picking, association, and location; this client subscribes to that proxy, plots live stations and expanding P/S wavefronts on a self-hosted vector map, and turns detections into a countdown to S-wave arrival at your home coordinates. The shell is a three-column operations console (event/station explorer, map stage with timeline and replay, and an inspector) styled as a restrained, flat monitoring desk instead of a glossy dashboard. It works in Tauri 2 on Windows, macOS and Linux or as an installable PWA.

---

## Interface

![VREM EEW workbench](docs/preview.png)

- **Operations workbench** — collapsible event/station explorer, map stage, and inspector. The explorer supports full-text search (region, source, magnitude), magnitude/radius filters, sorting by time, magnitude or distance, live active events pinned above the archive, and one-click filtering of candidate earthquake swarms (M ≥ 3, strongest groups highlighted). Panel/inspector/tab/legend preferences persist locally and events have shareable `#event=<id>` deep links with _Copiar enlace_.
- **Event inspector** — per-event MMI at home and epicentre, estimated P/S arrival clock times, depth/distance/coordinates, swarm context, copy-to-clipboard fact sheet, map centring and waveform replay.
- **Seismicity timeline + propagation replay** — 24 h / 7 d / all-history histogram with clickable magnitude-coloured dots, plus a deterministic P/S replay with play/pause, restart, speed control (1×–20×), scrubbing, arrival markers and animated map wavefronts.
- **Live station monitor** — parses GlobalQuake station tuples into six activation levels, shows coverage/event-mode summaries, per-level filters and a searchable station list (up to 150 rows rendered at once, search across all); clicking a station highlights it on the map and opens its inspector card.
- **Map tooling** — regional/world view, home centring, fit visible events, fullscreen, layer switches (stations, P/S fronts, intensity field, historical events) and two basemap palettes (Abismo / Grafito). All preferences persist.
- **Command palette and keyboard shortcuts** — `Ctrl/⌘ K` or `/` opens global search for events and actions; `?` opens the shortcut reference; Space/R/[/] control replay; M/I/W/H/L/T/C/S drive the workspace.
- **Alert console** — severity-coloured EEW card with MMI badge, P/S countdown, wave progress and spoken transcript; drill/simulated doublet, cluster detection banner, cinematic camera director and audio alerts remain available. Upstream microquakes below `minMag` and level-0 single-station clusters never steal the camera or raise a card.
- **Live seismic feed** — subscribes to stations, detections, active events, archive, engine state, and source health from `gqproxy`, with stale/offline retry states.
- **Self-hosted vector map** — MapLibre GL backed by a committed PMTiles v3 archive (`public/geo/regions.pmtiles`) with administrative regions, country outlines, shaking-coloured station markers, detection clusters, modelled MMI bands, small-quake hexagonal shakemaps and expanding P/S wavefront rings.
- **Countdown audio** — computes travel times from a precomputed P/S table (`src/data/time.json`), predicts shaking at home, and speaks a Spanish countdown through the operating system voice when available (with a Spanish on-screen transcript). Browsers/webviews without a Spanish voice fall back to the bundled CC0 clip bank and WebAudio scheduler, switching to digit-by-digit in the final ten seconds.
- **Modified Mercalli Intensity (MMI I–X+)** — keeps the attenuation model's internal 0–9 shindo index untouched and translates once at the display boundary in `src/domain/mmi.ts`, so the UI speaks Venezuelan MMI while the physics stay clean.
- **Local drill mode** — triggers a simulated doublet inside the client without publishing anything to the proxy.
- **PWA & desktop parity** — installable PWA with hashed service worker shell and browser proxy bridge, or native Tauri 2 desktop bundles using the OS webview. Zero Java required.

---

## Architecture

```mermaid
graph LR
  subgraph Proxy ["gqproxy"]
    HTTP["HTTP :8720 /api/status"]
    TCP["TCP GlobalQuake v15"]
    UDP["UDP :8730 VREMDISCOVER"]
  end
  subgraph Client ["GQ-Client"]
    TAURI["Rust Tauri backend / Vite dev middleware"]
    APP["src/App.tsx + hooks"]
    MAP["src/lib/regionMap.ts · MapLibre + PMTiles"]
    DOM["src/domain/* · shaking / MMI / countdown"]
    AUDIO["src/lib/spoken.ts · WebAudio scheduler"]
  end

  HTTP --> TAURI
  TCP --> TAURI
  UDP --> TAURI
  TAURI --> APP
  APP --> MAP
  APP --> DOM
  APP --> AUDIO
```

Two interchangeable transports implement the same contract (GlobalQuake compat v15, Java serialization stream magic `0xACED`, version 5):

| Mode                    | Status                                    | Live feed                                                | Discovery                  | Settings storage                    |
| ----------------------- | ----------------------------------------- | -------------------------------------------------------- | -------------------------- | ----------------------------------- |
| Desktop (Tauri)         | `invoke("fetch_status")` → Rust `reqwest` | `invoke("get_live_feed")` → `src-tauri/src/gq_stream.rs` | `invoke("discover_proxy")` | `settings.json` in app config dir   |
| Browser (`npm run dev`) | `/__proxy_status`                         | `/__live_feed` → `tools/gq_wire.mjs`                     | `/__discover_proxy`        | `localStorage` (`vrem.settings.v1`) |

---

## Repository layout

```text
src/
  App.tsx                 application shell and view orchestration
  components/             OpsPanel, InspectorPanel, TimelineDock, CommandPalette, TopBar, AlertCard, SettingsModal, ShortcutsModal, MapOverlays
  domain/                 pure logic: shaking model, MMI, P/S countdown, event analysis, swarms, station levels, hex grid
  hooks/                  feed streaming, polling, replay clock, countdown announcer, cinematic director, settings store
  lib/                    proxy client, MapLibre renderer, map themes, search, WebAudio scheduler, drill generator, geo math
  styles/                 legacy theme/workbench layers + instrument.css flat monitoring skin
  data/time.json          precomputed P/S travel-time table (distance -> seconds)
public/
  clips/*.wav             generated spoken countdown and alert cues (Piper, CC0 voice)
  geo/regions.pmtiles     self-contained PMTiles v3 vector tiles (~54 MB; layers "a" and "c")
  geo/centers.json        region centroids for per-region shaking estimates
src-tauri/                Rust backend: HTTP status, TCP wire decoder, UDP discovery, settings persistence
tests/                    Node native unit tests for event analysis, swarms, timeline, stations, search, MMI, geo and spoken cues
tools/                    boundary/tile pipeline, clip generator, and dev wire client
```

---

## Getting started

### Prerequisites

| Tool          | Version               | Used for                                                           |
| ------------- | --------------------- | ------------------------------------------------------------------ |
| Node.js       | 22+                   | frontend, Vite dev middleware, unit tests                          |
| npm           | 10+                   | package management                                                 |
| Rust (stable) | optional              | Tauri desktop builds (`npm run tauri dev` / `build`)               |
| `gqproxy`     | reachable on LAN/host | live seismic feed (default `192.168.100.40:8720` or UDP discovery) |

### Run locally

```bash
git clone https://github.com/xdfkenny/VREM-Client.git && cd VREM-Client
npm install

npm run dev          # browser dev server on http://localhost:1420 (no Rust needed)
npm run tauri dev    # native desktop shell
npm run build        # type-check + production bundle into dist/
npm run tauri build  # native installer bundle
```

> [!TIP]
> A fresh clone builds out of the box because the derived `public/geo/regions.pmtiles` archive is tracked. Regenerate tiles only when boundary data changes (`python -I tools/build_admin.py && node tools/build_tiles.mjs`).

---

## Configuration

Settings are clamped and sanitized in `src/lib/status.ts` before use so hand-edited files cannot put the app in an invalid state.

| Key                                                            | Default                           | Meaning                                                                                 |
| -------------------------------------------------------------- | --------------------------------- | --------------------------------------------------------------------------------------- |
| `server`                                                       | `192.168.100.40:8720`             | Proxy address (scheme and `/api/status` stripped; port defaults to `8720`)              |
| `homeLat` / `homeLon`                                          | `10.48304` / `-66.88477`          | Home coordinates (Caracas) for countdown and shaking estimate                           |
| `minMag` / `maxKm`                                             | `3.5` / `800`                     | Magnitude and distance filters for the event list and map                               |
| `volume` / `sound`                                             | `1.0` / `true`                    | Playback volume and spoken audio toggle                                                 |
| `longCountdown`                                                | `true`                            | Full spoken countdown above 10 s; otherwise final 10 seconds only                       |
| `cinematicMode`                                                | `true`                            | Auto-focus the map on active events                                                     |
| `showStations` / `showWaves` / `showIntensity` / `showArchive` | `true` / `true` / `true` / `true` | Map layer toggles (stations, P/S fronts, intensity field, historical markers)           |
| `mapTheme` / `defaultView`                                     | `abyss` / `world`                 | Basemap palette (`abyss` or `graphite`) and initial camera (`world` regional or `home`) |

---

## Development

Order: `typecheck → lint → format:check → test → build`.

| Area               | Command                                          |
| ------------------ | ------------------------------------------------ |
| Type check         | `npm run typecheck`                              |
| Lint               | `npm run lint` (autofix: `npm run lint:fix`)     |
| Formatting         | `npm run format:check` (write: `npm run format`) |
| Unit tests         | `npm test` (`node --test tests/*.test.ts`)       |
| Production build   | `npm run build` (`tsc && vite build`)            |
| Rust backend check | `cd src-tauri && cargo check`                    |

---

## Spoken clip bank

`public/clips/` contains 35 short cues (digits, tens, teens, hundreds, `秒`, `地震到达`, `警报`) plus a synthesized 880 Hz tick. They are generated from scratch with [Piper](https://github.com/OHF-Voice/piper1-gpl) and the `zh_CN-chaowen-medium` voice, whose dataset is CC0; they are not copied from another application. When the device exposes a Spanish `SpeechSynthesisVoice`, the client uses natural Spanish speech generated by `phraseSpeechEs` / `spanishNumber` in `src/lib/spoken.ts` instead and uses the clip bank only as a fallback.

To regenerate them (Python 3.10-3.12 recommended):

```bash
pip install "piper-tts[zh]>=1.5" numpy
python tools/generate_clips.py
```

The voice model (~63 MB) is downloaded on first run into `.cache/piper/` (gitignored). The script trims silence, applies 8 ms edge fades, normalises to -1 dBFS, and writes 22.05 kHz mono 16-bit WAV files.

---

## Attribution

Administrative boundaries come from [geoBoundaries](https://www.geoboundaries.org/) (per-country licenses attributed in-app via `public/geo/credits.json`). Map rendering uses MapLibre GL JS and PMTiles. Spoken cues are generated with Piper using the Chaowen medium voice (CC0 dataset), see [NOTICE.md](NOTICE.md). Code is released under the [MIT License](LICENSE). Seismic detections originate from the upstream GlobalQuake proxy.

---

<p align="center">
  <sub>VREM EEW · Zero-Java earthquake early-warning console for Venezuela.</sub>
</p>
