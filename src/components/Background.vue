<template>
  <div :class="store.backgroundShow ? 'cover show' : 'cover'">
    <img
      ref="bgImageRef"
      v-show="store.imgLoadStatus"
      :src="bgUrl"
      :crossorigin="imageCrossOrigin"
      :class="['bg', { 'calendar-mode': isCalendarMode, instant: calendarSwitching }]"
      alt="cover"
      @load="imgLoadComplete"
      @error="imgLoadError"
      @animationend="imgAnimationEnd"
    />
    <div
      :class="[
        'gray',
        { hidden: store.backgroundShow || store.backgroundPreviewMode || isCalendarMode, instant: calendarSwitching },
      ]"
    />

    <BackgroundActionButtons
      :visible="showDesktopActions"
      :refreshing="refreshingBg"
      :fixed="store.wallpaperFixed"
      @download="downloadCurrentBg"
      @toggle-fixed="toggleFixedWallpaper"
      @refresh="refreshCurrentBg"
    />
  </div>
</template>

<script setup>
import { mainStore } from "@/store";
import Error from "@icon-park/vue-next/es/icons/Error";
import BackgroundActionButtons from "@/components/BackgroundActionButtons.vue";
import { WALLPAPER_LOCAL_MAX, getCoverWallpaperSourceCount, getCoverWallpaperUrl, getLocalWallpaperUrl } from "@/api";
import { ElMessage } from "element-plus/es/components/message/index";

const store = mainStore();
const isCalendarMode = computed(() => store.boxOpenState && store.boxContentType === "calendar");
const isDesktop = computed(() => {
  const fallbackWidth = typeof window !== "undefined" ? window.innerWidth : 0;
  return (store.innerWidth ?? fallbackWidth) > 720;
});
const showDesktopActions = computed(
  () => isDesktop.value && store.imgLoadStatus && !isCalendarMode.value && !store.setOpenState,
);

const calendarSwitching = ref(false);
const bgUrl = ref(null);
const bgImageRef = ref(null);
const renderedBgUrl = ref("");
const imgTimeout = ref(null);
const downloadBlobUrl = ref("");
const preparingDownload = ref(false);
const prepareTaskId = ref(0);
const fixedBgObjectUrl = ref("");
const pendingWallpaperChangeMessage = ref(false);
const pendingFixedWallpaperUpdate = ref(false);
const suppressNextWallpaperChangeMessage = ref(false);
const wallpaperChangeMessageText = ref("壁纸切换中……");
let calendarSwitchTimer = null;
let downloadRetryTimer = null;
let prepareDownloadPromise = null;
let wallpaperChangeMessage = null;
let wallpaperChangeMessageTimer = null;
const FIXED_WALLPAPER_CACHE = "fixed-wallpaper-cache-v1";
const FIXED_WALLPAPER_CACHE_KEY = "/__fixed-wallpaper/current";

const sourceIndex = ref({
  2: 0,
  3: 0,
});
const corsCanvasHosts = new Set([
  "picsum.photos",
  "fastly.picsum.photos",
  "www.loliapi.com",
  "bw.900198.xyz",
]);
const imageCrossOrigin = computed(() => {
  if (!bgUrl.value || typeof window === "undefined") return null;
  try {
    const url = new URL(bgUrl.value, window.location.href);
    if (url.origin === window.location.origin) return null;
    return corsCanvasHosts.has(url.hostname) ? "anonymous" : null;
  } catch {
    return null;
  }
});

const emit = defineEmits(["loadComplete"]);
const localBgIndex = ref(Math.floor(Math.random() * WALLPAPER_LOCAL_MAX + 1));
const refreshingBg = ref(false);

const revokeDownloadBlob = () => {
  if (!downloadBlobUrl.value || !downloadBlobUrl.value.startsWith("blob:")) {
    downloadBlobUrl.value = "";
    return;
  }
  URL.revokeObjectURL(downloadBlobUrl.value);
  downloadBlobUrl.value = "";
};

