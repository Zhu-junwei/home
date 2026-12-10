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

export default {
  fetch(request, env, ctx) {
    // JWT_TOKEN 既是管理员登录签名密钥，也是必填项，缺失时直接给出明确提示
    if (typeof env?.JWT_TOKEN !== "string" || env.JWT_TOKEN.trim().length < 32) {
      return new Response("Configure JWT_TOKEN as a Worker secret (at least 32 characters).", {
        status: 503,
        headers: { "Cache-Control": "no-store" },
      });
    }

    return app.fetch(request, env, ctx);
  },
};
