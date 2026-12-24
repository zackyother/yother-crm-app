"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { ALL_ANSWERS, ANSWERS_REVIEWED, plain, TOPICS, type Answer, type TopicKey } from "@/lib/answers";
import { track } from "@/components/track";
import { Avatar, dashboardName, Icon, ICON, ZACK_SMS } from "@/app/deal/card-bits";

const sms = (body: string) => `${ZACK_SMS}?&body=${encodeURIComponent(body)}`;
const words = (s: string) => s.toLowerCase().replace(/[^a-z0-9$% ]+/g, " ").split(/\s+/).filter((w) => w.length > 1);

// Score an answer for the search box: every word must appear somewhere (prefix match, so
// "inspect" finds "inspection"); words in the question count more than words in the body.
function score(a: Answer, terms: string[]): number {
  const q = a.q.toLowerCase();
  const all = plain(a);
  let s = 0;
  for (const t of terms) {
    if (!all.includes(t)) return 0;
    s += q.includes(t) ? 3 : 1;
  }
  return s;
}

export function AnswerBody({ lines }: { lines: string[] }) {
  // Paragraphs, with runs of "- " lines turned into one bullet list.
  const out: React.ReactNode[] = [];
  let list: string[] = [];
  const flush = () => { if (list.length) { out.push(<ul key={`l${out.length}`}>{list.map((x) => <li key={x}>{x}</li>)}</ul>); list = []; } };
  for (const l of lines) {
    if (l.startsWith("- ")) list.push(l.slice(2));
    else { flush(); out.push(<p key={`p${out.length}`}>{l}</p>); }
  }
  flush();
  return <>{out}</>;
}