const revokeFixedBgObjectUrl = () => {
  if (!fixedBgObjectUrl.value || !fixedBgObjectUrl.value.startsWith("blob:")) {
    fixedBgObjectUrl.value = "";
    return;
  }
  URL.revokeObjectURL(fixedBgObjectUrl.value);
  fixedBgObjectUrl.value = "";
};

const createBlobUrlFromResponse = async (response) => {
  if (!response) return "";
  try {
    const blob = await response.blob();
    if (!blob || blob.size <= 0) return "";
    return URL.createObjectURL(blob);
  } catch {
    return "";
  }
};

const captureCurrentImageBlob = async () => {
  const imgEl = bgImageRef.value;
  if (!imgEl || !imgEl.naturalWidth || !imgEl.naturalHeight) return null;
  try {
    const canvas = document.createElement("canvas");
    canvas.width = imgEl.naturalWidth;
    canvas.height = imgEl.naturalHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.drawImage(imgEl, 0, 0);
    const blob = await new Promise((resolve) => {
      canvas.toBlob(resolve, "image/jpeg", 0.95);
    });
    return blob || null;
  } catch {
    return null;
  }
};

const captureCurrentImageAsBlob = async () => {
  const blob = await captureCurrentImageBlob();
  return blob ? URL.createObjectURL(blob) : "";
};

const readImageBlobFromCaches = async (url) => {
  if (!("caches" in window) || !url) return "";
  try {
    const cacheNames = await caches.keys();
    const imageCacheNames = cacheNames.filter((name) => name.includes("image-cache"));
    for (const cacheName of imageCacheNames) {
      const cache = await caches.open(cacheName);
      let response = await cache.match(url, { ignoreSearch: false });
      if (!response) {
        response = await cache.match(url, { ignoreSearch: true });
      }
      const blobUrl = await createBlobUrlFromResponse(response);
      if (blobUrl) return blobUrl;
    }
  } catch {
    // ignore cache read failure
  }
  return "";
};

const readImageBlobObjectFromCaches = async (url) => {
  if (!("caches" in window) || !url) return null;
  try {
    const cacheNames = await caches.keys();
    const imageCacheNames = cacheNames.filter((name) => name.includes("image-cache"));
    for (const cacheName of imageCacheNames) {
      const cache = await caches.open(cacheName);
      let response = await cache.match(url, { ignoreSearch: false });
      if (!response) {
        response = await cache.match(url, { ignoreSearch: true });
      }
      if (!response) continue;
      const blob = await response.blob();
      if (blob && blob.size > 0) return blob;
    }
  } catch {
    // ignore cache read failure
  }
  return null;
};

const getFixedWallpaperCache = async () => {
  if (!("caches" in window)) return null;
  try {
    return await caches.open(FIXED_WALLPAPER_CACHE);
  } catch {
    return null;
  }
};

const readFixedWallpaperBlob = async () => {
  const cache = await getFixedWallpaperCache();
  if (!cache) return null;
  try {
    const response = await cache.match(FIXED_WALLPAPER_CACHE_KEY);
    if (!response) return null;
    const blob = await response.blob();
    return blob && blob.size > 0 ? blob : null;
  } catch {
    return null;
  }
};

const saveFixedWallpaperBlob = async (blob) => {
  const cache = await getFixedWallpaperCache();
  if (!cache || !blob || blob.size <= 0) return false;
  try {
    await cache.put(
      FIXED_WALLPAPER_CACHE_KEY,
      new Response(blob, {
        headers: {
          "Content-Type": blob.type || "image/jpeg",
        },
      }),
    );
    return true;
  } catch {
    return false;
  }
};

const deleteFixedWallpaper = async () => {
  const cache = await getFixedWallpaperCache();
  if (!cache) return;
  try {
    await cache.delete(FIXED_WALLPAPER_CACHE_KEY);
  } catch {
    // ignore cache delete failure
  }
};

const showFixedWallpaperBlob = (blob) => {
  if (!blob || blob.size <= 0) return false;
  revokeFixedBgObjectUrl();
  fixedBgObjectUrl.value = URL.createObjectURL(blob);
  bgUrl.value = fixedBgObjectUrl.value;
  renderedBgUrl.value = fixedBgObjectUrl.value;
  return true;
};

