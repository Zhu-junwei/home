<template>
  <!-- 加载 -->
  <Loading />
  <!-- 壁纸 -->
  <Background @loadComplete="loadComplete" />
  <!-- 节日红灯笼 -->
  <FestivalLantern :active="festival.active" :left="festival.left" :right="festival.right" />
  <!-- 主界面 -->
  <Transition name="fade" mode="out-in">
    <main id="main" v-show="store.imgLoadStatus">
      <div class="container" v-show="!store.backgroundShow && !store.backgroundPreviewMode">
        <section class="all" v-show="!store.setOpenState">
          <MainLeft v-show="!isMobileCapsuleMode && !isCalendarMode && !(boxLeaving && boxLeavingIsCalendar)" />
          <MainRight
            v-show="!isMobileCapsuleMode && !store.boxOpenState && !isCalendarMode && !boxLeaving"
          />
          <Transition :name="boxTransitionName" @before-leave="onBoxBeforeLeave" @after-leave="onBoxAfterLeave">
            <Box v-if="store.boxOpenState" />
          </Transition>
        </section>
        <section class="more" v-show="store.setOpenState" @click="store.setOpenState = false">
          <MoreSet />
        </section>
      </div>
      <!-- 移动端菜单按钮 -->
      <Icon
        class="menu"
        size="24"
        v-show="!store.backgroundShow && !store.backgroundPreviewMode && !isCalendarMode && !isMobileCapsuleMode"
        @click="store.mobileOpenState = !store.mobileOpenState"
      >
        <component :is="store.mobileOpenState ? CloseSmall : HamburgerButton" />
      </Icon>
      <!-- 页脚 -->
      <Transition name="fade" mode="out-in">
        <Footer
          class="f-ter"
          v-show="!store.backgroundShow && !store.backgroundPreviewMode && !store.setOpenState && !isCalendarMode && !isMobileCapsuleMode"
        />
      </Transition>
      <!-- 留言板（giscus） -->
      <Guestbook />
      <!-- 音乐播放器 -->
      <MusicPlayer v-show="!store.backgroundShow && !store.backgroundPreviewMode" />
      <!-- 歌词显示 -->
      <Lyrics v-show="!store.backgroundShow && !store.backgroundPreviewMode" />
      <!-- Oneko 像素宠物 -->
      <Oneko
        v-if="store.onekoEnabled"
        :src="onekoSrc"
        :type="store.onekoType"
        :speed="10"
        :scale="1"
        :hearts-enabled="store.onekoHeartsEnabled"
        :bubble-enabled="store.onekoBubbleEnabled"
      />
    </main>
  </Transition>
</template>

<script setup>
import { checkDays, registerDeathAnniversary, getFestivalLantern, getMemorialVersion } from "@/utils/getTime.js";
import HamburgerButton from "@icon-park/vue-next/es/icons/HamburgerButton";
import CloseSmall from "@icon-park/vue-next/es/icons/CloseSmall";
import { mainStore } from "@/store";
import { Icon } from "@vicons/utils";
import { ElMessage } from "element-plus/es/components/message/index";
import Loading from "@/components/Loading.vue";
import MainLeft from "@/views/Main/Left.vue";
import MainRight from "@/views/Main/Right.vue";
import Background from "@/components/Background.vue";
import Footer from "@/components/Footer.vue";
import Box from "@/views/Box/index.vue";
import MoreSet from "@/views/MoreSet/index.vue";
import FestivalLantern from "@/components/FestivalLantern.vue";
import Guestbook from "@/components/Guestbook.vue";
import MusicPlayer from "@/components/MusicPlayer.vue";
import Lyrics from "@/components/Lyrics.vue";
import Oneko from "@/components/Oneko.vue";
import config from "@/../package.json";

const store = mainStore();
// Oneko 宠物皮肤：根据 store.onekoType 动态映射到精灵图 URL
const onekoSrc = computed(() => `/oneko/${store.onekoType || "sakura"}.gif`);
// 节日红灯笼（响应式：死亡纪念日注册后自动重算，确保忌日优先于节日）
const festival = computed(() => {
  getMemorialVersion(); // 依赖死亡纪念日注册版本，注册后触发重算
  return getFestivalLantern();
});
const isCalendarMode = computed(() => store.boxOpenState && store.boxContentType === "calendar");
const isMobileViewport = computed(() => {
  const fallbackWidth = typeof window !== "undefined" ? window.innerWidth : 9999;
  return (store.innerWidth ?? fallbackWidth) < 721;
});
const isMobileCapsuleMode = computed(
  () => isMobileViewport.value && store.boxOpenState && !isCalendarMode.value,
);
const boxLeaving = ref(false);
const boxLeavingIsCalendar = ref(false);
const boxTransitionName = computed(() =>
  isMobileViewport.value || store.boxContentType === "calendar" || boxLeavingIsCalendar.value
    ? "box-fade-fast"
    : "box-fade-scale",
);

const onBoxBeforeLeave = () => {
  boxLeaving.value = true;
  boxLeavingIsCalendar.value = store.boxContentType === "calendar";
};

