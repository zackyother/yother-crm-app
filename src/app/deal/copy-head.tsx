import Link from "next/link";
import { Avatar, dashboardName, Icon } from "./card-bits";
import { TrackView } from "@/components/track";
import type { CopyPage } from "./listing-copy-data";
import { COPY } from "@/lib/listing-copy";

// The shell the listing screens and the price report share: back arrow, whose page it is, title, and the agent's
// "read only" strip. Same look as the questionnaire pages.
export function CopyShell({ p, theme, title, sub, children }: { p: Pick<CopyPage, "agent" | "as" | "back" | "firstName"> & { deal: { id: string } }; theme?: string; title: string; sub: string; children: React.ReactNode }) {
  return (
    <div className="p-shell q-shell" data-theme={theme === "dark" || theme === "light" ? theme : undefined}>
      {!p.agent && <TrackView action="home" deal={p.deal.id} />}
      {p.agent && <div className="c-viewas" role="note"><span><b>Preview</b> · {COPY.readOnly}</span><Link href={p.as ? p.back : "/console/deals"}>Back</Link></div>}
      <header className="p-head q-head">
        <Link href={p.back} className="q-back" aria-label="Back to your dashboard"><Icon d="M15 5l-7 7 7 7" size={22} /></Link>
        <div className="q-ttl"><span className="c-kicker">{p.agent ? "Client view" : dashboardName(p.firstName)}</span><h1>{title}</h1><span className="p-sub">{sub}</span></div>
        <Avatar size="sm" />
      </header>
      {children}
    </div>
  );
}
