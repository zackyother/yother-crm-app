# Prototype gaps

Live app vs the "★ CURRENT — Sell or Buy With Zack Prototype" artifact (28 screens). Kept by the
nightly catch-up. Builds land on `staging` (test site) only; going live is Zack's call.

Product rules kept everywhere: no fee percentage shown, Zack Yother branding with "Brokered by
Capstone Realty", clients approve everything, sample data labeled sample.
Separate projects, not built here: AI chat box (Ask Zack), signing inside the portal.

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

## Next up (no decision needed)
1. Buyer Home dashboard tiles: Homes for you, Saved homes, Showings, Offers counts (prototype bhome).
2. Seller prep: "Coming soon, not live yet" card and a prep checklist on Home for sell deals in Prep
   (prototype home).
3. Seller property questionnaire, saved to the deal, Zack sees it in the console (prototype intake).
4. Buyer wish list that becomes a saved search (prototype bintake).
5. Listing description: client writes, Zack suggests, client approves (prototype description).
6. Review & submit checklist before a listing goes live, client approval recorded (prototype golive).
7. Price report screen from Zack's range plus sales he enters (prototype pricing).
8. Buyer offer builder that Zack reviews before sending, and a My offers list (prototype boffer, bodash).
9. Tours list for buyers (prototype btours); today only "Homes to see" on Home.

## Needs Zack's yes (not built)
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
