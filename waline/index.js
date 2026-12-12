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

/* ---------------- 留言配图（R2） ---------------- */
/**
 * 为什么不继续把图片以 base64 塞进 D1：
 * 一条 160KB 的图，base64 之后在 comment 字段里就是 200KB 以上的纯文本。
 * 一页 20 条、每条 2 张，`/api/comment` 单次响应最坏能到 6MB —— 移动端首屏
 * 直接被拖死，而且 D1 每行也有大小上限。
 * 现在改成：字节存 R2，评论正文里只留一条
 * `https://waline.900198.xyz/img/<sha256>.<ext>` 的短链接。
 *
 * 安全边界（这是个不登录就能调的上传口，必须自己把住）：
 * 1. 只接受 SECURE_DOMAINS 里的站点页面发起的上传（校验 Origin / Referer），
 *    避免被别人当免费图床；
 * 2. 单张 ≤ 1MB，Content-Type 白名单 + 文件头魔数校验，改后缀塞脚本一律拒；
 * 3. key 用内容的 sha256，同一张图重复上传只存一份；
 * 4. 读取只放行 img/<64 位 hex>.<ext> 这种形状的 key，挡掉任意 key 探测。
 */
const IMG_ROUTE = "/img";
const IMG_PREFIX = "img";
const IMG_MAX_BYTES = 1024 * 1024;
const IMG_CACHE_CONTROL = "public, max-age=31536000, immutable";
const IMG_KEY_RE = /^img\/[0-9a-f]{64}\.(?:jpg|png|webp|gif)$/;
const IMG_TYPES = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
};
const IMG_MIME = { jpg: "image/jpeg", png: "image/png", webp: "image/webp", gif: "image/gif" };

const jsonResponse = (body, status = 200, headers = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      ...headers,
    },
  });

// 按文件头判断真实格式，不信 Content-Type，也不信文件名
const sniffImageExt = (bytes) => {
  const at = (index) => bytes[index];

  if (at(0) === 0xff && at(1) === 0xd8 && at(2) === 0xff) return "jpg";
  if (at(0) === 0x89 && at(1) === 0x50 && at(2) === 0x4e && at(3) === 0x47) return "png";
  if (at(0) === 0x47 && at(1) === 0x49 && at(2) === 0x46 && at(3) === 0x38) return "gif";
  if (
    at(0) === 0x52 &&
    at(1) === 0x49 &&
    at(2) === 0x46 &&
    at(3) === 0x46 &&
    at(8) === 0x57 &&
    at(9) === 0x45 &&
    at(10) === 0x42 &&
    at(11) === 0x50
  ) {
    return "webp";
  }

  return "";
};

const sha256Hex = async (buffer) => {
  const digest = await crypto.subtle.digest("SHA-256", buffer);

  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
};

const hostOf = (value) => {
  try {
    return new URL(value).hostname.toLowerCase();
  } catch {
    return "";
  }
};

const isTrustedOrigin = (request, env) => {
  const allowed = String(env.SECURE_DOMAINS || "")
    .split(",")
    .map((host) => host.trim().toLowerCase())
    .filter(Boolean);
  if (!allowed.length) return false;

  return [request.headers.get("origin"), request.headers.get("referer")]
    .map(hostOf)
    .filter(Boolean)
    .some((host) => allowed.includes(host));
};

const uploadImage = async (request, env, origin) => {
  if (!env.IMG) return jsonResponse({ errno: 503, errmsg: "图片存储未配置（缺少 R2 绑定 IMG）" }, 503);
  if (!isTrustedOrigin(request, env)) return jsonResponse({ errno: 403, errmsg: "来源不被允许" }, 403);

  let form;

  try {
    form = await request.formData();
  } catch {
    return jsonResponse({ errno: 400, errmsg: "请求不是合法的表单" }, 400);
  }

  const file = form.get("file");

  if (!file || typeof file === "string") return jsonResponse({ errno: 400, errmsg: "没有收到图片" }, 400);
  if (file.size === 0) return jsonResponse({ errno: 400, errmsg: "图片是空的" }, 400);
  if (file.size > IMG_MAX_BYTES) {
    return jsonResponse(
      { errno: 413, errmsg: `图片请控制在 ${IMG_MAX_BYTES / 1024 / 1024}MB 以内` },
      413,
    );
  }

  const declared = IMG_TYPES[String(file.type || "").toLowerCase()];

  if (!declared) return jsonResponse({ errno: 415, errmsg: "只支持 png / jpg / webp / gif" }, 415);

  const bytes = await file.arrayBuffer();
  const actual = sniffImageExt(new Uint8Array(bytes));

  if (!actual) return jsonResponse({ errno: 415, errmsg: "认不出这个图片格式" }, 415);
  if (actual !== declared) return jsonResponse({ errno: 415, errmsg: "图片内容和类型对不上" }, 415);

  const key = `${IMG_PREFIX}/${await sha256Hex(bytes)}.${actual}`;

  // 内容寻址：同一张图重复上传不会写第二份
  if (!(await env.IMG.head(key))) {
    await env.IMG.put(key, bytes, {
      httpMetadata: { contentType: IMG_MIME[actual], cacheControl: IMG_CACHE_CONTROL },
    });
  }

  return jsonResponse({ errno: 0, url: `${origin}/${key}`, key, size: file.size });
};

