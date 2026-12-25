# Yother Realty CRM and client portal: the plain-English guide

This guide explains what each piece does, where things live, and what to do when something breaks.
It's written so Zack, or anyone he hires later, can look after the system without being a programmer.
Last updated: December 19, 2026.

---

## 1. The big picture in one minute

| Piece | What it is | Where it lives | Who can see it |
|---|---|---|---|
| **Client portal + console** | The website. Clients sign in to see their deal; Zack's command center is at `/console`. | Vercel project `yother-crm-app`, live at https://yother-crm-app.vercel.app | Clients see only their own deals. Only Zack sees the console. |
| **Database** | Every contact, deal, step, offer, text and document record. | Supabase project `yother-crm` (the real one) | Locked by access rules inside the database. |
| **Test copy** | An owner-only copy of the site with made-up "Sample:" clients, for trying changes first. | Vercel preview of the `staging` branch + Supabase project `yother-crm-staging` | Only Zack (needs his Vercel login). |
| **Code** | The site's source code and this guide. | GitHub `zackyother/yother-crm-app` (private) | Zack. |
| **CRM page in Claude** | The pinned "Yother Realty CRM" page in Claude. It reads and writes the same real database. | claude.ai (pinned page) | Zack. |
| **Backups** | A copy of the whole database every night. | Private Vercel Blob store `yother-crm-backups` | Zack (Console > Backups). |
| **Document files** | PDFs clients can open (contracts, inspections...). | Private storage bucket `deal-documents` in Supabase | Each client sees only files Zack shared on their deal. |
| **Texting** | Sends and receives texts from 256-864-5886. | Twilio (Messaging Service "Yother CRM") | Waiting on carrier approval (A2P). |
| **Vault inbox** | Dotloop shares, and PDFs you email or forward from your own Gmail with the property address in the subject, are filed into deals by themselves. Send to yotherrealtyvault@gmail.com. | Gmail + the site checks it every 15 minutes | The deal's clients see them. Anything it can't place waits on Today. |

**The golden rule:** every change goes to the test copy first. It goes live only after Zack looks and says so.

---

## 2. Where everything lives

