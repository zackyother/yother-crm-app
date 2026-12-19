import { ImageResponse } from "next/og";

// Shown if a client adds their page to the home screen.
export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default function AppleIcon() {
  return new ImageResponse(
    (<div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: "#16324F", color: "#fff", fontSize: 78, fontWeight: 700 }}>ZY</div>),
    size,
  );
}
