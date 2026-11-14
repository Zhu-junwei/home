<template>
  <!-- 基本信息 -->
  <div class="message">
    <!-- Logo -->
    <div class="logo">
      <img
        class="logo-img"
        :src="siteLogo"
        alt="logo"
        title="点击查看生命状态"
        @click="handleLogoClick"
      />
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
const STATUS_URL = "https://raw.githubusercontent.com/Zhu-junwei/Zhu-junwei/main/status.json";
const LOCAL_STATUS_URL = "/status.json"; // 项目内置兜底数据
const CACHE_KEY = "status-json-cache";
const CACHE_TIME_KEY = "status-json-cache-time";
const CACHE_TTL = 1 * 60 * 1000; // 1 分钟
const FETCH_TIMEOUT = 5000; // 远程请求超时 5 秒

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

// 带超时的 fetch 封装
const fetchWithTimeout = (url, timeout = FETCH_TIMEOUT) => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  return fetch(url, { cache: "no-store", signal: controller.signal }).finally(() =>
    clearTimeout(timer)
  );
};

// 获取状态数据：优先远程最新，失败再回退本地缓存/内置兜底
const fetchStatus = async () => {
  const cached = readCache();

  // 1. 优先请求远程最新数据（主动查看时始终尝试刷新）
  try {
    const res = await fetchWithTimeout(STATUS_URL);
    if (res.ok) {
      const data = await res.json();
      if (isValidStatus(data)) {
        writeCache(data); // 更新缓存
        return data;
      }
    }
  } catch {
    // 远程失败，继续走缓存兜底
  }

  // 2. 远程获取不到：若 1 分钟内有缓存，用缓存
  if (cached && Date.now() - cached.time < CACHE_TTL) {
    return cached.data;
  }

  // 3. 若有旧缓存（即使已过期），仍可兜底展示
  if (cached) return cached.data;

  // 4. 无任何缓存：回退到项目内置的 status.json
  try {
    const res = await fetchWithTimeout(LOCAL_STATUS_URL);
    if (res.ok) {
      const data = await res.json();
      if (isValidStatus(data)) return data;
    }
  } catch {}

  return null;
};

// 防止快速双击/连点导致的异步竞态：标记一次"打开生命状态"的进行状态
let openingStatus = false;

const handleLogoClick = async () => {
  // 当前正显示生命状态时，点击则关闭盒子
  if (store.boxOpenState && store.boxContentType === "status") {
    store.boxOpenState = false;
    return;
  }

  // 已有一次"打开生命状态"正在进行，忽略本次点击（防连点竞态）
  if (openingStatus) return;
  openingStatus = true;
  let data = null;
  try {
    // 获取生命状态 JSON 并展示（优先远程最新）
    data = await fetchStatus();
  } finally {
    openingStatus = false;
  }
  if (!data) return; // 完全获取不到时静默不展示

  store.statusData = data;
  store.boxContentType = "status";
  store.boxOpenState = true;

  // 若已故，注册死亡纪念日并立即检测是否触发默哀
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
    transform: scale(1);
    transition: transform 0.3s;
    &:hover {
      transform: scale(1.02);
    }
    &:active {
      transform: scale(0.98);
    }
    .logo-img {
      border-radius: 50%;
      width: 120px;
      cursor: pointer;
    }
    .name {
      width: 100%;
      padding-left: 40px;
      transform: translateY(-8px);

      .bg {
        font-size: 4rem;
      }
    }
    @media (max-width: 768px) {
      .logo-img {
        width: 100px;
      }
      .name {
        height: 128px;
        .bg {
          font-size: 4.5rem;
        }
      }
    }

    @media (max-width: 720px) {
      max-width: 100%;
      justify-content: center;
      gap: 12px;

      .logo-img {
        width: 88px;
        flex-shrink: 0;
      }

      .name {
        width: auto;
        height: auto;
        padding-left: 0;
        transform: none;
        display: flex;
        align-items: center;

        .bg {
          font-size: clamp(2rem, 9vw, 3rem);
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
