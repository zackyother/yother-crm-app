import { ImageResponse } from "next/og";

// The home-screen icon (512 x 512) used when a client adds their page to the home screen.
export function GET() {
  return new ImageResponse(
    (<div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: "linear-gradient(140deg,#2A5A88,#16324F)", color: "#fff", fontSize: 220, fontWeight: 700, letterSpacing: -6 }}>ZY</div>),
    { width: 512, height: 512, headers: { "Cache-Control": "public, max-age=86400" } },
  );
}
