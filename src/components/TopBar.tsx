import {
  IconActivity,
  IconCpu,
  IconHelp,
  IconPanelLeft,
  IconPanelRight,
  IconPlay,
  IconRadio,
  IconSearch,
  IconSliders,
  IconStop,
  IconVideo,
  IconVolumeOff,
  IconVolumeOn,
} from "@/components/icons";

interface Props {
  dotStateClass: string;
  stationsLabel: string;
  detectorLabel: string;
  records: number;
  linkOk: boolean;
  linkOnline: boolean;
  showFindButton: boolean;
  server: string;
  discovering: boolean;
  onDiscover: () => void;
  cinematicMode: boolean;
  isCinemaPaused: boolean;
  onToggleCinema: () => void;
  showStations: boolean;
  onToggleStations: () => void;
  isDrill: boolean;
  onToggleDrill: () => void;
  sound: boolean;
  onToggleSound: () => void;
  onOpenSettings: () => void;
  onOpenCommand: () => void;
  onOpenHelp: () => void;
  panelOpen: boolean;
  onTogglePanel: () => void;
  inspectorOpen: boolean;
  onToggleInspector: () => void;
}

/** Top bar: brand, command search, telemetry pills, panel toggles and quick actions. */
export function TopBar({
  dotStateClass,
  stationsLabel,
  detectorLabel,
  records,
  linkOk,
  linkOnline,
  showFindButton,
  server,
  discovering,
  onDiscover,
  cinematicMode,
  isCinemaPaused,
  onToggleCinema,
  showStations,
  onToggleStations,
  isDrill,
  onToggleDrill,
  sound,
  onToggleSound,
  onOpenSettings,
  onOpenCommand,
  onOpenHelp,
  panelOpen,
  onTogglePanel,
  inspectorOpen,
  onToggleInspector,
}: Props) {
  return (
    <header className="topbar">
      <div className="topbar-left">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true">
            <svg viewBox="0 0 32 32" width="28" height="28" fill="none">
              <defs>
                <linearGradient id="vrem-topbar-wave" x1="4" y1="16" x2="28" y2="16" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#34d399" />
                  <stop offset="60%" stopColor="#38bdf8" />
                  <stop offset="100%" stopColor="#7dd3fc" />
                </linearGradient>
              </defs>
              <rect x="1" y="1" width="30" height="30" rx="7" fill="#050a12" stroke="#1b2c43" strokeWidth="1.25" />
              <circle
                cx="16"
                cy="16"
                r="11"
                stroke="#38bdf8"
                strokeWidth="1"
                strokeDasharray="2 2.5"
                strokeOpacity="0.38"
              />
              <path
                d="M 4 16.5 L 8.5 16.5 L 13 23 L 18.5 8.5 L 22.5 19 L 25 16.5 L 28 16.5"
                stroke="url(#vrem-topbar-wave)"
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <circle cx="18.5" cy="8.5" r="2" fill="#e9f1fb" stroke="#38bdf8" strokeWidth="0.9" />
            </svg>
          </span>
          <span className="brand-text">
            <span className="brand-name">
              VREM <b>EEW</b>
            </span>
            <span className="brand-sub">Vigilancia sísmica · Venezuela</span>
          </span>
          <span className={`brand-dot ${dotStateClass}`} aria-hidden="true" />
        </div>

        <button
          type="button"
          className="cmd-trigger"
          onClick={onOpenCommand}
          title="Buscar sismos y ejecutar acciones (Ctrl/⌘ K)"
          aria-label="Abrir búsqueda y comandos"
        >
          <IconSearch />
          <span className="cmd-trigger-label">Buscar sismos o acciones…</span>
          <kbd>⌘K</kbd>
        </button>
      </div>

      <div className="stats">
        <span className="stat-pill" title="Estaciones con datos / total de la red">
          <IconRadio />
          <span>{stationsLabel}</span>
        </span>
        <span className="stat-pill is-secondary" title="Estado del motor de detección">
          <IconCpu />
          <span>{detectorLabel}</span>
        </span>
        <span className="stat-pill is-secondary" title="Registros procesados por el motor">
          <IconActivity />
          <span>{records.toLocaleString("es-VE")} rec</span>
        </span>

        <div
          className={`conn-pill ${linkOk ? "is-ok" : "is-bad"}`}
          title={linkOnline ? `Conectado a ${server}` : `Sin conexión con ${server}`}
        >
          <span>{linkOnline ? server : `Sin conexión · ${server}`}</span>
          {showFindButton && (
            <button
              type="button"
              className="conn-find-btn"
              onClick={onDiscover}
              disabled={discovering}
              title="Buscar proxy gqproxy en localhost o en la red local (UDP 8730)"
            >
              <IconSearch />
              {discovering ? "Buscando…" : "Buscar"}
            </button>
          )}
        </div>
      </div>

      <div className="topbar-actions">
        <button
          type="button"
          className={`ghost top-action ${cinematicMode ? (isCinemaPaused ? "is-cinema-paused" : "is-active-toggle") : ""}`}
          onClick={onToggleCinema}
          aria-label={
            isCinemaPaused
              ? "Reanudar modo cinemático"
              : cinematicMode
                ? "Pausar modo cinemático"
                : "Activar modo cinemático"
          }
          aria-pressed={cinematicMode && !isCinemaPaused}
          title={
            isCinemaPaused
              ? "Cinemático en pausa por movimiento manual (clic para reanudar · C)"
              : "Modo cinemático: enfoca automáticamente zonas con actividad sísmica (C)"
          }
        >
          <IconVideo />
          <span>{isCinemaPaused ? "Pausa" : "Cinemático"}</span>
        </button>

        <button
          type="button"
          className={`ghost top-action is-secondary-btn ${showStations ? "is-active-toggle" : ""}`}
          onClick={onToggleStations}
          aria-label={showStations ? "Ocultar estaciones" : "Mostrar estaciones"}
          aria-pressed={showStations}
          title="Mostrar u ocultar las estaciones sísmicas de GlobalQuake"
        >
          <IconRadio />
          <span>Estaciones</span>
        </button>

        <button
          type="button"
          className={isDrill ? "btn-drill-stop top-action" : "ghost top-action"}
          onClick={onToggleDrill}
          aria-label={isDrill ? "Detener simulacro" : "Iniciar simulacro"}
          title="Ensayo completo: sismo simulado, ondas P/S, colores por estado y cuenta hablada (T)"
        >
          {isDrill ? <IconStop /> : <IconPlay />}
          <span>{isDrill ? "Detener (T)" : "Simular (T)"}</span>
        </button>

        <span className="topbar-divider" aria-hidden="true" />

        <button
          type="button"
          className={`ghost icon-btn topbar-icon-btn ${panelOpen ? "is-active-toggle" : ""}`}
          onClick={onTogglePanel}
          title={panelOpen ? "Ocultar panel de eventos" : "Mostrar panel de eventos"}
          aria-label={panelOpen ? "Ocultar panel de eventos" : "Mostrar panel de eventos"}
          aria-pressed={panelOpen}
        >
          <IconPanelLeft />
        </button>
        <button
          type="button"
          className={`ghost icon-btn topbar-icon-btn ${inspectorOpen ? "is-active-toggle" : ""}`}
          onClick={onToggleInspector}
          title={inspectorOpen ? "Ocultar inspector" : "Mostrar inspector"}
          aria-label={inspectorOpen ? "Ocultar inspector" : "Mostrar inspector"}
          aria-pressed={inspectorOpen}
        >
          <IconPanelRight />
        </button>

        <button
          type="button"
          className={`ghost icon-btn topbar-icon-btn ${!sound ? "is-muted" : ""}`}
          onClick={onToggleSound}
          title={sound ? "Silenciar audio hablado (S)" : "Activar audio hablado (S)"}
          aria-label={sound ? "Silenciar audio hablado" : "Activar audio hablado"}
        >
          {sound ? <IconVolumeOn /> : <IconVolumeOff />}
        </button>
        <button
          type="button"
          className="ghost icon-btn topbar-icon-btn"
          onClick={onOpenHelp}
          title="Atajos de teclado y ayuda (?)"
          aria-label="Atajos de teclado y ayuda"
        >
          <IconHelp />
        </button>
        <button
          type="button"
          className="ghost top-action"
          onClick={onOpenSettings}
          title="Abrir ajustes"
          aria-label="Abrir ajustes"
        >
          <IconSliders />
          <span>Ajustes</span>
        </button>
      </div>
    </header>
  );
}
