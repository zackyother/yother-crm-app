import { cache } from "react";
import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";

// One client per page: every part of a page shares it, so a sign-in due for renewal is renewed once.
export const supabaseServer = cache(async () => {
  const store = await cookies();
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => store.getAll(),
        setAll: (list) => {
          try { list.forEach(({ name, value, options }) => store.set(name, value, options)); } catch {}
        },
      },
    }
  );
});

// Server-only admin client, used by the Twilio webhook. Never sent to a browser.
export function supabaseAdmin() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false },
  });
}

export const requireAgent = cache(async () => {
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return { sb, user: null, agent: false };
  const { data } = await sb.from("profiles").select("role").eq("id", user.id).single();
  return { sb, user, agent: data?.role === "agent" };
});

// A read that failed isn't the same as nothing there. Without this, a client would be told "no offers
// yet" when the database was only slow to answer. The error page says so and offers to try again.
type Answer<T> = { data: T; error: { message: string } | null };
export const must = <T>(r: Answer<T>): T => { if (r.error) throw new Error(`Database: ${r.error.message}`); return r.data; };
export const need = async <T>(q: PromiseLike<Answer<T>>): Promise<T> => must(await q);

// Whose sign-in cookie this is, read without a trip to the sign-in service. It decides nothing: it lets
// a page ask for that person's own rows while signedIn() checks them, and the database checks the
// sign-in itself on every question. Null when nobody is signed in.
export const signInCookie = cache(async (): Promise<string | null> => {
  const { data: { session } } = await (await supabaseServer()).auth.getSession();
  try { return JSON.parse(Buffer.from(session!.access_token.split(".")[1], "base64url").toString()).sub ?? null; } catch { return null; }
});

// The signed-in person and their own profile row, asked for together and once per page.
export const signedIn = cache(async () => {
  const sb = await supabaseServer(), id = await signInCookie();
  if (!id) return { sb, user: null, me: null };
  const [{ data: { user } }, row] = await Promise.all([sb.auth.getUser(), sb.from("profiles").select("role,contact_id").eq("id", id).maybeSingle()]);
  if (user?.id !== id) return { sb, user: null, me: null };
  return { sb, user, me: must(row) as { role: string; contact_id: string | null } | null };
});