### Websites
- **Live site:** https://yother-crm-app.vercel.app (clients sign in at `/login`; Zack's console is `/console`)
- **Test copy:** https://yother-crm-app-git-staging-zack-yothers-projects.vercel.app (needs Zack's Vercel login; has "Open my CRM" and "View as a client" buttons that skip the code)
- **Test-only helpers** (test copy only, they don't exist on the live site):
  - `/dev/phone?p=/deal` shows any page in a phone-sized frame
  - `/dev/email` shows what a client's sign-in email looks like

### Accounts (all in Zack's name)
- **GitHub** (code): `zackyother/yother-crm-app`. Branch `main` = live site. Branch `staging` = test copy.
- **Vercel** (runs the site): team `zack-yothers-projects`, project `yother-crm-app`. Pro plan.
- **Supabase** (database): organization "Yother Realty". Real project `yother-crm` (id `rjppyyfdebkpqafaxukn`), test project `yother-crm-staging` (id `ztdniqebvwxnfcplvcch`). Both on the free plan.
- **Twilio** (texts): account for 256-864-5886, Messaging Service "Yother CRM".
- **Google Cloud** (vault inbox): project with the "Yother CRM" sign-in app, read-only Gmail access to the vault address.
- **Resend** (sign-in emails, once set up): see section 6.

### Secret settings ("environment variables")
These live in Vercel > yother-crm-app > Settings > Environment Variables. **Never paste their values into a chat, email or document.** If one leaks, make a new one at its source and replace it in Vercel.

| Setting | What it's for | Where the value comes from |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Which database the site talks to (public by design). The staging branch has its own pair pointing at the test database. | Supabase > Project settings > API |
| `SUPABASE_SERVICE_ROLE_KEY` | Lets the server do admin jobs (make client logins, run backups, file vault mail). | Supabase > Project settings > API keys |
| `CRON_SECRET` | Makes sure only Vercel's timer can run the scheduled jobs. | Any long random text |
| `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_MESSAGING_SERVICE_SID` | Texting. | Twilio console |
| `APP_URL` | The live site's address, used in text links. | — |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | The vault inbox's Google sign-in. | Google Cloud console |
| `BLOB_READ_WRITE_TOKEN` | Lets the site write and read backups. Added automatically when the backup store was connected. | Vercel > Storage > yother-crm-backups |
| `RESEND_API_KEY`, `EMAIL_FROM` (optional `EMAIL_REPLY_TO`) | Sign-in emails (section 6). | Resend |
| `MLS_API_TOKEN` (or `MLS_TOKEN_URL`, `MLS_CLIENT_ID`, `MLS_CLIENT_SECRET`) | ValleyMLS listing feed, once approved. | ValleyMLS / SourceRE |
| Staging only: `NEXT_PUBLIC_STAGING`, `STAGING_OWNER_PASSWORD`, `STAGING_CLIENT_PASSWORD` | The test copy's sample sign-ins. Never set these for Production. | — |

After changing a setting in Vercel, the site only picks it up on the next deploy: Vercel > Deployments > the newest one > "..." > Redeploy.

---

## 3. What each part of the site does

### For clients
- **Sign-in (`/login`)**: mobile number or email, then a 6-digit code. No passwords. Codes only go to people Zack has invited, and the page never says whether a number is on file. "Let's connect" lets a newcomer leave their details; they land in the CRM as a Lead with a touch due today.
- **Home (`/deal`)**: greeting, the deal card (photo, step bar, what this step means, next date), a welcome note or Zack's latest update, key dates, checklist, "How your sale/purchase works", documents, homes to see, "People Zack trusts", and Zack's card.
- **Offers** (sellers): each offer with "You'd net about" and the key terms.
- **Documents**: every file Zack shared, grouped by deal and type. They stay after closing.
- **Homes**: MLS listings with like/pass and saved searches (empty until the MLS feed is on).
- **Market**: recent sales in their area, Zack's market notes and local headlines.
- **Ask Zack anything (`/answers`)**: plain answers clients can search or browse by topic, each with a Text Zack button. The Offers screen's small "i" buttons show the short version of the same answers. To change wording, edit `src/lib/answers.ts` (test copy first).

### For Zack (the console, `/console`)
Today, Contacts, Deals (steps, dates, updates, documents, Invite, vendors), Messages (texts, scheduled texts, sign-ups), Listings, Buyers, Vendors, Market, Reports, MLS feed, **Backups**.

### Jobs that run by themselves (live site only, set in `vercel.json`)
| Job | When | What it does |
|---|---|---|
| Scheduled texts | every 5 minutes | Sends texts Zack scheduled (waits until Twilio is approved). |
| Vault inbox | every 15 minutes | Files new Dotloop shares and your own emailed PDFs into the right deal's folder, where the client sees them. Also reads ShowingTime's emails for showings and feedback, once that's switched on. |
| MLS sync | every hour | Pulls listings once the MLS feed is switched on. |
| **Backup** | **3:10 AM Central** | Copies every table into a private backup file. |

The 5- and 15-minute jobs also keep the free database "awake", so it doesn't pause after a quiet week.

### Claude routines (in the Claude app, not in the code)
Nightly CRM review (writes draft suggestions to the real database), nightly test-site catch-up, nightly client vault pickup, and a watch for the Twilio approval email. They're listed on the Scheduled page in Claude.

---

## 4. Backups

- **What:** every night at 3:10 AM Central, the live site copies every table in the database (contacts, deals, steps, offers, texts, document records, vendors and the rest) into one compressed file.
- **Where:** a private Vercel Blob store named `yother-crm-backups` in Zack's Vercel account. It's separate from the database, so if Supabase loses or pauses the database, the copy is safe. Nobody can open the files without Zack's sign-in.
- **How long:** every nightly copy for 35 days, then the first copy of each month for 13 months.
- **What's left out:** the document files themselves (they also live in Dotloop and the vault inbox), upload pieces in progress, and the vault inbox's Google sign-in.
- **Cost:** a few hundredths of a cent a month, covered by the Vercel Pro plan's included usage.
- **Check it:** Console > Backups shows the last copy with a green dot. The Today page shows a yellow note only if a backup failed or is more than 30 hours old.
- **Download one:** Console > Backups > Download. It's a `.json.gz` file (a compressed text file).

### Restoring (only if the database is lost or badly damaged)
This takes a person comfortable with databases, or a Claude session with the Supabase and GitHub connectors, about an hour:
1. Make a new Supabase project (or use the old one if it still exists).
2. Run every file in `supabase/migrations/` in number order (0001, 0002, ...). That rebuilds the empty tables and access rules.
3. Download the newest backup from Console > Backups (or from Vercel > Storage > yother-crm-backups). Unzip it: inside is one JSON file with a `tables` section, one list of rows per table.
4. Load the rows table by table (contacts first, then deals, then everything that points at them). The `auth.users` list shows who had a sign-in; those logins are made again with the Invite button on each deal.
5. Point Vercel's `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` and `SUPABASE_SERVICE_ROLE_KEY` at the new project, redeploy, and reconnect the vault inbox.

Upgrading Supabase to Pro ($25 a month) adds Supabase's own daily backups with one-click restore, and stops the free plan's pausing. The nightly copy above stays useful either way, because it lives outside Supabase.

---

## 5. If something breaks

| What you see | Most likely cause | What to do |
|---|---|---|
| The whole site shows an error or won't load | The free database paused after a quiet week, or Vercel is having an outage | Open Supabase > yother-crm. If it says "Paused", press **Restore**; it's back in a few minutes. Check https://www.vercel-status.com for Vercel. |
| A client says no code arrived | Texts: Twilio isn't approved yet. Email: the sign-in email service isn't set up (section 6), or the code went to spam | Check their phone/email on their contact card. Tap **Invite** on their deal again. Ask them to check spam. |
| A client says "That code doesn't match" | They typed an older code | Ask them to use the newest text or email, or tap "Send a new code" (works again after 30 seconds). |
| A client sees someone else's deal | Should never happen: access rules block it | Stop and check their contact and the deal's client list in the console. Remove the wrong person from the deal. |
| Dotloop files stopped showing up | The vault inbox's Google sign-in expired or was removed | Signed in to the live console, open `https://yother-crm-app.vercel.app/api/vault/connect` and sign in with the vault Gmail address. The first check runs right away. |
| Backups page shows a red dot | Last night's backup failed | Tap **Back up now**. If it fails again, the error shows under the dot; send it to Claude. |
| A change looks wrong after going live | The newest deploy has a mistake | Vercel > Deployments > pick the previous "Production" one > "..." > **Promote to Production**. That rolls the site back in seconds. The database isn't affected. |
| Texts stopped sending | Twilio balance, or a number was flagged | Twilio console > Monitor > Logs shows why. |

**Who to ask:** a Claude session in the "yother-crm" channel has the GitHub, Vercel and Supabase connectors and the notes from every change. Any web developer familiar with Next.js and Supabase can also pick this up with this guide.

---

## 6. Sign-in emails (Resend): Zack's part

Until this is done, emailed codes only reach Zack's own address, so clients without texting can't sign in. The site's side is already built. Two ways:

### Option A (recommended): Resend with your own domain
Best delivery and your own address on the email (for example `zack@yotherrealty.com`).
**You need a domain you own** (a website address). If you don't have one, Vercel > Domains sells them for about $10 to $15 a year. Resend itself is free for up to 3,000 emails a month (100 a day).
1. Go to https://resend.com and sign up (free plan).
2. **Domains > Add domain.** Enter your domain. Resend shows 3 or 4 DNS records.
3. Add those records where your domain is managed (if the domain is in Vercel: Vercel > Domains > your domain > DNS Records > Add). Back in Resend, press **Verify**. It usually turns green within an hour.
4. **API Keys > Create API key.** Name it "Yother CRM", permission "Sending access", your domain. Copy the key (it starts with `re_`). Don't paste it anywhere else.
5. In Vercel > yother-crm-app > Settings > Environment Variables, add for **Production** only:
   - `RESEND_API_KEY` = the key (mark it Sensitive)
   - `EMAIL_FROM` = `Zack Yother <zack@yourdomain.com>` (your domain, any name before the @)
   - optional `EMAIL_REPLY_TO` = the inbox you read, for example your Gmail
6. Vercel > Deployments > newest Production deploy > "..." > **Redeploy**.
7. Test: open the live site's `/login`, tap Email, enter your own email. The email should look like `/dev/email` on the test copy.

### Option B (free, no domain): send from a Gmail address through Supabase
Works today with no domain. The email comes from a Gmail address and uses Supabase's template instead of the branded one. Gmail allows about 500 emails a day.
1. In that Google account: turn on 2-Step Verification, then make an **App password** (Google Account > Security > App passwords). Copy the 16 letters.
2. Supabase > yother-crm > Authentication > Emails > **SMTP Settings** > Enable custom SMTP:
   host `smtp.gmail.com`, port `465`, username = the Gmail address, password = the app password, sender name `Zack Yother`, sender email = the Gmail address.
3. Supabase > Authentication > Emails > **Templates > Magic Link**: subject `{{ .Token }} is your sign-in code`, and paste the body from `docs/supabase-magic-link-email.html` in this repository.
4. Supabase > Authentication > URL Configuration: make sure **Site URL** is `https://yother-crm-app.vercel.app`, so the button in the email opens the live site.
5. Leave `RESEND_API_KEY` unset in Vercel. The site then uses Supabase's mailer, which now sends through Gmail.

Either way, check the Supabase rate limit afterwards: Authentication > Rate Limits > "Emails sent per hour". Set it to 30 or more.

---

## 7. How changes are made (for whoever works on the code)

1. Work on the `staging` branch. Push it; Vercel builds the test copy.
2. Database changes are new numbered files in `supabase/migrations/`. Apply each one to the **test** database first.
3. Check the test copy on a phone width (`/dev/phone`) and on a computer.
4. Only when Zack says to go live: apply the new migrations to the **real** database, then merge `staging` into `main`. Vercel deploys the live site by itself.
5. Write what changed in `HANDOFF.md`.

Never put real client data in the test database, and never point the test copy at the real database (the code refuses to show the test sign-in buttons if you try).
