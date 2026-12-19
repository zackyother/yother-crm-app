import { react } from "./actions";

// Like / pass buttons. Plain forms, so they work even before the page's scripts load.
export function Reactions({ listingKey, reaction, back }: { listingKey: string; reaction?: string | null; back: string }) {
  return (
    <div className="h-react">
      <form action={react}>
        <input type="hidden" name="listing_key" value={listingKey} /><input type="hidden" name="reaction" value="pass" /><input type="hidden" name="back" value={back} />
        <button className={`h-pass${reaction === "pass" ? " on" : ""}`} aria-pressed={reaction === "pass"} aria-label="Pass on this home">Pass</button>
      </form>
      <form action={react}>
        <input type="hidden" name="listing_key" value={listingKey} /><input type="hidden" name="reaction" value="like" /><input type="hidden" name="back" value={back} />
        <button className={`h-like${reaction === "like" ? " on" : ""}`} aria-pressed={reaction === "like"} aria-label={reaction === "like" ? "Remove from favorites" : "Love this home"}>♥</button>
      </form>
    </div>
  );
}
