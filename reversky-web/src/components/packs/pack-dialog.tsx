"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";
import styles from "./pack-ui.module.css";

export function PackDialog({
  labelledBy, describedBy, className = "", subtle = false, purchase = false, onClose, children,
}: {
  labelledBy: string;
  describedBy?: string;
  className?: string;
  subtle?: boolean;
  purchase?: boolean;
  onClose: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);

  useLayoutEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    const previous = document.activeElement;
    dialog.showModal();
    return () => {
      if (dialog.open) dialog.close();
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus({ preventScroll: true });
    };
  }, []);

  return (
    <dialog
      aria-describedby={describedBy}
      aria-labelledby={labelledBy}
      className={`${styles.dialog} ${className}`}
      data-purchase={purchase}
      data-subtle={subtle}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      ref={ref}
    >
      {children}
    </dialog>
  );
}
