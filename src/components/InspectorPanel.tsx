import { useMemo, useRef, useState } from "react";

import {
  IconActivity,
  IconCheck,
  IconClose,
  IconCopy,
  IconCrosshair,
  IconMapPin,
  IconPause,
  IconPlay,
  IconRadio,
  IconRestart,
  IconWave,
} from "@/components/icons";
import type { EventMetrics, SwarmCluster } from "@/domain/eventAnalysis";
import { mmiDescription, mmiRoman, mmiStyle } from "@/domain/mmi";
import type { StationInfo, StationSummary } from "@/domain/stations";
import type { EventReplay } from "@/hooks/useEventReplay";
import { formatAgeEs, formatClock24, sourceMetaEs } from "@/lib/format";
import { gcdKm } from "@/lib/geo";
import { quakeId } from "@/lib/quakeStore";
import type { Quake, Status } from "@/lib/status";

interface Props {
  selectedQuake: Quake | null;
  selectedQuakeId: string | null;
  selectedMetrics: EventMetrics | null;
  selectedSwarm: SwarmCluster | null;
  selectedStation: StationInfo | null;
  homeLat: number;
  homeLon: number;
  nowMs: number;
  replay: EventReplay;
  liveQuakes: Quake[];
  archiveAll: Quake[];
  swarms: SwarmCluster[];
  stationSummary: StationSummary;
  clusterCount: number;
  status: Status | null;
  isConnected: boolean;
  error: string | null;
  isDrill: boolean;
  onClose: () => void;
  onClearSelection: () => void;
  onClearStation: () => void;
  onFocusQuake: () => void;
  onPlayReplay: () => void;
  onRestartReplay: () => void;
  onFocusStation: (station: StationInfo) => void;
  onSelectEvent: (quake: Quake, id: string) => void;
  onOpenSettings: () => void;
}

async function copyToClipboard(text: string): Promise<void> {
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return;
    } catch {
      // fall through to the legacy path (non-secure LAN origins)
    }
  }
  const area = document.createElement("textarea");
  area.value = text;
  area.setAttribute("readonly", "");
  area.style.position = "fixed";
  area.style.opacity = "0";
  document.body.appendChild(area);
  area.select();
  const ok = document.execCommand("copy");
  area.remove();
  if (!ok) throw new Error("clipboard unavailable");
}

function formatCoord(value: number, positive: string, negative: string): string {
  return `${Math.abs(value).toFixed(3)}° ${value >= 0 ? positive : negative}`;
}

const MONTHS_ES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

function eventDateTime(origin: number): string {
  const d = new Date(origin);
  return `${String(d.getDate()).padStart(2, "0")} ${MONTHS_ES[d.getMonth()]} · ${formatClock24(origin)}`;
}

