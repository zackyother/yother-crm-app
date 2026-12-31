// "Ask Zack anything": plain-language answers clients can search or browse by topic.
// General information for Huntsville / Madison County, Alabama. Not advice: every answer points
// back to Zack for anything specific to a client's deal. Zack reviews this wording before it goes live.
//
// Format of `a`: each string is a paragraph; a string that starts with "- " is a bullet.
// `short` (offer terms only) is the 2-3 sentence version shown in the Offers screen's "i" sheets.

export type TopicKey = "buying" | "selling" | "offers" | "closing" | "after";
export type Answer = { id: string; q: string; a: string[]; short?: string[]; keys?: string };
export type Topic = { key: TopicKey; label: string; blurb: string; icon: string; answers: Answer[] };

export const ANSWERS_REVIEWED = "December 2026";

export const TOPICS: Topic[] = [
  {
    key: "buying",
    label: "Buying",
    blurb: "From pre-approval to the keys",
    icon: "M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z",
    answers: [
      {
        id: "buying-steps",
        q: "What are the steps to buying a home?",
        a: [
          "Most purchases follow the same path:",
          "- Get pre-approved by a lender, so you know your budget.",
          "- Tour homes and make an offer on the one you love.",
          "- Once the offer is accepted, the inspection and appraisal happen while the loan is finished.",
          "- Do a final walk-through, sign at closing and get your keys.",
          "Your Home tab shows which step you're on and what comes next.",
        ],
        keys: "process how start begin timeline",
      },
      {
        id: "pre-approval",
        q: "Why get pre-approved before touring?",
        a: [
          "A pre-approval is a lender's letter saying how much they're likely to lend you, after checking your income, credit and savings.",
          "Sellers take offers with one more seriously, and it keeps you from falling for a home outside your budget. Getting one usually costs nothing and can often be done within a few days.",
        ],
        keys: "preapproval prequalify lender loan mortgage budget afford",
      },
      {
        id: "down-payment",
        q: "How much do I need for a down payment?",
        a: [
          "Often less than people expect. Some conventional loans allow 3% down and FHA loans 3.5%. VA loans (for eligible veterans and service members) and USDA loans (for eligible rural and small-town areas, including some places around Huntsville) can need nothing down.",
          "Your lender can tell you which programs fit you and what your monthly payment would be.",
        ],
        keys: "down payment fha va usda conventional percent cash",
      },
      {
        id: "closing-costs",
        q: "What are closing costs, and how much are they?",
        a: [
          "Closing costs are the fees to finish the purchase and set up your loan: lender fees, title insurance, the closing company's fee, recording fees, and prepaid items like homeowners insurance and property taxes. Together they're often a few percent of the price.",
          "Your lender has to send you a Loan Estimate within 3 business days of your loan application, so you see real numbers early. Sellers sometimes agree to pay part of them (see seller-paid costs under Offers).",
        ],
        keys: "fees cost cash to close loan estimate",
      },
      {
        id: "buyer-agreement",
        q: "Why do I sign an agreement before we tour homes?",
        a: [
          "Since August 2024, agents across the country need a written agreement with a buyer before touring homes together. It spells out what Zack does for you and how Zack is paid, so there are no surprises later.",
          "Alabama also requires a Real Estate Brokerage Services Disclosure, which explains the kinds of working relationships an agent can have with you.",
        ],
        keys: "buyer agency agreement contract tour sign recad disclosure",
      },
      {
        id: "agent-pay-buying",
        q: "Who pays Zack when I buy?",
        a: [
          "It depends on the home. Sometimes the seller or the listing brokerage offers to pay the buyer's agent, sometimes it's asked for in your offer, and sometimes the buyer pays.",
          "Your buyer agreement lists the amount, and Zack will walk you through it for each home before you make an offer.",
        ],
        keys: "commission fee compensation pay agent",
      },
      {
        id: "caveat-emptor",
        q: "Does the seller have to tell me about problems with the home?",
        a: [
          "Alabama mostly follows \"buyer beware\" for homes that have been lived in, so sellers don't have to list every flaw. That's why your inspection matters so much.",
          "Sellers still can't lie when you ask about something directly, and they have to tell you about known hidden problems that affect health or safety. Homes built before 1978 come with a federal lead-based paint disclosure.",
        ],
        keys: "disclosure defects buyer beware caveat emptor lead paint problems",
      },
      {
        id: "how-long-buy",
        q: "How long does buying take?",
        a: [
          "Once your offer is accepted, closing is often about 30 to 45 days away with a loan, and can be faster with cash. The search before that can take a weekend or a few months, depending on what you're after and what's for sale.",
        ],
        keys: "time how long weeks days",
      },
    ],
  },
  {
    key: "selling",
    label: "Selling",
    blurb: "Pricing, showings and what you'll net",
    icon: "M4 21V5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v16M9 7h6M9 11h6M9 21v-5h6v5",
    answers: [
      {
        id: "list-price",
        q: "How do we pick a list price?",
        a: [
          "Zack looks at homes like yours that sold nearby recently, what's for sale now and what's under contract, then adjusts for size, condition and updates.",
          "Buyers and appraisers compare homes the same way, so a price grounded in real sales helps your home sell and appraise. You'll see the numbers, and the final price is always your call.",
        ],
        keys: "price value worth cma comps list",
      },
      {
        id: "get-ready",
        q: "What should I do to get my home ready?",
        a: [
          "- Clear counters, closets and extra furniture so rooms look bigger.",
          "- Fix the small things: drips, loose handles, burned-out bulbs.",
          "- Deep clean, and freshen the front door and yard.",
          "- Open blinds and turn on lights for photos and showings.",
          "Skip big remodels unless Zack thinks they'll pay for themselves.",
        ],
        keys: "prepare staging repairs clean photos curb appeal",
      },
      {
        id: "showings",
        q: "How do showings work?",
        a: [
          "Buyers' agents request a time through a scheduling app, and you approve it. Try to be out during showings so buyers can picture themselves living there.",
          "Put away valuables, medicines and mail, and keep pets out of the way if you can.",
        ],
        keys: "showing tour schedule open house",
      },
      {
        id: "seller-disclosure",
        q: "What do I have to tell buyers about my home?",
        a: [
          "Alabama mostly follows \"buyer beware\" for homes that have been lived in, so you don't have to list every flaw. You can't hide or lie about problems, though: answer honestly when a buyer asks, and tell buyers about known hidden issues that affect health or safety.",
          "Homes built before 1978 also need a federal lead-based paint disclosure. When in doubt, tell Zack and it's usually best to disclose.",
        ],
        keys: "disclosure defects buyer beware lead paint problems",
      },
      {
        id: "selling-costs",
        q: "What will I pay when I sell?",
        a: [
          "Usually: the commission in your listing agreement, the closing company's fees, any costs you agree to pay toward the buyer's closing, your share of this year's property taxes, and paying off your mortgage.",
          "Zack prepares an estimated closing statement so you can see your likely net before you list and with every offer.",
        ],
        keys: "costs fees commission net proceeds payoff",
      },
      {
        id: "how-long-sell",
        q: "How long will it take to sell?",
        a: [
          "It depends on price, condition and the time of year. The weekly views and saves on your Home tab show early whether the price is landing with buyers.",
          "Once you accept an offer, closing is often 30 to 45 days later.",
        ],
        keys: "time how long days on market",
      },
      {
        id: "move-out",
        q: "When do I have to move out?",
        a: [
          "By the possession date in your contract. That's often at closing, but you and the buyer can agree on a few extra days if you need them.",
          "Leave the home clean and empty, with keys, garage remotes and any codes ready to hand over.",
        ],
        keys: "possession move out leave keys",
      },
      {
        id: "proceeds",
        q: "When do I get my money from the sale?",
        a: [
          "Once everyone has signed and the buyer's money is in, the closing company pays off your mortgage and the costs on your closing statement. Then it sends you what's left by wire or check, the way you set it up at closing.",
          "It's often the same day or the next business day, and it can take longer after a late-afternoon closing. Ask the closing company when to expect yours.",
          "If anyone emails or texts to change where your money goes, don't reply. Call the closing company at a number you already know.",
        ],
        keys: "proceeds money paid wire check payoff mortgage after closing",
      },
      {
        id: "closing-statement",
        q: "What's on my closing statement?",
        a: [
          "Every dollar in your sale: the price, what was paid out (your mortgage payoff, the commission, closing costs, your share of property taxes and any money toward the buyer's costs) and what's left for you.",
          "The closing company prepares it, and you look it over before you sign. Keep a copy with your tax records. A tax professional can tell you what to report.",
        ],
        keys: "settlement statement alta final numbers taxes records",
      },
      {
        id: "escrow-refund",
        q: "Do I get my escrow money back when I sell?",
        a: [
          "If your lender collected money for property taxes and insurance with your payment, what's left in that account comes back to you after the loan is paid off. Lenders generally have 20 business days to send it, so make sure yours has your new address.",
          "Keep making your regular payments until closing, and check that automatic payments stop after the payoff.",
        ],
        keys: "escrow refund lender leftover balance autopay",
      },
      {
        id: "moving-mail-utilities",
        q: "How do I move my mail and utilities?",
        a: [
          "- Mail: tell the post office, at usps.com or any post office. Letters are usually forwarded for 12 months. The online form has a small fee to check who you are, so a site that charges a lot more isn't the post office.",
          "- Utilities: keep them on through the buyer's final walk-through, and end them once the home is no longer yours. Think electricity, water and sewer, gas, internet and trash.",
          "- Everyone else: forwarding runs out, so give your new address to your bank, employer, insurance, voter registration and anyone who bills you.",
        ],
        short: [
          "Mail: tell the post office, at usps.com or any post office. Letters are usually forwarded for 12 months. The online form has a small fee to check who you are, so a site that charges a lot more isn't the post office.",
          "Utilities: keep them on through the buyer's final walk-through, and end them once the home is no longer yours.",
        ],
        keys: "moving mail forwarding usps address change utilities electric water internet",
      },
      {
        id: "market-numbers",
        q: "What do the market numbers mean?",
        a: [
          "- Middle price: half the homes sold for more and half for less. One very expensive or very low sale doesn't throw it off, the way it would an average.",
          "- Per sq ft: the price divided by the home's size. It's a quick way to compare homes of different sizes, but lot, condition, updates and location matter too.",
          "- Days on market: how long a home has been for sale. A low number usually means homes are selling quickly.",
          "- Percent of list price: what a home sold for next to what it was asking. At 98%, a $400,000 home sold for about $392,000.",
          "None of these says what one home is worth. Zack can show you the sales behind them.",
        ],
        short: [
          "Middle price: half the homes sold for more and half for less, so one unusual sale doesn't throw it off.",
          "Per sq ft: the price divided by the home's size. Good for a quick comparison, but lot, condition and location matter too.",
          "Days on market: how long a home has been for sale. A low number usually means homes are selling quickly.",
          "None of these says what one home is worth. Zack can show you the sales behind them.",
        ],
        keys: "median middle price per square foot days on market dom sale to list ratio percent of list",
      },
    ],
  },
  {
    key: "offers",
    label: "Offers",
    blurb: "What each term means and how to compare",
    icon: "M6 3h9l4 4v14H6zM14 3v5h5M9 13h7M9 17h5",
    answers: [
      {
        id: "earnest-money",
        q: "What is earnest money?",
        short: [
          "A deposit the buyer makes once the offer is accepted, to show they're serious. It's held in a trust account and counts toward the buyer's costs at closing.",
          "If the buyer backs out for a reason the contract allows, like the inspection or financing, they usually get it back. If they back out without one, the seller may keep it.",
        ],
        a: [
          "Earnest money is a deposit the buyer makes once the offer is accepted, to show they're serious. It's held in a trust account, usually by the listing agent's brokerage or the closing company named in the contract, and it counts toward the buyer's costs at closing.",
          "If the buyer backs out for a reason the contract allows, like the inspection or financing, they usually get it back. If they back out without one, the seller may be able to keep it. When the two sides disagree, the money generally stays where it is until they agree in writing or a court decides.",
        ],
        keys: "deposit escrow good faith trust",
      },
      {
        id: "seller-paid-costs",
        q: "What are seller-paid costs?",
        short: [
          "Money the seller agrees to put toward the buyer's closing costs. Your Offers screen shows it as \"Toward their costs\".",
          "It comes out of your proceeds at closing, so a $300,000 offer with $6,000 toward costs nets about the same as a $294,000 offer with none.",
        ],
        a: [
          "Sometimes a buyer asks the seller to pay part of the buyer's closing costs. Your Offers screen shows it as \"Toward their costs\".",
          "It comes out of the seller's proceeds at closing, so a $300,000 offer with $6,000 toward costs nets about the same as a $294,000 offer with none. Loan programs limit how much a seller can pay.",
        ],
        keys: "concessions closing costs credit toward their costs seller paid",
      },
      {
        id: "inspection-period",
        q: "What is the inspection period?",
        short: [
          "The number of days the buyer has, after the contract is signed, to have the home inspected.",
          "In that window the buyer can usually ask for repairs or a credit, accept the home as it is, or cancel under the contract's terms. A shorter period means less time with your sale up in the air.",
        ],
        a: [
          "It's the number of days the buyer has, after the contract is signed, to have the home inspected.",
          "In that window the buyer can usually ask for repairs or a credit, accept the home as it is, or cancel under the contract's terms. Once it ends, those options narrow. For sellers, a shorter period means less time with the sale up in the air.",
        ],
        keys: "inspection days due diligence repairs contingency",
      },
      {
        id: "closing-date",
        q: "What does the closing date mean?",
        short: [
          "The day the sale is set to finish: papers are signed, money changes hands and the deed is recorded with the county.",
          "Keys usually change hands at closing unless the contract says otherwise, so a date that fits your move can matter as much as price.",
        ],
        a: [
          "It's the day the sale is set to finish: papers are signed, money changes hands and the deed is recorded with the county.",
          "Keys usually change hands at closing unless the contract says otherwise. For many sellers, a date that fits their move matters as much as the price.",
        ],
        keys: "close date settlement possession",
      },
      {
        id: "net",
        q: "What does \"You'd net about\" mean?",
        short: [
          "An estimate of what you'd walk away with: the price, minus what you pay toward the buyer's costs, minus your estimated selling costs.",
          "It's before your mortgage payoff, so subtract what you still owe. The exact figure comes on your closing statement.",
        ],
        a: [
          "It's an estimate of what you'd walk away with: the price, minus what you pay toward the buyer's costs, minus your estimated selling costs.",
          "It's before your mortgage payoff, so subtract what you still owe on the home. The exact figure comes on your closing statement.",
        ],
        keys: "net proceeds walk away money estimate",
      },
      {
        id: "compare-offers",
        q: "How do I compare offers?",
        a: [
          "Look past the price. Check the net, how the buyer is paying (cash, conventional, FHA or VA loan), the earnest money, the inspection period, the closing date, and anything the offer depends on, like selling their current home.",
          "A slightly lower offer with fewer conditions can be the stronger one. Zack lays them side by side on your Offers screen.",
        ],
        keys: "compare best offer which contingency",
      },
      {
        id: "counteroffer",
        q: "What's a counteroffer?",
        a: [
          "Instead of a yes or no, you can answer an offer with changes, like a higher price or a different closing date. The buyer can accept, counter back or walk away.",
          "Nothing is final until both sides sign the same terms, and nothing is accepted without your OK.",
        ],
        keys: "counter negotiate",
      },
      {
        id: "multiple-offers",
        q: "What happens if there are several offers?",
        a: [
          "Zack lets each buyer's agent know there's more than one offer, often asking for their best terms by a set time, then lays them side by side for you here.",
          "You can accept one, counter one, or ask everyone for their highest and best.",
        ],
        keys: "multiple offers bidding war highest and best",
      },
    ],
  },
  {
    key: "closing",
    label: "Closing",
    blurb: "The last weeks and closing day",
    icon: "M7 11V7a5 5 0 0 1 10 0v4M5 11h14v10H5z",
    answers: [
      {
        id: "closing-day",
        q: "What happens at closing?",
        a: [
          "You sign the final papers with a closing attorney or title company, the money moves, and the deed is recorded with the county. Buyers sign more pages because of the loan.",
          "Plan on about an hour. Zack will confirm the time and place with you.",
        ],
        keys: "closing day sign attorney title",
      },
      {
        id: "wire-fraud",
        q: "How do I send my closing money safely?",
        a: [
          "Scammers send fake emails with new wiring instructions that look real. Before you wire anything, call the closing company at a number you looked up yourself, not one from an email, and confirm the instructions out loud.",
          "Zack will never email or text you new wiring instructions. If anything about the instructions changes, stop and call.",
        ],
        keys: "wire fraud scam money transfer safe",
      },
      {
        id: "closing-disclosure",
        q: "What's the Closing Disclosure?",
        a: [
          "If you're getting a loan, your lender has to send you a Closing Disclosure at least 3 business days before closing. It shows your final loan terms and how much to bring to closing.",
          "Compare it with your Loan Estimate and text Zack if anything looks off.",
        ],
        keys: "closing disclosure cd loan terms cash to close",
      },
      {
        id: "what-to-bring",
        q: "What do I bring to closing?",
        a: [
          "- A government photo ID.",
          "- If you owe money, the wire or cashier's check the closing company asked for.",
          "- Sellers: keys, garage remotes and any codes.",
          "Your closing company will confirm anything else they need.",
        ],
        keys: "bring id check keys",
      },
      {
        id: "walk-through",
        q: "What's the final walk-through?",
        a: [
          "Shortly before closing, buyers walk through the home to check it's in the condition agreed, that agreed repairs are done, and that everything staying with the home is there.",
          "It isn't a second inspection, just a last look.",
        ],
        keys: "walkthrough final walk through repairs",
      },
      {
        id: "low-appraisal",
        q: "What if the appraisal comes in low?",
        a: [
          "The lender will only lend based on the appraised value, so the gap has to be closed. Often the price comes down, the buyer covers the difference, or both meet in the middle.",
          "What your contract allows depends on its financing and appraisal terms, so text Zack right away.",
        ],
        keys: "appraisal low value gap",
      },
      {
        id: "keys",
        q: "When do I get the keys?",
        a: [
          "Usually once closing is complete and the money has been released, unless the contract sets a different possession date. Zack will tell you the timing for your closing.",
        ],
        keys: "keys possession move in",
      },
    ],
  },
  {
    key: "after",
    label: "After you move in",
    blurb: "Taxes, homestead and your papers",
    icon: "M12 3l8 4v5c0 5-3.5 8-8 9-4.5-1-8-4-8-9V7z",
    answers: [
      {
        id: "homestead",
        q: "Do I need to file for a homestead exemption?",
        a: [
          "Yes, if the home is your main residence. It lowers your property tax.",
          "In Madison County you must own and live in the home on October 1, and apply by December 31, with the Madison County Tax Assessor, in person or online. Bring your deed and a driver's license showing your new address. If your home is in another county, check with that county's office.",
        ],
        keys: "homestead exemption property tax assessor madison county",
      },
      {
        id: "property-taxes",
        q: "When are property taxes due?",
        a: [
          "In Alabama, property taxes are due October 1 and late after December 31.",
          "If your lender keeps an escrow account, they pay the bill for you from your monthly payment. If not, pay it yourself. The county mails the bill as a courtesy, so you still owe it even if it doesn't arrive.",
        ],
        keys: "property tax due escrow bill",
      },
      {
        id: "first-payment",
        q: "When is my first mortgage payment?",
        a: [
          "Usually on the 1st of the second month after closing. Close in March, and your first payment is often due May 1.",
          "Your lender will send the details. Your loan may also be moved to a different company that collects payments; if so, you'll get a letter from both.",
        ],
        keys: "mortgage payment first due servicer",
      },
      {
        id: "first-week",
        q: "What should I do the first week?",
        a: [
          "- Change or rekey the locks.",
          "- Set up utilities and internet in your name.",
          "- Update your address with the post office, your bank and your driver's license.",
          "- Find the main water shut-off and the breaker panel.",
          "- Test the smoke and carbon monoxide alarms.",
        ],
        keys: "move in checklist utilities locks address",
      },
      {
        id: "papers",
        q: "Where are my closing papers?",
        a: [
          "In your Documents tab, kept for good. Hold on to your closing statement for taxes and for when you sell someday.",
        ],
        keys: "documents papers closing statement deed",
      },
      {
        id: "home-value",
        q: "Can Zack tell me what my home is worth later?",
        a: [
          "Anytime. Text Zack for a look at your home's value based on recent sales near you. It's handy for refinancing, insurance or planning your next move.",
        ],
        keys: "value worth refinance cma equity",
      },
    ],
  },
];

export const ALL_ANSWERS = TOPICS.flatMap((t) => t.answers.map((a) => ({ ...a, topic: t.key, topicLabel: t.label })));

export function findAnswer(id: string) {
  return ALL_ANSWERS.find((a) => a.id === id);
}

// Plain text of an answer, for searching.
export const plain = (a: Answer) => [a.q, ...a.a, a.keys ?? ""].join(" ").toLowerCase();

// The answers are written with Zack's first name. Another agent's site shows that agent's instead.
export const forAgent = (text: string, first: string) => text.replace(/\bZack\b/g, first);
