// Text length and wording helpers, shared by the console composer and the send route.

// Characters a plain SMS can carry (GSM-7). One character outside this set (a curly quote,
// an em dash, an emoji) switches the whole text to a mode that fits only 70 characters a part.
const GSM = "@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ !\"#¤%&'()*+,-./0123456789:;<=>?¡ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÑÜ§¿abcdefghijklmnopqrstuvwxyzäöñüà";
const GSM_EXT = "^{}\\[~]|€";

// Swap the usual phone and word-processor characters for plain ones, so texts stay cheap.
export function plainText(body: string) {
  return body
    .replace(/[\u2018\u2019\u201B\u2032]/g, "'")
    .replace(/[\u201C\u201D\u201F\u2033]/g, '"')
    .replace(/[\u2013\u2014\u2212]/g, "-")
    .replace(/\u2026/g, "...")
    .replace(/[\u00A0\u2009\u202F]/g, " ")
    .replace(/\u2022/g, "-");
}

export function segmentInfo(body: string) {
  let gsm = true, units = 0;
  for (const ch of body) {
    if (GSM.includes(ch)) units += 1;
    else if (GSM_EXT.includes(ch)) units += 2;
    else { gsm = false; break; }
  }
  if (!gsm) {
    const len = [...body].reduce((a, ch) => a + (ch.codePointAt(0)! > 0xffff ? 2 : 1), 0);
    return { encoding: "unicode" as const, length: len, segments: len <= 70 ? 1 : Math.ceil(len / 67), perSegment: len <= 70 ? 70 : 67 };
  }
  return { encoding: "plain" as const, length: units, segments: units <= 160 ? 1 : Math.ceil(units / 153), perSegment: units <= 160 ? 160 : 153 };
}

export const STOP_FOOTER = "Reply STOP to opt out.";

export function firstName(name?: string | null) {
  const n = (name ?? "").replace(/^Sample:\s*/i, "").trim();
  return n.split(/\s+/)[0] || "there";
}

// Short street form for texts: "123 Maple Ridge Dr" instead of the full address with city.
export function shortAddress(address?: string | null) {
  return (address ?? "").split(",")[0].trim() || "your home";
}

export type TemplateContext = {
  first: string; address: string; link: string; update?: string | null;
  nextStep?: string | null; deadline?: string | null; kind?: "buy" | "sell";
  reach?: string | null;          // "486 views and 14 saves this week, up 12% from the week before"
};

export type Template = { key: string; label: string; forKind?: "buy" | "sell"; build: (c: TemplateContext) => string };

// Starting points for the texts clients get most. Zack edits before anything is sent.
export const TEMPLATES: Template[] = [
  {
    key: "welcome", label: "Welcome + client page link",
    build: (c) => `Hi ${c.first}, it's Zack Yother with Capstone Realty. Your page for ${c.address} is ready, with every step in one place: ${c.link}`,
  },
  {
    key: "update", label: "New update posted",
    build: (c) => `Hi ${c.first}, quick update on ${c.address}: ${c.update ? trimTo(c.update, 70) : "[what changed]"} Details: ${c.link}`,
  },
  {
    key: "step", label: "Step done, what's next",
    build: (c) => `Good news, ${c.first}: we're through another step on ${c.address}. Next up: ${c.nextStep ?? "[next step]"}. ${c.link}`,
  },
  {
    key: "deadline", label: "Deadline reminder",
    build: (c) => `Hi ${c.first}, a reminder: ${c.deadline ?? "[deadline and date]"} for ${c.address}. Text me with any questions. ${c.link}`,
  },
  {
    key: "offer", label: "New offer in", forKind: "sell",
    build: (c) => `${c.first}, you have a new offer on ${c.address}. The terms are on your page: ${c.link} Call me when you've had a look.`,
  },
  {
    // Weekly seller update. Only sent after Twilio clears, Zack reviews it, and the seller opted in.
    key: "reach", label: "Weekly listing views", forKind: "sell",
    build: (c) => `Hi ${c.first}, ${c.address} had ${c.reach ?? "[views and saves this week]"}. See it site by site: ${c.link}`,
  },
  {
    key: "homes", label: "New homes to look at", forKind: "buy",
    build: (c) => `Hi ${c.first}, I found some homes I think you'll like. Tap the ones you love or pass on: ${c.link}/homes`,
  },
  {
    key: "closing", label: "Closing day",
    build: (c) => `Congratulations, ${c.first}! ${c.address} is officially closed. Thank you for trusting me with it. I'm always a text away.`,
  },
];

function trimTo(text: string, max: number) {
  const t = text.replace(/\s+/g, " ").trim();
  if (t.length <= max) return /[.!?]$/.test(t) ? t : `${t}.`;
  return `${t.slice(0, max).replace(/\s+\S*$/, "")}...`;
}

// The invite a client gets when Zack taps Invite on their deal. Each person gets their own,
// sent to their own phone or email, and signs in with their own code.
// The automatic sign-in text for someone with no deal yet (a past client, friend or new lead
// who signed up for texts and replied YES). Zack, Dec 23: "If someone texts the page, they should
// absolutely get a page".
export function pageInviteText(first: string, link: string) {
  return `Hi ${first}, it's Zack Yother with Capstone Realty. Your real estate page is ready, with the local market, plain answers and an easy way to reach me. Sign in with this number: ${link}/login`;
}

export function inviteText(first: string, address: string, link: string) {
  return `Hi ${first}, it's Zack Yother with Capstone Realty. Your page for ${address} is ready, with every step, date and document in one place. Sign in with this number: ${link}/login`;
}

export function inviteEmail(first: string, address: string, link: string, email: string) {
  return {
    subject: `Your page for ${address} is ready`,
    body:
      `Hi ${first},\n\n` +
      `Your page for ${address} is ready. It shows every step, key date and document in one place, so you always know where things stand.\n\n` +
      `Open this link and tap "Email me a code". A 6-digit code will come to this address. No password needed.\n` +
      `${link}/login?email=${encodeURIComponent(email)}\n\n` +
      `Text or call me anytime with questions.\n\n` +
      `Zack Yother\nCapstone Realty | 256-783-5077`,
  };
}
