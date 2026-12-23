/**
 * Pure event analysis shared by the event list, inspector, timeline and replay.
 *
 * Everything here is deterministic: given a quake, the home point and a
 * timestamp it returns the same numbers on every render. That keeps the UI
 * free of ad-hoc physics and makes the behavior testable with `node --test`.
 */
import { waveTimeByDistance } from "./countdown.ts";
import { intensityFloatToMmi, mmiRoman } from "./mmi.ts";
import { estimateShaking } from "./shaking.ts";

export interface QuakeLike {
  uuid?: string;
  lat: number;
  lon: number;
  depth: number;
  magnitude: number;
  origin: number;
  region?: string;
  source?: string;
  revision?: number;
  last_update?: number;
  max_pga?: number;
}

export type EventSort = "time" | "magnitude" | "distance";
export type EventScope = "all" | "local";

export interface EventMetrics {
  depthKm: number;
  distanceKm: number;
  ageSec: number;
  epicentralShindo: number;
  epicentralMmi: number;
  homeShindo: number;
  homeMmi: number;
  pTravelSec: number;
  sTravelSec: number;
  visualRadiusKm: number;
  replayDurationSec: number;
}

const EARTH_R_KM = 6371.008;

function distanceKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const p1 = (lat1 * Math.PI) / 180;
  const p2 = (lat2 * Math.PI) / 180;
  const dl = ((lon2 - lon1) * Math.PI) / 180;
  const x = Math.sin((p2 - p1) / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) ** 2;
  return 2 * EARTH_R_KM * Math.asin(Math.min(1, Math.sqrt(x)));
}

/** Farthest distance where the attenuation model still predicts perceptible shaking. */
function energyRadiusKm(q: Pick<QuakeLike, "lat" | "lon" | "depth" | "magnitude">): number {
  if (!(q.magnitude > 0)) return 0;
  const depth = Number.isFinite(q.depth) ? Math.max(q.depth, 1) : 10;
  let last = 0;
  for (let r = 25; r <= 3000; r += 25) {
    const point = { lat: q.lat + r / 111.32, lon: q.lon };
    const s = estimateShaking({ lat: q.lat, lon: q.lon }, point, depth, q.magnitude);
    if (s.shindo >= 0.5) last = r;
  }
  return last;
}

/** Seismological readout for one quake relative to the configured home point. */
export function analyzeQuake(
  q: Pick<QuakeLike, "lat" | "lon" | "depth" | "magnitude" | "origin">,
  homeLat: number,
  homeLon: number,
  nowMs: number,
): EventMetrics {
  const depthKm = Number.isFinite(q.depth) ? Math.max(q.depth, 1) : 10;
  const epicenter = { lat: q.lat, lon: q.lon };
  const home = { lat: homeLat, lon: homeLon };
  const dx = distanceKm(q.lat, q.lon, homeLat, homeLon);
  const epicentral = estimateShaking(epicenter, epicenter, depthKm, q.magnitude);
  const atHome = estimateShaking(epicenter, home, depthKm, q.magnitude);
  const pTravelSec = waveTimeByDistance(depthKm, dx, "P");
  const sTravelSec = waveTimeByDistance(depthKm, dx, "S");
  const visualRadiusKm = Math.max(
    energyRadiusKm({ lat: q.lat, lon: q.lon, depth: depthKm, magnitude: q.magnitude }),
    Math.max(150, Math.round(q.magnitude * 70)),
  );
  // Enough time for the S front to cross the visibly felt area, plus a short
  // tail so the final ring is visible before the replay settles.
  const replayDurationSec = Math.max(
    24,
    Math.round(waveTimeByDistance(depthKm, Math.min(visualRadiusKm, 1500), "S") + 14),
  );

  return {
    depthKm,
    distanceKm: dx,
    ageSec: Math.max(0, (nowMs - q.origin) / 1000),
    epicentralShindo: epicentral.shindo,
    epicentralMmi: epicentral.mmi,
    homeShindo: atHome.shindo,
    homeMmi: atHome.mmi,
    pTravelSec,
    sTravelSec,
    visualRadiusKm,
    replayDurationSec,
  };
}

export interface ReplayPhase {
  key: "origin" | "p-wave" | "s-approach" | "s-wave" | "complete";
  label: string;
  detail: string;
}

/** Describe where a replay is along its P/S propagation timeline. */
export function replayPhase(
  elapsedSec: number,
  metrics: Pick<EventMetrics, "pTravelSec" | "sTravelSec" | "replayDurationSec">,
): ReplayPhase {
  if (elapsedSec >= metrics.replayDurationSec) {
    return { key: "complete", label: "Evento completado", detail: "Frentes de onda disipados" };
  }
  if (elapsedSec <= 0.25) {
    return { key: "origin", label: "Origen sísmico", detail: "Ruptura inicial en el epicentro" };
  }
  if (elapsedSec < metrics.pTravelSec) {
    return {
      key: "p-wave",
      label: "Onda P en propagación",
      detail: `Llega a casa en ${Math.max(0, metrics.pTravelSec - elapsedSec).toFixed(1)} s`,
    };
  }
  if (elapsedSec < metrics.sTravelSec) {
    return {
      key: "s-approach",
      label: "Onda S en camino",
      detail: `Onda P en casa · S en ${Math.max(0, metrics.sTravelSec - elapsedSec).toFixed(1)} s`,
    };
  }
  return {
    key: "s-wave",
    label: "Onda S en propagación",
    detail: "Sacudida estimada llegando a casa",
  };
}

export interface SwarmMember {
  id: string;
  quake: QuakeLike;
}

export interface SwarmCluster {
  id: string;
  members: SwarmMember[];
  count: number;
  maxMag: number;
  startMs: number;
  endMs: number;
  centerLat: number;
  centerLon: number;
  radiusKm: number;
}

