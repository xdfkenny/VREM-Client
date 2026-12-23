import { useMemo, useState } from "react";

import {
  IconActivity,
  IconChevronRight,
  IconClose,
  IconFilter,
  IconPlay,
  IconRadio,
  IconSearch,
  IconSliders,
  IconWave,
} from "@/components/icons";
import { StatusClockBar } from "@/components/StatusClockBar";
import { estimateShaking } from "@/domain/shaking";
import type { StationInfo } from "@/domain/stations";
import {
  formatStationRatio,
  parseStationTuples,
  sortStations,
  summarizeStations,
  STATION_LEVELS,
} from "@/domain/stations";
import { mmiRoman, mmiStyle } from "@/domain/mmi";
import type { ArchiveQuakes, EventScope, EventSort } from "@/hooks/useArchiveQuakes";
import { formatClock24, formatQuakeTime, sourceMetaEs } from "@/lib/format";
import { gcdKm } from "@/lib/geo";
import { matchesSearch } from "@/lib/search";
import type { Quake, StationTuple } from "@/lib/status";

type PanelTab = "events" | "stations";

interface Props {
  activeTab: PanelTab;
  onTabChange: (tab: PanelTab) => void;
  onCollapse: () => void;

  // Events
  scope: EventScope;
  onScopeChange: (scope: EventScope) => void;
  allCount: number;
  localCount: number;
  minMagFilter: number;
  onMinMagChange: (value: number) => void;
  search: string;
  onSearchChange: (value: string) => void;
  sort: EventSort;
  onSortChange: (sort: EventSort) => void;
  rows: ArchiveQuakes["archivedRows"];
  liveRows: Array<{ id: string; quake: Quake }>;
  visibleCount: number;
  validCount: number;
  swarmCount: number;
  swarmOnly: boolean;
  onToggleSwarmOnly: () => void;
  selectedQuakeId: string | null;
  onSelectQuake: (quake: Quake, id: string) => void;
  onResetFilters: () => void;

  // Stations
  stationTuples: StationTuple[];
  liveConnected: boolean;
  selectedStationCode: string | null;
  onSelectStation: (code: string, lat: number, lon: number) => void;

  // Connection
  isConnected: boolean;
  error: string | null;
  discoveryNote: string | null;
  discovering: boolean;
  server: string;
  maxKm: number;
  homeLat: number;
  homeLon: number;
  lastStatusAt: number | null;
  onDiscover: () => void;
  onOpenSettings: () => void;
  onStartDrill: () => void;

  // Footer
  nowMs: number;
  httpAgeSec: number | null;
  isStale: boolean;
  freshnessSec: number | null;
  cinematicMode: boolean;
  cinemaTargetLabel: string | null;
  onOpenHelp: () => void;
}

function EventRow({
  quake: q,
  id,
  swarm,
  isSelected,
  isLive,
  homeLat,
  homeLon,
  onSelect,
}: {
  quake: Quake;
  id: string;
  swarm?: { id: string; count: number; maxMag: number };
  isSelected: boolean;
  isLive: boolean;
  homeLat: number;
  homeLon: number;
  onSelect: () => void;
}) {
  const depth = Number.isFinite(q.depth) ? Math.max(q.depth, 1) : 10;
  const shaking = estimateShaking({ lat: q.lat, lon: q.lon }, { lat: q.lat, lon: q.lon }, depth, q.magnitude);
  const chipStyle = mmiStyle(shaking.mmi);
  const src = sourceMetaEs(q.source);
  const isSim = q.source === "simulacion" || q.source === "drill";
  return (
    <button
      type="button"
      data-event-id={id}
      className={
        "quake-row" + (isSelected ? " is-selected" : "") + (isLive ? (isSim ? " is-live is-drill" : " is-live") : "")
      }
      onClick={onSelect}
      aria-current={isSelected ? "true" : undefined}
    >
      <span
        className="mmi-row-chip"
        style={{ backgroundColor: chipStyle.bg, color: chipStyle.fg }}
        title={`Intensidad máxima estimada: ${mmiRoman(shaking.mmi)} (${chipStyle.labelEs})`}
      >
        {mmiRoman(shaking.mmi)}
      </span>
      <span className="quake-text">
        <span className="quake-top">
          <span className="quake-region">{q.region ?? q.source ?? "—"}</span>
        </span>
        <span className="quake-meta">
          {isLive && <span className="live-inline">{isSim ? "SIMULACRO" : "EN CURSO"}</span>}
          <span>{formatQuakeTime(q.origin)}</span>
          <span>· {Math.round(gcdKm(homeLat, homeLon, q.lat, q.lon))} km</span>
          <span>· {Number.isFinite(q.depth) ? `${Math.round(q.depth)} km` : "—"}</span>
        </span>
        {swarm && (
          <span className="swarm-chip">
            <IconWave /> Enjambre ×{swarm.count}
          </span>
        )}
      </span>
      <span className="quake-right">
        <span className="quake-mag-val">
          M <b>{q.magnitude.toFixed(1)}</b>
        </span>
        <span className={`quake-source ${src.official ? "is-official" : ""}`}>{src.tag}</span>
      </span>
    </button>
  );
}

