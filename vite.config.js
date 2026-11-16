/* eslint-disable no-undef */
import { defineConfig, loadEnv } from "vite";
import { resolve } from "path";
import { readFileSync } from "fs";
import { VitePWA } from "vite-plugin-pwa";
import vue from "@vitejs/plugin-vue";
import AutoImport from "unplugin-auto-import/vite";
import Components from "unplugin-vue-components/vite";
import viteCompression from "vite-plugin-compression";
import { musicManifestPlugin } from "./scripts/music-manifest-plugin.mjs";

const SITE_LINKS_PATH = resolve(__dirname, "src/assets/siteLinks.json");
const SITE_LINKS_JSONLD_TOKEN = "<!-- __SITE_LINKS_JSON_LD__ -->";

const readSiteLinks = () => {
  try {
    const raw = readFileSync(SITE_LINKS_PATH, "utf8");
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (error) {
    console.warn("[seo] failed to read siteLinks.json:", error);
    return [];
  }
};

const toAbsoluteHttpUrl = (url) => {
  if (typeof url !== "string") return "";
  const trimmed = url.trim();
  if (!trimmed) return "";
  try {
    const parsed = new URL(trimmed);
    return /^https?:$/i.test(parsed.protocol) ? parsed.toString() : "";
  } catch {
    return "";
  }
};

const buildSiteLinksJsonLd = (siteName) => {
  const links = readSiteLinks()
    .map((item) => ({
      name: typeof item?.name === "string" ? item.name.trim() : "",
      url: toAbsoluteHttpUrl(item?.link),
    }))
    .filter((item) => item.name && item.url);

  return {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: `${siteName || "Site"} Sitelinks`,
    itemListElement: links.map((item, idx) => ({
      "@type": "ListItem",
      position: idx + 1,
      item: {
        "@type": "WebPage",
        name: item.name,
        url: item.url,
      },
    })),
  };
};

const injectSiteLinksJsonLd = (siteName) => ({
  name: "inject-site-links-jsonld",
  transformIndexHtml(html) {
    if (!html.includes(SITE_LINKS_JSONLD_TOKEN)) return html;
    const payload = JSON.stringify(buildSiteLinksJsonLd(siteName), null, 2);
    const block = `<script type="application/ld+json">\n${payload}\n</script>`;
    return html.replace(SITE_LINKS_JSONLD_TOKEN, block);
  },
});

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd());
  return {
    plugins: [
      vue(),
      AutoImport({
        imports: ["vue"],
      }),
      Components(),
      musicManifestPlugin(),
      injectSiteLinksJsonLd(env.VITE_SITE_NAME),
      VitePWA({
        registerType: "autoUpdate",
        workbox: {
          skipWaiting: true,
          clientsClaim: true,
          navigateFallback: "index.html",
          navigateFallbackDenylist: [
            /\/sitemap\.xml$/,
            /\/robots\.txt$/,
            /\/manifest\.webmanifest$/,
          ],
          runtimeCaching: [
            {
              urlPattern: /(.*?)\.(js|css|woff2|woff|ttf)/,
              handler: "CacheFirst",
              options: {
                cacheName: "js-css-cache",
              },
            },
            {
              // Icon assets: prioritize cache to reduce repeated network requests.
              urlPattern: ({ request, url }) =>
                request.destination === "image" &&
                (/\.ico$/i.test(url.pathname) ||
                  /\/images\/icon\//i.test(url.pathname) ||
                  /icons\.duckduckgo\.com$/i.test(url.hostname) ||
                  (/google\.com$/i.test(url.hostname) && /\/s2\/favicons/i.test(url.pathname))),
              handler: "CacheFirst",
              options: {
                cacheName: "icon-cache-v1",
                cacheableResponse: {
                  // 0 allows caching opaque cross-origin image responses.
                  statuses: [0, 200],
                },
                expiration: {
                  maxEntries: 800,
                  maxAgeSeconds: 180 * 24 * 60 * 60,
                },
              },
            },
            {
              urlPattern: /(.*?)\.(png|jpe?g|svg|gif|bmp|psd|tiff|tga|eps)/,
              handler: "NetworkFirst",
              options: {
                cacheName: "image-cache-v2",
                networkTimeoutSeconds: 3,
                expiration: {
                  maxEntries: 300,
                  maxAgeSeconds: 30 * 24 * 60 * 60,
                },
              },
            },
            {
              // 音频缓存：CacheFirst 优先命中缓存，避免重复拉取 mp3
              urlPattern: /(.*?)\.(mp3|flac|m4a|aac|ogg|wav)/,
              handler: "CacheFirst",
              options: {
                cacheName: "audio-cache-v1",
                cacheableResponse: {
                  // 音频播放使用 Range 请求（206 Partial Content），需同时缓存 206 响应
                  statuses: [0, 200, 206],
                },
                rangeRequests: true,
                expiration: {
                  maxEntries: 50,
                  maxAgeSeconds: 90 * 24 * 60 * 60,
                },
              },
            },
          ],
        },
        manifest: {
          name: env.VITE_SITE_NAME,
          short_name: env.VITE_SITE_NAME,
          description: env.VITE_SITE_DES,
          display: "standalone",
          start_url: "/",
          theme_color: "#424242",
          background_color: "#424242",
          icons: [
            {
              src: "/images/icon/logo.svg",
              sizes: "261x256",
              type: "image/svg+xml",
              purpose: "any",
            },
            {
              src: "/images/icon/apple-touch-icon.png",
              sizes: "261x256",
              type: "image/png",
              purpose: "any",
            },
            {
              src: "/images/icon/favicon.ico",
              sizes: "57x56",
              type: "image/x-icon",
              purpose: "any",
            },
          ],
        },
      }),
      viteCompression(),
    ],
    server: {
      port: "3000",
      open: true,
    },
    resolve: {
      alias: [
        {
          find: "@",
          replacement: resolve(__dirname, "src"),
        },
      ],
    },
    css: {
      preprocessorOptions: {
        scss: {
          api: 'modern',
          additionalData: `@use "./src/style/global.scss" as *;`,
          silenceDeprecations: ["legacy-js-api"],
        },
      },
    },
    build: {
      minify: "terser",
      terserOptions: {
        compress: {
          pure_funcs: ["console.log"],
        },
      },
    },
  };
});
