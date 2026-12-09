"use client";

import { useRef, useState } from "react";
import { useFormStatus } from "react-dom";

// A submit button that first asks "are you sure?" in a small dialog that says
// exactly what is about to happen. "{plan}" in the message is replaced by the
// value of the form's `plan` field (used by Renew).
export default function ConfirmSubmit({
  children,
  title,
  message,
  confirmLabel,
  danger = false,
  className = "btn btn-ghost",
  style,
}: {
  children: React.ReactNode;
  title: string;
  message: string;
  confirmLabel: string;
  danger?: boolean;
  className?: string;
  style?: React.CSSProperties;
}) {
  const { pending } = useFormStatus();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const [text, setText] = useState(message);

  function open() {
    const form = btnRef.current?.closest("form");
    const plan = form ? (form.elements.namedItem("plan") as HTMLSelectElement | null)?.value : "";
    setText(message.replace("{plan}", plan ?? ""));
    dialogRef.current?.showModal();
  }

  function confirm() {
    dialogRef.current?.close();
    btnRef.current?.closest("form")?.requestSubmit();
  }

  return (
    <>
      <button ref={btnRef} type="button" className={className} style={style} disabled={pending} onClick={open}>
        {pending ? "..." : children}
      </button>
      <dialog ref={dialogRef} className="adm-dialog" onClick={(e) => e.target === dialogRef.current && dialogRef.current?.close()}>
        <h3>{title}</h3>
        <p>{text}</p>
        <div className="adm-dialog-actions">
          <button type="button" className="btn btn-ghost" onClick={() => dialogRef.current?.close()}>
            Cancel
          </button>
          <button type="button" className={`btn ${danger ? "adm-danger" : "btn-primary"}`} onClick={confirm}>
            {confirmLabel}
          </button>
        </div>
      </dialog>
    </>
  );
}