function StationRow({
  station,
  selected,
  onSelect,
}: {
  station: StationInfo;
  selected: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      className={`station-row${selected ? " is-selected" : ""}`}
      onClick={onSelect}
      title={`${station.meta.description} · ratio ${Math.round(station.ratio)}`}
    >
      <span className="station-level-dot" style={{ background: station.meta.color }} aria-hidden="true" />
      <span className="station-main">
        <span className="station-code">{station.code || "SIN CÓDIGO"}</span>
        <span className="station-sub">
          {station.meta.label} · ratio {formatStationRatio(station.ratio)}
        </span>
      </span>
      <span className="station-flags">
        {station.eventMode && <span className="station-flag is-event">EVENTO</span>}
        {!station.hasData && <span className="station-flag is-offline">SIN DATOS</span>}
      </span>
      <IconChevronRight />
    </button>
  );
}

/** Left operations panel: events explorer, station monitor and telemetry footer. */
export function OpsPanel({
  activeTab,
  onTabChange,
  onCollapse,
  scope,
  onScopeChange,
  allCount,
  localCount,
  minMagFilter,
  onMinMagChange,
  search,
  onSearchChange,
  sort,
  onSortChange,
  rows,
  liveRows,
  visibleCount,
  validCount,
  swarmCount,
  swarmOnly,
  onToggleSwarmOnly,
  selectedQuakeId,
  onSelectQuake,
  onResetFilters,
  stationTuples,
  liveConnected,
  selectedStationCode,
  onSelectStation,
  isConnected,
  error,
  discoveryNote,
  discovering,
  server,
  maxKm,
  homeLat,
  homeLon,
  lastStatusAt,
  onDiscover,
  onOpenSettings,
  onStartDrill,
  nowMs,
  httpAgeSec,
  isStale,
  freshnessSec,
  cinematicMode,
  cinemaTargetLabel,
  onOpenHelp,
}: Props) {
  const [stationQuery, setStationQuery] = useState("");
  const [levelFilter, setLevelFilter] = useState<number | null>(null);

  const stations = useMemo(() => parseStationTuples(stationTuples), [stationTuples]);
  const stationSummary = useMemo(() => summarizeStations(stations), [stations]);
  // Sorting thousands of upstream stations is only needed while the station
  // tab is visible; the Events tab still gets the cheap summary counts.
  const sortedStations = useMemo(() => (activeTab === "stations" ? sortStations(stations) : []), [activeTab, stations]);
  const visibleStations = useMemo(
    () =>
      sortedStations.filter((station) => {
        if (levelFilter !== null && station.level !== levelFilter) return false;
        if (!stationQuery.trim()) return true;
        return matchesSearch(
          [station.code, station.meta.label, station.eventMode ? "evento" : "", `${station.ratio}`],
          stationQuery,
        );
      }),
    [sortedStations, levelFilter, stationQuery],
  );

  // Global upstream unions can expose thousands of stations; render the most
  // relevant 150 and let search narrow the full set instead of 5k DOM rows.
  const displayedStations = visibleStations.slice(0, 150);
  const hasEventFilters = minMagFilter > 0 || scope === "local" || search.trim().length > 0 || swarmOnly;
  const coveragePct = stationSummary.total > 0 ? Math.round((stationSummary.withData / stationSummary.total) * 100) : 0;

  return (
    <aside className="ops-panel" aria-label="Explorador sísmico">
      <div className="ops-head">
        <div className="sidebar-title">
          <span className="sidebar-eyebrow">Centro de operaciones</span>
          <h2>Explorador sísmico</h2>
        </div>
        <button
          type="button"
          className="ghost icon-btn ops-collapse-btn"
          onClick={onCollapse}
          title="Ocultar panel (M)"
          aria-label="Ocultar panel lateral"
        >
          <IconClose />
        </button>
      </div>

      <div className="ops-tabs" role="tablist" aria-label="Secciones del explorador">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "events"}
          className={`ops-tab${activeTab === "events" ? " is-active" : ""}`}
          onClick={() => onTabChange("events")}
        >
          <IconActivity />
          <span>Eventos</span>
          <span className="scope-count">{allCount}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "stations"}
          className={`ops-tab${activeTab === "stations" ? " is-active" : ""}`}
          onClick={() => onTabChange("stations")}
        >
          <IconRadio />
          <span>Estaciones</span>
          <span className="scope-count">{stationSummary.total}</span>
        </button>
      </div>

      {activeTab === "events" && (
        <>
          <div className="ops-search-row">
            <div className="search-field">
              <IconSearch />
              <input
                type="search"
                value={search}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder="Buscar región, fuente o magnitud…"
                aria-label="Buscar sismos"
              />
              {search && (
                <button type="button" onClick={() => onSearchChange("")} aria-label="Limpiar búsqueda">
                  <IconClose />
                </button>
              )}
            </div>
          </div>

          <div className="filter-bar ops-filter-row">
            <div className="scope-tabs" role="tablist" aria-label="Filtro de alcance">
              <button
                type="button"
                role="tab"
                aria-selected={scope === "all"}
                className={"scope-tab" + (scope === "all" ? " is-active" : "")}
                onClick={() => onScopeChange("all")}
              >
                Todos <span className="scope-count">{allCount}</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={scope === "local"}
                className={"scope-tab" + (scope === "local" ? " is-active" : "")}
                onClick={() => onScopeChange("local")}
                title={`Sismos dentro de ${maxKm} km de casa`}
              >
                En radio <span className="scope-count">{localCount}</span>
              </button>
            </div>

            <label className="ops-sort" title="Ordenar la lista de eventos">
              <IconFilter />
              <select
                value={sort}
                onChange={(e) => onSortChange(e.target.value as EventSort)}
                aria-label="Ordenar eventos"
              >
                <option value="time">Recientes</option>
                <option value="magnitude">Magnitud</option>
                <option value="distance">Cercanía</option>
              </select>
            </label>
          </div>

          <div className="filter-bar ops-mag-row">
            <div className="mag-filters" role="group" aria-label="Magnitud mínima">
              {[0, 2.5, 4.0].map((m) => (
                <button
                  key={m}
                  type="button"
                  className={"mag-pill" + (minMagFilter === m ? " is-active" : "")}
                  onClick={() => onMinMagChange(m)}
                >
                  {m === 0 ? "Todas" : `M${m.toFixed(1)}+`}
                </button>
              ))}
            </div>
            <span className="ops-result-count">
              {visibleCount} de {scope === "local" ? localCount : allCount}
            </span>
            {hasEventFilters && (
              <button type="button" className="filtered-clear" onClick={onResetFilters}>
                Limpiar
              </button>
            )}
          </div>

          {swarmCount > 0 && (
            <button
              type="button"
              className={`swarm-callout${swarmOnly ? " is-active" : ""}`}
              onClick={onToggleSwarmOnly}
              aria-pressed={swarmOnly}
              title="Eventos agrupados por cercanía (≤ 50 km) y tiempo (≤ 24 h). Clic para filtrar."
            >
              <IconWave />
              <span>
                <b>
                  {swarmOnly
                    ? swarmCount === 1
                      ? "Enjambre"
                      : "Enjambres"
                    : swarmCount === 1
                      ? "Posible enjambre"
                      : "Posibles enjambres"}
                </b>{" "}
                · {swarmCount} {swarmCount === 1 ? "grupo" : "grupos"}
              </span>
              <em>{swarmOnly ? "Quitar" : "Filtrar"}</em>
            </button>
          )}

          <div className="quake-list">
            {liveRows.length > 0 && (
              <div className="live-group">
                <div className="day-header live-day-header">
                  En curso <span className="live-count">{liveRows.length}</span>
                </div>
                {liveRows.map((row) => (
                  <EventRow
                    key={`live-${row.id}`}
                    id={row.id}
                    quake={row.quake}
                    isSelected={selectedQuakeId === row.id}
                    isLive
                    homeLat={homeLat}
                    homeLon={homeLon}
                    onSelect={() => onSelectQuake(row.quake, row.id)}
                  />
                ))}
              </div>
            )}

            {rows.map((entry) => {
              if (entry.type === "day") {
                return (
                  <div key={`day-${entry.label}`} className="day-header">
                    {entry.label}
                  </div>
                );
              }
              return (
                <EventRow
                  key={entry.id}
                  id={entry.id}
                  quake={entry.quake}
                  swarm={entry.swarm}
                  isSelected={selectedQuakeId === entry.id}
                  isLive={false}
                  homeLat={homeLat}
                  homeLon={homeLon}
                  onSelect={() => onSelectQuake(entry.quake, entry.id)}
                />
              );
            })}

            {validCount === 0 && !isConnected && (
              <div className="empty-card">
                <div className="empty-title">{error ? "Sin conexión con el proxy" : "Conectando con el proxy"}</div>
                <div className="empty-sub">
                  {error ? (
                    <>
                      No se pudo consultar <code>{server}</code>. Verifica que <code>gqproxy</code> esté encendido.
                    </>
                  ) : (
                    <>
                      Consultando <code>{server}</code> y esperando el flujo GlobalQuake…
                    </>
                  )}
                </div>
                {discoveryNote && <div className="empty-note">{discoveryNote}</div>}
                <div className="empty-actions">
                  <button type="button" className="btn-primary" onClick={onDiscover} disabled={discovering}>
                    <IconSearch />
                    <span>{discovering ? "Buscando en LAN…" : "Buscar proxy en LAN"}</span>
                  </button>
                  <button type="button" className="ghost" onClick={onOpenSettings}>
                    <IconSliders />
                    <span>Abrir ajustes</span>
                  </button>
                  <button type="button" className="ghost" onClick={onStartDrill}>
                    <IconPlay />
                    <span>Probar simulación (T)</span>
                  </button>
                </div>
              </div>
            )}

            {visibleCount === 0 && isConnected && (allCount > 0 || validCount > 0) && (
              <div className="empty-card">
                <div className="empty-title">Sin sismos con este filtro</div>
                <div className="empty-sub">
                  {search.trim()
                    ? `No hay coincidencias para «${search.trim()}».`
                    : "Prueba ampliar el radio o bajar la magnitud mínima."}
                </div>
                <div className="empty-actions">
                  <button type="button" className="ghost" onClick={onResetFilters}>
                    Mostrar todos
                  </button>
                </div>
              </div>
            )}

            {validCount === 0 && isConnected && (
              <div className="empty">
                Sin sismos registrados · actualizado {lastStatusAt ? formatClock24(lastStatusAt) : "ahora"}.
              </div>
            )}
          </div>
        </>
      )}

      {activeTab === "stations" && (
        <div className="stations-panel">
          <div className="station-summary">
            <div className="station-summary-head">
              <span>Estaciones GlobalQuake</span>
              <span className="station-summary-pct">
                {stationSummary.total > 0 ? `${coveragePct}% con datos` : "Sin datos"}
              </span>
            </div>
            <div className="coverage-bar" aria-hidden="true">
              <span style={{ width: `${coveragePct}%` }} />
            </div>
            <div className="station-summary-grid">
              <div>
                <b>{stationSummary.total}</b>
                <span>Totales</span>
              </div>
              <div>
                <b>{stationSummary.withData}</b>
                <span>Con datos</span>
              </div>
              <div>
                <b>{stationSummary.eventMode}</b>
                <span>En evento</span>
              </div>
              <div>
                <b>{stationSummary.elevated}</b>
                <span>Elevadas</span>
              </div>
            </div>
          </div>

          <div className="ops-search-row">
            <div className="search-field">
              <IconSearch />
              <input
                type="search"
                value={stationQuery}
                onChange={(e) => setStationQuery(e.target.value)}
                placeholder="Filtrar por código de estación…"
                aria-label="Filtrar estaciones"
              />
              {stationQuery && (
                <button type="button" onClick={() => setStationQuery("")} aria-label="Limpiar búsqueda de estaciones">
                  <IconClose />
                </button>
              )}
            </div>
          </div>

          <div className="station-level-chips" role="group" aria-label="Filtrar estaciones por nivel">
            {STATION_LEVELS.map((meta) => {
              const count = stationSummary.byLevel[meta.level] ?? 0;
              const active = levelFilter === meta.level;
              return (
                <button
                  key={meta.level}
                  type="button"
                  className={`station-level-chip${active ? " is-active" : ""}`}
                  onClick={() => setLevelFilter(active ? null : meta.level)}
                  title={`${meta.label}: ${meta.description}`}
                >
                  <span style={{ background: meta.color }} />
                  {meta.label}
                  <b>{count}</b>
                </button>
              );
            })}
          </div>

          <div className="station-list">
            {displayedStations.map((station) => (
              <StationRow
                key={`${station.code}-${station.lat}-${station.lon}`}
                station={station}
                selected={selectedStationCode === station.code}
                onSelect={() => onSelectStation(station.code, station.lat, station.lon)}
              />
            ))}

            {visibleStations.length > displayedStations.length && (
              <div className="station-list-foot">
                Mostrando {displayedStations.length} de {visibleStations.length} estaciones · usa el buscador para
                acotar
              </div>
            )}

            {stations.length === 0 && (
              <div className="empty-card">
                <div className="empty-title">
                  {liveConnected ? "Sin estaciones reportadas" : "Monitor de estaciones en espera"}
                </div>
                <div className="empty-sub">
                  {liveConnected
                    ? "El proxy está conectado pero aún no ha enviado la red de estaciones por el flujo nativo."
                    : "El panel se llena cuando VREM-Proxy entrega el flujo GlobalQuake v15 (:38000)."}
                </div>
              </div>
            )}

            {stations.length > 0 && visibleStations.length === 0 && (
              <div className="empty-card">
                <div className="empty-title">Sin estaciones con ese filtro</div>
                <div className="empty-sub">Prueba otro código o quita el filtro de nivel.</div>
                <div className="empty-actions">
                  <button
                    type="button"
                    className="ghost"
                    onClick={() => {
                      setStationQuery("");
                      setLevelFilter(null);
                    }}
                  >
                    Limpiar filtros
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      <div className="ops-footer">
        <div className="ops-shortcuts-hint">
          <span>
            <kbd>⌘K</kbd> comandos
          </span>
          <span>
            <kbd>?</kbd> atajos
          </span>
          <span>
            <kbd>Espacio</kbd> reproducir
          </span>
        </div>
        <StatusClockBar
          nowMs={nowMs}
          httpAgeSec={httpAgeSec}
          error={error}
          isStale={isStale}
          lastStatusAt={lastStatusAt}
          freshnessSec={freshnessSec}
          liveConnected={liveConnected}
          cinematicMode={cinematicMode}
          cinemaTargetLabel={cinemaTargetLabel}
          onOpenHelp={onOpenHelp}
        />
      </div>
    </aside>
  );
}
