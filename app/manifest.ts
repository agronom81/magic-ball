import type { MetadataRoute } from "next";

export const dynamic = "force-static";

export default function manifest(): MetadataRoute.Manifest {
  const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
  const root = basePath + "/";

  return {
    name: "Ball 60",
    short_name: "Ball 60",
    start_url: root,
    scope: root,
    display: "standalone",
    theme_color: "#0a0b13",
    background_color: "#0a0b13",
    icons: [
      { src: root + "icons/ball-192.png", sizes: "192x192", type: "image/png" },
      { src: root + "icons/ball-512.png", sizes: "512x512", type: "image/png" },
      { src: root + "icons/ball-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
