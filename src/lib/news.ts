// Local real estate headlines from the Huntsville Business Journal's public RSS feed.
// Clients see the headline and a link to read it on the Journal's own site.
export type NewsItem = { title: string; link: string; date: string | null };

const FEED = "https://huntsvillebusinessjournal.com/category/real-estate/feed/";
export const NEWS_SOURCE = "Huntsville Business Journal";

function decode(s: string) {
  return s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCharCode(parseInt(h, 16)))
    .replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .trim();
}

export async function localNews(limit = 5): Promise<NewsItem[]> {
  try {
    const res = await fetch(FEED, { next: { revalidate: 3600 }, headers: { "User-Agent": "YotherRealtyPortal/1.0" } });
    if (!res.ok) return [];
    const xml = await res.text();
    const items = xml.split("<item>").slice(1, limit + 1);
    return items.flatMap((raw) => {
      const pick = (tag: string) => raw.match(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`))?.[1];
      const title = pick("title");
      const link = pick("link");
      if (!title || !link || !/^https:\/\/huntsvillebusinessjournal\.com\//.test(decode(link))) return [];
      const d = pick("pubDate");
      return [{ title: decode(title), link: decode(link), date: d ? new Date(decode(d)).toISOString() : null }];
    });
  } catch {
    return [];
  }
}
