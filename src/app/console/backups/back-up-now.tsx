"use client";
import { useState, useTransition } from "react";
import { backUpNow } from "./actions";

export function BackUpNow({ disabled }: { disabled?: boolean }) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; message: string } | null>(null);
  return (
    <div className="bk-now">
      <button type="button" disabled={disabled || pending} onClick={() => start(async () => setMsg(await backUpNow()))}>
        {pending ? "Backing up…" : "Back up now"}
      </button>
      {msg && <p className={msg.ok ? "bk-ok" : "err"} role="status">{msg.message}</p>}
    </div>
  );
}
