import { useEffect, useRef } from "react";

/** Small confirmation modal. */
export function ConfirmDialog({ open, title, children, confirmLabel, tone = "primary", busy, confirmDisabled = false, autoFocusConfirm = true, onConfirm, onCancel }) {
  const confirmRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    if (autoFocusConfirm) confirmRef.current?.focus();
    const onKey = (e) => {
      if (e.key === "Escape") onCancel();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onCancel, autoFocusConfirm]);

  if (!open) return null;

  return (
    <div className="kam-modal-backdrop" onMouseDown={onCancel}>
      <div
        className="kam-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="kam-confirm-title"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <h2 id="kam-confirm-title" className="kam-modal__title">
          {title}
        </h2>
        <div className="kam-modal__body">{children}</div>
        <div className="kam-modal__actions">
          <button type="button" className="btn kam-btn-ghost" onClick={onCancel} disabled={busy}>
            Cancel
          </button>
          <button
            ref={confirmRef}
            type="button"
            className={`btn ${tone === "danger" ? "kam-btn-danger" : "kam-btn-primary"}`}
            onClick={onConfirm}
            disabled={busy || confirmDisabled}
          >
            {busy ? "Saving…" : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
