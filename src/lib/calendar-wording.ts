// Every line a client reads around "Add to calendar", and what lands in their calendar, in one place
// for the agent to review. {agent}, {name}, {brokerage}, {phone} and {link} come from settings.
export type CalWho = { agent: string; name: string; brokerage: string; phone: string; link: string };
export const calWho = (s: { agent_name: string; brokerage_name: string; agent_phone: string }, link: string): CalWho =>
  ({ agent: s.agent_name.split(/\s+/)[0], name: s.agent_name, brokerage: s.brokerage_name, phone: s.agent_phone, link });
export const fill = (line: string, w: CalWho, more: Record<string, string | number> = {}) => line.replace(/\{(\w+)\}/g, (all, k: string) => String(({ ...w, ...more } as Record<string, string | number>)[k] ?? all));

// How long a showing or a timed deadline takes up. The portal only knows when one starts.
export const TOUR_MINUTES = 30;
export const DATE_MINUTES = 60;

export const CAL = {
  // On the page
  add: "Add to calendar",
  addShort: "Add",
  addName: "Add {what} to your calendar",
  addDay: "Add all {n} to calendar",
  addThatDay: "Add all {n} on {day}",
  addDates: "Add all to calendar",
  // The sheet that opens
  title: "Add to your calendar",
  apple: "Apple Calendar", appleSub: "iPhone, iPad or Mac",
  google: "Google Calendar", googleSub: "Android phone or any computer",
  outlook: "Outlook", outlookSub: "On a computer, or another calendar app",
  separate: "{n} separate entries",
  together: "One entry with all {n} homes and times",
  dates: "Key dates",
  datesOneByOne: "For Google or Outlook, tap Add under each date instead.",
  waiting: "This time isn't confirmed yet, and your calendar will say so too.",
  waitingOne: "One of these times isn't confirmed yet, and your calendar will say so too.",
  waitingMore: "{k} of these times aren't confirmed yet, and your calendar will say so too.",
  copy: "This saves a copy. If a time changes, your page will show the new one but your calendar won't, so check here before you go. To update it, delete the old entry and add it again.",
  copyDates: "This saves a copy. If a date changes, your page will show the new one but your calendar won't. To update it, delete the old entry and add it again.",
  // In their calendar
  tour: "Showing: {home}",
  tourOpen: "Not confirmed yet, showing: {home}",
  tourNoAddress: "a home on your list",
  tourCity: "a home in {city}",
  day: "{n} showings with {agent}",
  dayOpen: "{n} showings with {agent} ({k} not confirmed yet)",
  dayLine: "{time}: {home}",
  notYet: " (not confirmed yet)",
  openNote: "This time isn't confirmed yet. Check your page before you go.",
  with: "With {name}, {brokerage}. Call or text {phone}.",
  latest: "Times can change. The latest is on your page: {link}",
  latestDates: "Dates can change. The latest is on your page: {link}",
  date: "{label}: {home}",
  // If the button is tapped after something changed
  gone: "That time has changed or passed. Your page has the latest.",
  failed: "That didn't load. Go back to your page and try again.",
  back: "Back to your page",
};
