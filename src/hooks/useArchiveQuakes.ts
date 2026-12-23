import { useMemo } from "react";

import {
  detectSwarms,
  type EventScope,
  type EventSort,
  type SwarmCluster,
  type SwarmMember,
} from "@/domain/eventAnalysis";
import { dayGroupLabel, formatQuakeTime, sourceMetaEs } from "@/lib/format";
import { gcdKm } from "@/lib/geo";
import { quakeId } from "@/lib/quakeStore";
import { matchesSearch } from "@/lib/search";
import type { Quake } from "@/lib/status";

export type { EventScope, EventSort } from "@/domain/eventAnalysis";

export interface SwarmBadge {
  id: string;
  count: number;
  maxMag: number;
}

export type SidebarRow =
  { type: "day"; label: string } | { type: "quake"; quake: Quake; id: string; swarm?: SwarmBadge };

interface Args {
  archived: Quake[] | undefined;
  homeLat: number;
  homeLon: number;
  maxKm: number;
  minMagFilter: number;
  scope: EventScope;
  nowMs: number;
  search?: string;
  sort?: EventSort;
  swarmOnly?: boolean;
}

export interface ArchiveQuakes {
  /** Every usable archive entry regardless of UI filters. */
  archivedValid: Quake[];
  /** Valid entries passing magnitude + text search (no radius limit). */
  archivedFiltered: Quake[];
  /** Time-ordered members used by the seismicity timeline and swarm detection. */
  archivedTimeline: SwarmMember[];
  archivedLocal: Quake[];
  archivedLocalTotal: number;
  archivedAll: Quake[];
  /** Visible list for the selected scope, before display sorting. */
  archived: Quake[];
  archivedRows: SidebarRow[];
  swarms: SwarmCluster[];
  swarmById: Map<string, SwarmBadge>;
}

/** Sidebar archive pipeline: validity → magnitude → search → scope → sort → rows. */
export function useArchiveQuakes({
  archived,
  homeLat,
  homeLon,
  maxKm,
  minMagFilter,
  scope,
  nowMs,
  search = "",
  sort = "time",
  swarmOnly = false,
}: Args): ArchiveQuakes {
  const archivedValid = useMemo(
    () =>
      (archived ?? []).filter(
        (q) =>
          Number.isFinite(q.magnitude) && Number.isFinite(q.lat) && Number.isFinite(q.lon) && Number.isFinite(q.origin),
      ),
    [archived],
  );

  const archivedFiltered = useMemo(() => {
    const byMag = minMagFilter > 0 ? archivedValid.filter((q) => q.magnitude >= minMagFilter) : archivedValid;
    if (!search.trim()) return byMag;
    return byMag.filter((q) =>
      matchesSearch(
        [
          q.region,
          q.source,
          sourceMetaEs(q.source).tag,
          `M ${q.magnitude.toFixed(1)}`,
          `magnitud ${q.magnitude.toFixed(1)}`,
          formatQuakeTime(q.origin),
          dayGroupLabel(q.origin, nowMs),
        ],
        search,
      ),
    );
  }, [archivedValid, minMagFilter, search, nowMs]);

  const archivedTimeline = useMemo<SwarmMember[]>(
    () =>
      archivedFiltered.map((q, i) => ({ id: quakeId(q, i), quake: q })).sort((a, b) => a.quake.origin - b.quake.origin),
    [archivedFiltered],
  );

  const swarms = useMemo(() => {
    const detected = detectSwarms(archivedTimeline, {
      windowHours: 24,
      radiusKm: 50,
      minEvents: 3,
      minMagnitude: 3,
    });
    // Global public catalogues can contain dozens of microquake bursts; keep
    // the strongest handful so badges stay meaningful instead of painting every row.
    return [...detected].sort((a, b) => b.maxMag - a.maxMag || b.count - a.count || b.endMs - a.endMs).slice(0, 4);
  }, [archivedTimeline]);
  const swarmLookup = useMemo(() => {
    const map = new Map<string, SwarmCluster>();
    for (const swarm of swarms) {
      for (const member of swarm.members) map.set(member.id, swarm);
    }
    return map;
  }, [swarms]);

  const swarmById = useMemo(() => {
    const map = new Map<string, SwarmBadge>();
    for (const [id, swarm] of swarmLookup) {
      map.set(id, { id: swarm.id, count: swarm.count, maxMag: swarm.maxMag });
    }
    return map;
  }, [swarmLookup]);

  const listPool = useMemo(() => {
    if (!swarmOnly) return archivedFiltered;
    return archivedFiltered.filter((q, i) => swarmLookup.has(quakeId(q, i)));
  }, [archivedFiltered, swarmLookup, swarmOnly]);

  const archivedLocalAll = useMemo(
    () => listPool.filter((q) => gcdKm(homeLat, homeLon, q.lat, q.lon) <= maxKm).sort((a, b) => b.origin - a.origin),
    [listPool, homeLat, homeLon, maxKm],
  );

  const archivedLocal = useMemo(() => archivedLocalAll.slice(0, 120), [archivedLocalAll]);

  const archivedAll = useMemo(() => [...listPool].sort((a, b) => b.origin - a.origin).slice(0, 150), [listPool]);

  const visible = scope === "local" ? archivedLocal : archivedAll;

  const archivedRows = useMemo(() => {
    const sorted =
      sort === "time"
        ? visible
        : [...visible].sort((a, b) => {
            if (sort === "magnitude") return b.magnitude - a.magnitude || b.origin - a.origin;
            return gcdKm(homeLat, homeLon, a.lat, a.lon) - gcdKm(homeLat, homeLon, b.lat, b.lon) || b.origin - a.origin;
          });
    const out: SidebarRow[] = [];
    if (sort === "time") {
      let lastDay = "";
      sorted.forEach((q, i) => {
        const day = dayGroupLabel(q.origin, nowMs);
        if (day !== lastDay) {
          out.push({ type: "day", label: day });
          lastDay = day;
        }
        const id = quakeId(q, i);
        out.push({ type: "quake", quake: q, id, swarm: swarmById.get(id) });
      });
    } else {
      sorted.forEach((q, i) => {
        const id = quakeId(q, i);
        out.push({ type: "quake", quake: q, id, swarm: swarmById.get(id) });
      });
    }
    return out;
  }, [visible, sort, nowMs, homeLat, homeLon, swarmById]);

  return {
    archivedValid,
    archivedFiltered,
    archivedTimeline,
    archivedLocal,
    archivedLocalTotal: archivedLocalAll.length,
    archivedAll,
    archived: visible,
    archivedRows,
    swarms,
    swarmById,
  };
}
