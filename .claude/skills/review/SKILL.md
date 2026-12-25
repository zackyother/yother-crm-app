---
name: review
description: Review a change to the portal for bugs, privacy holes and clunky screens, then fix what's real. Use after verify and before merging to staging, and for a full look at one area during weekly upkeep.
---

# Review and fix

It runs on Claude itself, so it needs no key and no paid service.

1. **Get the change:** `git diff origin/staging...HEAD`. For a full look, take one area instead: client page, home search, console, texts, vault, sign-in or database.
2. **Read** docs/SECURITY.md, docs/DESIGN.md and the area's notes in HANDOFF.md.
3. **Get fresh eyes.** For anything bigger than wording, start separate reviewers side by side, and tell them what changed but not that you think it's fine. One takes each:
   - **Privacy:** can anyone see or change what isn't theirs? Whose word are we taking for it? What if they call it directly?
   - **Correctness:** failed reads, blanks and zeros, dates, more than 1,000 rows, two at once, a run that stops halfway.
   - **The client's eyes:** docs/PRODUCT.md and docs/DESIGN.md, on both sizes. Would they know what's going on?
   - **Speed**, when a page or a query changed: waits in a row, page size, reads that could be together.
4. **Confirm each finding yourself** in the code, or by making it happen. Drop what you can't confirm.
5. **Fix what's real,** smallest change first, with a check that would have caught it. Leave out taste and anything Zack would notice and hasn't asked for: write those down for him instead.
6. **Run verify again.** Fixes break things too.
7. **Tell him** what you fixed and what's left, most serious first. Anything serious that's also on the live site goes to him right away.

Ask one more thing at the end: what did I not know that would have prevented this? Add it to Lessons in CLAUDE.md if it would help the next builder.
