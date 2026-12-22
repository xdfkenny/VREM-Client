/** Small UI preferences persisted separately from connection/alert settings. */
export interface WorkspacePrefs {
  panelOpen: boolean;
  inspectorOpen: boolean;
  panelTab: "events" | "stations";
  showLegend: boolean;
}

export const DEFAULT_WORKSPACE_PREFS: WorkspacePrefs = {
  panelOpen: true,
  inspectorOpen: true,
  panelTab: "events",
  showLegend: true,
};

const KEY = "vrem.workspace.v1";

export function loadWorkspacePrefs(): WorkspacePrefs {
  if (typeof window === "undefined") return { ...DEFAULT_WORKSPACE_PREFS };
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return { ...DEFAULT_WORKSPACE_PREFS };
    const parsed = JSON.parse(raw) as Partial<WorkspacePrefs>;
    return {
      panelOpen: typeof parsed.panelOpen === "boolean" ? parsed.panelOpen : DEFAULT_WORKSPACE_PREFS.panelOpen,
      inspectorOpen:
        typeof parsed.inspectorOpen === "boolean" ? parsed.inspectorOpen : DEFAULT_WORKSPACE_PREFS.inspectorOpen,
      panelTab: parsed.panelTab === "stations" ? "stations" : "events",
      showLegend: typeof parsed.showLegend === "boolean" ? parsed.showLegend : DEFAULT_WORKSPACE_PREFS.showLegend,
    };
  } catch {
    return { ...DEFAULT_WORKSPACE_PREFS };
  }
}

export function saveWorkspacePrefs(prefs: WorkspacePrefs): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(KEY, JSON.stringify(prefs));
  } catch {
    // storage can be blocked in private/restricted webviews
  }
}

/** Read an `#event=<id>` deep-link target (hash avoids server routing). */
export function readEventHash(): string | null {
  if (typeof window === "undefined") return null;
  try {
    const match = window.location.hash.match(/^#event=(.+)$/);
    return match ? decodeURIComponent(match[1]) : null;
  } catch {
    return null;
  }
}

/** Keep the URL shareable without adding history entries. */
export function syncEventHash(eventId: string | null): void {
  if (typeof window === "undefined") return;
  const url = new URL(window.location.href);
  if (eventId) url.hash = `event=${encodeURIComponent(eventId)}`;
  else if (url.hash.startsWith("#event=")) url.hash = "";
  window.history.replaceState(null, "", url.toString());
}
