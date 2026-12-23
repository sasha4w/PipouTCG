import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";

const escapeRegExp = (value: string) =>
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  if (!env.VITE_API_URL) {
    throw new Error(
      "VITE_API_URL is required (see apps/frontend/.env.example)",
    );
  }
  const apiUrl = env.VITE_API_URL.replace(/\/+$/, "");
  const apiUrlPattern = new RegExp(`^${escapeRegExp(apiUrl)}/.*`, "i");

  return {
    plugins: [
      react(),
      VitePWA({
        registerType: "autoUpdate",

        devOptions: {
          enabled: true,
        },

        manifest: {
          name: "PipouTCG",
          short_name: "PipouTCG",
          description: "Collectionne et échange des cartes PipouTCG",
          start_url: "/",
          display: "standalone",
          orientation: "portrait",
          background_color: "#fdfbf2",
          theme_color: "#7a1c3b",
          icons: [
            {
              src: "/favicon.svg",
              sizes: "any",
              type: "image/svg+xml",
              purpose: "any maskable",
            },
            {
              src: "/favicon192x192.png",
              sizes: "192x192",
              type: "image/png",
            },
            {
              src: "/favicon512x512.png",
              sizes: "512x512",
              type: "image/png",
            },
          ],
        },

        workbox: {
          cleanupOutdatedCaches: true,
          skipWaiting: true,
          clientsClaim: true,

          globPatterns: ["**/*.{js,css,html,ico,png,svg,woff2}"],

          runtimeCaching: [
            {
              // API backend — network first, fallback cache 5min
              urlPattern: apiUrlPattern,
              handler: "NetworkFirst",
              options: {
                // Vidé à la suppression du compte : features/account/clearApiCache.ts
                cacheName: "api-cache",
                networkTimeoutSeconds: 10,
                expiration: {
                  maxEntries: 50,
                  maxAgeSeconds: 5 * 60,
                },
              },
            },
            {
              // Images externes (i.ibb.co) — Cache first pour la performance
              urlPattern: /^https:\/\/i\.ibb\.co\/.*/i,
              handler: "CacheFirst",
              options: {
                cacheName: "images-cache",
                expiration: {
                  maxEntries: 200,
                  maxAgeSeconds: 7 * 24 * 60 * 60, // 7 jours
                },
              },
            },
          ],
        },
      }),
    ],
  };
});
