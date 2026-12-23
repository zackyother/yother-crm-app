// Which version of the client page someone with no deal sees (Dec 23). Mirrors the database's
// my_page_kind() so "View as client" shows Zack the same page the person would get.
export type PageKind = "past" | "prospect" | "sphere";
export type Intent = "buy" | "sell" | "both" | null;

export function pageKindOf(type: string | null, tags: string[] | null): { kind: PageKind; intent: Intent } {
  const t = (type ?? "").trim().toLowerCase();
  const tg = (tags ?? []).map((x) => x.toLowerCase());
  const b = t === "buyer" || t === "investor" || tg.includes("buying") || tg.includes("buyer");
  const s = t === "seller" || tg.includes("selling") || tg.includes("seller");
  const kind: PageKind = t === "past client" || t === "client" || tg.includes("past client") ? "past"
    : ["buyer", "seller", "investor", "lead"].includes(t) || tg.includes("lead") ? "prospect" : "sphere";
  return { kind, intent: b && s ? "both" : s ? "sell" : b ? "buy" : null };
}
