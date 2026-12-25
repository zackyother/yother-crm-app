# Who may see what, and what could go wrong

This holds real people's contracts, addresses, offers and phone numbers. The worst outcomes, in order:
1. A client is shown false wire instructions or another fake paper.
2. One client sees another's deal, papers or offers. Zack often has both sides of one home.
3. A stranger gets into a client's page, or into the console.
4. Someone runs up his texting or AI bill, or gets his number blocked for spam.
5. The data is lost, or changed without anyone noticing.

## Who may do what
| Who | Reads | Writes |
|---|---|---|
| Visitor | Public pages | "Let's connect", text sign-up, both limited |
| Client | Their own card, deals they're on, papers marked visible, public listing facts | Their own hearts, searches, pictures, questions, forms and approvals |
| Zack (role agent) | Everything | Everything, from the console |
| Site's server key | Everything | Texts, mail, backups, the vault. Never on behalf of a client |

The database enforces this (row level security on every table), not the screens. A screen that hides something is not a lock.

## Rules
- **New table:** turn on row level security in the same file, with a rule for each kind of person or a comment saying why there's none.
- **New function:** `security definer` functions set `search_path`, check who is asking, and are revoked from people who don't need them. Trigger functions are callable by nobody.
- **`supabaseAdmin()`** skips every rule. Use it only on the server, after checking who is asking.
- **Never trust the browser** for whose record it is, a price, an address or a cost. Look it up.
- **A sender's name proves nothing.** Mail counts only on Google's own newest result. A Dotloop deal the vault hasn't seen waits for Zack's OK, once. (src/lib/vault-rules.ts)
- **When unsure whose paper it is, wait for Zack.** Never guess between two homes or two sides.
- **Say the same thing to everyone** on sign-in and sign-up, so nobody can find out who is a client.
- **Limits** go on anything that sends a text or an email or costs money: per person, per sender and in total, and nobody outside can use up the total.
- **STOP covers the phone number.** Nobody is opted in until their own YES.
- **Listing data:** the feed's private remarks and addresses sellers keep offline never reach a client (0036).
- **Redirects** go through `safeNext`. **Incoming hooks** check a signature or a secret, and answer 403 when it's missing.
- **Secrets** stay in Vercel's settings: never in code, a log, a picture or a `NEXT_PUBLIC_` name.
- **Sign-in is a code by text or email.** No passwords for clients, and no second step (Zack's decision, Dec 2026).

## Accepted for now
- A code goes to whoever holds the phone. If a number changes, the old one works until the next Invite, or until the new number texts YES. Update the card and tap Invite.
- An ended sign-in can still read for up to an hour, until its pass runs out.
- Supabase's own code endpoint can be called directly, so its limits in the dashboard matter.
- Two known warnings in a build tool (postcss, through Next.js) don't touch the running site. The fix comes with the next big Next.js update.

## Checking it
`verify/isolation.mjs` signs in as five made-up clients, a stranger and a visitor, and tries every table, file and function against each other. It also breaks a rule on purpose to prove the check notices. Run it after any database change.

If you find a hole on the live site, tell Zack right away: what could happen, whether it did, and what he should do meanwhile.
