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
  see". Tours: coming up (soonest first), no time yet, earlier, with the note Zack typed for the client.
  Offers: where each one stands, its terms, and the ones that didn't work out under "Earlier offers".
  Console > Deals: a purchase now has "Their offers" (before, only a sale did). No migration.
  Changed from the prototype on purpose: "Scheduled" and not "Confirmed" (we only know a time was typed);
  a counter says Zack will go over the terms, since a counter's numbers aren't kept; no Accept, Counter
  or Walk away buttons (that's a decision for a call and Dotloop).
  Sample: Jordan's "Next home" (supabase/seed/staging_buying_sample.sql).

- 2026-12-27: Price report (prototype pricing): /deal/price, for a sale in its first step that isn't on the
  MLS. Zack's range, the sales behind it, his note, and up to three prices to pick from, with an estimated
  net where he put the costs in. They send one price, can change it, or ask for an updated report; each puts
  a line on Today. "Your next step" card on Home until they pick, and the launch plan links to it and ticks
  "You and Zack set the price" once their pick is the price on the deal. Console > Deals has Zack's side
  (recent sales add with one tap, "Set the price to $X" uses their pick). Nothing is texted.
  Migration 0038_price_report, staging only; without it nothing new shows. Changed from the prototype on
  purpose: one total for costs in dollars, typed by Zack (the prototype shows a listing fee and 1.5%); full
  prices and not "$389K"; a line saying it isn't an appraisal; a pick never changes the deal by itself.
  Sample: 88 Sample Prep Way (supabase/seed/staging_price_report_sample.sql).
- 2026-12-27: Tours in a buyer's bottom bar (prototype buyer tabs) while they're looking and have a home on
  their list, on every client screen. Someone who's also selling keeps the seller's bar on the Homes and
  Answers screens (six tabs wouldn't fit). Offers stays on Home, for the same reason.
- 2026-12-28: A seller's live listing at a glance (prototype home, once live): online views, saves, showings
  and offers on Home while the home is on the market, each one leading to the rest of it, with days on
  market once the MLS listing is there. The reach card now shows the week day by day. The Showings card on
  Home drops its own count while the tiles are up. No migration.
  Changed from the prototype on purpose: a number we don't have is left out and never reads as zero (no
  views until the site reports come in; showings only for a home we get ShowingTime mail about); "Up 18%
  from last week" in words. Sample: 42 Sample Orchard Way (supabase/seed/staging_seller_glance_sample.sql).

- 2026-12-29: "Zack's updates" as a short history (prototype home): the two before the newest show under it on
  Home, with the day, and older ones behind one tap. After closing they all wait behind the tap. Whoever posts
  the update (console, CRM page in Claude), the database keeps the one before it. A change within 30 minutes is a
  fix and leaves nothing behind; clearing the box takes the update down. Zack can remove any earlier one in
  Console > Deals. Migration 0039_deal_updates, staging only; without it nothing new shows. Changed from the
  prototype on purpose: the newest keeps its bubble and Reply button, so there's one thing to read first.
- 2026-12-29: The wire fraud warning (prototype "Under contract", both sides): a card on Home from the contract to
  closing, with an "i" that opens the longer answer. It was only in Ask Zack anything before. Wording follows the
  answer that is already live; a seller's says "money or bank details", since they get paid. No migration.

- 2026-12-30: Everything that's happened (newer prototype "activity"): /deal?tab=activity, opened from a card on Home,
  for every deal, active or closed. Zack's updates, showings (with feedback he has shared), tours, offers, papers and
  finished steps under the day they happened, with buttons to show one kind. Migration 0040_history_dates (when an offer
  was put in, when a step was ticked), staging only; without it those two stay out and the rest shows. Changed from the
  prototype on purpose: no "You see what Zack sees" (he keeps private notes); nothing without a known day; one day's
  papers are one line; "added an offer", since we know when Zack put it in and not when it arrived.
- 2026-12-30: Compare saved homes (newer prototype "bcompare"): /homes/compare, two or three hearts side by side, with a
  tag on the one that leads each fact, how each fits their saved search, their tour and their offer. Opened from Saved
  homes and from "Your home search" on Home. "Ask Zack" lands on Today. No migration. Off on live until there are homes
  in the search. Changed from the prototype on purpose: no "Est. cash to close" (their lender's number, not ours to
  guess) and no notes box (it would be lost when they leave).
  Samples for both: supabase/seed/staging_history_sample.sql.

- 2026-12-30 (evening): The seller's wrap-up (newer prototype "sold"): /deal?tab=sold, from the contract to long after
  closing. What happens after signing (with the closing company's name from the accepted offer), the final closing
  statement once Zack files it, "Protect your proceeds", and a moving checklist whose ticks stay on their phone. Before closing it opens as a look ahead, since mail and utilities can't wait. A green card
  on Home for the first 45 days, a plain row otherwise. Six months on, only the statement and the file are left. Land gets
  its own short list. No migration. Changed from the prototype on purpose: no closing figures or proceeds (the settlement
  numbers aren't in, and the prototype's include the listing fee); only what we know is ticked, and the page says it can't
  see the money move. Sample: Jordan's 31 Sample Meadow Ln (supabase/seed/staging_sold_sample.sql).
- 2026-12-30 (evening): One "i" on each market card (prototype "median", "dom", "ppsf", "saletolist"): Your neighborhood
  market, Recent sales and Homes near yours. One for the card and not one for each number, since three don't fit side by side on a phone.
  With the wrap-up, five new answers in Ask Zack anything (getting paid, the closing statement, escrow money, mail and
  utilities, market numbers). **Zack reads these before they go live.**

- 2026-12-31: Getting pre-approved (prototype "Get pre-approved"): /deal?tab=loan, for a buyer until a home is under contract.
  Five steps with a small "i" on four of them, the way to the lenders on Zack's own list, and "Already have your letter?",
  which texts Zack. On Home it's the next step while "Pre-approval" is where they are: a row while the wish list waits, gone
  once Zack ticks it or they said they're paying cash, and a plain row if they said they have the letter. No migration.
  Changed from the prototype on purpose: no upload box and no "Approved up to" amount (clients sending in papers waits for
  Zack); no lenders named on the page itself; a Loan Estimate comes up once they have a home in mind, since a lender needs
  the address for it. Sample: Jordan's "Next home".
- 2026-12-31: A small "i" where a client would wonder how (prototype Dec 27 to 30): seven of the seasonal upkeep lines, the HVAC
  filter and alarm reminders, three first-year lines, "Before you hire anyone" on People Zack trusts, and one on the listing's
  reach for what views and saves mean. Thirteen new answers in Ask Zack anything. **Zack reads these before they go live**, with
  the five from Dec 30. Changed from the prototype on purpose: one "i" on the reach card and not one per number.
- 2027-01-01: Small "i"s on the checklist, from the contract to closing (prototype "Your to-dos", both sides): each step still ahead
  says what it asks of them and how to get ready. It goes by the words in the step (src/lib/checklist.ts), so a step nobody wrote an
  answer for has none, a finished one drops its "i", and a land deal gets no house advice. Twelve new answers.
  Changed from the prototype on purpose: no "Zack tracks" or buttons on the steps (his call, below); "Never trust emailed wiring
  instructions" stays with the answer that is already live.
- 2027-01-01: Small "i"s while a home gets ready: permits, termite bond, flood zone, leased equipment and easements on the seller's
  questionnaire, the three prices on the price report, what goes in a description, and photo day on the launch plan. Eight new
  answers. **Zack reads all twenty before they go live**, with the 18 from Dec 30 and 31. Left out: the prototype's photo,
  video and drone choices and the staging visit, which are his to decide, and the yard sign and lockbox (who can open it is his to say).

## There are two prototypes
Since Dec 30 the newer one is the one to match (Zack: "Yes, switch").
The one this list was built from (2fee4317) hasn't changed since Nov 18. A copy titled "... (Nov 19)" (3f618251, private
to Zack) gets new screens almost every night. Compared for the first time Dec 30. What it has that the portal doesn't is
below. Each build stays on the test site until he says so, as always.

## Next up (no decision needed)
1. The buyer's wish list: small "i"s on selling a home first, the monthly payment, school zones and property types (prototype
   Dec 19). Same pattern as the seller's questionnaire.