const restoreFixedWallpaper = async () => {
  const blob = await readFixedWallpaperBlob();
  return showFixedWallpaperBlob(blob);
};

const getCurrentWallpaperBlob = async () => {
  const fromCanvas = await captureCurrentImageBlob();
  if (fromCanvas) return fromCanvas;
  return await readImageBlobObjectFromCaches(renderedBgUrl.value || bgUrl.value);
};

const closeWallpaperChangeMessage = () => {
  if (wallpaperChangeMessageTimer) {
    clearTimeout(wallpaperChangeMessageTimer);
    wallpaperChangeMessageTimer = null;
  }
  if (wallpaperChangeMessage) {
    wallpaperChangeMessage.close();
    wallpaperChangeMessage = null;
  }
};

const showWallpaperChangingMessage = () => {
  if (wallpaperChangeMessageTimer) {
    clearTimeout(wallpaperChangeMessageTimer);
    wallpaperChangeMessageTimer = null;
  }
  wallpaperChangeMessageText.value = "壁纸切换中……";
  if (wallpaperChangeMessage) return;
  wallpaperChangeMessage = ElMessage({
    message: h({
      setup() {
        return () => wallpaperChangeMessageText.value;
      },
    }),
    duration: 0,
    grouping: true,
  });
};

const finishWallpaperChangeMessage = () => {
  if (!wallpaperChangeMessage) {
    showWallpaperChangingMessage();
  }
  wallpaperChangeMessageText.value = "壁纸更换成功";
  wallpaperChangeMessageTimer = setTimeout(() => {
    closeWallpaperChangeMessage();
  }, 1500);
};

const showWallpaperChangedMessage = () => {
  finishWallpaperChangeMessage();
};

const prepareDownloadBlob = async () => {
  if (!bgUrl.value) return "";
  if (downloadBlobUrl.value) return downloadBlobUrl.value;
  if (prepareDownloadPromise) return prepareDownloadPromise;

  const taskId = ++prepareTaskId.value;
  preparingDownload.value = true;
  revokeDownloadBlob();

  prepareDownloadPromise = (async () => {
    const fromCanvas = await captureCurrentImageAsBlob();
    if (taskId === prepareTaskId.value && fromCanvas) {
      downloadBlobUrl.value = fromCanvas;
      return fromCanvas;
    }

    const cacheTargetUrl = renderedBgUrl.value || bgUrl.value;
    const fromCache = await readImageBlobFromCaches(cacheTargetUrl);
    if (taskId === prepareTaskId.value && fromCache) {
      downloadBlobUrl.value = fromCache;
      return fromCache;
    }

    // Do not request network again here. We only use current rendered image/cache snapshot.
    return "";
  })();

  try {
    return await prepareDownloadPromise;
  } finally {
    if (taskId === prepareTaskId.value) {
      preparingDownload.value = false;
    }
    prepareDownloadPromise = null;
  }
};

const createDownloadFileName = () => {
  const timeText = new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-");
  return `wallpaper-${timeText}.jpg`;
};

const triggerDownload = (href, fileName, openInNewTab = false) => {
  if (!href) return;
  const link = document.createElement("a");
  link.href = href;
  link.download = fileName;
  if (openInNewTab) link.target = "_blank";
  link.rel = "noopener noreferrer";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
};

const downloadCurrentBg = async () => {
  if (!bgUrl.value) return;

  if (!downloadBlobUrl.value) {
    await prepareDownloadBlob();
  }

  const fileName = createDownloadFileName();
  if (downloadBlobUrl.value) {
    triggerDownload(downloadBlobUrl.value, fileName);
    return;
  }

  if (renderedBgUrl.value && renderedBgUrl.value !== bgUrl.value) {
    triggerDownload(renderedBgUrl.value, fileName, true);
    ElMessage({
      message: "已打开当前壁纸原图地址，请在新页面另存图片",
      grouping: true,
    });
    return;
  }

  ElMessage({
    message: "未能获取当前壁纸缓存，可能受跨域限制，已阻止随机接口二次请求",
    grouping: true,
  });
};

