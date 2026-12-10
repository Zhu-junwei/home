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

const readAttr = (tag, name) => {
  const matched = tag.match(new RegExp(`\\b${name}="([^"]*)"`, "i"));

  return matched ? matched[1] : "";
};

/**
 * 表情：把 <img class="wl-emoji"> 还原成 Markdown 图片语法。
 *
 * 客户端提交前会把编辑器里的 `:weibo_smile:` 直接换成
 * `<img class="wl-emoji" src="..." alt="weibo_smile">` 一整段 HTML。
 * 而服务端渲染 Markdown 时固定 `html: false`（markdown-it），
 * 标签会被转义成文字，留言里就只剩一堆
 * `&lt;img class=“wl-emoji” src=…&gt;`，表情全变成乱码。
 *
 * 写入前换成 `![:weibo_smile:](url)`，服务端就能正常渲染成 <img>。
 * alt 特意带上冒号，前端用 `img[alt^=":"]` 就能认出这是表情、按行内小图标缩放。
 */
const emojiToMarkdown = (comment) =>
  comment.replace(/<img\b[^>]*\bclass="wl-emoji"[^>]*>/gi, (tag) => {
    const src = readAttr(tag, "src");
    if (!src) return "";

    const alt = readAttr(tag, "alt") || "emoji";

    return `![:${alt}:](<${src}>)`;
  });

// 只动写评论的请求体，且只在真的含表情标签时才重建 Request
const restoreEmojiPayload = async (request) => {
  if (!["POST", "PUT", "PATCH"].includes(request.method)) return request;
  if (!(request.headers.get("content-type") || "").includes("application/json")) return request;

  let payload;

  try {
    payload = await request.clone().json();
  } catch {
    return request;
  }

  if (typeof payload?.comment !== "string") return request;

  const comment = emojiToMarkdown(payload.comment);
  if (comment === payload.comment) return request;

  const headers = new Headers(request.headers);
  headers.delete("content-length");

  return new Request(request.url, {
    method: request.method,
    headers,
    body: JSON.stringify({ ...payload, comment }),
  });
};

const withCleanHeaders = (response, body, status, statusText) => {
  const headers = new Headers(response.headers);
  // 正文被重新序列化了，长度和压缩信息都不再准确，交给 Workers 按实际内容处理
  headers.delete("content-length");
  headers.delete("content-encoding");

  return new Response(body, { status, statusText, headers });
};

/**
 * 后台面板（/ui/）里两条常驻提示对我们都是噪音，这里只在 HTML 里补样式隐藏。
 *
 * 1.「新版本 @waline/vercel@x.y.z 已发布」——面板的升级判断写死成
 *    「服务端 x-waline-version 头 != npm 上 @waline/vercel 的最新版本」。
 *    我们跑的是 Cloudflare Worker 线（@waline/worker，版本号 0.1.0），
 *    和 Vercel 线的 1.43.x 本来就不是同一套版本号，所以它永远会提示。
 *    真正该不该升级看 @waline/worker 的版本（npm run update:check）。
 *
 * 2.「Leancloud 即将停止对外服务」——后台的渲染条件是
 *    `user.type && (!user.storage || user.storage === "leancloud")`，
 *    Worker 线的登录用户没有 storage 字段，于是被当成 LeanCloud 用户。
 *    我们的评论存在 D1 里，和 LeanCloud 无关，这条属于误报。
 *
 * 两条提示的容器都是 `.upgrade-tips`，靠各自的链接区分（faq.html / discussions/3370）。
 */
const UI_PATCH = `<style>.upgrade-tips:has(a[href*="faq.html"]){display:none!important}.upgrade-tips:has(a[href*="discussions/3370"]){display:none!important}</style>`;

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
    // 写评论前先把表情的 HTML 还原成 Markdown（详见 emojiToMarkdown）
    const effectiveRequest = pathname.includes("/api/comment")
      ? await restoreEmojiPayload(request)
      : request;
    const response = await app.fetch(effectiveRequest, env, ctx);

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
