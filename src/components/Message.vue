<template>
  <!-- 基本信息 -->
  <div class="message">
    <!-- Logo -->
    <div class="logo" @click="handleLogoClick">
      <img class="logo-img" :src="siteLogo" alt="logo" />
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
const handleLogoClick = async () => {
  // 当前正显示生命状态时，点击则关闭盒子
  if (store.boxOpenState && store.boxContentType === "status") {
    store.boxOpenState = false;
    return;
  }
  // 若盒子已打开但不是生命状态（如时光胶囊），先切换到生命状态
  if (store.boxOpenState && store.boxContentType !== "status") {
    store.boxContentType = "status";
    return;
  }

  // 盒子未打开：获取生命状态 JSON 并展示
  try {
    const res = await fetch(STATUS_URL, { cache: "no-store" });
    if (!res.ok) return;
    const data = await res.json();
    if (!data || typeof data !== "object" || Object.keys(data).length === 0) return;

    store.statusData = data;
    store.boxContentType = "status";
    store.boxOpenState = true;

    // 若已故，注册死亡纪念日并立即检测是否触发默哀
    if (data.status !== "alive" && data.death_date) {
      registerDeathAnniversary(data.death_date, data.name);
      checkDays();
    }
  } catch {
    // 获取失败时静默不展示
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
    .logo-img {
      border-radius: 50%;
      width: 120px;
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