const toggleFixedWallpaper = async () => {
  if (store.wallpaperFixed) {
    store.wallpaperFixed = false;
    await deleteFixedWallpaper();
    ElMessage({
      message: "已取消固定壁纸",
      grouping: true,
    });
    return;
  }

  const blob = await getCurrentWallpaperBlob();
  const saved = await saveFixedWallpaperBlob(blob);
  if (!saved) {
    ElMessage({
      message: "当前壁纸无法固定，可能受跨域限制",
      grouping: true,
    });
    return;
  }

  store.wallpaperFixed = true;
  showFixedWallpaperBlob(blob);
  ElMessage({
    message: "已固定当前壁纸",
    grouping: true,
  });
};

const getNextLocalBgIndex = (exclude) => {
  if (WALLPAPER_LOCAL_MAX <= 1) return 1;
  let next = Math.floor(Math.random() * WALLPAPER_LOCAL_MAX + 1);
  if (next === exclude) {
    next = next % WALLPAPER_LOCAL_MAX + 1;
  }
  return next;
};

const refreshCurrentBg = () => {
  if (refreshingBg.value || store.wallpaperFixed) return;
  refreshingBg.value = true;
  const numericType = Number(store.coverType);
  if (numericType === 0) {
    localBgIndex.value = getNextLocalBgIndex(localBgIndex.value);
  }
  if (numericType === 2 || numericType === 3) {
    sourceIndex.value[numericType] = 0;
  }
  changeBg(numericType);
};

const changeBg = (type) => {
  const numericType = Number(type);
  revokeFixedBgObjectUrl();
  bgUrl.value = getCoverWallpaperUrl(numericType, {
    localBgIndex: localBgIndex.value,
    sourceIndex: sourceIndex.value[numericType] || 0,
  });
};

const imgLoadComplete = async () => {
  refreshingBg.value = false;
  renderedBgUrl.value = bgImageRef.value?.currentSrc || bgUrl.value || "";
  prepareDownloadBlob();

  if (pendingFixedWallpaperUpdate.value) {
    const blob = await getCurrentWallpaperBlob();
    const saved = await saveFixedWallpaperBlob(blob);
    pendingFixedWallpaperUpdate.value = false;
    if (!saved) {
      store.wallpaperFixed = false;
      await deleteFixedWallpaper();
      ElMessage({
        message: "壁纸已切换，但当前图片无法继续固定",
        grouping: true,
      });
    }
  }

  if (pendingWallpaperChangeMessage.value) {
    pendingWallpaperChangeMessage.value = false;
    if (!suppressNextWallpaperChangeMessage.value) {
      showWallpaperChangedMessage();
    }
    suppressNextWallpaperChangeMessage.value = false;
  }

  if (downloadRetryTimer) clearTimeout(downloadRetryTimer);
  // Retry once after SW/runtime cache settles.
  downloadRetryTimer = setTimeout(() => {
    if (!downloadBlobUrl.value) prepareDownloadBlob();
    downloadRetryTimer = null;
  }, 1200);

  imgTimeout.value = setTimeout(() => {
    store.setImgLoadStatus(true);
  }, Math.floor(Math.random() * (600 - 300 + 1)) + 300);
};

const imgAnimationEnd = () => {
  emit("loadComplete");
};

