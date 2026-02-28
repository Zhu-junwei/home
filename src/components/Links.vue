<template>
  <div class="links">
    <template v-if="siteLinksList.length">
      <Swiper
        :modules="[Pagination, Mousewheel]"
        :slides-per-view="1"
        :space-between="40"
        :pagination="{
          el: '.swiper-pagination',
          clickable: true,
          bulletElement: 'div',
        }"
        :mousewheel="true"
      >
        <SwiperSlide v-for="site in siteLinksList" :key="site[0]?.name || site.length">
          <ElRow class="link-all" :gutter="20">
            <ElCol v-for="(item, index) in site" :key="item.link || item.name" :span="8">
              <div class="item cards" :style="index < 3 ? 'margin-bottom: 20px' : null" @click="jumpLink(item)">
                <Icon size="26">
                  <img
                    v-if="resolveImageIcon(item)"
                    class="site-icon"
                    :src="resolveImageIcon(item)"
                    :alt="item.name"
                    loading="lazy"
                    decoding="async"
                    referrerpolicy="no-referrer"
                    @error="advanceImageIcon(item)"
                  />
                  <component v-else :is="resolveIconComponent(item)" />
                </Icon>
                <span class="name text-hidden">{{ item.name }}</span>
              </div>
            </ElCol>
          </ElRow>
        </SwiperSlide>
        <div v-if="siteLinksList.length > 1" class="swiper-pagination" />
      </Swiper>
    </template>

    <div v-else class="link-all skeleton-grid">
      <div v-for="idx in 6" :key="idx" class="item cards skeleton-item">
        <span class="skeleton-icon" />
        <span class="skeleton-name" />
      </div>
    </div>
  </div>
</template>

<script setup>
import { Icon } from "@vicons/utils";
import Envelope from "@vicons/fa/Envelope";
import Tv from "@vicons/fa/Tv";
import CloudDownloadAlt from "@vicons/fa/CloudDownloadAlt";
import Database from "@vicons/fa/Database";
import Link from "@vicons/fa/Link";
import Key from "@vicons/fa/Key";
import Pen from "@vicons/fa/Pen";
import { ElRow } from "element-plus/es/components/row/index";
import { ElCol } from "element-plus/es/components/col/index";
import "element-plus/es/components/row/style/css";
import "element-plus/es/components/col/style/css";
import { Swiper, SwiperSlide } from "swiper/vue";
import { Pagination, Mousewheel } from "swiper/modules";

const CACHE_KEY = "home_site_links_cache_v1";
const siteLinks = ref([]);

const siteLinksList = computed(() => {
  const result = [];
  for (let i = 0; i < siteLinks.value.length; i += 6) {
    result.push(siteLinks.value.slice(i, i + 6));
  }
  return result;
});

const siteIcon = {
  Envelope,
  Tv,
  CloudDownloadAlt,
  Database,
  Link,
  Key,
  Pen,
};

const imageIconIndexMap = ref({});
const imageIconRetryCountMap = ref({});
const imageIconRetryTimers = new Map();

const isImageUrl = (icon) => {
  if (typeof icon !== "string") return false;
  const imagePattern = /\.(png|jpe?g|gif|svg|ico|webp|avif)(\?.*)?$/i;
  return /^https?:\/\//.test(icon) || /^(\/|\.\/|\.\.\/)/.test(icon) || imagePattern.test(icon);
};

const getItemKey = (item) => item.link || item.name || item.icon;

const getSiteAutoIcons = (link) => {
  if (typeof link !== "string" || !link.trim()) return [];
  try {
    const url = new URL(link);
    const { origin, hostname } = url;
    return [
      // Prefer site-origin icons first for faster success on mobile networks.
      `${origin}/favicon.ico`,
      `${origin}/apple-touch-icon.png`,
      `${origin}/favicon.png`,
      // Keep multiple public providers as fallback.
      `https://icons.duckduckgo.com/ip3/${hostname}.ico`,
      `https://www.google.com/s2/favicons?domain=${hostname}&sz=64`,
    ];
  } catch {
    return [];
  }
};

const getImageIconCandidates = (item) => {
  const customIconCandidates = [item.customIcon, item.iconUrl, item.iconImage, item.icon].filter((icon) =>
    isImageUrl(icon),
  );
  return [...new Set([...customIconCandidates, ...getSiteAutoIcons(item.link)])];
};

const resolveImageIcon = (item) => {
  const itemKey = getItemKey(item);
  const currentIndex = imageIconIndexMap.value[itemKey] || 0;
  const iconCandidates = getImageIconCandidates(item);
  return iconCandidates[currentIndex] || "";
};

const resolveIconComponent = (item) => siteIcon[item.icon] || Link;