export default function AnswersView({ order, initialTopic, initialQuery, theme, tabs, firstName }: {
  order: TopicKey[]; initialTopic: TopicKey | null; initialQuery: string; theme?: string; tabs: React.ReactNode; firstName: string | null;
}) {
  const [query, setQuery] = useState(initialQuery);
  const [topic, setTopic] = useState<TopicKey | null>(initialTopic);
  const [openId, setOpenId] = useState<string | null>(null);
  const listTop = useRef<HTMLDivElement>(null);

  const topics = useMemo(() => order.map((k) => TOPICS.find((t) => t.key === k)!).filter(Boolean), [order]);
  const terms = useMemo(() => words(query), [query]);
  const results = useMemo(() => {
    if (!terms.length) return null;
    return ALL_ANSWERS
      .map((a) => ({ a, s: score(a, terms) }))
      .filter((r) => r.s > 0 && (!topic || r.a.topic === topic))
      .sort((x, y) => y.s - x.s)
      .map((r) => r.a);
  }, [terms, topic]);

  // Keep the address bar in step, so a link to "/answers?topic=offers" or "#earnest-money" works
  // and the back button returns to the same view.
  useEffect(() => {
    const u = new URL(window.location.href);
    if (topic) u.searchParams.set("topic", topic); else u.searchParams.delete("topic");
    if (query.trim()) u.searchParams.set("q", query.trim()); else u.searchParams.delete("q");
    window.history.replaceState(null, "", u.toString());
  }, [topic, query]);

  // Opened from a link to one answer (#earnest-money): open it and bring it into view.
  useEffect(() => {
    const id = decodeURIComponent(window.location.hash.slice(1));
    if (!id || !ALL_ANSWERS.some((a) => a.id === id)) return;
    setOpenId(id);
    requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView({ block: "start" }));
  }, []);

  // One search result: open it straight away.
  const single = results?.length === 1 ? results[0].id : null;

  const pick = (k: TopicKey | null) => {
    setTopic(k);
    setOpenId(null);
    if (listTop.current && listTop.current.getBoundingClientRect().top < 0) listTop.current.scrollIntoView({ block: "start" });
  };

  const item = (a: Answer & { topicLabel?: string }, showTopic = false) => (
    <details key={a.id} id={a.id} className="ak-item" open={openId === a.id || single === a.id}
      onToggle={(e) => { const o = (e.currentTarget as HTMLDetailsElement).open; if (o) { setOpenId(a.id); track("answer", a.id); } else if (openId === a.id) setOpenId(null); }}>
      <summary>
        <span className="ak-q">{showTopic && a.topicLabel && <span className="c-kicker">{a.topicLabel}</span>}{a.q}</span>
        <span className="ak-plus" aria-hidden="true" />
      </summary>
      <div className="ak-a">
        <AnswerBody lines={a.a} />
        <a className="ak-ask" href={sms(`Hi Zack, a question about "${a.q}" `)}><Icon d={ICON.chat} size={16} />Ask Zack about this</a>
      </div>
    </details>
  );

  const shown = topic ? topics.filter((t) => t.key === topic) : topics;

  return (
    <div className="p-shell ak" data-theme={theme}>
      <header className="ak-head">
        <div className="ak-head-in">
          <div className="ak-title">
            <Link href="/deal" className="ak-back" aria-label="Back to your home page"><Icon d="M15 5l-7 7 7 7" size={20} /></Link>
            <div><span className="c-kicker">{dashboardName(firstName)}</span><h1>Ask Zack anything</h1><span className="p-sub">Plain answers to the questions clients ask most</span></div>
          </div>
          <a href={ZACK_SMS} className="ak-av" aria-label="Text Zack"><Avatar size="sm" /></a>
        </div>
      </header>

      <div className="ak-body">
        <aside className="ak-side">
          <form className="ak-search" role="search" onSubmit={(e) => { e.preventDefault(); (document.activeElement as HTMLElement | null)?.blur(); }}>
            <Icon d={ICON.search} size={18} />
            <input type="search" value={query} onChange={(e) => { setQuery(e.target.value); setOpenId(null); }}
              placeholder="Search the answers" aria-label="Search the answers" enterKeyHint="search" autoComplete="off" maxLength={80} />
            {query && <button type="button" className="ak-x" aria-label="Clear the search" onClick={() => setQuery("")}>×</button>}
          </form>

          <nav className="ak-topics" aria-label="Topics">
            <button type="button" className={!topic ? "on" : ""} aria-pressed={!topic} onClick={() => pick(null)}>
              <span className="ak-tic"><Icon d={ICON.book} size={18} /></span><span className="ak-tl">All topics</span><span className="ak-n">{ALL_ANSWERS.length}</span>
            </button>
            {topics.map((t) => (
              <button key={t.key} type="button" className={topic === t.key ? "on" : ""} aria-pressed={topic === t.key} onClick={() => pick(topic === t.key ? null : t.key)}>
                <span className="ak-tic"><Icon d={t.icon} size={18} /></span><span className="ak-tl">{t.label}</span><span className="ak-n">{t.answers.length}</span>
              </button>
            ))}
          </nav>

          <section className="p-card ak-zack ak-zack-side" aria-label="Text Zack">
            <div className="c-update-head"><Avatar size="sm" /><div><b>Don&rsquo;t see your question?</b><span className="p-sub">Texts go straight to Zack.</span></div></div>
            <a className="p-btn" href={sms(query.trim() ? `Hi Zack, ${query.trim()}` : "Hi Zack, a question: ")}><Icon d={ICON.chat} /> Text Zack</a>
          </section>
        </aside>

        <main className="ak-main" ref={listTop}>
          <p className="ak-note"><Icon d={ICON.shield} size={16} /><span>General information about buying and selling in Alabama, not legal, tax or lending advice. For your own deal, text Zack.</span></p>

          {results ? (
            results.length ? (
              <section className="p-card ak-list" aria-label="Search results">
                <div className="ak-list-h"><h2>{results.length} answer{results.length === 1 ? "" : "s"} for &ldquo;{query.trim()}&rdquo;</h2>{topic && <button type="button" className="link" onClick={() => setTopic(null)}>Search all topics</button>}</div>
                {results.map((a) => item(a, true))}
              </section>
            ) : (
              <section className="p-card c-empty-sm ak-none">
                <span className="c-empty-ic"><Icon d={ICON.search} size={22} /></span>
                <h2>No answer for that yet</h2>
                <p className="p-sub">Try another word, or send Zack your question. You&rsquo;ll get an answer for your situation, not a general one.</p>
                <a className="p-btn" href={sms(`Hi Zack, ${query.trim()}`)}>Text Zack this question</a>
                <button type="button" className="link" onClick={() => setQuery("")}>Clear the search</button>
              </section>
            )
          ) : (
            shown.map((t) => (
              <section key={t.key} className="p-card ak-list" aria-labelledby={`h-${t.key}`}>
                <div className="ak-list-h">
                  <span className="ak-tic"><Icon d={t.icon} size={18} /></span>
                  <div><h2 id={`h-${t.key}`}>{t.label}</h2><span className="p-sub">{t.blurb}</span></div>
                </div>
                {t.answers.map((a) => item(a))}
              </section>
            ))
          )}

          <section className="p-card ak-zack ak-zack-main" aria-label="Text Zack">
            <div className="c-update-head"><Avatar size="sm" /><div><b>Don&rsquo;t see your question?</b><span className="p-sub">Texts go straight to Zack.</span></div></div>
            <a className="p-btn" href={sms(query.trim() ? `Hi Zack, ${query.trim()}` : "Hi Zack, a question: ")}><Icon d={ICON.chat} /> Text Zack</a>
          </section>

          <p className="p-fine ak-fine">
            These answers are general information, not advice, and may not fit every situation. Your contract, lender and closing attorney or title company have the final word on your deal. Last reviewed {ANSWERS_REVIEWED}.
          </p>
        </main>
      </div>
      {tabs}
    </div>
  );
}
