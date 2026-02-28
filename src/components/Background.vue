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
        { hidden: store.backgroundShow || isCalendarMode, instant: calendarSwitching },
      ]"
    />

    <Teleport to="body">
      <div v-if="showDesktopDownload" class="download-zone">
        <button type="button" class="down-btn" @click.stop="downloadCurrentBg">下载壁纸</button>
      </div>
    </Teleport>
  </div>
</template>

<script setup>
import { mainStore } from "@/store";
import Error from "@icon-park/vue-next/es/icons/Error";
import { ElMessage } from "element-plus/es/components/message/index";

const store = mainStore();
const isCalendarMode = computed(() => store.boxOpenState && store.boxContentType === "calendar");
const isDesktop = computed(() => {
  const fallbackWidth = typeof window !== "undefined" ? window.innerWidth : 0;
  return (store.innerWidth ?? fallbackWidth) > 720;
});
const showDesktopDownload = computed(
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
let calendarSwitchTimer = null;
let downloadRetryTimer = null;
let prepareDownloadPromise = null;

const sourceIndex = ref({
  2: 0,
  3: 0,
});
const wallpaperSources = {
  2: [() => `https://picsum.photos/1920/1080?random=${Date.now()}`],
  3: [
    () => `https://www.loliapi.com/acg/?r=${Date.now()}`,
    () => `https://img.xjh.me/random_img.php?return=302&type=bg&ctype=acg&r=${Date.now()}`,
  ],
};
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
const bgRandom = Math.floor(Math.random() * 10 + 1);

const revokeDownloadBlob = () => {
  if (!downloadBlobUrl.value || !downloadBlobUrl.value.startsWith("blob:")) {
    downloadBlobUrl.value = "";
    return;
  }
  URL.revokeObjectURL(downloadBlobUrl.value);
  downloadBlobUrl.value = "";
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

const captureCurrentImageAsBlob = async () => {
  const imgEl = bgImageRef.value;
  if (!imgEl || !imgEl.naturalWidth || !imgEl.naturalHeight) return "";
  try {
    const canvas = document.createElement("canvas");
    canvas.width = imgEl.naturalWidth;
    canvas.height = imgEl.naturalHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) return "";
    ctx.drawImage(imgEl, 0, 0);
    const blob = await new Promise((resolve) => {
      canvas.toBlob(resolve, "image/jpeg", 0.95);
    });
    if (!blob) return "";
    return URL.createObjectURL(blob);
  } catch {
    return "";
  }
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
      message: "已打开当前壁纸原图地址，请在新页面另存为",
      grouping: true,
    });
    return;
  }

  ElMessage({
    message: "未能获取当前壁纸缓存，可能受跨域限制，已阻止随机接口二次请求",
    grouping: true,
  });
};

const changeBg = (type) => {
  const numericType = Number(type);
  if (numericType === 0) {
    bgUrl.value = `/images/background${bgRandom}.jpg`;
    return;
  }
  if (numericType === 1) {
    bgUrl.value = "https://bw.900198.xyz/img/latest";
    return;
  }
  if (numericType === 2 || numericType === 3) {
    const list = wallpaperSources[numericType] || [];
    const idx = sourceIndex.value[numericType] || 0;
    const createUrl = list[idx] || list[0];
    if (createUrl) bgUrl.value = createUrl();
  }
};

const imgLoadComplete = () => {
  renderedBgUrl.value = bgImageRef.value?.currentSrc || bgUrl.value || "";
  prepareDownloadBlob();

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
    const list = wallpaperSources[numericType] || [];
    const idx = sourceIndex.value[numericType] || 0;
    if (idx < list.length - 1) {
      sourceIndex.value[numericType] = idx + 1;
      changeBg(numericType);
      return;
    }
    sourceIndex.value[numericType] = 0;
  }

  console.error("壁纸加载失败:", bgUrl.value);
  ElMessage({
    message: "壁纸加载失败，已临时切换回默认壁纸",
    icon: h(Error, {
      theme: "filled",
      fill: "#efefef",
    }),
  });
  bgUrl.value = `/images/background${bgRandom}.jpg`;
};

watch(
  () => store.coverType,
  (value) => {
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

onMounted(() => {
  changeBg(store.coverType);
});

onBeforeUnmount(() => {
  clearTimeout(imgTimeout.value);
  if (calendarSwitchTimer) clearTimeout(calendarSwitchTimer);
  if (downloadRetryTimer) clearTimeout(downloadRetryTimer);
  revokeDownloadBlob();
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

.download-zone {
  position: fixed;
  right: 0;
  bottom: 0;
  width: 180px;
  height: 130px;
  display: flex;
  justify-content: flex-end;
  align-items: flex-end;
  padding: 0 18px 16px 0;
  z-index: 40;

  .down-btn {
    border: 0;
    color: #fff;
    font-size: 14px;
    line-height: 1;
    width: 98px;
    height: 34px;
    border-radius: 8px;
    background-color: rgb(0 0 0 / 36%);
    cursor: pointer;
    opacity: 0.18;
    transform: translateY(6px);
    transition:
      opacity 0.2s ease,
      transform 0.2s ease,
      background-color 0.2s ease;
  }

  &:hover .down-btn {
    opacity: 1;
    transform: translateY(0);
  }

  .down-btn:hover {
    background-color: rgb(0 0 0 / 56%);
  }

  .down-btn:active {
    transform: scale(0.98);
  }
}

@media (max-width: 720px) {
  .download-zone {
    display: none;
  }
}
</style>
