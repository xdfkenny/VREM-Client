/** Live GlobalQuake station tuples: decoding, levels, summaries and sorting. */
import type { StationTuple } from "../lib/status.ts";

export interface StationMeta {
  level: number;
  label: string;
  color: string;
  description: string;
}

export const STATION_LEVELS: StationMeta[] = [
  { level: 0, label: "Sin datos", color: "#475569", description: "Estación sin datos recientes" },
  { level: 1, label: "Normal", color: "#4fae78", description: "Lectura estable dentro del ruido de fondo" },
  { level: 2, label: "Elevado", color: "#c7a141", description: "Relación elevada o estación en modo evento" },
  { level: 3, label: "Alto", color: "#c77c3e", description: "Señal alta (STA/LTA ≥ 64) o modo evento intenso" },
  { level: 4, label: "Fuerte", color: "#c95a57", description: "Señal fuerte en la estación" },
  { level: 5, label: "Extremo", color: "#9c78c4", description: "Señal extrema / saturación" },
];

const MAX_RATIO = 1_000_000;

/** Same thresholds the map colour layer uses, exposed as a shared pure helper. */
export function stationLevelFromTuple(ratio: number, flags: number): number {
  const eventMode = (flags & 1) !== 0;
  const hasData = (flags & 2) !== 0;
  if (!hasData && !eventMode) return 0;
  if (ratio >= 10000) return 5;
  if (ratio >= 1000) return 4;
  if (ratio >= 64 || (eventMode && ratio >= 24)) return 3;
  if (ratio >= 12 || eventMode) return 2;
  return hasData ? 1 : 0;
}

export interface StationInfo {
  code: string;
  lat: number;
  lon: number;
  ratio: number;
  flags: number;
  eventMode: boolean;
  hasData: boolean;
  level: number;
  meta: StationMeta;
}

export function parseStationTuples(tuples: StationTuple[] | undefined): StationInfo[] {
  if (!tuples) return [];
  const out: StationInfo[] = [];
  for (const tuple of tuples) {
    if (!Array.isArray(tuple) || tuple.length < 5) continue;
    const [lon, lat, ratio, flags, code] = tuple;
    if (!Number.isFinite(lon) || !Number.isFinite(lat)) continue;
    const level = stationLevelFromTuple(Number.isFinite(ratio) ? ratio : 0, flags);
    out.push({
      code: String(code ?? ""),
      lat,
      lon,
      ratio: Number.isFinite(ratio) ? Math.max(0, ratio) : 0,
      flags,
      eventMode: (flags & 1) !== 0,
      hasData: (flags & 2) !== 0,
      level,
      meta: STATION_LEVELS[level] ?? STATION_LEVELS[0],
    });
  }
  return out;
}

export function sortStations(stations: StationInfo[]): StationInfo[] {
  return [...stations].sort((a, b) => b.level - a.level || b.ratio - a.ratio || a.code.localeCompare(b.code));
}

export interface StationSummary {
  total: number;
  withData: number;
  eventMode: number;
  elevated: number;
  maxLevel: number;
  byLevel: number[];
}

export function summarizeStations(stations: StationInfo[]): StationSummary {
  const byLevel = new Array(6).fill(0) as number[];
  let withData = 0;
  let eventMode = 0;
  let elevated = 0;
  let maxLevel = 0;
  for (const station of stations) {
    byLevel[station.level] = (byLevel[station.level] ?? 0) + 1;
    if (station.hasData) withData += 1;
    if (station.eventMode) eventMode += 1;
    if (station.level >= 2) elevated += 1;
    if (station.level > maxLevel) maxLevel = station.level;
  }
  return { total: stations.length, withData, eventMode, elevated, maxLevel, byLevel };
}

/** Ratios can be huge; keep station details readable without losing the order. */
export function formatStationRatio(ratio: number): string {
  if (!Number.isFinite(ratio) || ratio <= 0) return "0";
  if (ratio >= MAX_RATIO) return "≥1M";
  if (ratio >= 1000) return `${(ratio / 1000).toFixed(ratio >= 10_000 ? 0 : 1)}k`;
  if (ratio >= 10) return Math.round(ratio).toString();
  return ratio.toFixed(1);
}
