import { ImageResponse } from "next/og";

// The preview card phones show under a texted link (iMessage, RCS, Android Messages).
export const alt = "Zack Yother · Capstone Realty · Your home, step by step";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OgImage() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", padding: 72, background: "#16324F", color: "#fff", fontFamily: "sans-serif" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 24 }}>
          <div style={{ width: 96, height: 96, borderRadius: 48, background: "#fff", color: "#16324F", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 40, fontWeight: 700 }}>ZY</div>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <span style={{ fontSize: 40, fontWeight: 700 }}>Zack Yother</span>
            <span style={{ fontSize: 28, opacity: 0.8 }}>Capstone Realty · Huntsville, AL</span>
          </div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <span style={{ fontSize: 76, fontWeight: 700, lineHeight: 1.05 }}>Your home, step by step.</span>
          <span style={{ fontSize: 32, opacity: 0.85 }}>Your private page: every step, date and update in one place.</span>
        </div>
        <div style={{ display: "flex", height: 10, borderRadius: 5, background: "rgba(255,255,255,.25)" }}>
          <div style={{ width: "62%", height: 10, borderRadius: 5, background: "#fff" }} />
        </div>
      </div>
    ),
    size,
  );
}
