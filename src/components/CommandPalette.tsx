import { useMemo, useState, type KeyboardEvent, type ReactNode } from "react";

import { IconActivity, IconSearch } from "@/components/icons";
import { formatQuakeTime, sourceMetaEs } from "@/lib/format";
import { magColor } from "@/lib/geo";
import { matchesSearch } from "@/lib/search";
import type { Quake } from "@/lib/status";

export interface CommandAction {
  id: string;
  label: string;
  description?: string;
  keywords?: string[];
  shortcut?: string;
  icon: ReactNode;
  run: () => void;
}

interface EventItem {
  id: string;
  quake: Quake;
}

interface Props {
  actions: CommandAction[];
  events: EventItem[];
  onClose: () => void;
  onSelectEvent: (quake: Quake, id: string) => void;
}

type Result = { kind: "action"; action: CommandAction } | { kind: "event"; item: EventItem };

/** Command palette: fuzzy action launcher plus quick event search. */
export function CommandPalette({ actions, events, onClose, onSelectEvent }: Props) {
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);

  const results = useMemo<Result[]>(() => {
    const trimmed = query.trim();
    const matchedActions = actions
      .filter((action) => matchesSearch([action.label, action.description, ...(action.keywords ?? [])], trimmed))
      .slice(0, 6);
    const matchedEvents = events
      .filter((item) =>
        matchesSearch(
          [
            item.quake.region,
            item.quake.source,
            sourceMetaEs(item.quake.source).tag,
            `M ${item.quake.magnitude.toFixed(1)}`,
            formatQuakeTime(item.quake.origin),
          ],
          trimmed,
        ),
      )
      .sort((a, b) => {
        if (!trimmed) return b.quake.origin - a.quake.origin;
        return b.quake.origin - a.quake.origin;
      })
      .slice(0, 9);
    return [
      ...matchedActions.map((action) => ({ kind: "action" as const, action })),
      ...matchedEvents.map((item) => ({ kind: "event" as const, item })),
    ];
  }, [actions, events, query]);

  const activeIndex = results.length > 0 ? Math.min(active, results.length - 1) : -1;

  const execute = (result: Result) => {
    onClose();
    if (result.kind === "action") result.action.run();
    else onSelectEvent(result.item.quake, result.item.id);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Escape") {
      e.preventDefault();
      onClose();
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      if (results.length > 0) setActive((activeIndex + 1) % results.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (results.length > 0) setActive((activeIndex - 1 + results.length) % results.length);
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (activeIndex >= 0) execute(results[activeIndex]);
    }
  };

  const actionCount = results.filter((r) => r.kind === "action").length;

  return (
    <div className="modal-backdrop cmd-backdrop" onClick={onClose} role="presentation">
      <div
        className="cmd-panel"
        role="dialog"
        aria-modal="true"
        aria-label="Búsqueda y comandos"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="cmd-input-row">
          <IconSearch />
          <input
            autoFocus
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActive(0);
            }}
            onKeyDown={onKeyDown}
            placeholder="Buscar sismo, región, ajuste o acción…"
            aria-label="Buscar sismos y acciones"
            autoComplete="off"
            spellCheck={false}
          />
          <kbd>Esc</kbd>
        </div>

        <div className="cmd-results" role="listbox" aria-label="Resultados">
          {results.length === 0 && (
            <div className="cmd-empty">
              <span>Sin resultados para «{query.trim()}»</span>
              <small>Prueba con una región, magnitud (M 5) o nombre de acción.</small>
            </div>
          )}

          {results.map((result, index) => {
            const selected = index === activeIndex;
            if (result.kind === "action") {
              const action = result.action;
              const showHeading = index === 0;
              return (
                <div key={`a-${action.id}`}>
                  {showHeading && <div className="cmd-section-label">Acciones</div>}
                  <button
                    type="button"
                    role="option"
                    aria-selected={selected}
                    className={`cmd-row${selected ? " is-active" : ""}`}
                    onMouseEnter={() => setActive(index)}
                    onClick={() => execute(result)}
                  >
                    <span className="cmd-row-icon">{action.icon}</span>
                    <span className="cmd-row-text">
                      <b>{action.label}</b>
                      {action.description && <small>{action.description}</small>}
                    </span>
                    {action.shortcut && <kbd>{action.shortcut}</kbd>}
                  </button>
                </div>
              );
            }
            const q = result.item.quake;
            const showEventHeading = index === actionCount;
            return (
              <div key={`e-${result.item.id}`}>
                {showEventHeading && <div className="cmd-section-label">Eventos</div>}
                <button
                  type="button"
                  role="option"
                  aria-selected={selected}
                  className={`cmd-row cmd-event-row${selected ? " is-active" : ""}`}
                  onMouseEnter={() => setActive(index)}
                  onClick={() => execute(result)}
                >
                  <span className="cmd-event-mag" style={{ backgroundColor: magColor(q.magnitude) }} aria-hidden="true">
                    {q.magnitude.toFixed(1)}
                  </span>
                  <span className="cmd-row-text">
                    <b>{q.region ?? "Sismo"}</b>
                    <small>
                      {formatQuakeTime(q.origin)} · {sourceMetaEs(q.source).full}
                    </small>
                  </span>
                  <IconActivity />
                </button>
              </div>
            );
          })}
        </div>

        <div className="cmd-foot">
          <span>
            <kbd>↑</kbd>
            <kbd>↓</kbd> navegar
          </span>
          <span>
            <kbd>Enter</kbd> ejecutar
          </span>
          <span className="cmd-foot-query">{query.trim() ? `${results.length} resultados` : ""}</span>
        </div>
      </div>
    </div>
  );
}
