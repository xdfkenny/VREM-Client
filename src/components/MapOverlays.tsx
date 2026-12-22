import { useEffect, useState } from "react";

import {
  IconActivity,
  IconAlert,
  IconClose,
  IconCollapse,
  IconCrosshair,
  IconExpand,
  IconFlask,
  IconGlobe,
  IconLayers,
} from "@/components/icons";
import { formatAgeEs } from "@/lib/format";
import { MAP_THEMES, type MapTheme } from "@/lib/mapThemes";

interface DrillBandProps {
  isDrill: boolean;
}

/** Top band that marks the whole UI as a simulation. */
export function DrillBand({ isDrill }: DrillBandProps) {
  if (!isDrill) return null;
  return (
    <div className="drill-top-band" role="status">
      <IconFlask />
      <span>SIMULACRO — no es un sismo real · Esc para finalizar</span>
    </div>
  );
}

interface DegradedBannerProps {
  isDrill: boolean;
  isDegraded: boolean;
  isOffline: boolean;
  freshnessSec: number | null;
  discovering: boolean;
  onRetry: () => void;
}

/** Offline / stale-data banner with a LAN retry action. */
export function DegradedBanner({
  isDrill,
  isDegraded,
  isOffline,
  freshnessSec,
  discovering,
  onRetry,
}: DegradedBannerProps) {
  if (isDrill || !isDegraded) return null;
  return (
    <div className="degraded-banner" role="status">
      <IconAlert />
      <span>
        {isOffline
          ? `Sin conexión con el proxy${freshnessSec !== null ? ` — último dato ${formatAgeEs(freshnessSec)}` : ""}`
          : `Datos desactualizados — ${formatAgeEs(freshnessSec ?? 0)}`}
      </span>
      <button type="button" className="degraded-action" onClick={onRetry} disabled={discovering}>
        {discovering ? "Buscando…" : "Reintentar"}
      </button>
    </div>
  );
}

interface MapToolsProps {
  mapReady: boolean;
  showStations: boolean;
  showWaves: boolean;
  showIntensity: boolean;
  showArchive: boolean;
  mapTheme: MapTheme;
  onWorld: () => void;
  onHome: () => void;
  onFitEvents: () => void;
  onToggleStations: () => void;
  onToggleWaves: () => void;
  onToggleIntensity: () => void;
  onToggleArchive: () => void;
  onThemeChange: (theme: MapTheme) => void;
}

function LayerToggle({
  label,
  hint,
  checked,
  onChange,
  tone,
}: {
  label: string;
  hint: string;
  checked: boolean;
  onChange: () => void;
  tone: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      className={`layer-toggle${checked ? " is-on" : ""}`}
      onClick={onChange}
    >
      <span className="layer-tone" style={{ background: tone }} aria-hidden="true" />
      <span className="layer-toggle-text">
        <b>{label}</b>
        <small>{hint}</small>
      </span>
      <span className="layer-switch" aria-hidden="true">
        <span />
      </span>
    </button>
  );
}

