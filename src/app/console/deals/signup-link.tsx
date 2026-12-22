"use client";
import { useState } from "react";
import { signupLinkFor } from "./signup-link-actions";

// "Sign-up link" next to each client on a deal: their personal text sign-up page, to paste into
// the invite Zack texts from his own phone.
export function SignupLink({ contactId, hasCell }: { contactId: string; hasCell: boolean }) {
  const [url, setUrl] = useState<string | null>(null);
  const [msg, setMsg] = useState("");
  if (!hasCell) return <span className="muted">Add a cell to get their sign-up link</span>;
  async function get() {
    setMsg("");
    const r = await signupLinkFor(contactId);
    if ("error" in r) return setMsg(r.error);
    setUrl(r.url);
    try { await navigator.clipboard.writeText(r.url); setMsg("Copied"); } catch { setMsg("Select and copy the link"); }
  }
  return url ? (
    <span className="signup-link">
      <input readOnly value={url} onFocus={(e) => e.currentTarget.select()} aria-label="Personal sign-up link" />
      <button type="button" className="link" onClick={async () => { try { await navigator.clipboard.writeText(url); setMsg("Copied"); } catch { setMsg("Select and copy the link"); } }}>Copy</button>
      {msg && <span className="muted">{msg}</span>}
    </span>
  ) : (
    <span><button type="button" className="link" onClick={get}>Copy sign-up link</button>{msg && <span className="muted"> {msg}</span>}</span>
  );
}
