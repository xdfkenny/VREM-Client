import { useEffect, useRef, type Dispatch, type RefObject, type SetStateAction } from "react";

import { REPLAY_SPEEDS, type EventReplay } from "@/hooks/useEventReplay";
import type { RegionMap } from "@/lib/regionMap";
import type { Settings } from "@/lib/status";

interface Args {
  commandOpen: boolean;
  setCommandOpen: Dispatch<SetStateAction<boolean>>;
  helpOpen: boolean;
  setHelpOpen: Dispatch<SetStateAction<boolean>>;
  showSettings: boolean;
  setShowSettings: Dispatch<SetStateAction<boolean>>;
  pickingHome: boolean;
  setPickingHome: Dispatch<SetStateAction<boolean>>;
  isDrill: boolean;
  stopDrill: () => void;
  toggleDrill: RefObject<() => void>;
  setSettings: Dispatch<SetStateAction<Settings>>;
  setShowLegend: Dispatch<SetStateAction<boolean>>;
  mapRef: RefObject<RegionMap | null>;
  homeLat: number;
  homeLon: number;
  selectedQuakeId: string | null;
  hasSelection: boolean;
  clearSelection: () => void;
  togglePanel: () => void;
  toggleInspector: () => void;
  replay: EventReplay;
}

/** Global hotkeys: search/help, playback, panels and the shell toggles. */
export function useKeyboardShortcuts(args: Args): void {
  const latest = useRef(args);
  useEffect(() => {
    latest.current = args;
  });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const s = latest.current;
      const key = e.key.toLowerCase();
      const tag = (e.target as HTMLElement | null)?.tagName ?? "";

      // Command palette shortcut works from anywhere, including inputs.
      if ((e.metaKey || e.ctrlKey) && key === "k") {
        e.preventDefault();
        s.setCommandOpen((v) => !v);
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey) return;

      if (e.key === "Escape") {
        if (s.commandOpen) {
          s.setCommandOpen(false);
          return;
        }
        if (s.helpOpen) {
          s.setHelpOpen(false);
          return;
        }
        if (s.showSettings) {
          s.setShowSettings(false);
          return;
        }
        if (s.pickingHome) {
          s.setPickingHome(false);
          return;
        }
        if (s.isDrill) {
          s.stopDrill();
          return;
        }
        if (s.hasSelection) {
          s.clearSelection();
          return;
        }
        return;
      }

      if (s.commandOpen || s.helpOpen || s.showSettings) return;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;

      if (e.key === "?" || (e.shiftKey && e.key === "/")) {
        e.preventDefault();
        s.setHelpOpen((v) => !v);
        return;
      }
      if (e.key === "/") {
        e.preventDefault();
        s.setCommandOpen(true);
        return;
      }
      if (e.code === "Space") {
        if (s.selectedQuakeId) {
          e.preventDefault();
          s.replay.toggle();
        }
        return;
      }

      const k = e.key.toLowerCase();
      if (k === "t") s.toggleDrill.current();
      else if (k === "c") s.setSettings((prev) => ({ ...prev, cinematicMode: !prev.cinematicMode }));
      else if (k === "s") s.setSettings((prev) => ({ ...prev, sound: !prev.sound }));
      else if (k === "l") s.setShowLegend((v) => !v);
      else if (k === "h") s.mapRef.current?.recenterHome(s.homeLat, s.homeLon);
      else if (k === "w") s.mapRef.current?.setViewWorld();
      else if (k === "m") s.togglePanel();
      else if (k === "i") s.toggleInspector();
      else if (k === "r" && s.selectedQuakeId) s.replay.restart();
      else if ((k === "[" || k === "]") && s.selectedQuakeId) {
        const index = REPLAY_SPEEDS.findIndex((speed) => Math.abs(speed - s.replay.speed) < 0.01);
        const base = index >= 0 ? index : 2;
        const next = k === "]" ? Math.min(REPLAY_SPEEDS.length - 1, base + 1) : Math.max(0, base - 1);
        s.replay.setSpeed(REPLAY_SPEEDS[next]);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
}
