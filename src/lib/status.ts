/** Types of the gqproxy /api/status + GlobalQuake v15 live stream + app settings. */

export interface Quake {
  uuid?: string;
  lat: number;
  lon: number;
  depth: number;
  magnitude: number;
  origin: number;
  region?: string;
  source?: string;
  max_pga?: number;
  revision?: number;
  last_update?: number;
}

export interface Status {
  stations?: number;
  stations_with_data?: number;
  earthquakes?: Quake[];
  archived?: Quake[];
  detector?: boolean;
  engine?: {
    records?: number;
    drain_ms?: number;
    rebuilds?: number;
    banks?: number;
  };
  sources?: Array<{ name: string; status: string; records: number }>;
}

/** Compact station tuple: [lon, lat, ratio, flags (bit 0 = eventMode, bit 1 = hasData), code]. */
export type StationTuple = [number, number, number, number, string];

export interface Cluster {
  uuid: string;
  lat: number;
  lon: number;
  level: number;
  updated_ms?: number;
}

export interface LiveFeed {
  connected: boolean;
  host: string;
  port: number;
  error?: string | null;
  stations_rev: number;
  station_count: number;
  active_stations: number;
  clusters: Cluster[];
  quakes: Quake[];
  stations?: StationTuple[];
}

import type { MapTheme } from "@/lib/mapThemes";

export interface Settings {
  server: string;
  homeLat: number;
  homeLon: number;
  minMag: number;
  maxKm: number;
  volume: number;
  longCountdown: boolean;
  sound: boolean;
  cinematicMode: boolean;
  showStations: boolean;
  showWaves: boolean;
  showIntensity: boolean;
  showArchive: boolean;
  mapTheme: MapTheme;
  defaultView: "world" | "home";
}

export interface DiscoveryResult {
  found: string | null;
  reachable: boolean;
  note?: string;
}

export const DEFAULT_SETTINGS: Settings = {
  server: "192.168.100.40:8720",
  homeLat: 10.48304,
  homeLon: -66.88477,
  minMag: 3.5,
  maxKm: 800,
  volume: 1.0,
  longCountdown: true,
  sound: true,
  cinematicMode: true,
  showStations: true,
  showWaves: true,
  showIntensity: true,
  showArchive: true,
  mapTheme: "abyss",
  defaultView: "world",
};

const STORAGE_KEY = "vrem.settings.v1";

