<template>
  <div
    :class="['box cards', { 'calendar-mode': isCalendarMode }]"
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
      <template v-else>
        <TimeCapsule />
        <MoreContent />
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
const YearCalendar = defineAsyncComponent(() => import("@/components/YearCalendar.vue"));

const store = mainStore();
const closeShow = ref(false);
const isCalendarMode = computed(() => store.boxContentType === "calendar");
const showActionIcons = computed(() => closeShow.value || store.getInnerWidth < 721);
const showCloseIcon = computed(() => isCalendarMode.value || showActionIcons.value);

const closeBox = () => {
  store.boxOpenState = false;
  store.boxContentType = "capsule";
  store.calendarFocusYear = null;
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

  &.calendar-mode {
    position: fixed;
    top: 50%;
    left: 50%;
    transform: translate(-50%, -50%);
    margin-left: 0;
    width: min(94vw, 1260px);
    max-width: 94vw;
    height: min(88vh, 860px);
    z-index: 5;
    cursor: default;
    background: rgb(0 0 0 / 28%);
    border: 1px solid rgb(255 255 255 / 14%);
    box-shadow: 0 14px 36px rgb(0 0 0 / 25%);

    background-color: rgb(0 0 0 / 28%);

    &:hover {
      background-color: rgb(0 0 0 / 28%);
    }

    .content {
      padding: 22px 24px 20px;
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
