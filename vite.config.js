/* eslint-disable no-undef */
import { defineConfig, loadEnv } from "vite";
import { resolve } from "path";
import { VitePWA } from "vite-plugin-pwa";
import vue from "@vitejs/plugin-vue";
import AutoImport from "unplugin-auto-import/vite";
import Components from "unplugin-vue-components/vite";
import viteCompression from "vite-plugin-compression";

// https://vitejs.dev/config/
export default ({ mode }) =>
  defineConfig({
    plugins: [
      vue(),
      AutoImport({
        imports: ["vue"],
      }),
      Components(),
      VitePWA({
        registerType: "autoUpdate",
        workbox: {
          skipWaiting: true,
          clientsClaim: true,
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
          ],
        },
        manifest: {
          name: loadEnv(mode, process.cwd()).VITE_SITE_NAME,
          short_name: loadEnv(mode, process.cwd()).VITE_SITE_NAME,
          description: loadEnv(mode, process.cwd()).VITE_SITE_DES,
          display: "standalone",
          start_url: "/",
          theme_color: "#424242",
          background_color: "#424242",
          icons: [
            {
              src: "/images/icon/logo.png",
              sizes: "261x256",
              type: "image/png",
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
  });
