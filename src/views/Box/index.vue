<template>
  <div
    :class="['box cards', { 'calendar-mode': isCalendarMode, 'mobile-capsule-mode': isMobileCapsuleMode }]"
    @mouseenter="closeShow = true"
    @mouseleave="closeShow = false"
  >
    <transition name="el-fade-in-linear">
      <close-one
        class="close"
        theme="filled"
        size="28"
        fill="#ffffff60"
        v-show="showCloseIcon"
        @click.stop="closeBox"
      />
    </transition>
    <transition v-if="!isCalendarMode" name="el-fade-in-linear">
      <setting-two
        class="setting"
        theme="filled"
        size="28"
        fill="#ffffff60"
        v-show="showActionIcons"
        @click="store.setOpenState = true"
      />
    </transition>
    <div class="content">
      <!-- 可在此处自定义任意内容 -->
      <YearCalendar
        v-if="store.boxContentType === 'calendar'"
        :initial-year="store.calendarFocusYear"
      />
      <StatusCapsule v-else-if="store.boxContentType === 'status'" />
      <template v-else>
        <TimeCapsule />
        <MoreContent v-if="!isMobileCapsuleMode" />
      </template>
    </div>
  </div>
</template>

<script setup>
import CloseOne from "@icon-park/vue-next/es/icons/CloseOne";
import SettingTwo from "@icon-park/vue-next/es/icons/SettingTwo";
import { mainStore } from "@/store";
import TimeCapsule from "@/components/TimeCapsule.vue";
import MoreContent from "@/components/MoreContent.vue";
import StatusCapsule from "@/components/StatusCapsule.vue";
const YearCalendar = defineAsyncComponent(() => import("@/components/YearCalendar.vue"));

const store = mainStore();
const closeShow = ref(false);
const isCalendarMode = computed(() => store.boxContentType === "calendar");
const isMobileCapsuleMode = computed(() => {
  const fallbackWidth = typeof window !== "undefined" ? window.innerWidth : 9999;
  return !isCalendarMode.value && (store.innerWidth ?? fallbackWidth) < 721;
});
const showActionIcons = computed(() => closeShow.value || store.getInnerWidth < 721);
const showCloseIcon = computed(() => isCalendarMode.value || showActionIcons.value);

const closeBox = () => {
  store.boxOpenState = false;
};
</script>

<style lang="scss" scoped>
.box {
  flex: 1 0 0%;
  margin-left: 0.75rem;
  height: 80%;
  max-width: 50%;
  position: relative;
  animation: fade 0.2s;

  &:hover {
    transform: none;
  }

  .close,
  .setting {
    position: absolute;
    top: 14px;
    right: 14px;
    width: 28px;
    height: 28px;
    z-index: 12;
    cursor: pointer;
    pointer-events: auto;
    transition:
      transform 0.3s,
      opacity 0.3s;

    &:hover {
      transform: scale(1.2);
    }

    &:active {
      transform: scale(1);
    }
  }

  .setting {
    right: 56px;
  }

  .content {
    display: flex;
    flex-direction: column;
    padding: 30px;
    width: 100%;
    height: 100%;
    overflow-y: auto;
    scrollbar-gutter: stable;
    position: relative;
    z-index: 1;
  }

  @media (max-width: 720px) {
    margin-left: 0;
    width: 100%;
    max-width: 100%;
    height: calc(100% - 2rem);
  }

  &.mobile-capsule-mode {
    position: fixed;
    top: 50%;
    left: 50%;
    transform: translate(-50%, -50%);
    margin-left: 0;
    width: 94vw;
    max-width: 94vw;
    height: 88vh;
    max-height: 88vh;
    border-radius: 6px;
    z-index: 6;
    cursor: default;
    overflow: hidden;

    .content {
      height: 100%;
      max-height: 100%;
      padding: 18px 12px 12px;
      overflow-y: auto;
    }

    .close {
      top: 12px;
      right: 12px;
    }
  }

  &.calendar-mode {
    --calendar-box-max-h: min(88vh, 860px);
    position: fixed;
    top: 50%;
    left: 50%;
    transform: translate(-50%, -50%);
    margin-left: 0;
    width: min(96vw, 1820px);
    max-width: 96vw;
    height: auto;
    max-height: var(--calendar-box-max-h);
    z-index: 5;
    cursor: default;
    background: transparent;
    border: 0;
    box-shadow: none;
    overflow: hidden;
    background-color: transparent;

    &:hover {
      background-color: transparent;
    }

    .content {
      padding: 22px 24px 20px;
      max-height: calc(var(--calendar-box-max-h) - 16px);
      overflow: hidden;
    }

    @media (max-width: 900px) {
      width: 95vw;
      height: 90vh;
      .content {
        padding: 16px 14px 12px;
      }
    }
  }
}
</style>
