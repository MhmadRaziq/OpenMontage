import { ReactNode } from "react";
import { useEffect, useRef } from "react";

export type ModalVariant = "default" | "alert" | "confirm";

export interface ModalProps {
  children: ReactNode;
  variant?: ModalVariant;
  closeLabel?: string;
  "aria-label"?: string;
  "data-testid"?: string;
  className?: string;
}

export function Modal({
  children,
  variant = "default",
  className,
}: ModalProps) {
  const variantClasses: Record<ModalVariant, string> = {
    default: "workspace-dialog default",
    alert: "workspace-dialog alert",
    confirm: "workspace-dialog confirm",
  };

  const fullClass = `${variantClasses[variant as ModalVariant] || ""} ${className}`.trim();


  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    // Progressive enhancement: showModal only if supported (WebKit fallback)
    if (typeof dialog.showModal === "function") {
      try {
        dialog.showModal();
        const closeBtn = dialog.querySelector('button');
        if (closeBtn) closeBtn.focus();
      } catch {
        dialog.setAttribute("open", "");
      }
    } else {
      dialog.setAttribute("open", "");
    }
    return () => {
      if (dialog && typeof dialog.close === "function") {
        try { dialog.close(); } catch { /* ignore */ }
      }
    };
  }, []);

  return (
    <div className={fullClass}>
      <dialog ref={dialogRef} className="modal-box" onCancel={() => {}} aria-labelledby="dialog-title">
        {children}
      </dialog>
    </div>
  );
}
