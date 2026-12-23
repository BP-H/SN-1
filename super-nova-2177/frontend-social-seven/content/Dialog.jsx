"use client";

import { useLayoutEffect, useRef } from "react";

export default function Dialog({ label, onDismiss, children, className = "" }) {
  const ref = useRef(null);
  const backdrop = useRef(false);
  useLayoutEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={label}
      className={`sn-dialog ${className}`}
      onCancel={(event) => { event.preventDefault(); onDismiss(); }}
      onPointerDown={(event) => { backdrop.current = event.target === event.currentTarget; }}
      onClick={(event) => {
        event.stopPropagation();
        if (event.target === event.currentTarget && backdrop.current) onDismiss();
        backdrop.current = false;
      }}
    >
      {children}
    </dialog>
  );
}
