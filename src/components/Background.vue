<template>
  <div :class="store.backgroundShow ? 'cover show' : 'cover'">
    <img
      v-show="store.imgLoadStatus"
      :src="bgUrl"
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
    <Transition name="fade" mode="out-in">
      <a
        v-if="store.backgroundShow && store.coverType != '3'"
        class="down"
        :href="bgUrl"
        target="_blank"
      >
        下载壁纸
      </a>
    </Transition>
  </div>
</template>

<script setup>
import { mainStore } from "@/store";
import Error from "@icon-park/vue-next/es/icons/Error";
import { ElMessage } from "element-plus/es/components/message/index";

const store = mainStore();
const isCalendarMode = computed(() => store.boxOpenState && store.boxContentType === "calendar");
const calendarSwitching = ref(false);
const bgUrl = ref(null);
const imgTimeout = ref(null);
let calendarSwitchTimer = null;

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

const emit = defineEmits(["loadComplete"]);
const bgRandom = Math.floor(Math.random() * 10 + 1);

const changeBg = (type) => {
  const numericType = Number(type);
  if (numericType === 0) {
    bgUrl.value = `/images/background${bgRandom}.jpg`;
    return;
  }
  if (numericType === 1) {
    bgUrl.value = "https://api.dujin.org/bing/1920.php";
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

onMounted(() => {
  changeBg(store.coverType);
});

onBeforeUnmount(() => {
  clearTimeout(imgTimeout.value);
  if (calendarSwitchTimer) clearTimeout(calendarSwitchTimer);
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

  .down {
    font-size: 16px;
    color: white;
    position: absolute;
    bottom: 30px;
    left: 0;
    right: 0;
    margin: 0 auto;
    display: block;
    padding: 20px 26px;
    border-radius: 8px;
    background-color: #00000030;
    width: 120px;
    height: 30px;
    display: flex;
    justify-content: center;
    align-items: center;

    &:hover {
      transform: scale(1.05);
      background-color: #00000060;
    }

    &:active {
      transform: scale(1);
    }
  }
}
</style>
