import { useState, type FormEvent, type ReactNode } from "react";

import {
  IconAlert,
  IconClose,
  IconCrosshair,
  IconLayers,
  IconMapPin,
  IconPlay,
  IconRadio,
  IconSearch,
} from "@/components/icons";
import type { SettingsDrafts } from "@/hooks/useSettingsStore";
import { formatAgeEs } from "@/lib/format";
import { MAP_THEMES, type MapTheme } from "@/lib/mapThemes";
import { HOME_PRESETS, THRESHOLD_PRESETS } from "@/lib/staticData";
import type { Settings } from "@/lib/status";

interface Props {
  settings: Settings;
  drafts: SettingsDrafts;
  error: string | null;
  httpAgeSec: number | null;
  liveConnected: boolean;
  discoveryNote: string | null;
  discovering: boolean;
  onDiscover: () => void;
  onClose: () => void;
  onPickHome: () => void;
  onStartDrill: () => void;
  onSubmit: (e: FormEvent<HTMLFormElement>, uiSettings: Partial<Settings>) => void;
}

type SettingsTab = "connection" | "location" | "alerts" | "map";

const TABS: Array<{ id: SettingsTab; label: string; icon: ReactNode }> = [
  { id: "connection", label: "Conexión", icon: <IconRadio /> },
  { id: "location", label: "Ubicación", icon: <IconMapPin /> },
  { id: "alerts", label: "Alertas", icon: <IconAlert /> },
  { id: "map", label: "Mapa", icon: <IconLayers /> },
];

function ToggleRow({
  label,
  description,
  checked,
  onChange,
}: {
  label: string;
  description: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className="setting-toggle">
      <span className="setting-toggle-text">
        <b>{label}</b>
        <small>{description}</small>
      </span>
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span className="toggle-track" aria-hidden="true">
        <span />
      </span>
    </label>
  );
}

