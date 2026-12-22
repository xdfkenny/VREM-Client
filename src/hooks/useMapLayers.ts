import { useEffect, useMemo, type RefObject } from "react";

import { quakeHexShakemap, SMALL_QUAKE_MAG } from "@/domain/hexShake";
import { quakeIntensityRings } from "@/domain/intensityField";
import { intensityFloatToMmi, mmiColor, mmiRoman } from "@/domain/mmi";
import { estimateShaking } from "@/domain/shaking";
import { gcdKm } from "@/lib/geo";
import type { QuakeIntensityField, RegionMap, RegionStyle, WaveRingSpec } from "@/lib/regionMap";
import type { Quake } from "@/lib/status";
import { radiusForTravel, shindoAlpha, shindoColor, visualWaveRadiusKm } from "@/lib/wavefront";
import type { RegionCenter } from "@/lib/staticData";

interface Args {
  mapReady: boolean;
  liveQuakes: Quake[];
  /** Quake currently shown in the big card; its wave gates the station colours. */
  primaryQuake: Quake | null;
  /** Selected event (archive or live): drives the map footprint and replay layers. */
  selectedQuake: Quake | null;
  /** Playback elapsed seconds for the selected event; null when nothing is selected. */
  replayElapsedSec: number | null;
  showWaves: boolean;
  showIntensity: boolean;
  regionCenters: RegionCenter[];
  /** 10 Hz animation tick. */
  clock: number;
  mapRef: RefObject<RegionMap | null>;
}

/** Fade a P/S ring out once it leaves the modelled felt area. */
function waveAlpha(radiusKm: number, feltR: number, outerR: number): number {
  if (radiusKm <= 0 || radiusKm >= outerR) return 0;
  if (radiusKm <= feltR) return 1;
  return 1 - (radiusKm - feltR) / (outerR - feltR);
}

/** Build P/S ring specs for one quake at a given elapsed time. */
function ringsForQuake(eq: Quake, elapsedSec: number): WaveRingSpec[] {
  const depth = Math.max(eq.depth || 10, 1);
  const feltR = visualWaveRadiusKm({ lat: eq.lat, lon: eq.lon, depth, mag: eq.magnitude });
  const outerR = feltR + Math.max(200, eq.magnitude * 40);
  const pR = radiusForTravel(depth, elapsedSec, "P", 2500);
  const sR = radiusForTravel(depth, elapsedSec, "S", 2500);
  const out: WaveRingSpec[] = [];
  const pA = waveAlpha(pR, feltR, outerR);
  const sA = waveAlpha(sR, feltR, outerR);
  if (pA > 0.01) out.push({ lat: eq.lat, lon: eq.lon, wave: "P", radiusKm: pR, alpha: pA });
  if (sA > 0.01) out.push({ lat: eq.lat, lon: eq.lon, wave: "S", radiusKm: sR, alpha: sA });
  return out;
}

