import { useEffect, useMemo, type RefObject } from "react";

import { formatQuakeTime, sourceMetaEs } from "@/lib/format";
import { gcdKm } from "@/lib/geo";
import { quakeId } from "@/lib/quakeStore";
import type { MapQuake, RegionMap } from "@/lib/regionMap";
import type { Quake } from "@/lib/status";

interface Args {
  mapReady: boolean;
  liveQuakes: Quake[];
  archiveEvents: Array<{ id: string; quake: Quake }>;
  selectedQuakeId: string | null;
  selectedQuake: Quake | null;
  showArchive: boolean;
  drill: Quake | null;
  homeLat: number;
  homeLon: number;
  mapRef: RefObject<RegionMap | null>;
}

/** Live quakes + filtered archive entries projected to the map marker layer. */
export function useMapQuakes({
  mapReady,
  liveQuakes,
  archiveEvents,
  selectedQuakeId,
  selectedQuake,
  showArchive,
  drill,
  homeLat,
  homeLon,
  mapRef,
}: Args): MapQuake[] {
  const mapQuakes = useMemo<MapQuake[]>(() => {
    const list: MapQuake[] = [];
    const seen = new Set<string>();
    const liveIds = new Set<string>();
    liveQuakes.forEach((q, index) => {
      const id = quakeId(q, index);
      liveIds.add(id);
      if (seen.has(id)) return;
      seen.add(id);
      const qIsDrill = q.source === "simulacion" || q.source === "drill" || (!!drill && q === drill);
      list.push({
        id,
        lat: q.lat,
        lon: q.lon,
        magnitude: q.magnitude,
        title: qIsDrill ? `SIMULACIÓN · M${q.magnitude.toFixed(1)}` : `M${q.magnitude.toFixed(1)} — EN CURSO`,
        detail: `${q.region ?? q.source ?? "Epicentro"} · ${gcdKm(homeLat, homeLon, q.lat, q.lon).toFixed(0)} km de casa`,
        subdetail: `Prof. ${Number.isFinite(q.depth) ? q.depth.toFixed(0) : "—"} km`,
        active: true,
        drill: qIsDrill,
        selected: selectedQuakeId === id,
      });
    });

    const archiveSource = showArchive ? archiveEvents : [];
    for (const entry of archiveSource) {
      const { id, quake: q } = entry;
      if (seen.has(id) || liveIds.has(id)) continue;
      seen.add(id);
      const distKm = Math.round(gcdKm(homeLat, homeLon, q.lat, q.lon));
      const src = sourceMetaEs(q.source);
      list.push({
        id,
        lat: q.lat,
        lon: q.lon,
        magnitude: q.magnitude,
        title: `M${q.magnitude.toFixed(1)} · ${q.region ?? "Sismo"}`,
        detail: `${formatQuakeTime(q.origin)} · ${distKm} km de casa`,
        subdetail: `Prof. ${Number.isFinite(q.depth) ? Math.round(q.depth) : "—"} km · ${src.full}`,
        archived: true,
        selected: selectedQuakeId === id,
      });
    }

    // A selected event can be outside the visible archive slice (e.g. scoped
    // out); keep a marker so "centrar" always has a target on the map.
    if (selectedQuake && selectedQuakeId && !seen.has(selectedQuakeId)) {
      const q = selectedQuake;
      list.push({
        id: selectedQuakeId,
        lat: q.lat,
        lon: q.lon,
        magnitude: q.magnitude,
        title: `M${q.magnitude.toFixed(1)} · ${q.region ?? "Sismo"}`,
        detail: `${formatQuakeTime(q.origin)} · ${Math.round(gcdKm(homeLat, homeLon, q.lat, q.lon))} km de casa`,
        subdetail: `Prof. ${Number.isFinite(q.depth) ? Math.round(q.depth) : "—"} km`,
        archived: true,
        selected: true,
      });
    }
    return list;
  }, [liveQuakes, archiveEvents, selectedQuakeId, selectedQuake, showArchive, drill, homeLat, homeLon]);

  useEffect(() => {
    if (mapReady) mapRef.current?.setQuakes(mapQuakes);
  }, [mapQuakes, mapReady, mapRef]);

  return mapQuakes;
}
