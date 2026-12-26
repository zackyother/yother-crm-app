# Prototype gaps

Live app vs the "★ CURRENT — Sell or Buy With Zack Prototype" artifact (28 screens). Kept by the
nightly catch-up. Builds land on `staging` (test site) only; going live is Zack's call.

Product rules kept everywhere: no fee percentage shown, Zack Yother branding with "Brokered by
Capstone Realty", clients approve everything, sample data labeled sample.
AI chat box: on the test site since Dec 24 (HANDOFF, "Page assistant"). Separate project, not built here: signing inside the portal.

## Matches the prototype already
- Deal progress, next step, key dates, checklist (prototype Home / Under contract screens)
- Offers side by side with net and "i" explanations (Offers)
- Documents kept after closing (Home file)
- Trusted pros list (Trusted pros)
- Home search with hearts and saved searches (Search)
- Ask Zack anything answers page, without the chat box (Answers)

## Built on the test site
- 2026-12-22: RE Dashboard for closed purchases (prototype "Home Hub"; Zack renamed it "<first name>'s RE Dashboard" on Dec 22): Welcome home card, Coming up
  reminders (homestead, property taxes, first payment, Form 1098, HVAC filter, smoke alarms) with
  Mark done / Remind me later, first-year checklist, seasonal upkeep, neighborhood market snapshot,
  "Your home file", Thinking about what's next, Share Zack with a friend. Closed sales get the
  lighter version. Sample: 214 Sample Creek Ln on the sample client (seed file
  supabase/seed/staging_home_hub_sample.sql).
- 2026-12-23: Buyer "Your home search" tiles on Home (prototype bhome): Homes for you (matches for
  the newest saved search, new since last look), Saved homes (hearts), Showings (upcoming tours Zack
  added), Offers (offers on the deal, with status). Purchases in Pre-approval or Touring. Hidden while
  there are no homes in the search and no showings or offers (live site before the MLS feed).
  Sample: Jordan Ellis, 215 Sample Pines Ln.
- 2026-12-23: Seller launch plan (prototype home before going live): sale in its first step with no
  MLS listing gets a "Getting ready · not live yet" chip, a "Zack's launch plan" card (agreement,
  tell Zack about your home, price, photos, approve description, approve listing, live on
  ValleyMLS) and a note that nothing goes live until they approve it. A step is ticked only when
  Zack's own checklist step with that name is done (or the listing agreement is in their documents).
  Chip says "Getting ready" not "Coming soon", since Coming Soon is a ValleyMLS status.
  Sample: Riley Brooks, 88 Sample Prep Way (seed supabase/seed/staging_stage_cards_sample.sql).

- 2026-12-24: Seller property questionnaire (prototype intake) and buyer wish list (prototype bintake):
  /deal/questionnaire, one short page at a time, saves as they go, resumes on any device, sends one
  line to Zack's Today list. Home shows a "Your next step" card while a sale is in its first step or a
  buyer has no home picked. Sending the questionnaire ticks "You tell Zack about your home" on the
  launch plan. Sending the wish list saves a matching home search ("Madison or Harvest" now works in
  home search). Console > Deals shows the answers with a "Worth a look" list (pre-1978, flood, leaks,
  title). Questions live in src/lib/forms.ts. Migration 0029_client_forms. LIVE Dec 24 (Zack: "Both live").
  Changed from the prototype on purpose: no "Who's moving in?" and home features instead of
  "accessibility needs" (fair housing); land skips the house questions; follow-ups show only when needed.
  Samples: 88 Sample Prep Way and Jordan's "Next home" search (supabase/seed/staging_client_forms_sample.sql).

