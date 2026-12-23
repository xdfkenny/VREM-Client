import { useEffect, useMemo, useRef, useState } from "react";

import { AlertCard } from "@/components/AlertCard";
import { CommandPalette, type CommandAction } from "@/components/CommandPalette";
import { HoverCard } from "@/components/HoverCard";
import { InspectorPanel } from "@/components/InspectorPanel";
import {
  IconCrosshair,
  IconGlobe,
  IconHelp,
  IconLayers,
  IconPanelLeft,
  IconPanelRight,
  IconPlay,
  IconRadio,
  IconSliders,
  IconStop,
  IconVideo,
  IconWave,
} from "@/components/icons";
import { LegendDock } from "@/components/LegendDock";
import { DegradedBanner, DrillBand, MapNotes, MapTools, PickBanner } from "@/components/MapOverlays";
import { OpsPanel } from "@/components/OpsPanel";
import { PwaOverlay } from "@/components/PwaOverlay";
import { SettingsModal } from "@/components/SettingsModal";
import { ShortcutsModal } from "@/components/ShortcutsModal";
import { TimelineDock, type DockTab } from "@/components/TimelineDock";
import { TopBar } from "@/components/TopBar";
import { filterSignificantClusters } from "@/domain/clusters";
import { analyzeQuake } from "@/domain/eventAnalysis";
import { parseStationTuples, summarizeStations } from "@/domain/stations";
import { useAnimationClock } from "@/hooks/useAnimationClock";
import { useArchiveQuakes, type EventScope, type EventSort, type SidebarRow } from "@/hooks/useArchiveQuakes";
import { useAudioUnlock } from "@/hooks/useAudioUnlock";
import { useCardModel } from "@/hooks/useCardModel";
import { useCinematicDirector } from "@/hooks/useCinematicDirector";
import { useDrillDemo, type SpokenState } from "@/hooks/useDrillDemo";
import { useEtaRecalc } from "@/hooks/useEtaRecalc";
import { useEventReplay } from "@/hooks/useEventReplay";
import { useHomeMarker } from "@/hooks/useHomeMarker";
import { useHomeThreat } from "@/hooks/useHomeThreat";
import { useKeyboardShortcuts } from "@/hooks/useKeyboardShortcuts";
import { useLiveFeedStream } from "@/hooks/useLiveFeedStream";
import { useLiveQuakes } from "@/hooks/useLiveQuakes";
import { useMapLayers } from "@/hooks/useMapLayers";
import { useMapQuakes } from "@/hooks/useMapQuakes";
import { useNow } from "@/hooks/useNow";
import { useProxyDiscovery } from "@/hooks/useProxyDiscovery";
import { useRegionMapEngine } from "@/hooks/useRegionMapEngine";
import { useSettingsForm } from "@/hooks/useSettingsForm";
import { useSettingsStore } from "@/hooks/useSettingsStore";
import { useSpokenAnnouncer } from "@/hooks/useSpokenAnnouncer";
import { useSpokenCountdown } from "@/hooks/useSpokenCountdown";
import { useStaticGeoData } from "@/hooks/useStaticGeoData";
import { useStatusPolling } from "@/hooks/useStatusPolling";
import { useTelemetry } from "@/hooks/useTelemetry";
import { matchesSearch } from "@/lib/search";
import { gcdKm } from "@/lib/geo";
import { quakeId, sortLiveQuakes } from "@/lib/quakeStore";
import type { RegionMap } from "@/lib/regionMap";
import { CountdownPlayer } from "@/lib/spoken";
import type { Quake, StationTuple } from "@/lib/status";
import { loadWorkspacePrefs, readEventHash, saveWorkspacePrefs, syncEventHash } from "@/lib/workspacePrefs";
import type { CinemaFocus } from "@/lib/uiTypes";
import "@/styles/index.css";

