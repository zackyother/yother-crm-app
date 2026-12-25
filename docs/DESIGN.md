# How it looks, feels and reads

Zack's rule: "Always prioritize UI." Every screen is clean on a phone (390 wide) and on a computer (1280 wide). Look at both before you call it done.

## Feel
Calm, plain and quick, like a good assistant's note. One thing to do per screen at most. A client should understand a screen in the time it takes to walk to the car.

## The parts (src/app/globals.css)
- **Colors** are the variables at the top of the file: `--accent` navy for what you tap, `--ink` and `--muted` for text, `--card` on `--bg`, `--line` for edges, `--green` for done, `--gold` and `--warn` for take a look. Don't write a new hex color in a component.
- **Type:** Inter for text, Space Grotesk for page titles. 16px or more in any field, or an iPhone zooms in.
- **Shape:** white cards with 12px corners, a thin line, little or no shadow. The most important card comes first.
- **Taps:** 44px high or more. One filled button per card. The way out is a plain text button beside it.
- **Reuse** what's there (`card`, `rows`, `tag`, `p-btn`, the tab bar) before you add a class.

## Every screen has four states
Loading, empty, failed and full. Empty says what will show up there and when. Failed says so and offers "Try again", and it never looks like empty. Try full with a long name, a long file name and forty rows.

## Words
- Short everyday sentences, sentence case, no jargon. "The seller said yes", then "accepted" once they know the word.
- Say who does what by when: "Zack orders the inspection by Friday."
- Dates as "Fri, Jan 15". Times are Huntsville time (src/lib/time.ts).
- "Not in yet" beats a blank or a zero.
- A button says what it does: "Send to Zack", not "Submit".
- Land isn't a house. Selling isn't buying. Check the words for each.
- No em dashes in client text. No exclamation marks except for real good news.
- Client wording lives in a wording file where there is one (`*-wording.ts`), with {agent}, {brokerage}, {mls} and {phone} from settings.
- "Brokered by Capstone Realty" shows wherever he's introduced.

## Speed is part of the design
A page is quick when it waits on the database three times in a row or fewer and sends under about 125 kB of code. `node verify/run.mjs` prints both the slowest pages and, in the build, their size.

## Everyone can use it
Every button and field has a name a screen reader can say. Color is never the only sign. Nothing moves for people who ask for less motion.