export function isTauri(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

export function normalizeServerInput(raw: string): string {
  let s = raw.trim();
  if (s.startsWith("http://")) s = s.slice(7);
  else if (s.startsWith("https://")) s = s.slice(8);
  while (s.endsWith("/")) s = s.slice(0, -1);
  if (s.endsWith("/api/status")) {
    s = s.slice(0, -"/api/status".length);
    while (s.endsWith("/")) s = s.slice(0, -1);
  }
  if (!s) return "";
  const hasPort = s.startsWith("[") ? s.includes("]:") : s.includes(":");
  return hasPort ? s : `${s}:8720`;
}

function clamp(n: unknown, min: number, max: number, fallback: number): number {
  const v = typeof n === "number" ? n : Number(n);
  if (!Number.isFinite(v)) return fallback;
  return Math.min(max, Math.max(min, v));
}

export function sanitizeSettings(raw: Partial<Settings> | null | undefined): Settings {
  const src = raw ?? {};
  const normServer = typeof src.server === "string" ? normalizeServerInput(src.server) : "";
  return {
    server: normServer || DEFAULT_SETTINGS.server,
    homeLat: clamp(src.homeLat, -90, 90, DEFAULT_SETTINGS.homeLat),
    homeLon: clamp(src.homeLon, -180, 180, DEFAULT_SETTINGS.homeLon),
    minMag: clamp(src.minMag, 0, 9.5, DEFAULT_SETTINGS.minMag),
    maxKm: clamp(src.maxKm, 20, 10000, DEFAULT_SETTINGS.maxKm),
    volume: clamp(src.volume, 0, 1, DEFAULT_SETTINGS.volume),
    longCountdown: typeof src.longCountdown === "boolean" ? src.longCountdown : DEFAULT_SETTINGS.longCountdown,
    sound: typeof src.sound === "boolean" ? src.sound : DEFAULT_SETTINGS.sound,
    cinematicMode: typeof src.cinematicMode === "boolean" ? src.cinematicMode : DEFAULT_SETTINGS.cinematicMode,
    showStations: typeof src.showStations === "boolean" ? src.showStations : DEFAULT_SETTINGS.showStations,
    showWaves: typeof src.showWaves === "boolean" ? src.showWaves : DEFAULT_SETTINGS.showWaves,
    showIntensity: typeof src.showIntensity === "boolean" ? src.showIntensity : DEFAULT_SETTINGS.showIntensity,
    showArchive: typeof src.showArchive === "boolean" ? src.showArchive : DEFAULT_SETTINGS.showArchive,
    mapTheme: src.mapTheme === "graphite" ? "graphite" : "abyss",
    defaultView: src.defaultView === "home" ? "home" : "world",
  };
}

export async function loadSettings(): Promise<Settings> {
  if (isTauri()) {
    try {
      const { invoke } = await import("@tauri-apps/api/core");
      const loaded = (await invoke("load_settings")) as Partial<Settings>;
      return sanitizeSettings(loaded);
    } catch {
      return { ...DEFAULT_SETTINGS };
    }
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    return sanitizeSettings(JSON.parse(raw) as Partial<Settings>);
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export async function saveSettings(settings: Settings): Promise<void> {
  const clean = sanitizeSettings(settings);
  if (isTauri()) {
    const { invoke } = await import("@tauri-apps/api/core");
    await invoke("save_settings", { settings: clean });
    return;
  }
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(clean));
  } catch {
    // ignore storage quota errors in restricted browser contexts
  }
}

/** Origin of the proxy HTTP API when the PWA/web build runs outside Vite dev. */
function browserProxyBase(server: string): string {
  const norm = normalizeServerInput(server);
  const local = /^(localhost|127\.|10\.|192\.168\.|\[::1\])/i.test(norm);
  const proto = window.location.protocol === "https:" && !local ? "https:" : "http:";
  return `${proto}//${norm}`;
}

/** Fetch through the Rust backend in Tauri, or the Vite dev proxy / proxy HTTP bridge in browser mode. */
export async function fetchStatus(server: string): Promise<Status> {
  const norm = normalizeServerInput(server);
  if (!norm) {
    throw new Error("Dirección de proxy vacía");
  }
  if (isTauri()) {
    const { invoke } = await import("@tauri-apps/api/core");
    return (await invoke("fetch_status", { server: norm })) as Status;
  }
  const url = import.meta.env.DEV
    ? `/__proxy_status?server=${encodeURIComponent(norm)}`
    : `${browserProxyBase(norm)}/__proxy_status`;
  const res = await fetch(url);
  if (!res.ok) {
    let msg = `HTTP ${res.status}`;
    try {
      const body = (await res.json()) as { error?: string };
      if (body.error) msg = body.error;
    } catch {
      // keep HTTP status fallback
    }
    throw new Error(msg);
  }
  return (await res.json()) as Status;
}

/** Fetch live GlobalQuake v15 native snapshot (stations, clusters, active quakes). */
export async function fetchLiveFeed(server: string, sinceRev: number): Promise<LiveFeed> {
  const norm = normalizeServerInput(server);
  if (!norm) {
    return {
      connected: false,
      host: "",
      port: 38000,
      error: "Dirección de proxy vacía",
      stations_rev: 0,
      station_count: 0,
      active_stations: 0,
      clusters: [],
      quakes: [],
    };
  }
  if (isTauri()) {
    const { invoke } = await import("@tauri-apps/api/core");
    return (await invoke("get_live_feed", { server: norm, sinceRev })) as LiveFeed;
  }
  const url = import.meta.env.DEV
    ? `/__live_feed?server=${encodeURIComponent(norm)}&sinceRev=${encodeURIComponent(String(sinceRev))}`
    : `${browserProxyBase(norm)}/__live_feed?sinceRev=${encodeURIComponent(String(sinceRev))}`;
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }
  return (await res.json()) as LiveFeed;
}

/** Probe localhost and LAN UDP discovery (port 8730) for a running gqproxy instance. */
export async function discoverProxy(): Promise<DiscoveryResult> {
  if (isTauri()) {
    const { invoke } = await import("@tauri-apps/api/core");
    return (await invoke("discover_proxy")) as DiscoveryResult;
  }
  try {
    const url = import.meta.env.DEV ? "/__discover_proxy" : "http://127.0.0.1:8720/__discover_proxy";
    const res = await fetch(url);
    if (!res.ok) {
      return { found: null, reachable: false };
    }
    return (await res.json()) as DiscoveryResult;
  } catch {
    return { found: null, reachable: false };
  }
}