- 2026-12-25: Listing description (prototype description) and "Approve your listing" (prototype golive):
  /deal/description and /deal/approve, for a sale in its first step that isn't on the MLS. The client can
  write a first draft (or start from their questionnaire), Zack sends his version with suggestions they
  tap to apply, they approve it, then Zack asks for the final okay and they approve the listing at the
  price shown. A new version, a change or a new price asks again. "Your next step" card on Home only when
  Zack is waiting on them; the launch plan ticks both by itself. Console > Deals has Zack's side, with a
  "worth a second look" list (fair housing words, contact details). Nothing is texted.
  Migration 0035_listing_copy, staging only; without it nothing new shows. Changed from the prototype on
  purpose: the last button says "Approve my listing" (Zack's launch-plan wording) and works only after Zack
  asks. Sample: 88 Sample Prep Way (supabase/seed/staging_listing_copy_sample.sql).

- 2026-12-26: Buyers' Tours (prototype btours) and Your offers (prototype bodash): /deal?tab=tours and
  /deal?tab=offers on an active purchase, opened from the Showings and Offers tiles and from "Homes to
  see". Tours: coming up (soonest first), no time yet, earlier, with the note {agent} typed for the client.
  Offers: where each one stands, its terms, and the ones that didn't work out under "Earlier offers".
  Console > Deals: a purchase now has "Their offers" (before, only a sale did). No migration.
  Changed from the prototype on purpose: "Scheduled" and not "Confirmed" (we only know a time was typed);
  a counter says {agent} will go over the terms, since a counter's numbers aren't kept; no Accept, Counter
  or Walk away buttons (that's a decision for a call and Dotloop); no Tours or Offers in the bottom bar yet.
  Sample: Jordan's "Next home" (supabase/seed/staging_buying_sample.sql).

## Next up (no decision needed)
1. Price report screen from Zack's range plus sales he enters (prototype pricing).
2. Tours in a buyer's bottom bar while they're looking (prototype has Home, Search, Tours, Offers). The bar
   is shared with the Homes screens, so they'd need to know about tours too.
3. The offer builder (boffer) overlaps "Start an offer" from Snap a home, which leaves price out on
   purpose: settle that with Zack first.
4. Seller live-listing tiles (online views, saves, showings, offers) and "What buyers are saying":
   views/saves need a data source (listing reach import covers part of it).

## Needs Zack's yes (not built)
- Property questionnaire "Condition and known issues" page: written answers about defects are kept on the
  deal. Worth a look by his broker before real sellers fill it in.
- RE Dashboard estimated value and equity: needs a value source (paid data like ATTOM, or the ValleyMLS feed).
- RE Dashboard "Around Huntsville" events: needs a local calendar feed.
- RE Dashboard notification choices (text / email / app only): needs texting and email live and consent wording.
- First-year list: prototype says "Zack checks in at each of these". Test site words it as the
  client's own to-do list until Zack says he wants that promise shown.
- Showing approvals (approve / decline / new time): needs ShowingTime access.
- Pre-approval screen: which lenders to list, and letting clients upload their own letter.
- Brokerage Services Disclosure step and "Full Service with Zack" intro: legal and wording call.
- Photo and video packages with prices: business call (prices, vendors).
- Public start / landing page and move-plan quiz: not approved.

Naming: the prototype's "Home Hub" is called "<client's first name>'s RE Dashboard" in the app (fallback "Your RE Dashboard"). Zack, Dec 22: "Let's not call it Home Hub".

## Homes near yours (seller's RE Dashboard): check against ValleyMLS rules when the agreement arrives
Built Dec 22 on the test site (src/app/deal/near-you.tsx) at Zack's ask. Before it shows real MLS homes, confirm:
- Sold data: the "sold in the last 90 days" half needs a VOW (or an IDX agreement that allows solds). It shows only to signed-in clients and only when Console > MLS feed > "Show recently sold homes" is on (database rule). On the test site it's on for sample homes; on the live site it's off.
- Listing office credit on every home, and its required size and placement (shown under each home today).
- The MLS disclaimer text and "last updated" line (from MLS settings).
- Derived figures: price per sq ft, sold-to-list percent, distance and the plain comparison line. Check that showing these, and comparing them to the client's own list price, is allowed (some MLSs treat this like a market analysis or limit computed values).
- Photos of sold homes, and how many sold homes may be shown at once.
- Homes whose seller hid the address (shown as "Address withheld"), and homes flagged no-internet-display (hidden by the database rule).
- Days on market: which field ValleyMLS wants shown (DOM vs cumulative DOM).
