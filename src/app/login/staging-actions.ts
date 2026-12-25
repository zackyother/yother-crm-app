"use server";
import { redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase-server";
import { isStaging } from "@/lib/staging";

// Staging only: sign in as the sample owner or the sample client without a texted code.
// Refuses everywhere else, including the live site and any copy pointed at the real database.
export async function stagingSignIn(form: FormData) {
  if (!isStaging()) throw new Error("Not available");
  const asClient = form.get("as") === "client";
  const password = asClient ? process.env.STAGING_CLIENT_PASSWORD : process.env.STAGING_OWNER_PASSWORD;
  if (!password) throw new Error("Staging sign-in isn't set up");
  const sb = await supabaseServer();
  const { error } = await sb.auth.signInWithPassword({
    email: asClient ? "client@staging.invalid" : "owner@staging.invalid",
    password,
  });
  if (error) throw new Error("Staging sign-in failed");
  // Each tap starts like a brand new client, so the assistant's note and sparkle can be seen again.
  await sb.auth.updateUser({ data: { assistant: null, assistant_used: null, assistant_tip_homes: null, assistant_tip_deal: null } }).catch(() => undefined);
  redirect(asClient ? "/deal" : "/console");
}
