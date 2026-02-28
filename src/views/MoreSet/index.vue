<template>
  <div class="set" @mouseenter="closeShow = true" @mouseleave="closeShow = false" @click.stop>
    <transition name="el-fade-in-linear">
      <close-one
        class="close"
        theme="filled"
        size="28"
        fill="#ffffff60"
        v-show="showClose"
        @click="store.setOpenState = false"
      />
    </transition>

    <div class="content">
      <div class="title">
        <setting-two theme="filled" size="28" fill="#ffffff60" />
        <span class="name">全局设置</span>
      </div>
      <Set />
    </div>
  </div>
</template>

<script setup>
import CloseOne from "@icon-park/vue-next/es/icons/CloseOne";
import SettingTwo from "@icon-park/vue-next/es/icons/SettingTwo";
import { mainStore } from "@/store";
import Set from "@/components/Set.vue";

const store = mainStore();
const closeShow = ref(false);
const showClose = computed(() => closeShow.value || store.getInnerWidth < 721);
</script>

<style lang="scss" scoped>
.set {
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  width: min(92vw, 680px);
  height: min(86vh, 760px);
  max-height: min(86vh, 760px);
  background-color: #00000040;
  backdrop-filter: blur(1px);
  border-radius: 6px;
  padding: 22px 18px 18px;
  overflow: hidden;

  .close {
    position: absolute;
    top: 12px;
    right: 12px;
    width: 28px;
    height: 28px;
    z-index: 2;

    &:hover {
      transform: scale(1.2);
    }

    &:active {
      transform: scale(1);
    }
  }

  .content {
    height: 100%;
    overflow-y: auto;
    scrollbar-gutter: stable;
    padding: 6px 2px 0;

    .title {
      display: flex;
      align-items: center;
      gap: 10px;
      margin-bottom: 14px;

      .name {
        font-weight: bold;
        font-size: 1.2rem;
      }
    }
  }

  @media (max-width: 720px) {
    width: 94vw;
    height: 88vh;
    max-height: 88vh;
    padding: 16px 12px 12px;

    .content {
      padding-top: 18px;

      .title {
        margin-bottom: 10px;

        .name {
          font-size: 1.05rem;
        }
      }
    }
  }
}
</style>
