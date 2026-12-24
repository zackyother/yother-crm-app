import { after, NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabase-server";
import { DOC_BUCKET } from "@/lib/documents";

// Opens one document from a deal's private folder. The database's access rules decide who gets the
// row (Zack, or a client on that deal when the file is shared with them); the file itself is handed
// over as a signed link that stops working after 60 seconds, so nothing is ever public.
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return NextResponse.redirect(new URL("/login", req.url));
  if (!/^[0-9a-f-]{36}$/i.test(id)) return new NextResponse("Not found", { status: 404 });

  const { data: doc } = await sb.from("deal_documents").select("storage_path,file_name,status").eq("id", id).maybeSingle();
  if (!doc || doc.status !== "ready") return new NextResponse("That document isn't available.", { status: 404 });

  const download = new URL(req.url).searchParams.has("download") ? doc.file_name : undefined;
  const { data, error } = await sb.storage.from(DOC_BUCKET).createSignedUrl(doc.storage_path, 60, { download });
  if (error || !data) return new NextResponse("That document isn't available.", { status: 404 });
  // Counted for Zack's Client activity view (his own opens are skipped by the database).
  after(async () => { await sb.rpc("log_client_activity", { p_action: "document", p_ref: id }).then(() => undefined, () => undefined); });
  return NextResponse.redirect(data.signedUrl, { headers: { "Cache-Control": "no-store" } });
}
