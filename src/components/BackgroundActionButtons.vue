<template>
  <Teleport to="body">
    <div v-if="visible" class="download-zone">
      <button type="button" class="action-btn" title="下载壁纸" aria-label="下载壁纸" @click.stop="$emit('download')">
        <span class="action-icon">
          <DownloadOne theme="outline" size="16" fill="currentColor" />
        </span>
      </button>
      <button type="button" class="action-btn" title="刷新壁纸" aria-label="刷新壁纸" @click.stop="$emit('refresh')">
        <span :class="['action-icon', { spinning: refreshing }]">
          <Refresh theme="outline" size="16" fill="currentColor" />
        </span>
      </button>
      <button
        type="button"
        class="action-btn"
        :title="isFullscreen ? '退出全屏' : '全屏浏览'"
        :aria-label="isFullscreen ? '退出全屏' : '全屏浏览'"
        @click.stop="toggleFullscreen"
      >
        <span class="action-icon">
          <component :is="isFullscreen ? OffScreen : FullScreen" theme="outline" size="16" fill="currentColor" />
        </span>
      </button>
      <button
        type="button"
        class="action-btn"
        :title="store.backgroundPreviewMode ? '显示页面元素' : '隐藏页面元素'"
        :aria-label="store.backgroundPreviewMode ? '显示页面元素' : '隐藏页面元素'"
        @click.stop="togglePreview"
      >
        <span class="action-icon">
          <component
            :is="store.backgroundPreviewMode ? PreviewCloseOne : Eyes"
            theme="outline"
            size="16"
            fill="currentColor"
          />
        </span>
      </button>
    </div>
  </Teleport>
</template>

<script setup>
import { mainStore } from "@/store";
import { useFullscreen } from "@/composables/useFullscreen";
import DownloadOne from "@icon-park/vue-next/es/icons/DownloadOne";
import Refresh from "@icon-park/vue-next/es/icons/Refresh";
import FullScreen from "@icon-park/vue-next/es/icons/FullScreen";
import OffScreen from "@icon-park/vue-next/es/icons/OffScreen";
import Eyes from "@icon-park/vue-next/es/icons/Eyes";
import PreviewCloseOne from "@icon-park/vue-next/es/icons/PreviewCloseOne";
import { ElMessage } from "element-plus/es/components/message/index";

defineProps({
  visible: {
    type: Boolean,
    default: false,
  },
  refreshing: {
    type: Boolean,
    default: false,
  },
});

defineEmits(["download", "refresh"]);

const store = mainStore();
const { isFullscreen, toggleFullscreen, setupFullscreenListener, cleanupFullscreenListener } = useFullscreen({
  onError: () => {
    ElMessage({
      message: "当前浏览器不支持全屏或全屏被拦截",
      grouping: true,
    });
  },
});

const togglePreview = () => {
  store.backgroundPreviewMode = !store.backgroundPreviewMode;
};

onMounted(() => {
  setupFullscreenListener();
});

onBeforeUnmount(() => {
  cleanupFullscreenListener();
});
</script>

<style lang="scss" scoped>
.download-zone {
  position: fixed;
  right: 0;
  bottom: 0;
  width: 232px;
  height: 130px;
  display: flex;
  gap: 8px;
  justify-content: flex-end;
  align-items: flex-end;
  padding: 0 18px 16px 0;
  z-index: 40;

  .action-btn {
    border: 0;
    color: rgb(255 255 255 / 26%);
    font-size: 0;
    line-height: 1;
    width: 34px;
    height: 34px;
    border-radius: 8px;
    background-color: transparent;
    cursor: pointer;
    opacity: 0.38;
    transition:
      background-color 0.2s ease,
      color 0.2s ease,
      opacity 0.2s ease,
      transform 0.2s ease;
  }

  .action-btn:hover {
    background-color: rgb(0 0 0 / 52%);
    color: #fff;
    opacity: 1;
  }

  .action-btn:focus-visible {
    background-color: rgb(0 0 0 / 52%);
    color: #fff;
    opacity: 1;
    outline: 1px solid rgb(255 255 255 / 45%);
    outline-offset: 0;
  }

  .action-btn:active {
    transform: scale(0.98);
  }

  .action-icon {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    transform-origin: center;
  }

  .action-icon.spinning {
    animation: bg-refresh-spin 1s linear infinite;
  }
}

@keyframes bg-refresh-spin {
  from {
    transform: rotate(0deg);
  }

  to {
    transform: rotate(360deg);
  }
}

@media (max-width: 720px) {
  .download-zone {
    display: none;
  }
}
</style>