/** Tabbed settings modal: connection, location, alerts, map layers and diagnostics. */
export function SettingsModal({
  settings,
  drafts,
  error,
  httpAgeSec,
  liveConnected,
  discoveryNote,
  discovering,
  onDiscover,
  onClose,
  onPickHome,
  onStartDrill,
  onSubmit,
}: Props) {
  const [tab, setTab] = useState<SettingsTab>("connection");
  // UI settings (layers, theme, audio, map view) are staged locally and only
  // committed with Guardar, so Cancelar never leaves hidden side effects.
  const [pending, setPending] = useState<Settings>(settings);
  const {
    draftServer,
    draftLat,
    draftLon,
    draftMinMag,
    draftMaxKm,
    draftError,
    setDraftServer,
    setDraftLat,
    setDraftLon,
    setDraftMinMag,
    setDraftMaxKm,
  } = drafts;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <form
        className="modal settings-modal"
        onClick={(e) => e.stopPropagation()}
        onSubmit={(e) => onSubmit(e, pending)}
      >
        <div className="modal-head">
          <div className="modal-head-title">
            <h2>Ajustes</h2>
            <span>Proxy, ubicación, alertas y capas del mapa</span>
          </div>
          <button type="button" className="ghost icon-btn" onClick={onClose} aria-label="Cerrar ajustes">
            <IconClose />
          </button>
        </div>

        <div className="settings-layout">
          <nav className="settings-nav" role="tablist" aria-label="Secciones de ajustes" aria-orientation="vertical">
            {TABS.map((item) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={tab === item.id}
                className={`settings-tab${tab === item.id ? " is-active" : ""}`}
                onClick={() => setTab(item.id)}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            ))}
          </nav>

          <div className="settings-pane" role="tabpanel">
            {tab === "connection" && (
              <div className="settings-section">
                <div className="field-group">
                  <label htmlFor="proxy-server">Proxy gqproxy (host:puerto)</label>
                  <div className="input-with-btn">
                    <input
                      id="proxy-server"
                      type="text"
                      value={draftServer}
                      onChange={(e) => setDraftServer(e.target.value)}
                      placeholder="192.168.100.40:8720"
                    />
                    <button type="button" className="ghost" onClick={onDiscover} disabled={discovering}>
                      <IconSearch />
                      <span>{discovering ? "Buscando…" : "Buscar en LAN"}</span>
                    </button>
                  </div>
                  {discoveryNote && <div className="field-note">{discoveryNote}</div>}
                  <p className="field-help">
                    El cliente consulta el estado HTTP en <code>:8720</code> y el flujo nativo GlobalQuake v15 en{" "}
                    <code>:38000</code> a través del proxy.
                  </p>
                </div>

                <div className="diag-box">
                  <div className="diag-title">Diagnóstico y zona ciega</div>
                  <div className="diag-row">
                    <span>
                      Punto guardado: {settings.homeLat.toFixed(3)}, {settings.homeLon.toFixed(3)}
                    </span>
                    <span>
                      Umbral: M {settings.minMag.toFixed(1)} · {settings.maxKm} km
                    </span>
                  </div>
                  <div className="diag-row">
                    <span>
                      HTTP: {error ? `Sin conexión (${error})` : `En línea (${formatAgeEs(httpAgeSec ?? 0)})`}
                    </span>
                    <span>GQ Live: {liveConnected ? "Conectado" : "Desconectado"}</span>
                  </div>
                  <p className="diag-note">
                    Dentro de ~70 km del epicentro, las ondas sísmicas pueden llegar antes o al mismo tiempo que la
                    alerta (zona ciega). Datos comunitarios — la agencia oficial (FUNVISIS / USGS) prevalece.
                  </p>
                </div>
              </div>
            )}

            {tab === "location" && (
              <div className="settings-section">
                <div className="field-group">
                  <div className="field-label-row">
                    <span>Ubicación de referencia (casa)</span>
                    <button type="button" className="link-btn" onClick={onPickHome}>
                      <IconCrosshair />
                      <span>Elegir en el mapa</span>
                    </button>
                  </div>
                  <p className="field-help">
                    Define el punto para distancias, ondas P/S, MMI estimado y radio de alerta. Se guarda solo en este
                    dispositivo.
                  </p>

                  <div className="presets-row">
                    {HOME_PRESETS.map((city) => {
                      const active =
                        Math.abs(Number(draftLat) - city.lat) < 0.001 && Math.abs(Number(draftLon) - city.lon) < 0.001;
                      return (
                        <button
                          type="button"
                          key={city.name}
                          className={`preset-chip${active ? " is-active" : ""}`}
                          onClick={() => {
                            setDraftLat(String(city.lat));
                            setDraftLon(String(city.lon));
                          }}
                        >
                          {city.name}
                        </button>
                      );
                    })}
                  </div>

                  <div className="row">
                    <label>
                      Latitud
                      <input
                        type="number"
                        step="0.0001"
                        value={draftLat}
                        onChange={(e) => setDraftLat(e.target.value)}
                      />
                    </label>
                    <label>
                      Longitud
                      <input
                        type="number"
                        step="0.0001"
                        value={draftLon}
                        onChange={(e) => setDraftLon(e.target.value)}
                      />
                    </label>
                  </div>
                </div>

                <div className="field-group">
                  <div className="field-label-row">
                    <span>Ubicación actual</span>
                  </div>
                  <div className="location-readout">
                    <IconMapPin />
                    <span>
                      {settings.homeLat.toFixed(4)}, {settings.homeLon.toFixed(4)}
                    </span>
                    <small>Los cambios se aplican al guardar</small>
                  </div>
                </div>
              </div>
            )}

            {tab === "alerts" && (
              <div className="settings-section">
                <div className="field-group">
                  <div className="field-label-row">
                    <span>Perfil de alertas</span>
                    <button type="button" className="link-btn" onClick={onStartDrill}>
                      <IconPlay />
                      <span>Probar alerta</span>
                    </button>
                  </div>
                  <div className="presets-row">
                    {THRESHOLD_PRESETS.map((p) => (
                      <button
                        type="button"
                        key={p.label}
                        className={`preset-chip ${Math.abs(Number(draftMinMag) - p.minMag) < 0.05 ? "is-active" : ""}`}
                        onClick={() => setDraftMinMag(String(p.minMag))}
                      >
                        {p.label} ({p.desc})
                      </button>
                    ))}
                  </div>
                  <div className="row">
                    <label>
                      Magnitud mínima
                      <input
                        type="number"
                        step="0.1"
                        value={draftMinMag}
                        onChange={(e) => setDraftMinMag(e.target.value)}
                      />
                    </label>
                    <label>
                      Radio de alerta (km)
                      <input
                        type="number"
                        step="10"
                        value={draftMaxKm}
                        onChange={(e) => setDraftMaxKm(e.target.value)}
                      />
                    </label>
                  </div>
                </div>

                <div className="field-group">
                  <ToggleRow
                    label="Modo cinemático"
                    description="Enfoca automáticamente zonas con actividad sísmica"
                    checked={pending.cinematicMode}
                    onChange={(checked) => setPending((prev) => ({ ...prev, cinematicMode: checked }))}
                  />
                  <ToggleRow
                    label="Sonido y cuenta hablada"
                    description="Anuncios de alerta y conteo de llegada de onda S"
                    checked={pending.sound}
                    onChange={(checked) => setPending((prev) => ({ ...prev, sound: checked }))}
                  />
                  <ToggleRow
                    label="Modo largo de conteo"
                    description="Cuenta desde ETAs lejanos con avisos intermedios"
                    checked={pending.longCountdown}
                    onChange={(checked) => setPending((prev) => ({ ...prev, longCountdown: checked }))}
                  />
                  <label className="range-field">
                    <span>
                      Volumen <b>{Math.round(pending.volume * 100)}%</b>
                    </span>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={pending.volume}
                      onChange={(e) => setPending((prev) => ({ ...prev, volume: Number(e.target.value) }))}
                    />
                  </label>
                </div>
              </div>
            )}

            {tab === "map" && (
              <div className="settings-section">
                <div className="field-group">
                  <div className="field-label-row">
                    <span>Capas del mapa</span>
                  </div>
                  <ToggleRow
                    label="Estaciones sísmicas"
                    description="Marcadores GlobalQuake con nivel de activación"
                    checked={pending.showStations}
                    onChange={(checked) => setPending((prev) => ({ ...prev, showStations: checked }))}
                  />
                  <ToggleRow
                    label="Frentes de onda P/S"
                    description="Anillos animados de propagación y frente de sacudida"
                    checked={pending.showWaves}
                    onChange={(checked) => setPending((prev) => ({ ...prev, showWaves: checked }))}
                  />
                  <ToggleRow
                    label="Campo de intensidad"
                    description="Bandas MMI modeladas, hexágonos y coropleta regional"
                    checked={pending.showIntensity}
                    onChange={(checked) => setPending((prev) => ({ ...prev, showIntensity: checked }))}
                  />
                  <ToggleRow
                    label="Eventos históricos en el mapa"
                    description="Marca los sismos del archivo filtrado"
                    checked={pending.showArchive}
                    onChange={(checked) => setPending((prev) => ({ ...prev, showArchive: checked }))}
                  />
                </div>

                <div className="field-group">
                  <div className="field-label-row">
                    <span>Estilo del mapa base</span>
                  </div>
                  <div className="theme-cards" role="radiogroup" aria-label="Estilo del mapa base">
                    {(Object.keys(MAP_THEMES) as MapTheme[]).map((key) => {
                      const theme = MAP_THEMES[key];
                      const active = pending.mapTheme === key;
                      return (
                        <button
                          key={key}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          className={`theme-card${active ? " is-active" : ""}`}
                          onClick={() => setPending((prev) => ({ ...prev, mapTheme: key }))}
                        >
                          <span className="theme-swatch" style={{ background: theme.sea }}>
                            <i style={{ background: theme.land }} />
                            <em style={{ borderColor: theme.countryLine }} />
                          </span>
                          <span className="theme-card-text">
                            <b>{theme.label}</b>
                            <small>{theme.description}</small>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="field-group">
                  <label>
                    Vista inicial del mapa
                    <select
                      value={pending.defaultView}
                      onChange={(e) =>
                        setPending((prev) => ({
                          ...prev,
                          defaultView: e.target.value === "home" ? "home" : "world",
                        }))
                      }
                    >
                      <option value="world">Mapa regional (Venezuela, Caribe y norte de Sudamérica)</option>
                      <option value="home">Casa (Venezuela)</option>
                    </select>
                  </label>
                </div>
              </div>
            )}
          </div>
        </div>

        {draftError && <div className="form-error">{draftError}</div>}

        <div className="modal-actions">
          <button type="button" className="ghost" onClick={onClose}>
            Cancelar
          </button>
          <button type="submit" className="btn-primary">
            Guardar cambios
          </button>
        </div>
      </form>
    </div>
  );
}
