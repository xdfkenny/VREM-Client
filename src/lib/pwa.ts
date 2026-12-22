/**
 * PWA runtime for the browser build of VREM EEW (GQ-Client).
 * Desktop builds run in Tauri with the OS webview and never call this module.
 */
import { isTauri } from "@/lib/status";

export interface PwaSnapshot {
  supported: boolean;
  online: boolean;
  standalone: boolean;
  installAvailable: boolean;
  updateReady: boolean;
}

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

let snapshot: PwaSnapshot = {
  supported: false,
  online: true,
  standalone: false,
  installAvailable: false,
  updateReady: false,
};
const listeners = new Set<() => void>();
let started = false;
let deferredPrompt: BeforeInstallPromptEvent | null = null;
let waitingWorker: ServiceWorker | null = null;
let reloading = false;

function emit(patch: Partial<PwaSnapshot>): void {
  const next = { ...snapshot, ...patch };
  if (
    next.supported === snapshot.supported &&
    next.online === snapshot.online &&
    next.standalone === snapshot.standalone &&
    next.installAvailable === snapshot.installAvailable &&
    next.updateReady === snapshot.updateReady
  ) {
    return;
  }
  snapshot = next;
  listeners.forEach((fn) => {
    try {
      fn();
    } catch {
      /* ignore listener errors */
    }
  });
}

export function getPwaSnapshot(): PwaSnapshot {
  return snapshot;
}

export function subscribePwa(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function standaloneDisplay(): boolean {
  if (typeof window === "undefined") return false;
  return (
    window.matchMedia?.("(display-mode: standalone)").matches ||
    (window.navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

export function initPwa(): void {
  if (started || typeof window === "undefined" || isTauri()) return;
  started = true;
  const supported =
    "serviceWorker" in navigator && (window.isSecureContext || ["localhost", "127.0.0.1"].includes(location.hostname));
  emit({ supported, online: navigator.onLine, standalone: standaloneDisplay() });
  window.addEventListener("online", () => emit({ online: true }));
  window.addEventListener("offline", () => emit({ online: false }));
  window
    .matchMedia?.("(display-mode: standalone)")
    .addEventListener?.("change", () => emit({ standalone: standaloneDisplay() }));
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    deferredPrompt = event as BeforeInstallPromptEvent;
    emit({ installAvailable: true });
  });
  window.addEventListener("appinstalled", () => {
    deferredPrompt = null;
    emit({ installAvailable: false });
  });
  if (!supported || !import.meta.env.PROD) return;

  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (!reloading) return;
    reloading = false;
    location.reload();
  });
  const base = import.meta.env.BASE_URL.endsWith("/") ? import.meta.env.BASE_URL : `${import.meta.env.BASE_URL}/`;
  void navigator.serviceWorker
    .register(`${base}sw.js`, { scope: base })
    .then((reg) => {
      const markUpdate = (worker: ServiceWorker) => {
        waitingWorker = worker;
        emit({ updateReady: true });
      };
      if (reg.waiting && navigator.serviceWorker.controller) markUpdate(reg.waiting);
      reg.addEventListener("updatefound", () => {
        const worker = reg.installing;
        worker?.addEventListener("statechange", () => {
          if (worker.state === "installed" && navigator.serviceWorker.controller) markUpdate(worker);
        });
      });
      void reg.update().catch(() => {});
    })
    .catch(() => {});
}

export async function promptPwaInstall(): Promise<void> {
  const event = deferredPrompt;
  if (!event) return;
  deferredPrompt = null;
  try {
    await event.prompt();
    await event.userChoice;
  } finally {
    emit({ installAvailable: false });
  }
}

export function applyPwaUpdate(): void {
  if (!waitingWorker) {
    location.reload();
    return;
  }
  reloading = true;
  waitingWorker.postMessage({ type: "SKIP_WAITING" });
}
