// Every fixed line a client can read from the page assistant, in one place, so the agent can review
// the wording. {agent}, {phone} and the rest are filled from settings (see fill()).
export const WORDS = {
  title: "Ask a question",
  who: "AI, not {agent}. It can be wrong.",
  hello: "Tell me what you're looking for in your own words, or ask about your page. You can still use the search and filters yourself anytime.",
  helloDeal: "Ask me about your page: a price, a date, a document or what happens next. I can search homes for you too.",
  helloNoHomes: "Ask me about your page: what's next, a date, a document, or how something works.",
  placeholder: "Ask or describe a home",
  privacy: "What you ask, and what it looks up to answer you, goes to Claude, an AI service made by Anthropic. This site doesn't save the chat, and it clears when you close the tab. {agent} only sees a note if you send one. Please don't type card, bank or Social Security numbers.",
  practice: "Practice replies. The real AI isn't connected on this test site yet.",
  chip: "Describe what you want",
  pill: "Ask",
  tip: "New: tell me what you want and I'll set the filters.",
  tipDeal: "New: your AI assistant for questions about {topic}.",
  detail: "Ask about this home",
  detailSub: "Get a quick answer from the AI assistant, or ask {agent}.",

  // When something stops it
  dailyLimit: "You've reached today's limit for the assistant. It opens again tomorrow. {agent} is a text away at {phone}.",
  slowDown: "That's a lot of messages at once. Give it a minute, then try again.",
  siteLimit: "The assistant is taking a break right now. Search and filters still work, and you can text {agent} at {phone}.",
  trouble: "I couldn't finish that one. Try asking again, or text {agent} at {phone}.",
  refused: "I can't help with that one here. You can text {agent} at {phone}.",
  tooLong: "That message is a bit long for me. Try it in a sentence or two.",

  // Said when a reply doesn't pass the checks in rules.ts
  notSure: "I want to be sure I only tell you about real homes from the search, and I couldn't match one I was about to mention. Try the homes listed here, or ask {agent}.",
  checkQuote: "Please check the exact wording in the paper itself.",
  legal: "This is what the paper says, not advice about it.",

  sent: "Sent to {agent}.",
} as const;

// Questions about a sale or purchase come from starters.ts, because they depend on what's on the page.
export const STARTERS = {
  homes: ["3 bedrooms in Madison under $400K", "One level with a fenced yard", "What's new this week?", "Something with a garage and an office"],
  none: ["Find 3 bedrooms under $400K", "What are the steps to buying?", "What are closing costs?"],
  home: ["Tell me about this home", "Does it have a garage?", "Find homes like this for less"],
} as const;