// ------------------------------------------------------------------ App
export default function App() {
  const nowMs = useNow();
  const { settings, setSettings, loaded, drafts } = useSettingsStore();
  const { capitals, regionCenters } = useStaticGeoData();

  const [workspace] = useState(loadWorkspacePrefs);
  const [initialHashEvent] = useState(readEventHash);
  const [error, setError] = useState<string | null>(null);
  const [showSettings, setShowSettings] = useState(false);
  const [pickingHome, setPickingHome] = useState(false);
  const [selectedQuakeId, setSelectedQuakeId] = useState<string | null>(initialHashEvent);
  const [selectedStationCode, setSelectedStationCode] = useState<string | null>(null);
  const [quakeScope, setQuakeScope] = useState<EventScope>("all");
  const [minMagFilter, setMinMagFilter] = useState<number>(0);
  const [searchQuery, setSearchQuery] = useState("");
  const [sortBy, setSortBy] = useState<EventSort>("time");
  const [swarmOnly, setSwarmOnly] = useState(false);
  const [panelOpen, setPanelOpen] = useState(workspace.panelOpen);
  const [panelTab, setPanelTab] = useState<"events" | "stations">(workspace.panelTab);
  const [inspectorOpen, setInspectorOpen] = useState(
    () =>
      Boolean(initialHashEvent) ||
      (workspace.inspectorOpen && (typeof window === "undefined" ? true : window.innerWidth >= 1360)),
  );
  const [commandOpen, setCommandOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [dockTab, setDockTab] = useState<DockTab>(initialHashEvent ? "replay" : "timeline");
  const [showLegend, setShowLegend] = useState(workspace.showLegend);
  const [liveCardIdx, setLiveCardIdx] = useState(0);

  useEffect(() => {
    saveWorkspacePrefs({ panelOpen, inspectorOpen, panelTab, showLegend });
  }, [panelOpen, inspectorOpen, panelTab, showLegend]);

  const [drill, setDrill] = useState<Quake | null>(null);
  const [drillPartner, setDrillPartner] = useState<Quake | null>(null);
  const [clock, setClock] = useState(() => Date.now());
  const [spokenText, setSpokenText] = useState("");
  const [spokenGloss, setSpokenGloss] = useState("");

  // Cinematic mode state
  const [cinemaPausedUntil, setCinemaPausedUntil] = useState(0);

  // The countdown player is created once, lazily, and never re-created.
  const [player] = useState(() => new CountdownPlayer());
  const playerRef = useRef<CountdownPlayer>(player);

  const mapRef = useRef<RegionMap | null>(null);
  const mapEl = useRef<HTMLDivElement>(null);
  const stationsRef = useRef<StationTuple[]>([]);
  const stationsRevRef = useRef(-1);
  const spokenRef = useRef<SpokenState>({ quake: "", announced: false, arrived: false, lastSec: -1 });
  const lastCinemaFocusRef = useRef<CinemaFocus | null>(null);
  const wasInActionRef = useRef(false);
  const deepLinkPendingRef = useRef(Boolean(initialHashEvent));

  // --- settings, discovery and polling --------------------------------------
  const discovery = useProxyDiscovery({ setSettings, setDraftServer: drafts.setDraftServer, setError });
  const polling = useStatusPolling({
    loaded,
    server: settings.server,
    setError,
    setDiscoveryNote: discovery.setDiscoveryNote,
    runDiscovery: discovery.runDiscovery,
  });
  const stream = useLiveFeedStream({
    loaded,
    server: settings.server,
    showStations: settings.showStations,
    mapRef,
    stationsRef,
    stationsRevRef,
  });

  // --- live feed, archive, stations and the selected event -------------------
  const live = useLiveQuakes({
    drill,
    drillPartner,
    liveFeed: stream.liveFeed,
    status: polling.status,
  });
  // Upstream public feeds include constant M1.x microquakes around the world.
  // Only events meeting the configured alert magnitude drive the card, camera
  // and status indicators; lists/timeline still keep the full catalogue.
  const significantLiveQuakes = useMemo(
    () => live.liveQuakes.filter((q) => q.magnitude >= settings.minMag),
    [live.liveQuakes, settings.minMag],
  );
  const significantClusters = useMemo(
    () => filterSignificantClusters(stream.liveFeed?.clusters),
    [stream.liveFeed?.clusters],
  );
  const threat = useHomeThreat({ drill, liveQuakes: live.liveQuakes, isDrill: live.isDrill, settings, clock });

  const archive = useArchiveQuakes({
    archived: polling.status?.archived,
    homeLat: settings.homeLat,
    homeLon: settings.homeLon,
    maxKm: settings.maxKm,
    minMagFilter,
    scope: quakeScope,
    nowMs,
    search: searchQuery,
    sort: sortBy,
    swarmOnly,
  });

  const stationTuples = useMemo(() => stream.liveFeed?.stations ?? [], [stream.liveFeed?.stations]);
  const stations = useMemo(() => parseStationTuples(stationTuples), [stationTuples]);
  const stationSummary = useMemo(() => summarizeStations(stations), [stations]);
  const selectedStation = useMemo(
    () => (selectedStationCode ? (stations.find((station) => station.code === selectedStationCode) ?? null) : null),
    [selectedStationCode, stations],
  );
  const selectedStationCoords = useMemo(
    () => (selectedStation ? { lat: selectedStation.lat, lon: selectedStation.lon } : null),
    [selectedStation],
  );

  const eventLookup = useMemo(() => {
    const map = new Map<string, Quake>();
    archive.archivedValid.forEach((q, i) => map.set(quakeId(q, i), q));
    live.liveQuakes.forEach((q, i) => map.set(quakeId(q, i), q));
    return map;
  }, [archive.archivedValid, live.liveQuakes]);

  const selectedQuake = selectedQuakeId ? (eventLookup.get(selectedQuakeId) ?? null) : null;
  const selectedSwarm = useMemo(
    () =>
      selectedQuakeId
        ? (archive.swarms.find((swarm) => swarm.members.some((member) => member.id === selectedQuakeId)) ?? null)
        : null,
    [archive.swarms, selectedQuakeId],
  );
  const replay = useEventReplay({
    eventId: selectedQuakeId,
    quake: selectedQuake,
    homeLat: settings.homeLat,
    homeLon: settings.homeLon,
    nowMs,
  });
  const selectedMetrics = selectedQuake ? analyzeQuake(selectedQuake, settings.homeLat, settings.homeLon, nowMs) : null;
  const mapReplayElapsed = useMemo(
    () =>
      selectedQuake && (replay.elapsedSec > 0 || replay.playing || replay.activeEventId === selectedQuakeId)
        ? replay.elapsedSec
        : null,
    [selectedQuake, replay.elapsedSec, replay.playing, replay.activeEventId, selectedQuakeId],
  );
  const mapArchiveEvents = useMemo(
    () => archive.archivedAll.map((q, i) => ({ id: quakeId(q, i), quake: q })),
    [archive.archivedAll],
  );

  const liveFilter = useMemo(() => {
    const matching = live.liveQuakes.filter(
      (q) =>
        q.magnitude >= minMagFilter && matchesSearch([q.region, q.source, `M ${q.magnitude.toFixed(1)}`], searchQuery),
    );
    const local = matching.filter((q) => gcdKm(settings.homeLat, settings.homeLon, q.lat, q.lon) <= settings.maxKm);
    const scoped = quakeScope === "local" ? local : matching;
    const matchingMembers = matching.map((q) => ({
      id: quakeId(q, Math.max(0, live.liveQuakes.indexOf(q))),
      quake: q,
    }));
    const scopedIds = new Set(scoped);
    const rows = matchingMembers
      .filter((member) => scopedIds.has(member.quake))
      .sort((a, b) => b.quake.magnitude - a.quake.magnitude || b.quake.origin - a.quake.origin);
    return { allCount: matching.length, localCount: local.length, rows, matchingMembers };
  }, [live.liveQuakes, minMagFilter, searchQuery, quakeScope, settings.homeLat, settings.homeLon, settings.maxKm]);

  const archiveRows = useMemo(() => {
    if (liveFilter.rows.length === 0) return archive.archivedRows;
    const liveIds = new Set(liveFilter.rows.map((row) => row.id));
    const filtered: SidebarRow[] = [];
    for (const entry of archive.archivedRows) {
      if (entry.type === "day") filtered.push(entry);
      else if (!liveIds.has(entry.id)) filtered.push(entry);
    }
    return filtered.filter((entry, index) => entry.type !== "day" || filtered[index + 1]?.type === "quake");
  }, [archive.archivedRows, liveFilter.rows]);

  const timelineEvents = useMemo(() => {
    const seen = new Set(archive.archivedTimeline.map((m) => m.id));
    const liveMembers = liveFilter.matchingMembers.filter((m) => !seen.has(m.id));
    return [...archive.archivedTimeline, ...liveMembers].sort((a, b) => a.quake.origin - b.quake.origin);
  }, [archive.archivedTimeline, liveFilter.matchingMembers]);

  // --- map engine, clock and layers ------------------------------------------
  const mapEngine = useRegionMapEngine({
    capitals,
    mapEl,
    mapRef,
    stationsRef,
    pickingHome,
    showStations: settings.showStations,
    mapTheme: settings.mapTheme,
    focusedStation: selectedStationCoords,
    clusters: !threat.homeEewGate && significantLiveQuakes.length === 0 ? significantClusters : undefined,
    onSelectQuake: (id) => {
      setSelectedQuakeId(id);
      setSelectedStationCode(null);
      setInspectorOpen(true);
      setDockTab("replay");
      setCinemaPausedUntil(Date.now() + 25_000);
      syncEventHash(id);
    },
    onSelectStation: (code) => {
      setSelectedStationCode(code);
      setSelectedQuakeId(null);
      setPanelTab("stations");
      setInspectorOpen(true);
      syncEventHash(null);
    },
    onPickHome: (lat, lon) => {
      setSettings((prev) => ({ ...prev, homeLat: lat, homeLon: lon }));
      drafts.setDraftLat(String(lat));
      drafts.setDraftLon(String(lon));
      setPickingHome(false);
    },
    onCameraMove: () => setCinemaPausedUntil(Date.now() + 25_000),
  });

  useAnimationClock({ activeCount: significantLiveQuakes.length + (replay.playing ? 1 : 0), setClock });
  const orderedLiveQuakes = sortLiveQuakes(significantLiveQuakes);
  const primaryQuake = orderedLiveQuakes.length > 0 ? orderedLiveQuakes[liveCardIdx % orderedLiveQuakes.length] : null;
  useMapLayers({
    mapReady: mapEngine.mapReady,
    liveQuakes: significantLiveQuakes,
    primaryQuake,
    selectedQuake,
    replayElapsedSec: mapReplayElapsed,
    showWaves: settings.showWaves,
    showIntensity: settings.showIntensity,
    regionCenters,
    clock,
    mapRef,
  });
  useHomeMarker({ mapReady: mapEngine.mapReady, loaded, settings, mapRef });
  useMapQuakes({
    mapReady: mapEngine.mapReady,
    liveQuakes: significantLiveQuakes,
    archiveEvents: mapArchiveEvents,
    selectedQuakeId,
    selectedQuake,
    showArchive: settings.showArchive,
    drill,
    homeLat: settings.homeLat,
    homeLon: settings.homeLon,
    mapRef,
  });

  // Open an `#event=` deep link once its data arrives and the map is ready.
  useEffect(() => {
    if (!deepLinkPendingRef.current || !mapEngine.mapReady || !selectedQuake) return;
    deepLinkPendingRef.current = false;
    mapRef.current?.focusPoint(selectedQuake.lat, selectedQuake.lon);
  }, [mapEngine.mapReady, selectedQuake]);

  // --- camera director, drill and audio -------------------------------------
  const cinema = useCinematicDirector({
    mapReady: mapEngine.mapReady,
    settings,
    pickingHome,
    showSettings: showSettings || commandOpen || helpOpen,
    homeEewGate: threat.homeEewGate,
    homeQuake: threat.homeQuake,
    isDrill: live.isDrill,
    cinemaPausedUntil,
    clock,
    liveQuakes: significantLiveQuakes,
    primaryQuake,
    clusters: significantClusters,
    suppressAuto: !!selectedQuake || !!selectedStation,
    mapRef,
    lastCinemaFocusRef,
    wasInActionRef,
  });
  const drillDemo = useDrillDemo({
    setDrill,
    setDrillPartner,
    isDrill: live.isDrill,
    countdown: threat.countdown,
    homeLat: settings.homeLat,
    homeLon: settings.homeLon,
    playerRef,
    spokenRef,
    lastCinemaFocusRef,
    setSpokenText,
    setSpokenGloss,
    beforeStart: () => {
      setSelectedQuakeId(null);
      setSelectedStationCode(null);
      setDockTab("timeline");
      syncEventHash(null);
    },
  });
  useSpokenAnnouncer({ playerRef, setSpokenText, setSpokenGloss });
  useSpokenCountdown({ threat, settings, playerRef, spokenRef });
  useAudioUnlock(playerRef);

  // --- derived view models ---------------------------------------------------
  const etaRecalcUntil = useEtaRecalc({ homeQuake: threat.homeQuake, countdown: threat.countdown });
  const card = useCardModel({
    homeEewGate: threat.homeEewGate,
    homeQuake: threat.homeQuake,
    homeCountdown: threat.countdown,
    clock,
    liveQuakes: significantLiveQuakes,
    liveCardIdx,
    clusters: significantClusters,
    isDrill: live.isDrill,
    homeLat: settings.homeLat,
    homeLon: settings.homeLon,
  });
  const telemetry = useTelemetry({
    error,
    status: polling.status,
    liveFeed: stream.liveFeed,
    lastStatusAt: polling.lastStatusAt,
    lastFeedAt: stream.lastFeedAt,
    nowMs,
    isDrill: live.isDrill,
    homeEewGate: threat.homeEewGate,
    liveQuakeCount: significantLiveQuakes.length,
    cinematicMode: settings.cinematicMode,
    cinemaPausedUntil,
  });
  const form = useSettingsForm({ settings, setSettings, drafts, setShowSettings, setPickingHome, mapRef });

  // --- selection and panel actions -------------------------------------------
  const clearSelection = () => {
    setSelectedQuakeId(null);
    setSelectedStationCode(null);
    setDockTab("timeline");
    syncEventHash(null);
  };

  const selectQuake = (q: Quake, id: string) => {
    setSelectedQuakeId(id);
    setSelectedStationCode(null);
    setInspectorOpen(true);
    setDockTab("replay");
    setCinemaPausedUntil(Date.now() + 25_000);
    mapRef.current?.focusPoint(q.lat, q.lon);
    syncEventHash(id);
  };

  const selectStationFromPanel = (code: string, lat: number, lon: number) => {
    setSelectedStationCode(code);
    setSelectedQuakeId(null);
    setInspectorOpen(true);
    setDockTab("timeline");
    setCinemaPausedUntil(Date.now() + 25_000);
    mapRef.current?.focusStation(lat, lon);
    syncEventHash(null);
  };

  const handlePlayReplay = () => {
    if (!selectedQuakeId) return;
    setDockTab("replay");
    if (replay.playing && replay.activeEventId === selectedQuakeId) replay.pause();
    else replay.play();
  };

  const handleRestartReplay = () => {
    if (!selectedQuakeId) return;
    setDockTab("replay");
    replay.restart();
  };

  const fitVisibleEvents = () => {
    const source = archive.archivedAll.length > 0 ? archive.archivedAll : archive.archivedValid;
    mapRef.current?.fitPoints(source.map((q) => ({ lat: q.lat, lon: q.lon })));
    setCinemaPausedUntil(Date.now() + 25_000);
  };

  const togglePanel = () => setPanelOpen((v) => !v);
  const toggleInspector = () => setInspectorOpen((v) => !v);
  const openHelp = () => setHelpOpen(true);

  // --- shortcuts -------------------------------------------------------------
  useKeyboardShortcuts({
    commandOpen,
    setCommandOpen,
    helpOpen,
    setHelpOpen,
    showSettings,
    setShowSettings,
    pickingHome,
    setPickingHome,
    isDrill: live.isDrill,
    stopDrill: drillDemo.stopDrill,
    toggleDrill: drillDemo.toggleDrillRef,
    setSettings,
    setShowLegend,
    mapRef,
    homeLat: settings.homeLat,
    homeLon: settings.homeLon,
    selectedQuakeId,
    hasSelection: !!selectedQuakeId || !!selectedStationCode,
    clearSelection,
    togglePanel,
    toggleInspector,
    replay,
  });

  const runner = () => discovery.runDiscovery(true, true);
  const linkOk =
    telemetry.isConnected && !telemetry.isStale && (polling.status !== null || !!stream.liveFeed?.connected);
  const linkOnline = telemetry.isConnected && (polling.status !== null || !!stream.liveFeed?.connected);
  const liveConnected = !!stream.liveFeed?.connected;

  const toggleCinema = () => {
    if (telemetry.isCinemaPaused) {
      setCinemaPausedUntil(0);
      lastCinemaFocusRef.current = null;
    } else {
      setSettings((prev) => ({ ...prev, cinematicMode: !prev.cinematicMode }));
    }
  };

  const toggleHomeQuake = () => (live.isDrill ? drillDemo.stopDrill() : drillDemo.startDrill());

  const toggleLayer = (key: "showStations" | "showWaves" | "showIntensity" | "showArchive") => {
    setSettings((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const commandEvents = useMemo(
    () => archive.archivedAll.map((q, i) => ({ id: quakeId(q, i), quake: q })),
    [archive.archivedAll],
  );

  const commandActions: CommandAction[] = [
    ...(selectedQuake
      ? [
          {
            id: "replay-toggle",
            label: replay.playing ? "Pausar reproducción del evento" : "Reproducir propagación del evento",
            description: selectedQuake.region ?? "Evento seleccionado",
            keywords: ["play", "pausa", "replay", "ondas", "propagacion"],
            shortcut: "Espacio",
            icon: <IconPlay />,
            run: handlePlayReplay,
          },
        ]
      : []),
    ...(archive.swarms.length > 0
      ? [
          {
            id: "toggle-swarm",
            label: swarmOnly ? "Quitar filtro de enjambre" : "Filtrar eventos en posible enjambre",
            description: `${archive.swarms.length} ${archive.swarms.length === 1 ? "grupo detectado" : "grupos detectados"} por cercanía y tiempo`,
            keywords: ["swarm", "enjambre", "grupo", "filtro"],
            icon: <IconWave />,
            run: () => {
              setSwarmOnly((v) => !v);
              setPanelOpen(true);
              setPanelTab("events");
            },
          },
        ]
      : []),
    {
      id: "toggle-cinema",
      label: settings.cinematicMode ? "Desactivar modo cinemático" : "Activar modo cinemático",
      description: "Enfoca automáticamente la actividad sísmica",
      keywords: ["camara", "auto", "cinematico"],
      shortcut: "C",
      icon: <IconVideo />,
      run: toggleCinema,
    },
    {
      id: "fit-events",
      label: "Encajar eventos visibles en el mapa",
      description: `${archive.archivedAll.length} eventos en el archivo filtrado`,
      keywords: ["zoom", "ajustar", "mapa"],
      icon: <IconCrosshair />,
      run: fitVisibleEvents,
    },
    {
      id: "view-world",
      label: "Vista regional del mapa",
      keywords: ["mundo", "globo", "zoom"],
      shortcut: "W",
      icon: <IconGlobe />,
      run: () => {
        setCinemaPausedUntil(Date.now() + 25_000);
        mapRef.current?.setViewWorld();
      },
    },
    {
      id: "view-home",
      label: "Centrar mapa en casa",
      keywords: ["inicio", "ubicacion", "zoom"],
      shortcut: "H",
      icon: <IconCrosshair />,
      run: () => {
        setCinemaPausedUntil(Date.now() + 25_000);
        mapRef.current?.recenterHome(settings.homeLat, settings.homeLon);
      },
    },
    {
      id: "toggle-stations",
      label: settings.showStations ? "Ocultar estaciones del mapa" : "Mostrar estaciones del mapa",
      description: "Capa de red GlobalQuake",
      keywords: ["estaciones", "red", "mapa", "capas"],
      icon: <IconRadio />,
      run: () => toggleLayer("showStations"),
    },
    {
      id: "toggle-waves",
      label: settings.showWaves ? "Ocultar frentes de onda P/S" : "Mostrar frentes de onda P/S",
      description: "Capas de propagación",
      keywords: ["ondas", "wavefront", "capas"],
      icon: <IconWave />,
      run: () => toggleLayer("showWaves"),
    },
    {
      id: "toggle-intensity",
      label: settings.showIntensity ? "Ocultar campo de intensidad" : "Mostrar campo de intensidad",
      description: "Bandas MMI, hexágonos y coropleta",
      keywords: ["mmi", "intensidad", "capas"],
      icon: <IconLayers />,
      run: () => toggleLayer("showIntensity"),
    },
    {
      id: "toggle-drill",
      label: live.isDrill ? "Detener simulacro" : "Iniciar simulacro de sismo",
      description: "Prueba completa con conteo y ondas P/S",
      keywords: ["drill", "simulacro", "prueba", "alerta"],
      shortcut: "T",
      icon: live.isDrill ? <IconStop /> : <IconPlay />,
      run: toggleHomeQuake,
    },
    {
      id: "toggle-panel",
      label: panelOpen ? "Ocultar explorador lateral" : "Mostrar explorador lateral",
      keywords: ["panel", "eventos", "estaciones", "sidebar"],
      shortcut: "M",
      icon: <IconPanelLeft />,
      run: togglePanel,
    },
    {
      id: "toggle-inspector",
      label: inspectorOpen ? "Ocultar inspector" : "Mostrar inspector",
      keywords: ["inspector", "detalle", "resumen"],
      shortcut: "I",
      icon: <IconPanelRight />,
      run: toggleInspector,
    },
    {
      id: "open-settings",
      label: "Abrir ajustes",
      description: "Conexión, ubicación, alertas y mapa",
      keywords: ["configuracion", "proxy", "servidor", "ajustes"],
      icon: <IconSliders />,
      run: form.openSettings,
    },
    {
      id: "open-help",
      label: "Ver atajos de teclado y ayuda",
      keywords: ["ayuda", "shortcuts", "teclado", "?"],
      shortcut: "?",
      icon: <IconHelp />,
      run: openHelp,
    },
  ];

  return (
    <div className="app">
      <PwaOverlay />
      <TopBar
        dotStateClass={telemetry.dotStateClass}
        stationsLabel={telemetry.stationsLabel}
        detectorLabel={telemetry.detectorLabel}
        records={polling.status?.engine?.records ?? 0}
        linkOk={linkOk}
        linkOnline={linkOnline}
        showFindButton={!!error && !stream.liveFeed?.connected}
        server={settings.server}
        discovering={discovery.discovering}
        onDiscover={runner}
        cinematicMode={settings.cinematicMode}
        isCinemaPaused={telemetry.isCinemaPaused}
        onToggleCinema={toggleCinema}
        showStations={settings.showStations}
        onToggleStations={() => toggleLayer("showStations")}
        isDrill={live.isDrill}
        onToggleDrill={toggleHomeQuake}
        sound={settings.sound}
        onToggleSound={() => setSettings((prev) => ({ ...prev, sound: !prev.sound }))}
        onOpenSettings={form.openSettings}
        onOpenCommand={() => setCommandOpen(true)}
        onOpenHelp={openHelp}
        panelOpen={panelOpen}
        onTogglePanel={togglePanel}
        inspectorOpen={inspectorOpen}
        onToggleInspector={toggleInspector}
      />

      <main
        className={`content workbench${panelOpen ? "" : " is-panel-closed"}${inspectorOpen ? "" : " is-inspector-closed"}`}
      >
        {panelOpen && (
          <OpsPanel
            activeTab={panelTab}
            onTabChange={setPanelTab}
            onCollapse={() => setPanelOpen(false)}
            scope={quakeScope}
            onScopeChange={setQuakeScope}
            allCount={archive.archivedFiltered.length + liveFilter.allCount}
            localCount={archive.archivedLocalTotal + liveFilter.localCount}
            minMagFilter={minMagFilter}
            onMinMagChange={setMinMagFilter}
            search={searchQuery}
            onSearchChange={setSearchQuery}
            sort={sortBy}
            onSortChange={setSortBy}
            rows={archiveRows}
            liveRows={liveFilter.rows}
            visibleCount={archive.archived.length + liveFilter.rows.length}
            validCount={archive.archivedValid.length + live.liveQuakes.length}
            swarmCount={archive.swarms.length}
            swarmOnly={swarmOnly}
            onToggleSwarmOnly={() => setSwarmOnly((v) => !v)}
            selectedQuakeId={selectedQuakeId}
            onSelectQuake={(q, id) => selectQuake(q, id)}
            onResetFilters={() => {
              setQuakeScope("all");
              setMinMagFilter(0);
              setSearchQuery("");
              setSortBy("time");
              setSwarmOnly(false);
            }}
            stationTuples={stationTuples}
            liveConnected={liveConnected}
            selectedStationCode={selectedStationCode}
            onSelectStation={selectStationFromPanel}
            isConnected={linkOnline}
            error={error}
            discoveryNote={discovery.discoveryNote}
            discovering={discovery.discovering}
            server={settings.server}
            maxKm={settings.maxKm}
            homeLat={settings.homeLat}
            homeLon={settings.homeLon}
            lastStatusAt={polling.lastStatusAt}
            onDiscover={runner}
            onOpenSettings={form.openSettings}
            onStartDrill={drillDemo.startDrill}
            nowMs={nowMs}
            httpAgeSec={telemetry.httpAgeSec}
            isStale={telemetry.isStale}
            freshnessSec={telemetry.freshnessSec}
            cinematicMode={settings.cinematicMode}
            cinemaTargetLabel={cinema.cinemaTargetLabel}
            onOpenHelp={openHelp}
          />
        )}

        <section className="stage">
          <div className="map-wrap">
            <div ref={mapEl} className="map-canvas" />

            <DrillBand isDrill={live.isDrill} />
            <DegradedBanner
              isDrill={live.isDrill}
              isDegraded={telemetry.isDegraded}
              isOffline={telemetry.isOffline}
              freshnessSec={telemetry.freshnessSec}
              discovering={discovery.discovering}
              onRetry={runner}
            />
            <MapTools
              mapReady={mapEngine.mapReady}
              showStations={settings.showStations}
              showWaves={settings.showWaves}
              showIntensity={settings.showIntensity}
              showArchive={settings.showArchive}
              mapTheme={settings.mapTheme}
              onWorld={() => {
                setCinemaPausedUntil(Date.now() + 25_000);
                mapRef.current?.setViewWorld();
              }}
              onHome={() => {
                setCinemaPausedUntil(Date.now() + 25_000);
                mapRef.current?.recenterHome(settings.homeLat, settings.homeLon);
              }}
              onFitEvents={fitVisibleEvents}
              onToggleStations={() => toggleLayer("showStations")}
              onToggleWaves={() => toggleLayer("showWaves")}
              onToggleIntensity={() => toggleLayer("showIntensity")}
              onToggleArchive={() => toggleLayer("showArchive")}
              onThemeChange={(theme) => setSettings((prev) => ({ ...prev, mapTheme: theme }))}
            />
            <PickBanner pickingHome={pickingHome} onCancel={() => setPickingHome(false)} />

            {card.cardTier && !pickingHome && (
              <AlertCard
                cardTier={card.cardTier}
                cardStateLabel={card.cardStateLabel}
                cardQuake={card.cardQuake}
                cardCountdown={card.cardCountdown}
                cardMmi={card.cardMmi}
                cardMmiStyle={card.cardMmiStyle}
                topCluster={card.topCluster}
                hasTopStrip={telemetry.hasTopStrip}
                homeEewGate={threat.homeEewGate}
                isDrill={live.isDrill}
                liveQuakeCount={significantLiveQuakes.length}
                liveCardIdx={liveCardIdx}
                etaRecalculating={etaRecalcUntil > nowMs}
                nowMs={nowMs}
                spokenText={spokenText}
                spokenGloss={spokenGloss}
                sound={settings.sound}
                onNextCard={() => setLiveCardIdx((n) => (n + 1) % Math.max(1, significantLiveQuakes.length))}
                onToggleSound={() => setSettings((prev) => ({ ...prev, sound: !prev.sound }))}
                onStopDrill={drillDemo.stopDrill}
                onFocusCard={() => {
                  setCinemaPausedUntil(0);
                  if (!card.cardQuake) return;
                  if (threat.homeEewGate) {
                    mapRef.current?.focus(card.cardQuake.lat, card.cardQuake.lon, settings.homeLat, settings.homeLon);
                  } else {
                    mapRef.current?.focusAction(card.cardQuake.lat, card.cardQuake.lon, 280);
                  }
                }}
                onFocusCluster={() => {
                  setCinemaPausedUntil(0);
                  if (!card.topCluster) return;
                  mapRef.current?.focusAction(card.topCluster.lat, card.topCluster.lon, 90);
                }}
                onInspectCard={() => {
                  if (!card.cardQuake) return;
                  const index = live.liveQuakes.indexOf(card.cardQuake);
                  selectQuake(card.cardQuake, quakeId(card.cardQuake, index >= 0 ? index : 0));
                }}
              />
            )}
            <MapNotes mapReady={mapEngine.mapReady} mapError={mapEngine.mapError} />
            <HoverCard
              hover={mapEngine.hover}
              stationHover={mapEngine.stationHover}
              belowStrip={telemetry.hasTopStrip}
              homeLat={settings.homeLat}
              homeLon={settings.homeLon}
            />
            <LegendDock open={showLegend} onToggle={() => setShowLegend((v) => !v)} />
            <TimelineDock
              events={timelineEvents}
              nowMs={nowMs}
              homeLat={settings.homeLat}
              homeLon={settings.homeLon}
              selectedQuakeId={selectedQuakeId}
              selectedQuake={selectedQuake}
              replay={replay}
              tab={dockTab}
              onTabChange={setDockTab}
              onSelectEvent={(q, id) => selectQuake(q, id)}
            />
          </div>
        </section>

        {inspectorOpen && (
          <InspectorPanel
            selectedQuake={selectedQuake}
            selectedQuakeId={selectedQuakeId}
            selectedMetrics={selectedMetrics}
            selectedSwarm={selectedSwarm}
            selectedStation={selectedStation}
            homeLat={settings.homeLat}
            homeLon={settings.homeLon}
            nowMs={nowMs}
            replay={replay}
            liveQuakes={significantLiveQuakes}
            archiveAll={archive.archivedValid}
            swarms={archive.swarms}
            stationSummary={stationSummary}
            clusterCount={significantClusters.length}
            status={polling.status}
            isConnected={linkOnline}
            error={error}
            isDrill={live.isDrill}
            onClose={() => setInspectorOpen(false)}
            onClearSelection={() => {
              setSelectedQuakeId(null);
              setDockTab("timeline");
              syncEventHash(null);
            }}
            onClearStation={() => setSelectedStationCode(null)}
            onFocusQuake={() => {
              if (!selectedQuake) return;
              setCinemaPausedUntil(Date.now() + 25_000);
              mapRef.current?.focusPoint(selectedQuake.lat, selectedQuake.lon);
            }}
            onPlayReplay={handlePlayReplay}
            onRestartReplay={handleRestartReplay}
            onFocusStation={(station) => {
              setCinemaPausedUntil(Date.now() + 25_000);
              mapRef.current?.focusStation(station.lat, station.lon);
            }}
            onSelectEvent={(q, id) => selectQuake(q, id)}
            onOpenSettings={form.openSettings}
          />
        )}
      </main>

      {showSettings && (
        <SettingsModal
          settings={settings}
          drafts={drafts}
          error={error}
          httpAgeSec={telemetry.httpAgeSec}
          liveConnected={liveConnected}
          discoveryNote={discovery.discoveryNote}
          discovering={discovery.discovering}
          onDiscover={() => discovery.runDiscovery(true, true)}
          onClose={form.closeSettings}
          onPickHome={form.pickHomeOnMap}
          onStartDrill={() => {
            setShowSettings(false);
            drillDemo.startDrill();
          }}
          onSubmit={(e, uiSettings) => form.applyDraftSettings(e, uiSettings)}
        />
      )}

      {commandOpen && (
        <CommandPalette
          actions={commandActions}
          events={commandEvents}
          onClose={() => setCommandOpen(false)}
          onSelectEvent={(q, id) => selectQuake(q, id)}
        />
      )}

      <ShortcutsModal open={helpOpen} onClose={() => setHelpOpen(false)} />
    </div>
  );
}
