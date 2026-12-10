<template>
  <div class="social">
    <div class="link">
      <template v-if="socialLinks.length">
        <a
          v-for="item in socialLinks"
          :key="item.name"
          :href="item.url"
          :target="isGuestbook(item) ? null : '_blank'"
          :rel="isGuestbook(item) ? null : 'noreferrer'"
          @click="onSocialClick(item, $event)"
          @mouseenter="socialTip = item.tip"
          @mouseleave="socialTip = defaultTip"
        >
          <img class="icon" :src="item.icon" height="24" :alt="item.name" />
        </a>
      </template>
      <template v-else>
        <span v-for="idx in 4" :key="idx" class="icon-skeleton" aria-hidden="true" />
      </template>
    </div>
    <span class="tip">{{ socialTip }}</span>
  </div>
</template>

<script setup>
import { mainStore } from "@/store";

const CACHE_KEY = "home_social_links_cache_v2";
const defaultTip = "通过这里联系我吧";
const socialTip = ref(defaultTip);
const socialLinks = ref([]);
const store = mainStore();

// 留言板图标：点一下就地弹出面板，不跳转页面
const GUESTBOOK_URL = "#guestbook";
const isGuestbook = (item) => item?.url === GUESTBOOK_URL;
const onSocialClick = (item, event) => {
  if (!isGuestbook(item)) return;
  event.preventDefault();
  store.guestbookOpen = true;
};

const restoreFromCache = () => {
  try {
    const cache = localStorage.getItem(CACHE_KEY);
    if (!cache) return;
    const parsed = JSON.parse(cache);
    if (Array.isArray(parsed) && parsed.length) {
      socialLinks.value = parsed;
    }
  } catch {
    // ignore cache parse failure
  }
};

const loadSocialLinks = async () => {
  try {
    const mod = await import("@/assets/socialLinks.json");
    const list = Array.isArray(mod.default) ? mod.default : [];
    if (!list.length) return;
    socialLinks.value = list;
    localStorage.setItem(CACHE_KEY, JSON.stringify(list));
  } catch (error) {
    console.warn("[SocialLinks] load failed:", error);
  }
};

onMounted(() => {
  restoreFromCache();
  loadSocialLinks();
});
</script>

<style lang="scss" scoped>
.social {
  margin-top: 1rem;
  display: flex;
  align-items: center;
  justify-content: space-between;
  max-width: 460px;
  width: 100%;
  height: 42px;
  background-color: transparent;
  border-radius: 6px;
  backdrop-filter: blur(0);
  animation: fade 0.5s;
  transition:
    background-color 0.3s,
    backdrop-filter 0.3s;

  @media (max-width: 840px) {
    max-width: 100%;
    justify-content: center;
    .link {
      justify-content: space-evenly !important;
      width: 90%;
    }
    .tip {
      display: none !important;
    }
  }

  .link {
    display: flex;
    align-items: center;
    justify-content: center;

    a {
      display: inherit;

      .icon {
        margin: 0 12px;
        transition: transform 0.3s;
        &:hover {
          transform: scale(1.1);
        }
        &:active {
          transform: scale(1);
        }
      }
    }

    .icon-skeleton {
      width: 24px;
      height: 24px;
      margin: 0 12px;
      border-radius: 50%;
      background: rgb(255 255 255 / 24%);
      animation: social-pulse 1.1s ease-in-out infinite;
    }
  }

  .tip {
    display: none;
    margin-right: 12px;
    animation: fade 0.5s;
  }

  @media (min-width: 768px) {
    &:hover {
      background-color: #00000040;
      backdrop-filter: blur(5px);
      .tip {
        display: block;
      }
    }
  }
}

@keyframes social-pulse {
  0%,
  100% {
    opacity: 0.4;
  }

  50% {
    opacity: 0.85;
  }
}
</style>
