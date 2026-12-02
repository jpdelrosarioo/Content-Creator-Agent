import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "DBOT — Creator AI Agent",
    short_name: "DBOT",
    description:
      "Voice-first AI agent for content creators. Share photos and videos directly from your phone gallery to your numbered AI gallery.",
    start_url: "/gallery",
    display: "standalone",
    background_color: "#f5f5f7",
    theme_color: "#1d1d1f",
    icons: [
      {
        src: "/icon.png",
        sizes: "512x512",
        type: "image/png",
      },
      {
        src: "/apple-icon.png",
        sizes: "180x180",
        type: "image/png",
      },
    ],
    share_target: {
      action: "/api/gallery/share-target",
      method: "POST",
      enctype: "multipart/form-data",
      params: {
        files: [
          {
            name: "media",
            accept: ["image/*", "video/*"],
          },
        ],
      },
    },
  };
}