export function InspectorPanel({
  selectedQuake,
  selectedQuakeId,
  selectedMetrics,
  selectedSwarm,
  selectedStation,
  homeLat,
  homeLon,
  nowMs,
  replay,
  liveQuakes,
  archiveAll,
  swarms,
  stationSummary,
  clusterCount,
  status,
  isConnected,
  error,
  isDrill,
  onClose,
  onClearSelection,
  onClearStation,
  onFocusQuake,
  onPlayReplay,
  onRestartReplay,
  onFocusStation,
  onSelectEvent,
  onOpenSettings,
}: Props) {
  const [copied, setCopied] = useState<"event" | "station" | "link" | null>(null);
  const copyTimer = useRef<number | undefined>(undefined);

  const recentStats = useMemo(() => {
    const dayMs = 24 * 3_600_000;
    let count = 0;
    let maxMag = 0;
    let closest: { quake: Quake; km: number } | null = null;
    let latest: { quake: Quake; id: string } | null = null;
    let latestOrigin = -Infinity;
    for (let i = 0; i < archiveAll.length; i++) {
      const q = archiveAll[i];
      const age = nowMs - q.origin;
      if (age >= 0 && age <= dayMs) {
        count += 1;
        if (q.magnitude > maxMag) maxMag = q.magnitude;
      }
      const km = gcdKm(homeLat, homeLon, q.lat, q.lon);
      if (!closest || km < closest.km) closest = { quake: q, km };
      if (q.origin > latestOrigin) {
        latestOrigin = q.origin;
        latest = { quake: q, id: quakeId(q, i) };
      }
    }
    return { count, maxMag, closest, latest };
  }, [archiveAll, homeLat, homeLon, nowMs]);

  const strongestLive = useMemo(
    () => [...liveQuakes].sort((a, b) => b.magnitude - a.magnitude)[0] ?? null,
    [liveQuakes],
  );
  const topSwarm = swarms[0] ?? null;
  const coveragePct = stationSummary.total > 0 ? Math.round((stationSummary.withData / stationSummary.total) * 100) : 0;

  const flashCopied = (kind: "event" | "station" | "link") => {
    setCopied(kind);
    if (copyTimer.current !== undefined) window.clearTimeout(copyTimer.current);
    copyTimer.current = window.setTimeout(() => setCopied(null), 1800);
  };

  const handleCopyEvent = () => {
    if (!selectedQuake || !selectedMetrics) return;
    const text = [
      `VREM EEW — M${selectedQuake.magnitude.toFixed(1)} ${selectedQuake.region ?? "Sismo"}`,
      `Hora: ${eventDateTime(selectedQuake.origin)}`,
      `Epicentro: ${selectedQuake.lat.toFixed(4)}, ${selectedQuake.lon.toFixed(4)} · Prof. ${selectedMetrics.depthKm.toFixed(0)} km`,
      `Distancia a casa: ${selectedMetrics.distanceKm.toFixed(1)} km`,
      `MMI casa: ${mmiRoman(selectedMetrics.homeMmi)} · MMI epicentro: ${mmiRoman(selectedMetrics.epicentralMmi)}`,
      `Onda P: ${selectedMetrics.pTravelSec.toFixed(1)} s · Onda S: ${selectedMetrics.sTravelSec.toFixed(1)} s`,
      `Fuente: ${sourceMetaEs(selectedQuake.source).full}`,
    ].join("\n");
    copyToClipboard(text)
      .then(() => flashCopied("event"))
      .catch(() => undefined);
  };

  const handleCopyStation = () => {
    if (!selectedStation) return;
    const text = `Estación ${selectedStation.code} · ${selectedStation.lat.toFixed(4)}, ${selectedStation.lon.toFixed(4)} · ${selectedStation.meta.label} · ratio ${selectedStation.ratio.toFixed(1)}`;
    copyToClipboard(text)
      .then(() => flashCopied("station"))
      .catch(() => undefined);
  };

  const handleCopyLink = () => {
    if (!selectedQuake) return;
    copyToClipboard(window.location.href)
      .then(() => flashCopied("link"))
      .catch(() => undefined);
  };

  const title = selectedStation ? "Estación" : selectedQuake ? "Evento sísmico" : "Resumen operativo";

  return (
    <aside className="inspector-panel" aria-label="Inspector sísmico">
      <div className="inspector-head">
        <div className="sidebar-title">
          <span className="sidebar-eyebrow">Inspector</span>
          <h2>{title}</h2>
        </div>
        <button
          type="button"
          className="ghost icon-btn inspector-close"
          onClick={onClose}
          title="Cerrar inspector (I)"
          aria-label="Cerrar inspector"
        >
          <IconClose />
        </button>
      </div>

      <div className="inspector-scroll">
        {selectedStation ? (
          <div className="inspector-view">
            <button type="button" className="inspector-back" onClick={onClearStation}>
              ← Volver al resumen
            </button>

            <div className="station-hero">
              <span
                className="station-hero-dot"
                style={{
                  background: selectedStation.meta.color,
                  boxShadow: `0 0 0 6px color-mix(in srgb, ${selectedStation.meta.color} 18%, transparent)`,
                }}
              />
              <div>
                <span className="eyebrow">Estación GlobalQuake</span>
                <h3>{selectedStation.code || "Sin código"}</h3>
                <span className="station-hero-state" style={{ color: selectedStation.meta.color }}>
                  {selectedStation.meta.label}
                </span>
              </div>
            </div>

            <p className="inspector-lead">{selectedStation.meta.description}</p>

            <div className="inspector-facts">
              <div className="inspector-fact">
                <span>Ratio</span>
                <b>{selectedStation.ratio.toFixed(1)}</b>
              </div>
              <div className="inspector-fact">
                <span>Modo evento</span>
                <b>{selectedStation.eventMode ? "Sí" : "No"}</b>
              </div>
              <div className="inspector-fact">
                <span>Con datos</span>
                <b>{selectedStation.hasData ? "Sí" : "No"}</b>
              </div>
              <div className="inspector-fact">
                <span>Distancia a casa</span>
                <b>{Math.round(gcdKm(homeLat, homeLon, selectedStation.lat, selectedStation.lon))} km</b>
              </div>
            </div>

            <div className="inspector-card">
              <div className="card-title">
                <IconMapPin /> Coordenadas
              </div>
              <div className="coord-grid">
                <span>{formatCoord(selectedStation.lat, "N", "S")}</span>
                <span>{formatCoord(selectedStation.lon, "E", "O")}</span>
              </div>
              <p className="card-note">
                Los colores de estación siguen el nivel de activación reportado por el flujo GlobalQuake v15. El aro
                indica actividad sísmica en curso; el triángulo muestra su nivel.
              </p>
            </div>

            <div className="inspector-actions">
              <button
                type="button"
                className="btn-primary inspector-action-btn"
                onClick={() => onFocusStation(selectedStation)}
              >
                <IconCrosshair />
                <span>Centrar estación</span>
              </button>
              <button type="button" className="ghost inspector-action-btn" onClick={handleCopyStation}>
                {copied === "station" ? <IconCheck /> : <IconCopy />}
                <span>{copied === "station" ? "Copiado" : "Copiar datos"}</span>
              </button>
            </div>
          </div>
        ) : selectedQuake && selectedMetrics ? (
          <div className="inspector-view">
            <button type="button" className="inspector-back" onClick={onClearSelection}>
              ← Volver al resumen
            </button>

            <div className="event-hero">
              <div
                className="event-mag-block"
                style={{
                  backgroundColor: mmiStyle(selectedMetrics.epicentralMmi).bg,
                  color: mmiStyle(selectedMetrics.epicentralMmi).fg,
                }}
              >
                <span>Magnitud</span>
                <b>{selectedQuake.magnitude.toFixed(1)}</b>
              </div>
              <div className="event-hero-main">
                <div className="event-tags">
                  <span className={`quake-source ${sourceMetaEs(selectedQuake.source).official ? "is-official" : ""}`}>
                    {sourceMetaEs(selectedQuake.source).tag}
                  </span>
                  {selectedSwarm && <span className="swarm-tag">Enjambre ×{selectedSwarm.count}</span>}
                </div>
                <h3>{selectedQuake.region ?? "Epicentro detectado"}</h3>
                <span className="event-when">
                  {eventDateTime(selectedQuake.origin)} · {formatAgeEs(selectedMetrics.ageSec)}
                </span>
              </div>
            </div>

            <div className="inspector-facts">
              <div className="inspector-fact">
                <span>Distancia a casa</span>
                <b>{Math.round(selectedMetrics.distanceKm)} km</b>
              </div>
              <div className="inspector-fact">
                <span>Profundidad</span>
                <b>{Math.round(selectedMetrics.depthKm)} km</b>
              </div>
              <div className="inspector-fact">
                <span>MMI en casa</span>
                <b>{mmiRoman(selectedMetrics.homeMmi)}</b>
              </div>
              <div className="inspector-fact">
                <span>MMI epicentro</span>
                <b>{mmiRoman(selectedMetrics.epicentralMmi)}</b>
              </div>
            </div>

            <div className="inspector-card mmi-card">
              <div className="mmi-pair">
                <div
                  className="mmi-badge"
                  style={{
                    backgroundColor: mmiStyle(selectedMetrics.homeMmi).bg,
                    color: mmiStyle(selectedMetrics.homeMmi).fg,
                  }}
                >
                  <span>MMI casa</span>
                  <b>{mmiRoman(selectedMetrics.homeMmi)}</b>
                </div>
                <div className="mmi-pair-text">
                  <b>{mmiStyle(selectedMetrics.homeMmi).labelEs}</b>
                  <p>
                    {selectedMetrics.homeMmi > 0
                      ? mmiDescription(selectedMetrics.homeMmi)
                      : "Sin sacudida perceptible estimada en tu ubicación."}
                  </p>
                </div>
              </div>
              <div className="mmi-pair is-secondary">
                <div
                  className="mmi-badge is-small"
                  style={{
                    backgroundColor: mmiStyle(selectedMetrics.epicentralMmi).bg,
                    color: mmiStyle(selectedMetrics.epicentralMmi).fg,
                  }}
                >
                  <span>Epicentro</span>
                  <b>{mmiRoman(selectedMetrics.epicentralMmi)}</b>
                </div>
                <div className="mmi-pair-text">
                  <b>{mmiStyle(selectedMetrics.epicentralMmi).labelEs}</b>
                  <p>{mmiDescription(selectedMetrics.epicentralMmi)}</p>
                </div>
              </div>
            </div>

            <div className="inspector-card wave-card">
              <div className="card-title">
                <IconWave /> Llegada de ondas a casa
              </div>
              <div className="wave-timeline">
                <div className="wave-node">
                  <span className="wave-node-time">{formatClock24(selectedQuake.origin)}</span>
                  <i className="wave-node-dot is-origin" />
                  <span>Origen</span>
                </div>
                <div className="wave-node is-p">
                  <span className="wave-node-time">
                    {formatClock24(selectedQuake.origin + selectedMetrics.pTravelSec * 1000)}
                  </span>
                  <i className="wave-node-dot is-p" />
                  <span>Onda P · {selectedMetrics.pTravelSec.toFixed(1)} s</span>
                </div>
                <div className="wave-node is-s">
                  <span className="wave-node-time">
                    {formatClock24(selectedQuake.origin + selectedMetrics.sTravelSec * 1000)}
                  </span>
                  <i className="wave-node-dot is-s" />
                  <span>Onda S · {selectedMetrics.sTravelSec.toFixed(1)} s</span>
                </div>
              </div>
              <p className="card-note">
                Tiempos estimados desde el origen con el modelo de atenuación y la tabla de viaje locales. La zona ciega
                cerca del epicentro puede recibir la sacudida antes que la alerta.
              </p>
            </div>

            {selectedSwarm && (
              <div className="inspector-card swarm-detail-card">
                <div className="card-title">
                  <IconWave /> Actividad en enjambre
                </div>
                <p className="card-note">
                  {selectedSwarm.count} eventos dentro de ~{selectedSwarm.radiusKm} km en 24 h. Máximo M
                  {selectedSwarm.maxMag.toFixed(1)}. Es una agrupación observacional, no una clasificación oficial.
                </p>
              </div>
            )}

            <div className="inspector-card">
              <div className="card-title">
                <IconMapPin /> Coordenadas del epicentro
              </div>
              <div className="coord-grid">
                <span>{formatCoord(selectedQuake.lat, "N", "S")}</span>
                <span>{formatCoord(selectedQuake.lon, "E", "O")}</span>
              </div>
              {typeof selectedQuake.revision === "number" && selectedQuake.revision > 0 && (
                <span className="coord-revision">Informe #{selectedQuake.revision}</span>
              )}
            </div>

            <div className="inspector-actions">
              <button type="button" className="btn-primary inspector-action-btn" onClick={onPlayReplay}>
                {replay.playing && replay.activeEventId === selectedQuakeId ? <IconPause /> : <IconPlay />}
                <span>{replay.playing && replay.activeEventId === selectedQuakeId ? "Pausar" : "Reproducir"}</span>
              </button>
              <button type="button" className="ghost inspector-action-btn" onClick={onFocusQuake}>
                <IconCrosshair />
                <span>Centrar</span>
              </button>
              <button type="button" className="ghost inspector-action-btn" onClick={onRestartReplay}>
                <IconRestart />
                <span>Desde origen</span>
              </button>
              <button type="button" className="ghost inspector-action-btn" onClick={handleCopyEvent}>
                {copied === "event" ? <IconCheck /> : <IconCopy />}
                <span>{copied === "event" ? "Copiado" : "Copiar ficha"}</span>
              </button>
              <button type="button" className="ghost inspector-action-btn is-link" onClick={handleCopyLink}>
                {copied === "link" ? <IconCheck /> : <IconCopy />}
                <span>{copied === "link" ? "Enlace copiado" : "Copiar enlace del evento"}</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="inspector-view">
            <div
              className={`summary-status${
                isDrill ? " is-drill" : strongestLive ? " is-active" : clusterCount > 0 ? " is-cluster" : " is-calm"
              }`}
            >
              <span className="summary-status-dot" aria-hidden="true" />
              <div>
                <span className="eyebrow">Estado actual</span>
                <b>
                  {isDrill
                    ? "Simulacro en curso"
                    : strongestLive
                      ? `${liveQuakes.length} evento${liveQuakes.length === 1 ? "" : "s"} activo${liveQuakes.length === 1 ? "" : "s"}`
                      : clusterCount > 0
                        ? `${clusterCount} detección${clusterCount === 1 ? "" : "es"} preliminar${clusterCount === 1 ? "" : "es"}`
                        : "Sin amenaza activa"}
                </b>
                <p>
                  {isDrill
                    ? "Los datos mostrados son una simulación local; no corresponden a un sismo real."
                    : strongestLive
                      ? `Evento más fuerte: M${strongestLive.magnitude.toFixed(1)} · ${strongestLive.region ?? "epicentro activo"}.`
                      : clusterCount > 0
                        ? "El detector reporta actividad no confirmada. Observa el área verde en el mapa mientras se localiza el evento."
                        : error
                          ? `Sin conexión con el proxy: ${error}`
                          : "El detector no reporta sismos en curso. La red sigue monitoreando."}
                </p>
              </div>
            </div>

            <div className="summary-grid">
              <div className="summary-card">
                <span>Sismos 24 h</span>
                <b>{recentStats.count}</b>
                <small>{recentStats.maxMag > 0 ? `M máx ${recentStats.maxMag.toFixed(1)}` : "sin eventos"}</small>
              </div>
              <div className="summary-card">
                <span>Más cercano</span>
                <b>{recentStats.closest ? `${Math.round(recentStats.closest.km)} km` : "—"}</b>
                <small>
                  {recentStats.closest ? `M ${recentStats.closest.quake.magnitude.toFixed(1)}` : "sin archivo"}
                </small>
              </div>
              <div className="summary-card">
                <span>Estaciones</span>
                <b>
                  {stationSummary.withData}/{stationSummary.total || "—"}
                </b>
                <small>{stationSummary.eventMode} en evento</small>
              </div>
              <div className="summary-card">
                <span>Clusters</span>
                <b>{clusterCount}</b>
                <small>{clusterCount > 0 ? "detección preliminar" : "sin actividad"}</small>
              </div>
            </div>

            {topSwarm && (
              <div className="inspector-card swarm-detail-card">
                <div className="card-title">
                  <IconWave /> Actividad agrupada
                </div>
                <b>Posible enjambre · {topSwarm.count} eventos</b>
                <p className="card-note">
                  Máximo M{topSwarm.maxMag.toFixed(1)} en ~{topSwarm.radiusKm} km. Agrupación observacional por cercanía
                  (≤ 50 km) y tiempo (≤ 24 h).
                </p>
              </div>
            )}

            <div className="inspector-card network-card">
              <div className="card-title">
                <IconRadio /> Red y telemetría
              </div>
              <div className="coverage-row">
                <span>Cobertura con datos</span>
                <b>{coveragePct}%</b>
              </div>
              <div className="coverage-bar">
                <span style={{ width: `${coveragePct}%` }} />
              </div>
              <div className="diag-list">
                <div>
                  <span>Proxy HTTP</span>
                  <b className={error ? "is-bad" : isConnected ? "is-ok" : ""}>
                    {error ? "Sin conexión" : isConnected ? "Conectado" : "Conectando"}
                  </b>
                </div>
                <div>
                  <span>Motor</span>
                  <b>
                    {status?.detector
                      ? "Nativo activo"
                      : (status?.engine?.banks ?? 0) > 0 || (status?.engine?.records ?? 0) > 0
                        ? "Python activo"
                        : "Sin datos"}
                  </b>
                </div>
                <div>
                  <span>Registros</span>
                  <b>{status?.engine?.records?.toLocaleString("es-VE") ?? "—"}</b>
                </div>
                <div>
                  <span>Drenaje</span>
                  <b>
                    {typeof status?.engine?.drain_ms === "number" ? `${status.engine.drain_ms.toFixed(1)} ms` : "—"}
                  </b>
                </div>
              </div>
              {status?.sources && status.sources.length > 0 && (
                <div className="source-list">
                  {status.sources.slice(0, 4).map((source) => (
                    <span
                      key={source.name}
                      className={`source-pill${source.status === "ok" ? " is-ok" : ""}`}
                      title={`${source.name}: ${source.status} · ${source.records} registros`}
                    >
                      <i />
                      {source.name}
                    </span>
                  ))}
                </div>
              )}
              <button type="button" className="ghost card-action-btn" onClick={onOpenSettings}>
                Abrir ajustes de conexión
              </button>
            </div>

            {recentStats.latest && (
              <div className="inspector-card latest-card">
                <div className="card-title">
                  <IconActivity /> Último evento registrado
                </div>
                <button
                  type="button"
                  className="latest-event-btn"
                  onClick={() => onSelectEvent(recentStats.latest!.quake, recentStats.latest!.id)}
                >
                  <span className="latest-mag">M {recentStats.latest.quake.magnitude.toFixed(1)}</span>
                  <span className="latest-text">
                    <b>{recentStats.latest.quake.region ?? "Sismo"}</b>
                    <small>
                      {formatClock24(recentStats.latest.quake.origin)} ·{" "}
                      {Math.round(gcdKm(homeLat, homeLon, recentStats.latest.quake.lat, recentStats.latest.quake.lon))}{" "}
                      km
                    </small>
                  </span>
                  <span className="latest-arrow">→</span>
                </button>
              </div>
            )}

            <p className="inspector-disclaimer">
              Información referencial comunitaria. No sustituye a FUNVISIS ni a Protección Civil.
            </p>
          </div>
        )}
      </div>
    </aside>
  );
}
