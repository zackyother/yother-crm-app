import type { SupabaseClient } from "@supabase/supabase-js";

// Makes sure one client has their own sign-in, tied to their contact card, so the texted or emailed
// code they ask for on /login works and shows them only their own deals. Each person gets their own
// login: a phone or email already used by someone else is never shared.
// When the number on their card has changed, their sign-in moves to the new one and the old number
// stops working. A number that already signs in someone else is never taken over.
// Needs the server's service key (live site only). Returns the login id or a plain reason.
export async function ensureClientLogin(
  admin: SupabaseClient,
  contactId: string,
  phone: string | null,
  email: string | null,
): Promise<{ userId: string } | { error: string }> {
  const { data: found, error: findError } = await admin.rpc("find_auth_user", { p_phone: phone, p_email: email });
  if (findError) return { error: "Couldn't check existing sign-ins just now. Try again." };
  const ids = [...new Set(((found ?? []) as { id: string }[]).map((u) => u.id))];
  if (ids.length > 1) return { error: "Their phone and email belong to two different sign-ins. Check the contact card." };

  // The sign-ins this contact already has, with the phone each one uses (Supabase keeps it without the +).
  const digits = (p?: string | null) => (p ?? "").replace(/\D/g, "");
  const { data: linked, error: linkedError } = await admin.from("profiles").select("id").eq("contact_id", contactId).eq("role", "client");
  if (linkedError) return { error: "Couldn't check existing sign-ins just now. Try again." };
  const theirs: { id: string; phone: string }[] = [];
  for (const { id } of (linked ?? []) as { id: string }[]) {
    const { data, error } = await admin.auth.admin.getUserById(id);
    if (error || !data.user) return { error: "Couldn't check existing sign-ins just now. Try again." };
    theirs.push({ id, phone: digits(data.user.phone) });
  }

  // Nobody signs in with the new number or email yet: it goes on the sign-in they have, not a second one.
  let userId: string | undefined = ids[0] ?? (theirs.find((t) => t.phone) ?? theirs[0])?.id;
  if (userId) {
    // A failed read must stop here: taken for "nobody's yet", it would hand this contact someone else's
    // sign-in, or turn Zack's own into a client's.
    const { data: profile, error: whoseError } = await admin.from("profiles").select("role, contact_id").eq("id", userId).maybeSingle();
    if (whoseError) return { error: "Couldn't check existing sign-ins just now. Try again." };
    if (profile?.role === "agent") return { error: "That phone or email is your own sign-in." };
    if (profile && profile.contact_id && profile.contact_id !== contactId) {
      // Someone who made their own account (a "Client page sign-up" Lead) and is now being invited
      // to a deal under the contact Zack already had: move their login, hearts and searches over.
      const moved = await moveSelfSignup(admin, profile.contact_id as string, contactId);
      if (!moved) return { error: "That phone or email already signs in for another contact." };
    }
    // The phone follows the card. An email is only added when there is none, since people may have signed up with their own.
    const { data: now, error: nowError } = await admin.auth.admin.getUserById(userId);
    if (nowError || !now.user) return { error: "Couldn't check existing sign-ins just now. Try again." };
    const patch: Record<string, unknown> = {};
    if (phone && digits(now.user.phone) !== digits(phone)) { patch.phone = phone; patch.phone_confirm = true; }
    if (email && !now.user.email) { patch.email = email; patch.email_confirm = true; }
    if (Object.keys(patch).length) {
      const { error } = await admin.auth.admin.updateUserById(userId, patch);
      if (error) return { error: patch.phone && now.user.phone ? "Couldn't move their sign-in to the new number. The old number still works. Try again." : "Couldn't update their sign-in just now. Try again." };
    }
  } else {
    const { data, error } = await admin.auth.admin.createUser({
      ...(phone ? { phone, phone_confirm: true } : {}),
      ...(email ? { email, email_confirm: true } : {}),
      app_metadata: { role: "client" },
    });
    if (error || !data.user) return { error: "Couldn't make their sign-in just now. Try again." };
    userId = data.user.id;
  }

  const { error: profileError } = await admin.from("profiles").upsert({ id: userId, role: "client", contact_id: contactId });
  if (profileError) return { error: "Couldn't link their sign-in to the contact card." };
  // Any other sign-in of theirs on an old number no longer opens their page. Nothing they saved is lost:
  // it's kept with the contact, not the sign-in.
  const old = phone ? theirs.filter((t) => t.id !== userId && t.phone && t.phone !== digits(phone)).map((t) => t.id) : [];
  if (old.length) {
    const { error } = await admin.from("profiles").update({ contact_id: null }).in("id", old);
    if (error) return { error: "Their old number can still sign in. Try again." };
  }
  return { userId };
}

// Moves a self-made account's login and home-search activity to the contact Zack invited.
// Only when the old card is a self sign-up Lead that isn't on any deal; otherwise does nothing.
async function moveSelfSignup(admin: SupabaseClient, fromContact: string, toContact: string): Promise<boolean> {
  const [{ data: from, error: fromError }, { count, error: dealsError }] = await Promise.all([
    admin.from("contacts").select("source").eq("id", fromContact).maybeSingle(),
    admin.from("deal_clients").select("deal_id", { count: "exact", head: true }).eq("contact_id", fromContact),
  ]);
  if (fromError || dealsError) return false;
  if (from?.source !== "Client page sign-up" || (count ?? 0) > 0) return false;
  const { data: reactions, error: heartsError } = await admin.from("listing_reactions").select("listing_key, reaction, note, created_at").eq("contact_id", fromContact);
  if (heartsError) return false; // the next lines clear the old card, so never without what was on it
  if (reactions?.length) {
    const { error } = await admin.from("listing_reactions").upsert(reactions.map((r) => ({ ...r, contact_id: toContact })), { ignoreDuplicates: true });
    if (error) return false;
  }
  await admin.from("listing_reactions").delete().eq("contact_id", fromContact);
  await admin.from("saved_searches").update({ contact_id: toContact }).eq("contact_id", fromContact);
  const { data: state } = await admin.from("home_search_state").select("criteria, view, updated_at").eq("contact_id", fromContact).maybeSingle();
  if (state) {
    await admin.from("home_search_state").upsert({ ...state, contact_id: toContact }, { ignoreDuplicates: true });
    await admin.from("home_search_state").delete().eq("contact_id", fromContact);
  }
  await admin.from("home_questions").update({ contact_id: toContact }).eq("contact_id", fromContact);
  await admin.from("touches").insert({ contact_id: fromContact, happened_on: new Date().toISOString().slice(0, 10), kind: "note", note: "Their login moved to the contact on their deal when Zack sent the deal invite." });
  return true;
}