2. Seasonal upkeep: the water heater, and caulk and small leaks (newest in the prototype, Jan 1).
3. Home toolkit after closing: ask what it would sell for (goes to Zack), and plain guides on refinancing, renovating (with
   comparing bids and permits, new Jan 1) and renting it out (with a budget and property managers, new Jan 1). The guides need
   his read before live.
4. Answers on insurance and warranties, and HOAs. Same: his read before live.
5. How the home search works, and how to read a listing (new in the prototype Dec 25): small "i" sheets on Homes. Check the
   words against ValleyMLS's rules when the feed is in.

## Zack said no (don't build these again)
- The new-address box on the seller's wrap-up ("Where should Zack reach you?", prototype "sold"). It was on the test site for
  a night and he had it taken off, Dec 31: "Take it off". The prototype still shows it.

## Needs Zack's yes (not built)
- Buttons on the to-dos while under contract (above), and the offer builder, which overlaps "Start an offer" from
  Snap a home and leaves price out on purpose.
- From the newer prototype: "Why Zack recommends this" notes (his own words and reasons), clients sending in papers
  themselves, "Zack's to-dos for you" (he'd have to keep it up), a planner for messages after closing, the home
  anniversary page (needs a value source), a price check after ten showings.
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
- Comparing saved homes (/homes/compare, Dec 30): the "Lowest price" and "Most space" tags and the "fits your search"
  marks are ours, worked out from the listing. Each home keeps its listing office credit.
- Days on market: which field ValleyMLS wants shown (DOM vs cumulative DOM).