const advanceImageIcon = (item) => {
  const itemKey = getItemKey(item);
  const iconCandidates = getImageIconCandidates(item);
  const currentIndex = imageIconIndexMap.value[itemKey] || 0;

  if (currentIndex < iconCandidates.length - 1) {
    imageIconIndexMap.value = {
      ...imageIconIndexMap.value,
      [itemKey]: currentIndex + 1,
    };
    return;
  }

  // Mobile networks may fail early; retry once after a short delay.
  const retryCount = imageIconRetryCountMap.value[itemKey] || 0;
  if (retryCount >= 1 || imageIconRetryTimers.has(itemKey)) return;

  imageIconRetryCountMap.value = {
    ...imageIconRetryCountMap.value,
    [itemKey]: retryCount + 1,
  };

  const timer = setTimeout(() => {
    imageIconIndexMap.value = {
      ...imageIconIndexMap.value,
      [itemKey]: 0,
    };
    imageIconRetryTimers.delete(itemKey);
  }, 2500);

  imageIconRetryTimers.set(itemKey, timer);
};

const clearRetryTimers = () => {
  imageIconRetryTimers.forEach((timer) => clearTimeout(timer));
  imageIconRetryTimers.clear();
};

onBeforeUnmount(() => {
  clearRetryTimers();
});

const jumpLink = (item) => {
  if (!item?.link) return;
  window.open(item.link, "_blank");
};

const restoreFromCache = () => {
  try {
    const cache = localStorage.getItem(CACHE_KEY);
    if (!cache) return;
    const parsed = JSON.parse(cache);
    if (Array.isArray(parsed) && parsed.length) {
      siteLinks.value = parsed;
    }
  } catch {
    // ignore cache parse failure
  }
};

const loadSiteLinks = async () => {
  try {
    const mod = await import("@/assets/siteLinks.json");
    const list = Array.isArray(mod.default) ? mod.default : [];
    if (!list.length) return;
    const nextSerialized = JSON.stringify(list);
    const currentSerialized = JSON.stringify(siteLinks.value);
    if (nextSerialized === currentSerialized) return;
    siteLinks.value = list;
    localStorage.setItem(CACHE_KEY, nextSerialized);
  } catch (error) {
    console.warn("[Links] load failed:", error);
  }
};

onMounted(() => {
  restoreFromCache();
  loadSiteLinks();
});
</script>

<style lang="scss" scoped>
.links {
  margin-top: 1.8rem;

  .swiper {
    left: -10px;
    width: calc(100% + 20px);
    padding: 5px 10px 0;
    z-index: 0;
    .swiper-slide {
      height: 100%;
    }
    .swiper-pagination {
      margin-top: 12px;
      display: flex;
      flex-direction: row;
      align-items: center;
      justify-content: center;
      :deep(.swiper-pagination-bullet) {
        background-color: #fff;
        width: 20px;
        height: 4px;
        margin: 0 4px;
        border-radius: 4px;
        opacity: 0.2;
        transition: opacity 0.3s;
        &.swiper-pagination-bullet-active {
          opacity: 1;
        }
        &:hover {
          opacity: 1;
        }
      }
    }
  }

  .link-all {
    height: 220px;

    .item {
      height: 100px;
      width: 100%;
      display: flex;
      align-items: center;
      flex-direction: row;
      justify-content: center;
      padding: 0 10px;
      animation: fade 0.5s;

      &:hover {
        background: rgb(0 0 0 / 40%);
        transition: 0.3s;
      }

      .name {
        font-size: 1.1rem;
        margin-left: 8px;
      }

      .site-icon {
        width: 26px;
        height: 26px;
        object-fit: contain;
      }

      @media (min-width: 720px) and (max-width: 820px) {
        .name {
          display: none;
        }
      }

      @media (max-width: 720px) {
        height: 80px;
      }

      @media (max-width: 460px) {
        flex-direction: column;
        .name {
          font-size: 1rem;
          margin-left: 0;
          margin-top: 8px;
        }
      }
    }

    @media (max-width: 720px) {
      height: 180px;
    }
  }

  .skeleton-grid {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 20px;

    .skeleton-item {
      pointer-events: none;
    }

    .skeleton-icon {
      width: 22px;
      height: 22px;
      border-radius: 50%;
      background: rgb(255 255 255 / 28%);
      animation: skeleton-pulse 1.1s ease-in-out infinite;
    }

    .skeleton-name {
      width: 56px;
      height: 12px;
      margin-left: 8px;
      border-radius: 999px;
      background: rgb(255 255 255 / 24%);
      animation: skeleton-pulse 1.1s ease-in-out infinite;
    }
  }

  @media (max-width: 720px) {
    margin-top: 1.2rem;
  }
}

@keyframes skeleton-pulse {
  0%,
  100% {
    opacity: 0.45;
  }

  50% {
    opacity: 0.9;
  }
}
</style>