export interface SwarmOptions {
  windowHours?: number;
  radiusKm?: number;
  minEvents?: number;
  /** Ignore weaker events so global microquake catalogs do not flood the UI. */
  minMagnitude?: number;
}

/**
 * Group nearby events in time into candidate swarms.
 *
 * This is an observational grouping (space + time), not an official
 * classification: it exists so the UI can say "3 eventos cercanos en 24 h"
 * instead of presenting them as unrelated dots.
 */
export function detectSwarms(members: SwarmMember[], options: SwarmOptions = {}): SwarmCluster[] {
  const windowMs = (options.windowHours ?? 24) * 3_600_000;
  const radiusKm = options.radiusKm ?? 50;
  const minEvents = options.minEvents ?? 3;
  const minMagnitude = options.minMagnitude ?? 0;
  const valid = members.filter(
    (m) =>
      m.quake &&
      Number.isFinite(m.quake.lat) &&
      Number.isFinite(m.quake.lon) &&
      Number.isFinite(m.quake.origin) &&
      Number.isFinite(m.quake.magnitude) &&
      m.quake.magnitude >= minMagnitude,
  );
  if (valid.length < minEvents) return [];

  // Union–find over every pair that is close enough in space and time.
  const parent = valid.map((_, i) => i);
  const find = (i: number): number => {
    let root = i;
    while (parent[root] !== root) root = parent[root];
    let cur = i;
    while (parent[cur] !== cur) {
      const next = parent[cur];
      parent[cur] = root;
      cur = next;
    }
    return root;
  };
  const union = (a: number, b: number) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent[rb] = ra;
  };
  for (let i = 0; i < valid.length; i++) {
    for (let j = i + 1; j < valid.length; j++) {
      const a = valid[i].quake;
      const b = valid[j].quake;
      if (Math.abs(a.origin - b.origin) > windowMs) continue;
      if (distanceKm(a.lat, a.lon, b.lat, b.lon) <= radiusKm) union(i, j);
    }
  }

  const groups = new Map<number, SwarmMember[]>();
  valid.forEach((member, i) => {
    const root = find(i);
    const group = groups.get(root) ?? [];
    group.push(member);
    groups.set(root, group);
  });

  const clusters: SwarmCluster[] = [];
  for (const group of groups.values()) {
    if (group.length < minEvents) continue;
    const sorted = [...group].sort((a, b) => a.quake.origin - b.quake.origin);
    let latSum = 0;
    let lonSum = 0;
    let maxMag = -Infinity;
    for (const m of sorted) {
      latSum += m.quake.lat;
      lonSum += m.quake.lon;
      if (m.quake.magnitude > maxMag) maxMag = m.quake.magnitude;
    }
    const centerLat = latSum / sorted.length;
    const centerLon = lonSum / sorted.length;
    let spread = 0;
    for (const m of sorted) {
      spread = Math.max(spread, distanceKm(centerLat, centerLon, m.quake.lat, m.quake.lon));
    }
    const first = sorted[0];
    clusters.push({
      id: `swarm-${first.id}-${sorted.length}`,
      members: sorted,
      count: sorted.length,
      maxMag,
      startMs: first.quake.origin,
      endMs: sorted[sorted.length - 1].quake.origin,
      centerLat,
      centerLon,
      radiusKm: Math.max(10, Math.round(spread)),
    });
  }
  return clusters.sort((a, b) => b.endMs - a.endMs || b.count - a.count);
}

export interface TimelineBin {
  startMs: number;
  endMs: number;
  count: number;
  maxMag: number;
}

export interface TimelineData {
  events: SwarmMember[];
  bins: TimelineBin[];
  startMs: number;
  endMs: number;
  maxMag: number;
  maxCount: number;
}

/** Bin events over a time window for the seismicity histogram. */
export function buildTimeline(
  members: SwarmMember[],
  nowMs: number,
  rangeHours: number | null,
  binCount = 28,
): TimelineData {
  const endMs = nowMs;
  const finite = members.filter((m) => Number.isFinite(m.quake.origin) && m.quake.origin <= endMs);
  const earliest = finite.reduce((min, m) => Math.min(min, m.quake.origin), endMs);
  const startMs = rangeHours === null ? Math.min(earliest, endMs - 24 * 3_600_000) : endMs - rangeHours * 3_600_000;
  const span = Math.max(1, endMs - startMs);
  const events = finite.filter((m) => m.quake.origin >= startMs).sort((a, b) => a.quake.origin - b.quake.origin);
  const safeBins = Math.max(6, Math.floor(binCount));
  const bins: TimelineBin[] = Array.from({ length: safeBins }, (_, i) => ({
    startMs: startMs + (span * i) / safeBins,
    endMs: startMs + (span * (i + 1)) / safeBins,
    count: 0,
    maxMag: 0,
  }));
  let maxMag = 0;
  for (const event of events) {
    const idx = Math.min(safeBins - 1, Math.max(0, Math.floor(((event.quake.origin - startMs) / span) * safeBins)));
    bins[idx].count += 1;
    bins[idx].maxMag = Math.max(bins[idx].maxMag, event.quake.magnitude);
    maxMag = Math.max(maxMag, event.quake.magnitude);
  }
  return {
    events,
    bins,
    startMs,
    endMs,
    maxMag,
    maxCount: bins.reduce((max, bin) => Math.max(max, bin.count), 0),
  };
}

/** Human label for an MMI level, with em dash for "not felt". */
export function mmiShortLabel(mmi: number): string {
  return mmi > 0 ? `MMI ${mmiRoman(mmi)}` : "No sentido";
}

export function mmiFromShindo(shindo: number): number {
  return intensityFloatToMmi(shindo);
}
