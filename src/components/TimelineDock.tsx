import { useMemo, useState, type CSSProperties } from "react";

import {
  IconActivity,
  IconChevronDown,
  IconChevronRight,
  IconClock,
  IconMapPin,
  IconPause,
  IconPlay,
  IconRestart,
  IconWave,
} from "@/components/icons";
import { buildTimeline, type SwarmMember } from "@/domain/eventAnalysis";
import type { EventReplay } from "@/hooks/useEventReplay";
import { formatQuakeTime, sourceMetaEs } from "@/lib/format";
import { gcdKm, magColor } from "@/lib/geo";
import type { Quake } from "@/lib/status";

export type DockTab = "timeline" | "replay";
type TimelineRange = 24 | 168 | null;

interface Props {
  events: SwarmMember[];
  nowMs: number;
  homeLat: number;
  homeLon: number;
  selectedQuakeId: string | null;
  selectedQuake: Quake | null;
  replay: EventReplay;
  tab: DockTab;
  onTabChange: (tab: DockTab) => void;
  onSelectEvent: (quake: Quake, id: string) => void;
}

function formatReplayClock(sec: number): string {
  const safe = Math.max(0, sec);
  const mins = Math.floor(safe / 60);
  const rest = safe - mins * 60;
  if (mins > 0) return `${mins}:${rest.toFixed(0).padStart(2, "0")}`;
  return `${rest.toFixed(1)} s`;
}

function formatAxisTime(ms: number, range: TimelineRange): string {
  const d = new Date(ms);
  if (range === 24) {
    return d.toLocaleTimeString("es-VE", { hour: "2-digit", minute: "2-digit", hour12: false });
  }
  return d.toLocaleDateString("es-VE", { day: "2-digit", month: "short" });
}

function quakeLabel(q: Quake): string {
  return q.region || sourceMetaEs(q.source).tag || "Sismo";
}