const serveImage = async (request, env, key) => {
  if (!env.IMG || !IMG_KEY_RE.test(key)) return new Response("Not Found", { status: 404 });

  const object = await env.IMG.get(key);

  if (!object) return new Response("Not Found", { status: 404 });

  const headers = new Headers({
    "content-type": object.httpMetadata?.contentType || "application/octet-stream",
    "cache-control": IMG_CACHE_CONTROL,
    etag: object.httpEtag,
    "access-control-allow-origin": "*",
  });

  // 图片 key 由内容决定，内容变了 key 就变了，所以可以放心长缓存
  if (request.headers.get("if-none-match") === object.httpEtag) {
    return new Response(null, { status: 304, headers });
  }

  return new Response(request.method === "HEAD" ? null : object.body, { headers });
};

/**
 * 前端在 900198.xyz，图床在 waline.900198.xyz —— 跨源。
 * 浏览器要读到响应体就必须有 Access-Control-Allow-Origin，否则 fetch 会直接
 * reject（控制台报 CORS，前端只能提示「检查网络」），哪怕服务端其实已经存好了图。
 * 所以 /img 的每个响应都要过这一层，包括 4xx/5xx 那些错误 JSON。
 */
const addCors = (response) => {
  const headers = new Headers(response.headers);

  if (!headers.has("access-control-allow-origin")) {
    headers.set("access-control-allow-origin", "*");
  }

  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
};

const handleImageRequest = async (request, env) => {
  const url = new URL(request.url);
  const cors = { "access-control-allow-origin": "*" };

  if (request.method === "OPTIONS") {
    return new Response(null, {
      status: 204,
      headers: {
        ...cors,
        "access-control-allow-methods": "GET, HEAD, POST, OPTIONS",
        "access-control-allow-headers": "content-type",
        "access-control-max-age": "86400",
      },
    });
  }

  if (url.pathname === IMG_ROUTE || url.pathname === `${IMG_ROUTE}/`) {
    if (request.method !== "POST") {
      return jsonResponse({ errno: 405, errmsg: "Method Not Allowed" }, 405, cors);
    }

    return addCors(await uploadImage(request, env, url.origin));
  }

  if (request.method !== "GET" && request.method !== "HEAD") {
    return jsonResponse({ errno: 405, errmsg: "Method Not Allowed" }, 405, cors);
  }

  // 去掉开头的斜杠，剩下的就是 R2 里的完整 key（img/<sha256>.<ext>），
  // 再交给正则卡形状，别的一律 404
  let key = url.pathname.slice(1);

  try {
    key = decodeURIComponent(key);
  } catch {
    return new Response("Not Found", { status: 404 });
  }

  return addCors(await serveImage(request, env, key));
};

export default {
  async fetch(request, env, ctx) {
    const { pathname } = new URL(request.url);

    // 配图走独立路由：不经过 Waline 的接口，也不受 JWT 配置影响，
    // 否则后端密钥一配错，历史留言里的图会跟着一起挂
    if (pathname === IMG_ROUTE || pathname.startsWith(`${IMG_ROUTE}/`)) {
      return handleImageRequest(request, env);
    }

    // JWT_TOKEN 既是管理员登录签名密钥，也是必填项，缺失时直接给出明确提示
    if (typeof env?.JWT_TOKEN !== "string" || env.JWT_TOKEN.trim().length < 32) {
      return new Response("Configure JWT_TOKEN as a Worker secret (at least 32 characters).", {
        status: 503,
        headers: { "Cache-Control": "no-store" },
      });
    }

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
