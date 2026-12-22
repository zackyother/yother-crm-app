import AppleIcon from "../apple-icon";
import { contactCardOn } from "@/lib/staging";

// "Save Zack's contact" (Zack, Dec 22): a contact card the phone opens straight into Contacts, so
// texts from either number show up as Zack Yother Real Estate. Public on purpose: it holds only
// Zack's own business details, nothing about the client.

const fold = (line: string) => {
  // vCard lines over 75 octets are folded with CRLF + space.
  const out: string[] = [];
  for (let i = 0; i < line.length; i += 74) out.push((i ? " " : "") + line.slice(i, i + 74));
  return out.join("\r\n");
};

export async function GET(req: Request) {
  if (!contactCardOn()) return new Response("Not found", { status: 404 });
  const origin = new URL(req.url).origin;
  let photo = "";
  try {
    const png = Buffer.from(await AppleIcon().arrayBuffer()).toString("base64");
    photo = fold(`PHOTO;ENCODING=b;TYPE=PNG:${png}`);
  } catch { /* the card still works without a picture */ }
  const lines = [
    "BEGIN:VCARD",
    "VERSION:3.0",
    "N:Yother;Zack;;;Real Estate",
    "FN:Zack Yother Real Estate",
    "ORG:Capstone Realty",
    "TITLE:Real estate agent",
    "item1.TEL;TYPE=CELL,VOICE,pref:+12567835077",
    "item1.X-ABLabel:Mobile",
    "item2.TEL;TYPE=CELL,MSG:+12568645886",
    "item2.X-ABLabel:Texts",
    "ADR;TYPE=WORK:;;103 Oakwood Avenue;Huntsville;AL;35801;USA",
    `URL:${origin}`,
    "NOTE:Your real estate agent. Updates and sign-in codes come from the Texts number. Call or text the Mobile number anytime.",
    photo,
    "END:VCARD",
  ].filter(Boolean);
  return new Response(lines.join("\r\n") + "\r\n", {
    headers: {
      "Content-Type": "text/vcard; charset=utf-8",
      "Content-Disposition": 'inline; filename="Zack-Yother-Real-Estate.vcf"',
      "Cache-Control": "public, max-age=3600",
    },
  });
}