const onBoxAfterLeave = () => {
  // 关闭动画结束才重置类型；若动画期间盒子又被重新打开，则不覆盖当前内容类型
  if (!store.boxOpenState) {
    store.boxContentType = "capsule";
  }
  store.calendarFocusYear = null;
  boxLeaving.value = false;
  boxLeavingIsCalendar.value = false;
};

// 页面宽度
const getWidth = () => {
  store.setInnerWidth(window.innerWidth);
};

// 加载完成事件
const loadComplete = () => {
  nextTick(() => {
    // 若本地缓存的生命状态为已故，注册死亡纪念日
    // 默哀提示由 main.js 预加载统一触发，此处不重复调用 checkDays
    if (store.statusData && store.statusData.status !== "alive" && store.statusData.death_date) {
      registerDeathAnniversary(store.statusData.death_date, store.statusData.name);
    }
  });
};

// 监听宽度变化
watch(
  () => store.innerWidth,
  (value) => {
    if (value < 721) {
      store.boxOpenState = false;
      store.setOpenState = false;
    }
  },
);

onMounted(() => {
  // 鼠标中键事件
  window.addEventListener("mousedown", (event) => {
    if (event.button == 1) {
      store.backgroundShow = !store.backgroundShow;
      ElMessage({
        message: `已${store.backgroundShow ? "开启" : "退出"}壁纸展示状态`,
        grouping: true,
      });
    }
  });

  // 监听当前页面宽度
  getWidth();
  window.addEventListener("resize", getWidth);

  // 控制台输出
  const styleContent = "color: rgb(30,152,255);";
  const content = `版本: ${config.version}\n主页: ${config.home}\nGithub: ${config.github}`;
  console.info(`%c${content}`, styleContent);
});

onBeforeUnmount(() => {
  window.removeEventListener("resize", getWidth);
});
</script>

<style lang="scss" scoped>
#main {
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
  transform: scale(1.2);
  transition: transform 0.3s;
  animation: fade-blur-main-in 0.65s cubic-bezier(0.25, 0.46, 0.45, 0.94) forwards;
  animation-delay: 0.5s;
  .container {
    width: 100%;
    height: 100vh;
    margin: 0 auto;
    padding: 0 0.5vw;
    .all {
      width: 100%;
      height: 100%;
      padding: 0 0.75rem;
      display: flex;
      flex-direction: row;
      justify-content: center;
      align-items: center;
    }
    .more {
      position: fixed;
      top: 0;
      left: 0;
      width: 100%;
      height: 100%;
      background-color: transparent;
      backdrop-filter: none;
      z-index: 2;
    }
    @media (max-width: 1200px) {
      padding: 0 2vw;
    }
  }
  .menu {
    position: absolute;
    display: flex;
    justify-content: center;
    align-items: center;
    top: 16px;
    left: 16px;
    width: 56px;
    height: 34px;
    background: rgb(0 0 0 / 20%);
    backdrop-filter: blur(10px);
    border-radius: 6px;
    transition: transform 0.3s;
    animation: fade 0.5s;
    &:active {
      transform: scale(0.95);
    }
    .i-icon {
      transform: translateY(2px);
    }
    @media (min-width: 721px) {
      display: none;
    }
  }
  @media (max-height: 720px) {
    overflow-y: auto;
    overflow-x: hidden;
    .container {
      height: 721px;
      .more {
        height: 721px;
        width: calc(100% + 6px);
      }
      @media (min-width: 391px) {
        // w 1201px ~ max
        padding-left: 0.7vw;
        padding-right: 0.25vw;
        @media (max-width: 1200px) { // w 1101px ~ 1280px
          padding-left: 2.3vw;
          padding-right: 1.75vw;
        }
        @media (max-width: 1100px) { // w 993px ~ 1100px
          padding-left: 2vw;
          padding-right: calc(2vw - 6px);
        }
        @media (max-width: 992px) { // w 901px ~ 992px
          padding-left: 2.3vw;
          padding-right: 1.7vw;
        }
        @media (max-width: 900px) { // w 391px ~ 900px
          padding-left: 2vw;
          padding-right: calc(2vw - 6px);
        }
      }
    }
    .menu {
      top: 16px; // 左上角
      left: 16px;
      @media (min-width: 391px) {
        left: 16px;
      }
    }
    .f-ter {
      top: 659px; // 721px - 62px
      @media (min-width: 391px) {
        padding-left: 6px;
      }
    }
  }
  @media (max-width: 390px) {
    overflow-x: auto;
    .container {
      width: 391px;
    }
    .menu {
      left: 16px; // 左上角
    }
    .f-ter {
      width: 391px;
    }
    @media (min-height: 721px) {
      overflow-y: hidden;
    }
  }
}

.box-fade-scale-enter-active,
.box-fade-scale-leave-active {
  transition:
    opacity 0.16s ease,
    transform 0.16s ease;
}

.box-fade-scale-enter-from,
.box-fade-scale-leave-to {
  opacity: 0;
  transform: scale(0.98);
}

.box-fade-fast-enter-active,
.box-fade-fast-leave-active {
  transition: opacity 0.1s ease;
}

.box-fade-fast-enter-from,
.box-fade-fast-leave-to {
  opacity: 0;
}
</style>