const imgLoadError = () => {
  const numericType = Number(store.coverType);
  if (numericType === 2 || numericType === 3) {
    const sourceCount = getCoverWallpaperSourceCount(numericType);
    const idx = sourceIndex.value[numericType] || 0;
    if (idx < sourceCount - 1) {
      sourceIndex.value[numericType] = idx + 1;
      changeBg(numericType);
      return;
    }
    sourceIndex.value[numericType] = 0;
  }

  if (store.wallpaperFixed && pendingFixedWallpaperUpdate.value) {
    pendingWallpaperChangeMessage.value = false;
    pendingFixedWallpaperUpdate.value = false;
    closeWallpaperChangeMessage();
    void restoreFixedWallpaper();
    ElMessage({
      message: "壁纸加载失败，已保留原固定壁纸",
      icon: h(Error, {
        theme: "filled",
        fill: "#efefef",
      }),
    });
    return;
  }

  console.error("壁纸加载失败:", bgUrl.value);
  pendingWallpaperChangeMessage.value = false;
  pendingFixedWallpaperUpdate.value = false;
  suppressNextWallpaperChangeMessage.value = true;
  closeWallpaperChangeMessage();
  ElMessage({
    message: "壁纸加载失败，已临时切换回默认壁纸",
    icon: h(Error, {
      theme: "filled",
      fill: "#efefef",
    }),
  });
  bgUrl.value = getLocalWallpaperUrl(localBgIndex.value);
};

watch(
  () => store.coverType,
  (value) => {
    pendingWallpaperChangeMessage.value = true;
    pendingFixedWallpaperUpdate.value = store.wallpaperFixed;
    suppressNextWallpaperChangeMessage.value = false;
    showWallpaperChangingMessage();
    const numericType = Number(value);
    if (numericType === 2 || numericType === 3) {
      sourceIndex.value[numericType] = 0;
    }
    changeBg(value);
  },
);

watch(
  () => isCalendarMode.value,
  () => {
    calendarSwitching.value = true;
    if (calendarSwitchTimer) clearTimeout(calendarSwitchTimer);
    calendarSwitchTimer = setTimeout(() => {
      calendarSwitching.value = false;
    }, 120);
  },
);

watch(
  () => bgUrl.value,
  () => {
    prepareTaskId.value += 1;
    preparingDownload.value = false;
    prepareDownloadPromise = null;
    revokeDownloadBlob();
    renderedBgUrl.value = "";
    if (downloadRetryTimer) {
      clearTimeout(downloadRetryTimer);
      downloadRetryTimer = null;
    }
  },
);

onMounted(async () => {
  if (store.wallpaperFixed) {
    const restored = await restoreFixedWallpaper();
    if (restored) return;
    store.wallpaperFixed = false;
    ElMessage({
      message: "固定壁纸缓存已失效，已恢复随机壁纸",
      grouping: true,
    });
  }
  changeBg(store.coverType);
});

onBeforeUnmount(() => {
  refreshingBg.value = false;
  clearTimeout(imgTimeout.value);
  if (calendarSwitchTimer) clearTimeout(calendarSwitchTimer);
  if (downloadRetryTimer) clearTimeout(downloadRetryTimer);
  store.backgroundPreviewMode = false;
  revokeDownloadBlob();
  revokeFixedBgObjectUrl();
  closeWallpaperChangeMessage();
});
</script>

<style lang="scss" scoped>
.cover {
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
  transition: 0.25s;
  z-index: -1;

  &.show {
    z-index: 1;
  }

  .bg {
    position: absolute;
    left: 0;
    top: 0;
    width: 100%;
    height: 100%;
    object-fit: cover;
    backface-visibility: hidden;
    filter: blur(20px) brightness(0.3);
    transition:
      filter 0.3s,
      transform 0.3s;
    animation: fade-blur-in 0.8s cubic-bezier(0.25, 0.46, 0.45, 0.94) forwards;
    animation-delay: 0.45s;

    &.calendar-mode {
      // Override global keyframe final filter to keep calendar mode darker.
      filter: blur(0) brightness(0.28) !important;
    }

    &.instant {
      transition: none !important;
    }
  }

  .gray {
    opacity: 1;
    position: absolute;
    left: 0;
    top: 0;
    width: 100%;
    height: 100%;
    background-image: radial-gradient(rgba(0, 0, 0, 0) 0, rgba(0, 0, 0, 0.5) 100%),
      radial-gradient(rgba(0, 0, 0, 0) 33%, rgba(0, 0, 0, 0.3) 166%);

    transition: 1.5s;

    &.hidden {
      opacity: 0;
      transition: 1.5s;
    }

    &.instant {
      transition: none !important;
    }
  }
}

</style>


