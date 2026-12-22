import { useState, useSyncExternalStore } from "react";

import { applyPwaUpdate, getPwaSnapshot, promptPwaInstall, subscribePwa } from "@/lib/pwa";

function usePwa() {
  return useSyncExternalStore(subscribePwa, getPwaSnapshot, getPwaSnapshot);
}

/** Install / offline / update controls for the installable browser build. */
export function PwaOverlay() {
  const pwa = usePwa();
  const [busy, setBusy] = useState(false);
  if (!pwa.supported && !pwa.installAvailable) return null;

  if (pwa.updateReady) {
    return (
      <div className="pwa-toast" role="status" aria-live="polite">
        <div>
          <strong>Nueva versión lista</strong>
          <span>La actualización se aplica al recargar.</span>
        </div>
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            setBusy(true);
            applyPwaUpdate();
          }}
        >
          Actualizar
        </button>
      </div>
    );
  }
  if (!pwa.online) {
    return (
      <div className="pwa-toast is-warn" role="status" aria-live="polite">
        <div>
          <strong>Sin conexión</strong>
          <span>Se muestra la última interfaz guardada.</span>
        </div>
      </div>
    );
  }
  if (pwa.installAvailable && !pwa.standalone) {
    return (
      <button
        type="button"
        className="pwa-install"
        onClick={() => void promptPwaInstall()}
        title="Instalar VREM EEW como aplicación"
      >
        Instalar app
      </button>
    );
  }
  return null;
}
