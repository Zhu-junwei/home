/**
 * Waline 服务端（Cloudflare Worker）
 *
 * 上游模板：https://github.com/walinejs/cloudflare-starter
 * 评论数据存放在本 Worker 绑定的 D1 数据库里（binding = "DB"）。
 *
 * 部署：cd waline && npm run deploy
 * 首次必须先设置管理员签名密钥：wrangler secret put JWT_TOKEN（≥32 字符）
 */

import { createWalineWorker } from "@waline/worker";

const app = createWalineWorker();

/**
 * 兼容层：去掉评论对象里值为 null 的 rid 字段。
 *
 * Waline 客户端用 `"rid" in comment` 判断一条评论是不是回复
 * （见 @waline/client 的 applyCommentSubmission）。而 @waline/worker 0.1.0
 * 对顶级评论返回 `rid: null`，键是存在的，于是客户端把它当成回复，
 * 去找 objectId === null 的父评论——找不到就直接返回，结果就是
 * 「提交成功但列表不刷新，必须手动刷新页面才看得到新评论」。
 *
 * 这里在 API 响应上把 null 的 rid 抹掉，客户端就会按顶级评论处理，
 * 提交后立即插入列表。等上游修复后这段逻辑自动变成无害的空操作。
 */
const stripNullRid = (text) =>
  JSON.stringify(
    JSON.parse(text, (key, value) => (key === "rid" && value === null ? undefined : value)),
  );

const isJson = (response) =>
  (response.headers.get("content-type") || "").includes("application/json");

const withCleanHeaders = (response, body, status, statusText) => {
  const headers = new Headers(response.headers);
  // 正文被重新序列化了，长度和压缩信息都不再准确，交给 Workers 按实际内容处理
  headers.delete("content-length");
  headers.delete("content-encoding");

  return new Response(body, { status, statusText, headers });
};

/**
 * 后台面板（/ui/）里那条「新版本 @waline/vercel@x.y.z 已发布」的提示，对我们永远是误报。
 *
 * 面板的升级判断写死成「服务端 x-waline-version 头 != npm 上 @waline/vercel 的最新版本」。
 * 我们跑的是 Cloudflare Worker 线（@waline/worker，版本号 0.1.0），
 * 和 Vercel 线的 1.43.x 本来就不是同一套版本号，所以它会一直提示。
 * 这里只在后台 HTML 里补一条样式，把这条特定提示隐藏掉；
 * 真正该不该升级看 @waline/worker 的版本（npm run update:check）。
 */
const UI_PATCH = `<style>.upgrade-tips:has(a[href*="faq.html"]){display:none!important}</style>`;

const patchAdminHtml = async (response) => {
  if (!(response.headers.get("content-type") || "").includes("text/html")) return response;

  let html;

  try {
    html = await response.text();
  } catch {
    return response;
  }

  if (!html.includes("</head>")) {
    return withCleanHeaders(response, html, response.status, response.statusText);
  }

  return withCleanHeaders(
    response,
    html.replace("</head>", `${UI_PATCH}</head>`),
    response.status,
    response.statusText,
  );
};

export default {
  async fetch(request, env, ctx) {
    // JWT_TOKEN 既是管理员登录签名密钥，也是必填项，缺失时直接给出明确提示
    if (typeof env?.JWT_TOKEN !== "string" || env.JWT_TOKEN.trim().length < 32) {
      return new Response("Configure JWT_TOKEN as a Worker secret (at least 32 characters).", {
        status: 503,
        headers: { "Cache-Control": "no-store" },
      });
    }

    const { pathname } = new URL(request.url);
    const response = await app.fetch(request, env, ctx);

    // 后台面板：只做一次 HTML 注入，其余原样返回
    if (/^\/ui(\/|$)/.test(pathname)) return patchAdminHtml(response);

    // 只处理评论接口的 JSON 响应，其余原样返回
    if (!pathname.includes("/api/comment")) return response;
    if (!isJson(response) || response.status === 204 || response.status === 304) return response;

    let text;

    try {
      text = await response.text();
    } catch {
      return response;
    }

    let body;

    try {
      body = stripNullRid(text);
    } catch {
      // 不是合法 JSON：按原文返回，不影响接口可用性
      return withCleanHeaders(response, text, response.status, response.statusText);
    }

    return withCleanHeaders(response, body, response.status, response.statusText);
  },
};
