/**
 * alive.900198.xyz — 生命状态代理 Worker
 *
 * 功能：
 * 1. 并发请求所有上游，取 updated_at 最新的那条
 * 2. 边缘缓存（30 秒），减轻上游压力
 * 3. CORS 跨域支持
 * 4. 超时保护
 */

const UPSTREAMS = [
  "https://cdn.jsdelivr.net/gh/Zhu-junwei/Zhu-junwei@main/status.json",
  "https://raw.githubusercontent.com/Zhu-junwei/Zhu-junwei/main/status.json",
];

const CACHE_TTL = 30; // 缓存秒数
const TIMEOUT = 4000; // 单个上游超时毫秒

export default {
  async fetch(request, env, ctx) {
    // 只允许 GET
    if (request.method !== "GET") {
      return new Response("Method Not Allowed", { status: 405 });
    }

    const cache = await caches.default;
    const cacheKey = new Request("https://proxy/status.json", {
      method: "GET",
    });

    // 1. 查缓存
    let cached = await cache.match(cacheKey);
    if (cached) {
      return new Response(cached.body, {
        status: cached.status,
        headers: {
          ...Object.fromEntries(cached.headers.entries()),
          "X-Cache": "HIT",
        },
      });
    }

    // 2. 并发请求所有上游
    const settled = await Promise.allSettled(
      UPSTREAMS.map(async (url) => {
        const res = await fetch(url, {
          signal: AbortSignal.timeout(TIMEOUT),
          headers: {
            "User-Agent": "Mozilla/5.0 (compatible; status-proxy/1.0)",
          },
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        if (!data || typeof data !== "object")
          throw new Error("invalid data");
        return { data, url };
      })
    );

    // 3. 从成功的结果中挑 updated_at 最新的
    let latest = null;
    let latestTime = -Infinity;
    let winnerUrl = null;

    for (const r of settled) {
      if (r.status !== "fulfilled") continue;
      const { data, url } = r.value;
      const t = data.updated_at ? Date.parse(data.updated_at) : 0;
      if (!Number.isFinite(t)) continue;
      if (t > latestTime) {
        latestTime = t;
        latest = data;
        winnerUrl = url;
      }
    }

    // 4. 没有一个成功
    if (!latest) {
      return new Response(
        JSON.stringify({ error: "All upstreams failed" }),
        {
          status: 502,
          headers: {
            "Content-Type": "application/json; charset=utf-8",
            "Access-Control-Allow-Origin": "*",
          },
        }
      );
    }

    // 5. 写缓存并返回
    const response = new Response(JSON.stringify(latest), {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": `public, max-age=${CACHE_TTL}`,
        "X-Cache": "MISS",
        "X-Upstream": winnerUrl,
        "Access-Control-Allow-Origin": "*",
      },
    });

    ctx.waitUntil(cache.put(cacheKey, response.clone()));

    return response;
  },
};