/** Choropleth, modelled intensity field, station wave gate and P/S wavefronts. */
export function useMapLayers({
  mapReady,
  liveQuakes,
  primaryQuake,
  selectedQuake,
  replayElapsedSec,
  showWaves,
  showIntensity,
  regionCenters,
  clock,
  mapRef,
}: Args): void {
  // Selecting an event isolates its footprint so the map and the inspector
  // always describe the same earthquake.
  const mappedQuakes = useMemo(() => (selectedQuake ? [selectedQuake] : liveQuakes), [selectedQuake, liveQuakes]);

  const regionStyles = useMemo(() => {
    if (!showIntensity || mappedQuakes.length === 0 || regionCenters.length === 0) return null;
    const best = new Map<string, { shindo: number; style: RegionStyle & { label?: string } }>();
    for (const eq of mappedQuakes) {
      // Small events must not paint a whole region: they use the hex shakemap.
      if (eq.magnitude < SMALL_QUAKE_MAG) continue;
      const depth = Math.max(eq.depth || 10, 1);
      const maxR = visualWaveRadiusKm({ lat: eq.lat, lon: eq.lon, depth, mag: eq.magnitude });
      const maxDeg = Math.min(28, maxR / 111.32 + 2);
      const epicenter = { lat: eq.lat, lon: eq.lon };
      let nearest: RegionCenter | null = null;
      let nearestKm = Infinity;
      for (const r of regionCenters) {
        const km = gcdKm(eq.lat, eq.lon, r.lat, r.lon);
        if (km < nearestKm) {
          nearestKm = km;
          nearest = r;
        }
        if (Math.abs(r.lat - eq.lat) > maxDeg) continue;
        const s = estimateShaking(epicenter, { lat: r.lat, lon: r.lon }, depth, eq.magnitude);
        if (s.shindo < 0.5) continue;
        const prev = best.get(r.id);
        if (prev && prev.shindo >= s.shindo) continue;
        const color = shindoColor(s.shindo);
        if (!color) continue;
        const level = intensityFloatToMmi(s.shindo);
        best.set(r.id, {
          shindo: s.shindo,
          style: {
            color,
            alpha: shindoAlpha(s.shindo),
            label: `Intensidad ${mmiRoman(level)} · ${gcdKm(epicenter.lat, epicenter.lon, r.lat, r.lon).toFixed(0)} km`,
          },
        });
      }

      // The nearest region centre is often hundreds of km from the epicentre
      // (one sample per state), so a small quake would colour nothing. Tint the
      // closest region with the epicentral MMI as a coarse "affected state"
      // hint; the nested MMI bands show the real footprint on top of it.
      const epicenterMmi = estimateShaking(epicenter, epicenter, depth, eq.magnitude).mmi;
      if (nearest && epicenterMmi >= 2) {
        const prev = best.get(nearest.id);
        if (!prev || prev.shindo < 0.5) {
          best.set(nearest.id, {
            shindo: 0.5,
            style: {
              color: mmiColor(epicenterMmi),
              alpha: 0.3,
              label: `Epicentro cercano · MMI ${mmiRoman(epicenterMmi)}`,
            },
          });
        }
      }
    }
    if (best.size === 0) return null;
    const styles = new Map<string, RegionStyle & { label?: string }>();
    for (const [id, v] of best) styles.set(id, v.style);
    return styles;
  }, [mappedQuakes, regionCenters, showIntensity]);

  useEffect(() => {
    if (mapReady) mapRef.current?.setChoropleth(regionStyles);
  }, [mapReady, regionStyles, mapRef]);

  const intensityFields = useMemo<QuakeIntensityField[]>(() => {
    if (!showIntensity) return [];
    return mappedQuakes
      .filter((eq) => eq.magnitude >= SMALL_QUAKE_MAG)
      .map((eq) => ({ lat: eq.lat, lon: eq.lon, rings: quakeIntensityRings(eq) }))
      .filter((field) => field.rings.length > 0);
  }, [mappedQuakes, showIntensity]);

  useEffect(() => {
    if (mapReady) mapRef.current?.setIntensityField(intensityFields);
  }, [mapReady, intensityFields, mapRef]);

  const hexCells = useMemo(() => {
    if (!showIntensity) return [];
    return mappedQuakes.flatMap((eq) => (eq.magnitude < SMALL_QUAKE_MAG ? quakeHexShakemap(eq) : []));
  }, [mappedQuakes, showIntensity]);

  useEffect(() => {
    if (mapReady) mapRef.current?.setHexShakemap(hexCells);
  }, [mapReady, hexCells, mapRef]);

  // Keep station colours behind the S wave. In replay mode the playback
  // clock replaces wall time; live mode still throttles to once per second.
  const gateQuake = selectedQuake ?? primaryQuake;
  const gateReplayElapsed = selectedQuake ? replayElapsedSec : null;
  useEffect(() => {
    if (!mapReady) return;
    if (!gateQuake) {
      mapRef.current?.setStationWaveGate(null);
      return;
    }
    const depthKm = Math.max(gateQuake.depth || 10, 1);
    mapRef.current?.setStationWaveGate({
      lat: gateQuake.lat,
      lon: gateQuake.lon,
      depthKm,
      originMs: gateQuake.origin,
      maxKm: visualWaveRadiusKm({
        lat: gateQuake.lat,
        lon: gateQuake.lon,
        depth: depthKm,
        mag: gateQuake.magnitude,
      }),
      elapsedSec: gateReplayElapsed ?? undefined,
    });
  }, [mapReady, gateQuake, gateReplayElapsed, clock, mapRef]);

  const waveRings = useMemo<WaveRingSpec[]>(() => {
    if (!showWaves) return [];
    if (selectedQuake) {
      const elapsed = replayElapsedSec ?? 0;
      return ringsForQuake(selectedQuake, elapsed);
    }
    if (liveQuakes.length === 0) return [];
    const rings: WaveRingSpec[] = [];
    for (const eq of liveQuakes) {
      const elapsed = (clock - eq.origin) / 1000;
      rings.push(...ringsForQuake(eq, elapsed));
    }
    return rings;
  }, [selectedQuake, replayElapsedSec, liveQuakes, clock, showWaves]);

  useEffect(() => {
    if (mapReady) mapRef.current?.setMultiWaves(waveRings);
  }, [mapReady, waveRings, mapRef]);
}
