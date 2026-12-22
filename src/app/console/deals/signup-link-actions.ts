"use server";
import { randomBytes } from "crypto";
import { requireAgent } from "@/lib/supabase-server";
import { PORTAL_LINK } from "@/lib/text-context";

// Gives a contact their personal sign-up link token (once; later taps reuse it) and returns the link.
export async function signupLinkFor(contactId: string): Promise<{ url: string } | { error: string }> {
  const { sb, agent } = await requireAgent();
  if (!agent) return { error: "Not allowed" };
  const { data: c } = await sb.from("contacts").select("id, phone, signup_token").eq("id", contactId).maybeSingle();
  if (!c) return { error: "Contact not found" };
  if ((c.phone ?? "").replace(/\D/g, "").length < 10) return { error: "Add a cell to their contact card first" };
  let token = c.signup_token as string | null;
  if (!token) {
    token = randomBytes(18).toString("base64url");
    const { error } = await sb.from("contacts").update({ signup_token: token }).eq("id", contactId);
    if (error) return { error: "Couldn't make the link just now. Try again." };
  }
  return { url: `${PORTAL_LINK}/text-signup/${token}` };
}
