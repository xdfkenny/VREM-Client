import { useEffect, useRef, useState, type RefObject } from "react";
import type { FeatureCollection } from "geojson";

import { clusterDetectionAreas } from "@/domain/detection";
import type { MapTheme } from "@/lib/mapThemes";
import { RegionMap, type HoverRegion, type StationHover } from "@/lib/regionMap";
import type { Cluster, StationTuple } from "@/lib/status";

interface Args {
  capitals: FeatureCollection | null;
  mapEl: RefObject<HTMLDivElement | null>;
  mapRef: RefObject<RegionMap | null>;
  stationsRef: RefObject<StationTuple[]>;
  pickingHome: boolean;
  showStations: boolean;
  mapTheme: MapTheme;
  focusedStation: { lat: number; lon: number } | null;
  clusters: Cluster[] | undefined;
  onSelectQuake: (id: string) => void;
  onSelectStation: (code: string) => void;
  onPickHome: (lat: number, lon: number) => void;
  onCameraMove: () => void;
}

export interface MapEngine {
  mapReady: boolean;
  mapError: string | null;
  hover: HoverRegion | null;
  stationHover: StationHover | null;
}

/**
 * Owns the MapLibre instance: creation/teardown plus the view-level
 * synchronisations (pick mode, stations, clusters, theme, station focus).
 */
export function useRegionMapEngine({
  capitals,
  mapEl,
  mapRef,
  stationsRef,
  pickingHome,
  showStations,
  mapTheme,
  focusedStation,
  clusters,
  onSelectQuake,
  onSelectStation,
  onPickHome,
  onCameraMove,
}: Args): MapEngine {
  const [mapReady, setMapReady] = useState(false);
  const [mapError, setMapError] = useState<string | null>(null);
  const [hover, setHover] = useState<HoverRegion | null>(null);
  const [stationHover, setStationHover] = useState<StationHover | null>(null);

  // Callbacks are read through refs so the map is created once per capitals load.
  const handlersRef = useRef({ onSelectQuake, onSelectStation, onPickHome, onCameraMove });
  useEffect(() => {
    handlersRef.current = { onSelectQuake, onSelectStation, onPickHome, onCameraMove };
  });

  useEffect(() => {
    if (!capitals || !mapEl.current) return;
    let cancelled = false;
    RegionMap.create(mapEl.current, capitals)
      .then((map) => {
        if (cancelled) {
          map.destroy();
          return;
        }
        map.onHover = setHover;
        map.onStationHover = setStationHover;
        map.onSelectQuake = (id) => handlersRef.current.onSelectQuake(id);
        map.onSelectStation = (code) => handlersRef.current.onSelectStation(code);
        map.onPickHome = (lat, lon) => handlersRef.current.onPickHome(lat, lon);
        map.onUserCameraMove = () => handlersRef.current.onCameraMove();
        mapRef.current = map;
        setMapReady(true);
      })
      .catch((e) => setMapError(String((e as Error)?.message ?? e)));
    return () => {
      cancelled = true;
      mapRef.current?.destroy();
      mapRef.current = null;
      setMapReady(false);
    };
  }, [capitals, mapEl, mapRef]);

  useEffect(() => {
    if (mapReady) mapRef.current?.setPickMode(pickingHome);
  }, [mapReady, pickingHome, mapRef]);

  useEffect(() => {
    if (mapReady) mapRef.current?.setStations(stationsRef.current, showStations);
  }, [mapReady, showStations, mapRef, stationsRef]);

  useEffect(() => {
    if (mapReady) mapRef.current?.setTheme(mapTheme);
  }, [mapReady, mapTheme, mapRef]);

  useEffect(() => {
    if (mapReady) mapRef.current?.setStationFocus(focusedStation);
  }, [mapReady, focusedStation, mapRef]);

  useEffect(() => {
    if (mapReady) {
      mapRef.current?.setDetectionAreas(clusterDetectionAreas(clusters ?? [], stationsRef.current));
    }
  }, [mapReady, clusters, mapRef, stationsRef]);

  return { mapReady, mapError, hover, stationHover };
}
