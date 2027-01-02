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
        id: "pre-qualified",
        q: "What's the difference between pre-qualified and pre-approved?",
        a: [
          "Pre-qualified is usually a quick estimate from what you tell a lender, often without checking any papers.",
          "Pre-approved goes further. The lender checks your credit and your papers, then gives you a letter saying how much they're ready to lend, as long as the appraisal and the final review go well.",
          "Lenders don't all use these words the same way, so ask what your letter is based on. Neither one is a final loan approval, and neither locks your rate.",
        ],
        keys: "prequalified prequalification preapproved letter difference estimate lender",
      },
      {
        id: "lender-papers",
        q: "What will a lender ask me for?",
        a: [
          "Every lender has its own list, but it often includes:",
          "- A photo ID.",
          "- Recent pay stubs and W-2s, or tax returns if you work for yourself.",
          "- Recent bank and investment statements.",
          "- What you owe on cars, student loans and credit cards.",
          "- A letter from family if part of your down payment is a gift.",
          "Send these to your lender the secure way they give you, not by text. Zack doesn't need to see them and only asks for your pre-approval letter.",
        ],
        short: [
          "Every lender has its own list, but it often includes a photo ID, recent pay stubs and W-2s (or tax returns if you work for yourself), recent bank statements, and what you owe on cars, student loans and credit cards.",
          "If part of your down payment is a gift, they may want a letter from whoever gave it.",
          "Send these to your lender the secure way they give you, not by text. Zack only needs your pre-approval letter.",
        ],
        keys: "documents paperwork w2 w-2 pay stubs bank statements tax returns gift letter preapproval",
      },
      {
        id: "compare-lenders",
        q: "How do I compare lenders?",
        a: [
          "Ask each one the same things: the interest rate, their fees, what you'd pay each month and how much cash you'd need at closing.",
          "Once you have a home in mind, ask for a Loan Estimate. Lenders all use the same form, so you can read two or three side by side. They have 3 business days to send it after you give them your basic details and the address, and you don't need a signed contract first.",
          "Credit checks from several mortgage lenders within 45 days count as one on your credit report, so asking a few lenders doesn't hurt your score more than asking one.",
          "You choose the lender and the loan.",
        ],
        keys: "loan estimate shop around rates fees credit score inquiry pull lender quotes",
      },
      {
        id: "rate-lock",
        q: "What is a rate lock?",
        a: [
          "Mortgage rates can change from day to day. A rate lock is a lender's promise to hold your rate for a set number of days while your loan is finished.",
          "Ask each lender when you can lock, how long it lasts, what it costs to extend if closing runs late, and what happens if rates drop after you lock. Many buyers lock once they're under contract on a home.",
          "Your lender sets and locks your rate, not Zack. Get the terms in writing from them.",
        ],
        keys: "interest rate lock float extend mortgage rates",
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
      {
        id: "home-inspection",
        q: "What happens at my home inspection?",
        a: [
          "An inspector looks at what they can see and reach: the roof, attic, structure, plumbing, electrical, heating and cooling. It often takes a few hours. Go along if you can, so they can show you what they found.",
          "You get a written report with photos. It isn't a pass or fail. You and Zack use it to decide what, if anything, to ask the seller for before your inspection period ends.",
          "Ask whether the home needs extra checks, like termites, radon, a septic tank or a well. You can choose any inspector.",
        ],
        keys: "inspector report radon termite septic well repairs inspection",
      },
      {
        id: "loan-on-track",
        q: "How do I keep my loan on track?",
        a: [
          "Your lender now does a full review before the final yes. Expect to be asked for papers more than once, and send each one as soon as you can. A slow answer can push back your closing.",
          "Until you close, check with your lender before you open a credit card, finance a car or furniture, change jobs or move large sums of money. They may look at your credit and your job again right before closing.",
          "Your lender decides on your loan. Zack keeps an eye on the dates.",
        ],
        keys: "underwriting loan application approval new credit job change documents lender",
      },
      {
        id: "appraisal",
        q: "What does the appraisal do?",
        a: [
          "If you're getting a loan, your lender has an independent appraiser estimate what the home is worth. You're entitled to a copy before closing.",
          "It isn't an inspection, so don't count on it to tell you what needs fixing.",
          "If the value comes in below your price, text Zack. There's more than one way to handle it, and your contract says which ones you have.",
        ],
        keys: "appraiser value lender worth appraisal",
      },
      {
        id: "home-insurance",
        q: "When do I need homeowners insurance?",
        a: [
          "If you're getting a loan, your lender will want proof of it before closing. Start early and get two or three quotes for the same coverage. Ask about each deductible, including the one for wind and hail.",
          "A homeowners policy usually doesn't cover floods. That's a separate policy, and a lender will usually require it if the home is in a high-risk flood zone.",
          "An insurance agent can tell you exactly what a policy covers. You can choose any company.",
        ],
        keys: "insurance quote policy deductible flood wind hail binder proof",
      },
      {
        id: "clear-to-close",
        q: "What does clear to close mean?",
        a: [
          "Your lender has finished its review, and your loan is ready for closing.",
          "Watch for your Closing Disclosure. It shows your final loan terms and how much to bring, and it has to reach you at least 3 business days before closing.",
          "Keep things steady until you've signed. Check with your lender before you take on new credit or change jobs.",
        ],
        keys: "final approval loan approved ctc underwriting closing disclosure",
      },
      {
        id: "walk-through-check",
        q: "What should I check at my final walk-through?",
        a: [
          "- Repairs: the ones you agreed on are done. Ask for the receipts.",
          "- What works: lights, faucets, toilets, hot water, heating and cooling, appliances and the garage door.",
          "- What stays: everything the contract says stays is there, and the seller's things are gone.",
          "- Damage: nothing new from the move.",
          "It isn't a second inspection. If something isn't right, tell Zack before you sign at closing, not after.",
        ],
        short: [
          "Repairs: the ones you agreed on are done. Ask for the receipts.",
          "What works: lights, faucets, toilets, hot water, heating and cooling, appliances and the garage door.",
          "What stays: everything the contract says stays is there, and the seller's things are gone.",
          "If something isn't right, tell Zack before you sign at closing, not after.",
        ],
        keys: "walkthrough final walk through checklist repairs receipts before closing",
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
        id: "listing-views",
        q: "What do online views and saves mean?",
        a: [
          "Views count how many times your listing was opened on home search sites. Saves count how many times a shopper tapped the heart or star to keep it. The same person can be counted more than once, like on a phone and then a computer.",
          "They show whether your photos and price are catching attention. A view isn't a visit and a save isn't an offer, so showings, feedback and offers tell you more.",
          "A big jump or drop is worth talking over with Zack.",
        ],
        keys: "zillow realtor.com clicks hearts favorites traffic online views saves reach",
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
      {
        id: "pick-a-price",
        q: "How do I choose between the prices?",
        a: [
          "- Close to recent sales: tends to bring the most showings early, when a new listing gets the most attention.",
          "- Higher: leaves room to negotiate, but can mean fewer showings and more days on market. Buyers often see a price cut later.",
          "- A little lower: can bring more buyers and sometimes more than one offer, but there's no promise it sells for more.",
          "Zack can walk you through each one. You decide.",
        ],
        short: [
          "Close to recent sales: tends to bring the most showings early, when a new listing gets the most attention.",
          "Higher: leaves room to negotiate, but can mean fewer showings and more days on market.",
          "A little lower: can bring more buyers and sometimes more than one offer, but there's no promise it sells for more.",
          "Zack can walk you through each one. You decide.",
        ],
        keys: "list price choose higher lower strategy days on market",
      },
      {
        id: "listing-words",
        q: "What goes in a listing description?",
        a: [
          "Lead with what stands out, and stick to facts: the rooms, what you've updated and when, the lot and the garage. If you're not sure of a year or a size, leave it out or ask Zack.",
          "Describe the home, not who should live in it. Words like \"perfect for a young family\" are left out, because housing is open to everyone.",
          "School zones can change, so Zack checks them before naming any. Zack also checks the wording against the MLS rules.",
        ],
        keys: "description listing write words fair housing schools mls",
      },
      {
        id: "photo-day",
        q: "How do I get ready for photo day?",
        a: [
          "- Inside: clear the kitchen and bathroom counters, make the beds, open the blinds and replace any burned-out bulbs.",
          "- Put away: family photos, mail, medicines, valuables and anything with your name or an account number on it.",
          "- Outside: move the cars, mow, and put away hoses, trash cans and toys.",
          "- Pets: plan where they'll be, and tuck away bowls and beds.",
          "Not sure about something? Ask Zack.",
        ],
        short: [
          "Inside: clear the kitchen and bathroom counters, make the beds, open the blinds and replace any burned-out bulbs.",
          "Put away: family photos, mail, medicines, valuables and anything with your name or an account number on it.",
          "Outside: move the cars, mow, and put away hoses, trash cans and toys.",
          "Pets: plan where they'll be, and tuck away bowls and beds.",
        ],
        keys: "photos pictures photographer shoot prepare declutter pets",
      },
      {
        id: "termite-bond",
        q: "What is a termite bond?",
        a: [
          "A contract with a pest control company to check your home for termites and treat it if they find any, usually renewed each year. Some also pay to repair termite damage. Others only cover treating it again.",
          "Buyers often ask for one. Many can move to the new owner, sometimes for a fee.",
          "If you have one, find the contract or the company's name for Zack. The company can tell you what it covers and how to pass it on.",
        ],
        keys: "termite bond pest control transfer contract retreat repair",
      },
      {
        id: "flood-zone",
        q: "How do I know if my home is in a flood zone?",
        a: [
          "FEMA, the federal emergency agency, maps flood risk. You can look up any address for free at msc.fema.gov.",
          "In a high-risk zone, a buyer's lender will usually require flood insurance. Homes outside one can still flood.",
          "Tell Zack what you know: the zone if you have it, and whether water has ever come in. It's fine not to be sure.",
        ],
        keys: "flood zone fema map insurance water high risk",
      },
      {
        id: "easements",
        q: "What's an easement?",
        a: [
          "It gives someone else the right to use part of your land for one purpose, like a power line, a drainage path or a driveway you share. Most are on record with the county, and many homes have at least one.",
          "A boundary dispute is a disagreement over where the property line is, like a fence in the wrong spot.",
          "The closing company searches the records, but a handshake deal with a neighbor won't be in them. That's why it helps to tell Zack.",
        ],
        keys: "easement shared driveway boundary property line fence survey utility access",
      },
      {
        id: "permits",
        q: "Did my work need a permit?",
        a: [
          "It depends on the job and where the home is. Additions, structural changes and much electrical, plumbing, and heating and cooling work usually do.",
          "Inside Huntsville, most jobs over $250 need one. Painting, fencing and floor covering don't. Other cities and the county have their own rules.",
          "Not sure? Tell Zack what was done and who did it. Receipts and contractor names help.",
        ],
        keys: "building permit addition renovation contractor inspection city county",
      },
      {
        id: "leased-equipment",
        q: "What counts as leased equipment?",
        a: [
          "Anything in the home you're renting or still paying a company for, like solar panels, an alarm system, a water softener or a propane tank.",
          "Your contract with that company says what happens when you sell. The buyer may be able to take it over, or it may have to be paid off or removed.",
          "Passing one on can take a while, so find the paperwork or the company's name for Zack early.",
        ],
        keys: "leased solar panels alarm security water softener propane tank lease financed",
      },
      {
        id: "inspection-ready",
        q: "How do I get ready for the buyer's inspection?",
        a: [
          "- Keep the power, water and gas on.",
          "- Clear a path to the attic, crawl space, electrical panel, water heater, and heating and cooling units.",
          "- Unlock the garage, gates and sheds, or tell Zack how to get in.",
          "- Take pets with you, and put away valuables, medicines and personal papers.",
          "It often takes a few hours and the buyer may come along, so plan to be out. If they ask for repairs afterward, Zack goes over it with you and you decide how to answer.",
        ],
        short: [
          "Keep the power, water and gas on.",
          "Clear a path to the attic, crawl space, electrical panel, water heater, and heating and cooling units. Unlock the garage, gates and sheds.",
          "Take pets with you, and put away valuables, medicines and personal papers. It often takes a few hours, so plan to be out.",
          "If the buyer asks for repairs afterward, Zack goes over it with you and you decide how to answer.",
        ],
        keys: "inspector access buyer inspection prepare utilities attic crawl space pets",
      },
      {
        id: "agreed-repairs",
        q: "How do I handle the repairs I agreed to?",
        a: [
          "Do what your signed agreement lists, by the date it gives. Use a licensed, insured pro for work that needs one, like electrical, plumbing, roofing, or heating and cooling.",
          "Keep every invoice and receipt. The buyer may ask for them, and checks the work at the final walk-through.",
          "If something can't be done in time, or a pro finds more than you expected, tell Zack right away. The buyer has to agree to any change.",
        ],
        keys: "repairs repair agreement receipts contractor licensed deadline",
      },
      {
        id: "appraisal-ready",
        q: "How do I get ready for the appraisal?",
        a: [
          "The buyer's lender has an independent appraiser estimate what your home is worth. They look at it inside and out, take photos, and compare it with recent sales nearby. It's usually quicker than the inspection.",
          "Keep the power and water on, and every room, the attic and the crawl space easy to reach. Write down what you've updated and roughly when, like the roof or kitchen, and give the list to Zack.",
          "The value is the appraiser's call, not yours, the buyer's or Zack's.",
        ],
        keys: "appraiser appraisal prepare updates list value",
      },
      {
        id: "payoff",
        q: "How does my mortgage get paid off?",
        a: [
          "The closing company gets the exact amount from your lender and pays it out of the sale. It's usually a little different from the balance on your last statement, because interest adds up each day until closing.",
          "Tell the closing company about every loan on the home, like a second mortgage or a home equity line. Give them your loan number the way they ask for it, not by text.",
          "Keep making your regular payments until closing.",
        ],
        keys: "mortgage payoff loan balance second mortgage heloc home equity line",
      },
      {
        id: "leaving-the-home",
        q: "How should I leave the home for the buyer?",
        a: [
          "- Empty and clean: your things and any trash are out, floors swept, counters wiped. Your contract has the exact terms.",
          "- What's attached stays: light fixtures, ceiling fans, curtain rods and built-in shelves, unless the contract says you're taking them. Ask Zack before you take anything down.",
          "- Keys and codes: leave keys, garage remotes, mailbox keys, codes and manuals in one spot, and tell Zack where.",
          "- Photos: take a few of each empty room.",
        ],
        short: [
          "Empty and clean: your things and any trash are out, floors swept, counters wiped. Your contract has the exact terms.",
          "What's attached stays: light fixtures, ceiling fans, curtain rods and built-in shelves, unless the contract says you're taking them. Ask Zack before you take anything down.",
          "Keys and codes: leave keys, remotes, codes and manuals in one spot, and tell Zack where.",
        ],
        keys: "move out clean empty fixtures stays keys remotes manuals",
      },
      {
        id: "walk-through-ready",
        q: "What happens at the buyer's final walk-through?",
        a: [
          "Shortly before closing, the buyer takes a last look to check the home is how the contract says it should be. You don't need to be there.",
          "Have any repairs you agreed to finished, with the receipts ready. Leave the power, water and gas on. Have your things out, unless your contract lets you stay longer.",
          "If the buyer finds a problem, Zack tells you right away. Nothing in your contract changes unless you agree to it.",
        ],
        keys: "final walkthrough walk through buyer receipts utilities seller",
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
        id: "locks-shutoffs",
        q: "How do I change the locks and find my shutoffs?",
        a: [
          "You can't know how many old keys are out there. A locksmith can rekey the locks you have, so old keys stop working, or put in new ones. Reset the garage, keypad and alarm codes too.",
          "- Water: the main shutoff is often where the line comes in, like a crawl space, garage or utility closet. There's usually another at the meter near the street.",
          "- Electric: the panel is usually in a garage, hallway or utility room. Label any breaker that isn't.",
          "- Gas: a valve near the meter. If you smell gas, leave first, then call the gas company or 911 from outside. Let them turn it back on.",
          "Your inspection report may say where each one is.",
        ],
        short: [
          "Locks: a locksmith can rekey the ones you have, so old keys stop working. Reset the garage, keypad and alarm codes too.",
          "Water: the main shutoff is often where the line comes in, like a crawl space, garage or utility closet. There's usually another at the meter near the street.",
          "Electric: the panel is usually in a garage, hallway or utility room.",
          "Gas: a valve near the meter. If you smell gas, leave first, then call the gas company or 911 from outside.",
        ],
        keys: "rekey locks keys locksmith water main shutoff breaker panel gas valve leak",
      },
      {
        id: "hvac-filter",
        q: "How do I change my HVAC filter?",
        a: [
          "Look for a slot at the indoor unit, or behind a grille on a wall or ceiling. Some homes have more than one. The size is printed on the edge, like 16x25x1.",
          "Turn the system off, slide in the new one with its arrow pointing the way the air flows, toward the unit, and turn it back on.",
          "Check it every month and change it every 1 to 3 months, or as the package says. Pets, allergies and dusty projects mean more often.",
        ],
        keys: "air filter furnace ac heating cooling size replace monthly",
      },
      {
        id: "alarms",
        q: "How do I look after smoke and carbon monoxide alarms?",
        a: [
          "Press the test button on each one. Once a month is best, and at the very least when the clocks change. Change the batteries at least once a year, unless they're sealed in.",
          "Replace smoke alarms 10 years after the date on the back. Carbon monoxide alarms often wear out sooner, so check theirs too.",
          "Have a smoke alarm in every bedroom, outside each sleeping area and on every level. If you have gas, a fireplace or an attached garage, have carbon monoxide alarms outside the sleeping areas and on every level.",
          "If a carbon monoxide alarm goes off, get everyone outside and call 911.",
        ],
        keys: "smoke detector co detector carbon monoxide battery test fire chirp",
      },
      {
        id: "storm-prep",
        q: "How do I get ready for storm season?",
        a: [
          "North Alabama can see strong storms in spring and again in late fall.",
          "- Have branches near the roof trimmed. Leave any near power lines to the power company or a pro.",
          "- Clear the gutters, and look at the roof from the ground for missing or lifted shingles.",
          "- Put away patio furniture and grills when high winds are coming.",
          "- Take a video of every room for insurance, and know your wind and hail deductible.",
          "- Have a way to get weather alerts, and pick the spot in your home where you'd go.",
          "Afterward, stay away from downed lines, take pictures before you clean up, and be careful with contractors who come to the door.",
        ],
        short: [
          "Before: have branches near the roof trimmed (leave any near power lines to a pro), clear the gutters, and look at the roof from the ground for missing shingles.",
          "For insurance: take a video of every room, and know your wind and hail deductible.",
          "For you: have a way to get weather alerts, and pick the spot in your home where you'd go.",
          "After: stay away from downed lines, take pictures before you clean up, and be careful with contractors who come to the door.",
        ],
        keys: "tornado storm wind hail roof trees gutters insurance weather shelter",
      },
      {
        id: "freeze-prep",
        q: "How do I keep my pipes from freezing?",
        a: [
          "Before the first freeze:",
          "- Unhook garden hoses and cover outdoor faucets. If one has a shutoff inside, close it and open the faucet to drain it.",
          "- Wrap any pipes you can see in the crawl space, attic or garage.",
          "- If your crawl space has vents, close them for hard freezes and open them again when it warms up.",
          "When it's very cold, keep the heat on even if you're away, let faucets on outside walls drip, and open the cabinets under sinks.",
          "If a pipe freezes, never thaw it with a flame. If one bursts, shut off the main water first, then call a plumber and your insurance company.",
        ],
        short: [
          "Before the first freeze: unhook hoses, cover outdoor faucets and wrap any pipes you can see. If your crawl space has vents, close them for hard freezes and open them again when it warms up.",
          "When it's very cold: keep the heat on even if you're away, let faucets on outside walls drip, and open the cabinets under sinks.",
          "If a pipe bursts: shut off the main water first, then call a plumber and your insurance company.",
        ],
        keys: "freeze frozen pipes winter cold burst plumber faucet crawl space vents drip",
      },
      {
        id: "dryer-vent",
        q: "Why do I need to clean the dryer vent?",
        a: [
          "Lint builds up in the vent, and it's a common cause of dryer fires. Clean the lint screen with every load, and have the whole vent cleaned about once a year.",
          "It's time when clothes take longer to dry, the laundry room gets hot, or the flap outside barely opens. If you smell burning, stop the dryer and have it looked at before you use it again.",
        ],
        keys: "dryer lint vent duct fire laundry clean",
      },
      {
        id: "termites",
        q: "How do I check for termites?",
        a: [
          "A few times a year, walk around the outside and look for thin mud tubes running up the foundation, wood that sounds hollow, and small piles of wings, mostly in spring.",
          "Keep mulch, firewood and soil away from wood siding, and fix leaks that keep the ground by the house wet.",
          "If you have a termite bond, keep the contract and let the company do its yearly inspection. If you see signs, leave them alone and call a licensed pest control company.",
        ],
        keys: "termite bond pest bugs swarm mud tubes inspection",
      },
      {
        id: "hiring-a-pro",
        q: "What should I check before I hire a pro?",
        a: [
          "These help with anyone, including the pros Zack recommends:",
          "- Ask for their license number if the work needs one, like electrical, plumbing and HVAC, and look it up with the state.",
          "- Ask for proof of insurance.",
          "- For a bigger job, get two or three written quotes, with the price, the dates and the warranty.",
          "- Ask whether it needs a permit, and who gets it.",
          "- Pay a deposit and then as the work gets done, not everything up front.",
          "Be careful with anyone who knocks after a storm, wants cash only, pushes you to sign today, or offers to cover your insurance deductible.",
        ],
        short: [
          "Ask for their license number if the work needs one, and for proof of insurance.",
          "For a bigger job, get two or three written quotes, with the price, the dates and the warranty. Ask whether it needs a permit, and who gets it.",
          "Pay a deposit and then as the work gets done, not everything up front.",
          "Be careful with anyone who knocks after a storm, wants cash only, pushes you to sign today, or offers to cover your insurance deductible.",
        ],
        keys: "contractor license insurance quote permit deposit scam roofer plumber electrician handyman",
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
