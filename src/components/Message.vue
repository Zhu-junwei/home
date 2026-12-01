<template>
    <!-- 基本信息 -->
    <div class="message">
      <!-- Logo -->
      <div class="logo">
        <div class="logo-wrap">
          <img
            class="logo-img"
            src="/images/icon/logo.svg"
            alt="logo"
            title="点击查看生命状态"
            @click="handleLogoClick"
          />
        </div>
        <div :class="{ name: true, 'text-hidden': true, long: siteName.length >= 6 }">
          <span class="bg">{{ siteName }}</span>
        </div>
      </div>
      <!-- 简介 -->
      <div class="description cards" @click="changeBox">
        <div class="content">
          <Icon size="16">
            <QuoteLeft />
          </Icon>
          <div class="text">
            <p>{{ descriptionText.hello }}</p>
            <p>{{ descriptionText.text }}</p>
          </div>
          <Icon size="16">
            <QuoteRight />
          </Icon>
        </div>
      </div>
    </div>
</template>

<script setup>
import { Icon } from "@vicons/utils";
import QuoteLeft from "@vicons/fa/QuoteLeft";
import QuoteRight from "@vicons/fa/QuoteRight";
import { mainStore } from "@/store";
import { registerDeathAnniversary, checkDays } from "@/utils/getTime.js";
const store = mainStore();

// 主页站点logo
const siteLogo = import.meta.env.VITE_SITE_MAIN_LOGO;
const siteName = import.meta.env.VITE_SITE_NAME;

// 简介区域文字
const descriptionText = computed(() => {
  if (store.boxOpenState) {
    return {
      hello: import.meta.env.VITE_DESC_HELLO_OTHER,
      text: import.meta.env.VITE_DESC_TEXT_OTHER,
    };
  }
  return {
    hello: import.meta.env.VITE_DESC_HELLO,
    text: import.meta.env.VITE_DESC_TEXT,
  };
});

// 切换右侧功能区
const changeBox = () => {
  if (!store.boxOpenState) {
    store.boxContentType = "capsule";
  }
  store.boxOpenState = !store.boxOpenState;
};

// 点击 Logo：切换生命状态的显示/隐藏
// 数据源按优先级排列：优先自建 Worker 代理，其次 jsDelivr CDN，最后 GitHub raw 兜底
const STATUS_URLS = [
  "https://alive.900198.xyz/status.json",
  "https://cdn.jsdelivr.net/gh/Zhu-junwei/Zhu-junwei@main/status.json",
  "https://raw.githubusercontent.com/Zhu-junwei/Zhu-junwei/main/status.json",
];
const CACHE_KEY = "status-json-cache-v2";
const CACHE_TIME_KEY = "status-json-cache-time-v2";
const CACHE_TTL = 1 * 60 * 1000;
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

// 带超时的 fetch 封装；附加时间戳参数，绕过浏览器/手机端 HTTP 缓存
const fetchWithTimeout = (url, timeout = FETCH_TIMEOUT) => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  const separator = url.includes("?") ? "&" : "?";
  const cacheBustedUrl = `${url}${separator}_t=${Date.now()}`;
  return fetch(cacheBustedUrl, { cache: "no-store", signal: controller.signal }).finally(() =>
    clearTimeout(timer)
  );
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
  const fallbackResults = await Promise.allSettled(
    STATUS_URLS.slice(1).map(async (url) => fetchOne(url))
  );
  const results = fallbackResults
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

// 防止快速双击/连点导致的异步竞态
let openingStatus = false;

const handleLogoClick = async () => {
  if (store.boxOpenState && store.boxContentType === "status") {
    store.boxOpenState = false;
    return;
  }

  if (openingStatus) return;
  openingStatus = true;
  let data = null;
  try {
    data = await fetchStatus();
  } finally {
    openingStatus = false;
  }
  if (!data) return;

  store.statusData = data;
  store.boxContentType = "status";
  store.boxOpenState = true;

  if (data.status !== "alive" && data.death_date) {
    registerDeathAnniversary(data.death_date, data.name);
    checkDays();
  }
};
</script>

<style lang="scss" scoped>
.message {
  .logo {
    display: flex;
    flex-direction: row;
    align-items: center;
    animation: fade 0.5s;
    max-width: 460px;
    .logo-wrap {
      position: relative;
      width: 120px;
      height: 120px;
      flex-shrink: 0;
    }
    .logo-img {
      border-radius: 50%;
      cursor: pointer;
      transform: scale(1);
      transition: transform 0.3s, filter 0.3s;
      position: absolute;
      top: 0;
      left: 0;
      width: 120px;
      height: 120px;
      &:hover {
        transform: scale(1.02);
      }
      &:active {
        transform: scale(0.98);
      }
    }
    .name {
      width: 100%;
      padding-left: 40px;
      transform: translateY(-8px);
      pointer-events: none;

      .bg {
        font-size: 4rem;
      }
    }
    @media (max-width: 768px) {
      .logo-wrap {
        width: 100px;
        height: 100px;
      }
      .logo-img {
        width: 100px;
        height: 100px;
      }
      .name {
        height: 128px;
        .bg {
          font-size: 4rem;
        }
      }
    }

    @media (max-width: 720px) {
      max-width: 100%;
      justify-content: center;
      gap: 12px;

      .logo-wrap {
        width: 88px;
        height: 88px;
      }
      .logo-img {
        width: 88px;
        height: 88px;
        flex-shrink: 0;
      }

      .name {
        width: auto;
        height: auto;
        padding-left: 0;
        transform: none;
        display: flex;
        align-items: center;
        pointer-events: none;

        .bg {
          font-size: 2.5rem;
          line-height: 1.1;
        }
      }
    }
  }

  .description {
    padding: 1rem;
    margin-top: 3.5rem;
    max-width: 460px;
    min-height: 132px;
    animation: fade 0.5s;

    .content {
      display: flex;
      justify-content: space-between;
      align-items: center;
      min-height: 100px;

      .text {
        margin: 0.75rem 1rem;
        line-height: 2rem;
        margin-right: auto;
        transition: opacity 0.2s;
        min-height: 4rem;
        display: flex;
        flex-direction: column;
        justify-content: center;

        p {
          &:nth-of-type(1) {
            font-family: "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif;
          }
        }
      }

      .xicon:nth-of-type(2) {
        align-self: flex-end;
      }
    }
    @media (max-width: 720px) {
      max-width: 100%;
      min-height: 120px;

      .content {
        min-height: 88px;

        .text {
          min-height: 3.6rem;
          line-height: 1.8rem;
        }
      }
    }
  }
}
</style>