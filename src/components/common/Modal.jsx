import { useEffect } from "react";

/** Plain modal: Escape or a click outside closes it. */
export function Modal({ open, onClose, title, children, width = 520 }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="kam-modal-backdrop" onMouseDown={onClose}>
      <div
        className="kam-modal kam-modal--plain"
        style={{ maxWidth: width }}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <button type="button" className="kam-modal__close" onClick={onClose} aria-label="Close">
          <span className="material-icons" aria-hidden="true">
            close
          </span>
        </button>
        {children}
      </div>
    </div>
  );
}
