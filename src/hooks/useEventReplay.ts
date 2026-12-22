import { useEffect, useMemo, useState } from "react";

import { analyzeQuake, replayPhase, type EventMetrics, type ReplayPhase } from "@/domain/eventAnalysis";
import type { Quake } from "@/lib/status";

export const REPLAY_SPEEDS = [1, 2, 5, 10, 20] as const;

interface ReplayState {
  eventId: string | null;
  elapsedSec: number;
  playing: boolean;
  speed: number;
}

interface Args {
  eventId: string | null;
  quake: Quake | null;
  homeLat: number;
  homeLon: number;
  nowMs: number;
}

export interface EventReplay {
  active: boolean;
  activeEventId: string | null;
  elapsedSec: number;
  durationSec: number;
  progress: number;
  playing: boolean;
  speed: number;
  metrics: EventMetrics | null;
  phase: ReplayPhase | null;
  play: () => void;
  pause: () => void;
  toggle: () => void;
  restart: () => void;
  seek: (sec: number) => void;
  setSpeed: (speed: number) => void;
}

/**
 * Deterministic replay clock for the selected event. State is tagged with the
 * event id so selecting another quake implicitly resets without an effect-based
 * setState cascade; the interval only runs while playing.
 */
export function useEventReplay({ eventId, quake, homeLat, homeLon, nowMs }: Args): EventReplay {
  const [state, setState] = useState<ReplayState>({
    eventId: null,
    elapsedSec: 0,
    playing: false,
    speed: 5,
  });

  const metrics = useMemo(
    () => (quake ? analyzeQuake(quake, homeLat, homeLon, nowMs) : null),
    [quake, homeLat, homeLon, nowMs],
  );
  const durationSec = metrics?.replayDurationSec ?? 30;
  const isCurrent = !!eventId && state.eventId === eventId;
  const elapsedSec = isCurrent ? Math.min(state.elapsedSec, durationSec) : 0;
  const playing = isCurrent && state.playing && elapsedSec < durationSec;

  useEffect(() => {
    if (!eventId || !isCurrent || !state.playing) return;
    let last = performance.now();
    const timer = window.setInterval(() => {
      const now = performance.now();
      const dt = Math.min(0.25, (now - last) / 1000);
      last = now;
      setState((prev) => {
        if (prev.eventId !== eventId || !prev.playing) return prev;
        const next = prev.elapsedSec + dt * prev.speed;
        if (next >= durationSec) return { ...prev, elapsedSec: durationSec, playing: false };
        return { ...prev, elapsedSec: next };
      });
    }, 50);
    return () => window.clearInterval(timer);
  }, [eventId, isCurrent, state.playing, durationSec]);

  const withCurrent = (prev: ReplayState, patch: Partial<ReplayState>): ReplayState => {
    const base =
      eventId && prev.eventId === eventId
        ? prev
        : { ...prev, eventId: eventId ?? prev.eventId, elapsedSec: 0, playing: false };
    return { ...base, ...patch };
  };

  const play = () => {
    if (!eventId || !quake) return;
    setState((prev) => {
      const atEnd = prev.eventId === eventId && prev.elapsedSec >= durationSec;
      return withCurrent(prev, {
        elapsedSec: atEnd ? 0 : prev.eventId === eventId ? prev.elapsedSec : 0,
        playing: true,
      });
    });
  };

  const pause = () => {
    setState((prev) => (eventId && prev.eventId === eventId ? { ...prev, playing: false } : prev));
  };

  const toggle = () => {
    if (playing) pause();
    else play();
  };

  const restart = () => {
    if (!eventId || !quake) return;
    setState((prev) => withCurrent(prev, { elapsedSec: 0, playing: true }));
  };

  const seek = (sec: number) => {
    if (!eventId || !quake) return;
    const clamped = Math.max(0, Math.min(durationSec, sec));
    setState((prev) =>
      withCurrent(prev, {
        elapsedSec: clamped,
        playing: clamped >= durationSec ? false : prev.eventId === eventId ? prev.playing : false,
      }),
    );
  };

  const setSpeed = (speed: number) => {
    const safe = Number.isFinite(speed) && speed > 0 ? Math.min(40, Math.max(0.5, speed)) : 1;
    setState((prev) => (eventId ? withCurrent(prev, { speed: safe }) : { ...prev, speed: safe }));
  };

  return {
    active: !!eventId,
    activeEventId: isCurrent ? eventId : null,
    elapsedSec,
    durationSec,
    progress: durationSec > 0 ? Math.min(1, elapsedSec / durationSec) : 0,
    playing,
    speed: state.speed,
    metrics,
    phase: metrics ? replayPhase(elapsedSec, metrics) : null,
    play,
    pause,
    toggle,
    restart,
    seek,
    setSpeed,
  };
}
