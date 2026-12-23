import type { MetadataRoute } from "next";

// Lets clients add their page to the home screen; it then opens full screen like an app.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Zack Yother · Your home",
    short_name: "My Home",
    description: "Every step of your sale or purchase with Zack Yother, Capstone Realty.",
    start_url: "/?app=1",
    display: "standalone",
    background_color: "#F6F7F9",
    theme_color: "#16324F",
    icons: [
      { src: "/app-icon", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/apple-icon", sizes: "180x180", type: "image/png" },
    ],
  };
}
