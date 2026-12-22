import { IconHelp } from "@/components/icons";
import { formatAgeEs, formatClock24 } from "@/lib/format";

interface Props {
  nowMs: number;
  httpAgeSec: number | null;
  error: string | null;
  isStale: boolean;
  lastStatusAt: number | null;
  freshnessSec: number | null;
  liveConnected: boolean;
  cinematicMode: boolean;
  cinemaTargetLabel: string | null;
  onOpenHelp: () => void;
}

/** Compact telemetry strip in the operations panel footer. */
export function StatusClockBar({
  nowMs,
  httpAgeSec,
  error,
  isStale,
  lastStatusAt,
  freshnessSec,
  liveConnected,
  cinematicMode,
  cinemaTargetLabel,
  onOpenHelp,
}: Props) {
  const stateClass = error ? "is-off" : liveConnected || (lastStatusAt && !isStale) ? "is-on" : "is-idle";
  return (
    <div className="status-clock-bar is-panel" title="Hora local y estado de telemetría">
      <span className="clock-24h">{formatClock24(nowMs)}</span>
      <span className={`status-state ${stateClass}`}>
        <span className="status-pulse" aria-hidden="true" />
        {error ? "Reconectando" : liveConnected ? "En vivo" : lastStatusAt && !isStale ? "En línea" : "Conectando"}
      </span>
      <span className="status-sep" />
      <span
        className="status-light-wrap"
        title={
          httpAgeSec === null
            ? "HTTP sin respuesta aún"
            : error
              ? `HTTP sin conexión (${error})`
              : `HTTP en vivo · ${formatAgeEs(httpAgeSec)}${freshnessSec !== null ? ` · dato ${formatAgeEs(freshnessSec)}` : ""}`
        }
      >
        <span
          className={`status-light ${error ? "is-down" : isStale ? "is-stale" : lastStatusAt ? "is-live" : "is-idle"}`}
        />
        <span>HTTP</span>
      </span>
      <span
        className="status-light-wrap"
        title={liveConnected ? "GlobalQuake stream v15 en vivo (:38000)" : "Stream GlobalQuake desconectado"}
      >
        <span className={`status-light ${liveConnected ? "is-live" : "is-down"}`} />
        <span>GQ</span>
      </span>
      {cinematicMode && cinemaTargetLabel && (
        <span className="cinema-hud-tag panel-cinema-tag" title={`Cinemático: ${cinemaTargetLabel}`}>
          {cinemaTargetLabel}
        </span>
      )}
      <button
        type="button"
        className="panel-help-btn"
        onClick={onOpenHelp}
        title="Atajos de teclado y ayuda (?)"
        aria-label="Atajos de teclado y ayuda"
      >
        <IconHelp />
      </button>
    </div>
  );
}
