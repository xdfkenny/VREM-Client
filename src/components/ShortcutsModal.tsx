import { IconClose } from "@/components/icons";

interface Props {
  open: boolean;
  onClose: () => void;
}

const GROUPS: Array<{ title: string; rows: Array<{ keys: string[]; label: string }> }> = [
  {
    title: "Navegación",
    rows: [
      { keys: ["⌘", "K"], label: "Abrir búsqueda y comandos" },
      { keys: ["/"], label: "Abrir búsqueda y comandos" },
      { keys: ["M"], label: "Mostrar u ocultar explorador" },
      { keys: ["I"], label: "Mostrar u ocultar inspector" },
      { keys: ["W"], label: "Vista regional del mapa" },
      { keys: ["H"], label: "Centrar en casa" },
      { keys: ["L"], label: "Mostrar u ocultar leyenda" },
    ],
  },
  {
    title: "Alertas y reproducción",
    rows: [
      { keys: ["Espacio"], label: "Reproducir o pausar el evento seleccionado" },
      { keys: ["R"], label: "Reiniciar la reproducción desde el origen" },
      { keys: ["[", "]"], label: "Bajar o subir velocidad de reproducción" },
      { keys: ["T"], label: "Iniciar o detener el simulacro" },
      { keys: ["C"], label: "Activar o pausar el modo cinemático" },
      { keys: ["S"], label: "Silenciar o activar el audio hablado" },
      { keys: ["Esc"], label: "Cerrar modal, cancelar selección o salir de modo" },
      { keys: ["?"], label: "Abrir esta guía de atajos" },
    ],
  },
];

/** Keyboard shortcut reference modal. */
export function ShortcutsModal({ open, onClose }: Props) {
  if (!open) return null;
  return (
    <div className="modal-backdrop shortcuts-backdrop" onClick={onClose} role="presentation">
      <section
        className="shortcuts-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="shortcuts-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-head">
          <div className="modal-head-title">
            <h2 id="shortcuts-title">Atajos de teclado</h2>
            <span>Opera la consola sin soltar el teclado</span>
          </div>
          <button type="button" className="ghost icon-btn" onClick={onClose} aria-label="Cerrar atajos">
            <IconClose />
          </button>
        </div>
        <div className="shortcuts-grid">
          {GROUPS.map((group) => (
            <div className="shortcuts-group" key={group.title}>
              <h3>{group.title}</h3>
              <ul>
                {group.rows.map((row) => (
                  <li key={row.label + row.keys.join("")}>
                    <span>{row.label}</span>
                    <span className="shortcut-keys">
                      {row.keys.map((key) => (
                        <kbd key={key}>{key}</kbd>
                      ))}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <div className="shortcuts-foot">
          <span>
            <b>VREM-Client</b> · consola sísmica
          </span>
          <span>Datos comunitarios · no oficial</span>
        </div>
      </section>
    </div>
  );
}
