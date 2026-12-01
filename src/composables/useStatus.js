import { ref } from "vue";

// 数据源按优先级排列：优先 Worker，其次 jsDelivr CDN，最后 GitHub raw 兜底
const STATUS_URLS = [
  "https://alive.900198.xyz/status.json",
  "https://cdn.jsdelivr.net/gh/Zhu-junwei/Zhu-junwei@main/status.json",
  "https://raw.githubusercontent.com/Zhu-junwei/Zhu-junwei/main/status.json",
];

const CACHE_KEY = "status-json-cache-v2";
const CACHE_TIME_KEY = "status-json-cache-time-v2";
const CACHE_TTL = 1 * 60 * 1000; // 1 分钟
const FETCH_TIMEOUT = 5000;

// 校验数据是否为有效的 status 对象
const isValidStatus = (data) =>
  data && typeof data === "object" && Object.keys(data).length > 0;

// 从浏览器本地缓存读取
const readCache = () => {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    const timeRaw = localStorage.getItem(CACHE_TIME_KEY);
    if (!raw || !timeRaw) return null;
    const data = JSON.parse(raw);
    if (!isValidStatus(data)) return null;
    return { data, time: Number(timeRaw) };
  } catch {
    return null;
  }
};

// 写入浏览器本地缓存
const writeCache = (data) => {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(data));
    localStorage.setItem(CACHE_TIME_KEY, String(Date.now()));
  } catch {}
};

// 单个源的 fetch 封装，返回 data 或 null
const fetchOne = async (url) => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT);
  const separator = url.includes("?") ? "&" : "?";
  const cacheBustedUrl = `${url}${separator}_t=${Date.now()}`;

  try {
    const res = await fetch(cacheBustedUrl, {
      cache: "no-store",
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    if (!isValidStatus(data)) throw new Error("invalid status data");
    return data;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
};

// 从多个结果中挑 updated_at 最新的
const pickLatest = (results) => {
  let latest = null;
  let latestTime = -Infinity;
  for (const data of results) {
    if (!data) continue;
    const t = data.updated_at ? Date.parse(data.updated_at) : 0;
    if (!Number.isFinite(t)) continue;
    if (t > latestTime) {
      latestTime = t;
      latest = data;
    }
  }
  return latest;
};

// 获取状态数据：优先 Worker，Worker 无数据才并发兜底源
const fetchStatus = async () => {
  const cached = readCache();

  if (cached && Date.now() - cached.time < CACHE_TTL) {
    return cached.data;
  }

  // 第 1 步：只请求 Worker
  const primary = await fetchOne(STATUS_URLS[0]);
  if (primary) {
    writeCache(primary);
    return primary;
  }

  // 第 2 步：Worker 没数据，并发请求两个兜底源
  const settled = await Promise.allSettled(
    STATUS_URLS.slice(1).map(async (url) => fetchOne(url))
  );
  const results = settled
    .filter((r) => r.status === "fulfilled")
    .map((r) => r.value);

  const latest = pickLatest(results);
  if (latest) {
    writeCache(latest);
    return latest;
  }

  if (cached) return cached.data;
  return null;
};

// 预加载：页面挂载后直接拉取，不阻塞 UI（async 不阻塞）
const preloadStatus = () => {
  // 直接调用，不等空闲，确保尽早发出请求
  fetchStatus().catch(() => {});
};

export { STATUS_URLS, fetchStatus, preloadStatus, readCache, writeCache, isValidStatus };