/** Bottom dock: seismicity timeline and selected-event propagation replay. */
export function TimelineDock({
  events,
  nowMs,
  homeLat,
  homeLon,
  selectedQuakeId,
  selectedQuake,
  replay,
  tab,
  onTabChange,
  onSelectEvent,
}: Props) {
  const [range, setRange] = useState<TimelineRange>(24);
  const [expanded, setExpanded] = useState(true);
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  const data = useMemo(() => buildTimeline(events, nowMs, range, 28), [events, nowMs, range]);
  const span = Math.max(1, data.endMs - data.startMs);
  const activeHover = hoveredId ? (data.events.find((e) => e.id === hoveredId) ?? null) : null;
  const highlighted =
    activeHover ?? (selectedQuakeId ? (data.events.find((e) => e.id === selectedQuakeId) ?? null) : null);

  // A 24 h public catalogue can hold hundreds of events; keep the histogram
  // faithful to every event while plotting the strongest dots (plus the
  // selected one) so the strip stays readable and cheap to render.
  const plottedEvents = useMemo(() => {
    if (data.events.length <= 72) return data.events;
    const top = [...data.events]
      .sort((a, b) => b.quake.magnitude - a.quake.magnitude || b.quake.origin - a.quake.origin)
      .slice(0, 72);
    const keep = new Set(top.map((event) => event.id));
    if (selectedQuakeId) {
      const selected = data.events.find((event) => event.id === selectedQuakeId);
      if (selected) keep.add(selected.id);
    }
    return data.events.filter((event) => keep.has(event.id));
  }, [data.events, selectedQuakeId]);

  const metrics = replay.metrics;
  const pPct = metrics ? Math.min(100, Math.max(0, (metrics.pTravelSec / replay.durationSec) * 100)) : 0;
  const sPct = metrics ? Math.min(100, Math.max(0, (metrics.sTravelSec / replay.durationSec) * 100)) : 0;

  const axisTicks = useMemo(
    () => Array.from({ length: 5 }, (_, i) => data.startMs + (span * i) / 4),
    [data.startMs, span],
  );

  return (
    <section
      className={`timeline-dock${expanded ? "" : " is-collapsed"}${selectedQuake ? " has-selection" : ""}`}
      aria-label="Cronología sísmica y reproducción"
    >
      <div className="dock-head">
        <div className="dock-tabs" role="tablist" aria-label="Vistas de la cronología">
          <button
            type="button"
            role="tab"
            aria-selected={tab === "timeline"}
            className={`dock-tab${tab === "timeline" ? " is-active" : ""}`}
            onClick={() => onTabChange("timeline")}
          >
            <IconActivity />
            <span>Cronología</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "replay"}
            className={`dock-tab${tab === "replay" ? " is-active" : ""}`}
            onClick={() => onTabChange("replay")}
          >
            <IconPlay />
            <span>Propagación</span>
            {selectedQuake && <span className="dock-tab-dot" aria-hidden="true" />}
          </button>
        </div>

        <div className="dock-head-right">
          {tab === "timeline" && (
            <>
              <span className="dock-summary">
                {data.events.length} {data.events.length === 1 ? "evento" : "eventos"}
                {data.events.length > 0 ? ` · M máx ${data.maxMag.toFixed(1)}` : ""}
              </span>
              <div className="dock-range" role="group" aria-label="Rango temporal">
                {(
                  [
                    [24, "24 h"],
                    [168, "7 días"],
                    [null, "Todo"],
                  ] as const
                ).map(([value, label]) => (
                  <button
                    key={label}
                    type="button"
                    className={range === value ? "is-active" : ""}
                    onClick={() => setRange(value)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </>
          )}
          {tab === "replay" && selectedQuake && (
            <span className="dock-selected-label">
              <b>M {selectedQuake.magnitude.toFixed(1)}</b> · {quakeLabel(selectedQuake)}
            </span>
          )}
          <button
            type="button"
            className="dock-collapse-btn"
            onClick={() => setExpanded((v) => !v)}
            title={expanded ? "Contraer panel inferior" : "Expandir panel inferior"}
            aria-label={expanded ? "Contraer cronología" : "Expandir cronología"}
            aria-expanded={expanded}
          >
            {expanded ? <IconChevronDown /> : <IconChevronRight />}
          </button>
        </div>
      </div>

      {expanded && tab === "timeline" && (
        <div className="dock-body timeline-body">
          <div className="timeline-readout">
            {highlighted ? (
              <>
                <span
                  className="timeline-readout-dot"
                  style={{ background: magColor(highlighted.quake.magnitude) }}
                  aria-hidden="true"
                />
                <span className="timeline-readout-title">
                  M {highlighted.quake.magnitude.toFixed(1)} · {quakeLabel(highlighted.quake)}
                </span>
                <span className="timeline-readout-meta">
                  {formatQuakeTime(highlighted.quake.origin)} ·{" "}
                  {Math.round(gcdKm(homeLat, homeLon, highlighted.quake.lat, highlighted.quake.lon))} km
                  {range !== 24 ? ` · ${formatAxisTime(highlighted.quake.origin, null)}` : ""}
                </span>
              </>
            ) : (
              <>
                <IconClock />
                <span className="timeline-readout-title">Línea de actividad sísmica</span>
                <span className="timeline-readout-meta">
                  Pasa el cursor o toca un punto para inspeccionar un evento
                </span>
              </>
            )}
          </div>

          <div className="timeline-chart-wrap">
            <div className="timeline-chart">
              <div className="timeline-bars" aria-hidden="true">
                {data.bins.map((bin, i) => {
                  const h = data.maxCount > 0 ? Math.max(4, (bin.count / data.maxCount) * 100) : 0;
                  return (
                    <span
                      key={i}
                      className={`timeline-bar${bin.count > 0 ? " has-events" : ""}`}
                      style={{ height: `${h}%` }}
                    />
                  );
                })}
              </div>
              <div className="timeline-baseline" aria-hidden="true" />
              {plottedEvents.map((entry) => {
                const q = entry.quake;
                const left = Math.min(99, Math.max(1, ((q.origin - data.startMs) / span) * 100));
                const magNorm = Math.min(1, Math.max(0, (q.magnitude - 2) / 5.5));
                const bottom = 10 + magNorm * 64;
                const size = 7 + magNorm * 5;
                const selected = entry.id === selectedQuakeId;
                const hovered = entry.id === hoveredId;
                const style = {
                  left: `${left}%`,
                  bottom: `${bottom}%`,
                  "--dot-color": magColor(q.magnitude),
                  "--dot-size": `${size}px`,
                } as CSSProperties;
                return (
                  <button
                    key={entry.id}
                    type="button"
                    className={`timeline-dot${selected ? " is-selected" : ""}${hovered ? " is-hovered" : ""}`}
                    style={style}
                    onMouseEnter={() => setHoveredId(entry.id)}
                    onMouseLeave={() => setHoveredId((curr) => (curr === entry.id ? null : curr))}
                    onFocus={() => setHoveredId(entry.id)}
                    onBlur={() => setHoveredId((curr) => (curr === entry.id ? null : curr))}
                    onClick={() => onSelectEvent(q, entry.id)}
                    aria-label={`M ${q.magnitude.toFixed(1)} en ${quakeLabel(q)}, ${formatQuakeTime(q.origin)}`}
                    title={`M ${q.magnitude.toFixed(1)} · ${quakeLabel(q)} · ${formatQuakeTime(q.origin)}`}
                  />
                );
              })}
              {data.events.length === 0 && (
                <div className="timeline-empty">Sin eventos en este rango{range === 24 ? " de 24 horas" : ""}.</div>
              )}
            </div>
            <div className="timeline-axis" aria-hidden="true">
              {axisTicks.map((tick, i) => (
                <span key={i}>{formatAxisTime(tick, range)}</span>
              ))}
            </div>
          </div>
        </div>
      )}

      {expanded && tab === "replay" && (
        <div className="dock-body replay-body">
          {!selectedQuake || !metrics ? (
            <div className="replay-empty">
              <span className="replay-empty-icon">
                <IconWave />
              </span>
              <div>
                <b>Reproduce la propagación de un sismo</b>
                <span>
                  Selecciona un evento en la lista o en la cronología para ver ondas P/S, llegada estimada a casa y
                  frentes en el mapa.
                </span>
              </div>
            </div>
          ) : (
            <div className="replay-controls">
              <div className="replay-transport">
                <button
                  type="button"
                  className="replay-icon-btn"
                  onClick={replay.restart}
                  title="Reiniciar reproducción"
                  aria-label="Reiniciar reproducción"
                >
                  <IconRestart />
                </button>
                <button
                  type="button"
                  className="replay-play-btn"
                  onClick={replay.toggle}
                  title={replay.playing ? "Pausar (Espacio)" : "Reproducir (Espacio)"}
                  aria-label={replay.playing ? "Pausar reproducción" : "Reproducir propagación"}
                >
                  {replay.playing ? <IconPause /> : <IconPlay />}
                </button>
              </div>

              <div className="replay-track-wrap">
                <div className="replay-phase-row">
                  <span className={`replay-phase-chip is-${replay.phase?.key ?? "origin"}`}>
                    {replay.phase?.label ?? "Origen sísmico"}
                  </span>
                  <span className="replay-phase-detail">{replay.phase?.detail}</span>
                  <span className="replay-clock">
                    T+{formatReplayClock(replay.elapsedSec)} <em>/ {formatReplayClock(replay.durationSec)}</em>
                  </span>
                </div>
                <div className="replay-track">
                  <div className="replay-track-fill" style={{ width: `${replay.progress * 100}%` }} />
                  {metrics.pTravelSec <= replay.durationSec && (
                    <span
                      className="replay-marker is-p"
                      style={{ left: `${pPct}%` }}
                      title={`Onda P en casa · ${metrics.pTravelSec.toFixed(1)} s`}
                    >
                      P
                    </span>
                  )}
                  {metrics.sTravelSec <= replay.durationSec && (
                    <span
                      className="replay-marker is-s"
                      style={{ left: `${sPct}%` }}
                      title={`Onda S en casa · ${metrics.sTravelSec.toFixed(1)} s`}
                    >
                      S
                    </span>
                  )}
                  <span className="replay-thumb" style={{ left: `${replay.progress * 100}%` }} aria-hidden="true" />
                  <input
                    type="range"
                    min={0}
                    max={replay.durationSec}
                    step={0.05}
                    value={replay.elapsedSec}
                    onChange={(e) => replay.seek(Number(e.target.value))}
                    aria-label="Posición de la reproducción"
                  />
                </div>
                <div className="replay-track-legend">
                  <span>
                    <i className="legend-p" /> P en casa{" "}
                    {metrics.pTravelSec <= replay.durationSec
                      ? `${metrics.pTravelSec.toFixed(1)} s`
                      : "fuera de ventana"}
                  </span>
                  <span>
                    <i className="legend-s" /> S en casa{" "}
                    {metrics.sTravelSec <= replay.durationSec
                      ? `${metrics.sTravelSec.toFixed(1)} s`
                      : "fuera de ventana"}
                  </span>
                  <span>
                    <IconMapPin /> {Math.round(metrics.distanceKm)} km · MMI casa{" "}
                    {metrics.homeMmi > 0 ? metrics.homeMmi : "—"}
                  </span>
                </div>
              </div>

              <div className="replay-speed" role="group" aria-label="Velocidad de reproducción">
                {[1, 2, 5, 10, 20].map((speed) => (
                  <button
                    key={speed}
                    type="button"
                    className={Math.abs(replay.speed - speed) < 0.01 ? "is-active" : ""}
                    onClick={() => replay.setSpeed(speed)}
                    title={`Velocidad ${speed}×`}
                  >
                    {speed}×
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
