import { NextResponse } from "next/server";
import { requireAgent } from "@/lib/supabase-server";
import { canText, toE164, twilioClient } from "@/lib/texting";

// Zack sends one text to one contact from the console. Only the signed-in agent can call this,
// and only to a contact who opted in. Twilio's Messaging Service handles RCS with SMS fallback.
export async function POST(req: Request) {
  const { sb, agent } = await requireAgent();
  if (!agent) return NextResponse.json({ error: "Not allowed" }, { status: 403 });

  const { contactId, body, mediaUrl } = await req.json();
  if (!contactId || !body?.trim()) return NextResponse.json({ error: "Missing contact or text" }, { status: 400 });

  const { data: c } = await sb.from("contacts")
    .select("id, phone, sms_opted_in_at, sms_opted_out_at").eq("id", contactId).single();
  if (!c || !canText(c)) return NextResponse.json({ error: "This contact hasn't opted in to texts" }, { status: 409 });
  const to = toE164(c.phone!);
  if (!to) return NextResponse.json({ error: "Phone number looks wrong" }, { status: 400 });

  // Sent through the Messaging Service, so once an approved RCS sender is added to that
  // service, Twilio tries RCS first and falls back to SMS by itself. Rich cards later go
  // through a Content Template (contentSid + contentVariables) on this same call.
  const msg = await twilioClient().messages.create({
    messagingServiceSid: process.env.TWILIO_MESSAGING_SERVICE_SID!,
    to,
    body,
    ...(mediaUrl ? { mediaUrl: [mediaUrl] } : {}),
    statusCallback: `${process.env.APP_URL}/api/twilio/inbound?status=1`,
  });

  await sb.from("messages").insert({
    contact_id: c.id, direction: "out", body, media_url: mediaUrl ?? null,
    twilio_sid: msg.sid, status: msg.status, approved_by_agent: true,
  });
  await sb.from("touches").insert({ contact_id: c.id, happened_on: new Date().toISOString().slice(0, 10), kind: "text", note: body.slice(0, 200) });
  await sb.from("contacts").update({ last_touch: new Date().toISOString().slice(0, 10) }).eq("id", c.id);

  return NextResponse.json({ ok: true, sid: msg.sid });
}