/** Top-right map tool rail with camera actions, layer switches and theme picker. */
export function MapTools({
  mapReady,
  showStations,
  showWaves,
  showIntensity,
  showArchive,
  mapTheme,
  onWorld,
  onHome,
  onFitEvents,
  onToggleStations,
  onToggleWaves,
  onToggleIntensity,
  onToggleArchive,
  onThemeChange,
}: MapToolsProps) {
  const [layersOpen, setLayersOpen] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);

  useEffect(() => {
    const update = () => setFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", update);
    return () => document.removeEventListener("fullscreenchange", update);
  }, []);

  const toggleFullscreen = () => {
    if (document.fullscreenElement) {
      void document.exitFullscreen?.().catch(() => undefined);
    } else {
      void document.documentElement.requestFullscreen?.().catch(() => undefined);
    }
  };

  if (!mapReady) return null;

  return (
    <div className="map-tools">
      <div className="map-tool-rail" role="toolbar" aria-label="Herramientas del mapa">
        <button
          type="button"
          className="map-tool-btn"
          onClick={onWorld}
          title="Vista regional del mapa (W)"
          aria-label="Vista regional"
        >
          <IconGlobe />
        </button>
        <button
          type="button"
          className="map-tool-btn"
          onClick={onHome}
          title="Centrar en casa (H)"
          aria-label="Centrar en casa"
        >
          <IconCrosshair />
        </button>
        <button
          type="button"
          className="map-tool-btn"
          onClick={onFitEvents}
          title="Encajar los eventos visibles en el mapa"
          aria-label="Encajar eventos visibles"
        >
          <IconActivity />
        </button>
        <span className="map-tool-sep" aria-hidden="true" />
        <button
          type="button"
          className={`map-tool-btn${layersOpen ? " is-active" : ""}`}
          onClick={() => setLayersOpen((v) => !v)}
          title="Capas y estilo del mapa"
          aria-label="Capas y estilo del mapa"
          aria-expanded={layersOpen}
        >
          <IconLayers />
        </button>
        <button
          type="button"
          className="map-tool-btn"
          onClick={toggleFullscreen}
          title={fullscreen ? "Salir de pantalla completa" : "Pantalla completa"}
          aria-label={fullscreen ? "Salir de pantalla completa" : "Pantalla completa"}
        >
          {fullscreen ? <IconCollapse /> : <IconExpand />}
        </button>
      </div>

      {layersOpen && (
        <div className="layers-panel" role="dialog" aria-label="Capas y estilo del mapa">
          <div className="layers-head">
            <span>
              <IconLayers /> Capas del mapa
            </span>
            <button type="button" onClick={() => setLayersOpen(false)} aria-label="Cerrar capas">
              <IconClose />
            </button>
          </div>
          <div className="layers-list">
            <LayerToggle
              label="Estaciones"
              hint="Red GlobalQuake en vivo"
              checked={showStations}
              onChange={onToggleStations}
              tone="#22c55e"
            />
            <LayerToggle
              label="Frentes P/S"
              hint="Ondas y frente de sacudida"
              checked={showWaves}
              onChange={onToggleWaves}
              tone="#38bdf8"
            />
            <LayerToggle
              label="Intensidad"
              hint="Bandas MMI y coropleta"
              checked={showIntensity}
              onChange={onToggleIntensity}
              tone="#f97316"
            />
            <LayerToggle
              label="Históricos"
              hint="Marcadores del archivo"
              checked={showArchive}
              onChange={onToggleArchive}
              tone="#a78bfa"
            />
          </div>
          <div className="layers-theme">
            <span className="layers-subtitle">Mapa base</span>
            <div className="layers-theme-row" role="radiogroup" aria-label="Mapa base">
              {(Object.keys(MAP_THEMES) as MapTheme[]).map((key) => {
                const theme = MAP_THEMES[key];
                const active = mapTheme === key;
                return (
                  <button
                    key={key}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    className={`layers-theme-btn${active ? " is-active" : ""}`}
                    onClick={() => onThemeChange(key)}
                  >
                    <span className="layers-theme-swatch" style={{ background: theme.sea }}>
                      <i style={{ background: theme.land }} />
                    </span>
                    {theme.label}
                  </button>
                );
              })}
            </div>
          </div>
          <p className="layers-hint">Los cambios se guardan en tus ajustes.</p>
        </div>
      )}
    </div>
  );
}

interface PickBannerProps {
  pickingHome: boolean;
  onCancel: () => void;
}

/** "Click on the map to place your home" hint. */
export function PickBanner({ pickingHome, onCancel }: PickBannerProps) {
  if (!pickingHome) return null;
  return (
    <div className="pick-banner">
      <span>Haz clic en el mapa para fijar tu ubicación · Esc cancelar</span>
      <button type="button" className="pick-cancel-btn" onClick={onCancel}>
        Cancelar
      </button>
    </div>
  );
}

interface MapNotesProps {
  mapReady: boolean;
  mapError: string | null;
}

/** Loading / failure note for the map itself. */
export function MapNotes({ mapReady, mapError }: MapNotesProps) {
  if (!mapReady && !mapError) return <div className="map-note">Cargando el mapa…</div>;
  if (mapError) {
    return (
      <div className="map-note map-note-error">
        No se pudo iniciar el mapa.
        <br />
        <small>{mapError}</small>
      </div>
    );
  }
  return null;
}
