<template>
  <Teleport to="body">
    <div v-if="visible" :class="['download-zone', { 'fullscreen-mode': isFullscreen }]">
      <button type="button" class="action-btn" title="下载壁纸" aria-label="下载壁纸" @click.stop="$emit('download')">
        <span class="action-icon">
          <DownloadOne theme="outline" size="16" fill="currentColor" />
        </span>
      </button>
      <button
        type="button"
        :class="['action-btn', 'pin-btn', { active: fixed }]"
        :title="fixed ? '取消固定壁纸' : '固定当前壁纸'"
        :aria-label="fixed ? '取消固定壁纸' : '固定当前壁纸'"
        :aria-pressed="fixed"
        @click.stop="$emit('toggleFixed')"
      >
        <span class="action-icon">
          <Pushpin theme="outline" size="16" fill="currentColor" />
        </span>
      </button>
      <button
        type="button"
        class="action-btn"
        :disabled="fixed"
        :title="fixed ? '壁纸已固定，取消固定后可刷新' : '刷新壁纸'"
        :aria-label="fixed ? '壁纸已固定，取消固定后可刷新' : '刷新壁纸'"
        @click.stop="$emit('refresh')"
      >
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
      <button
        v-if="store.musicEnabled"
        type="button"
        :class="['action-btn', 'music-btn', { active: store.musicFabVisible }]"
        :title="store.musicFabVisible ? '隐藏音乐悬浮球' : '显示音乐悬浮球'"
        :aria-label="store.musicFabVisible ? '隐藏音乐悬浮球' : '显示音乐悬浮球'"
        :aria-pressed="store.musicFabVisible"
        @click.stop="toggleMusicFab"
      >
        <span class="action-icon music-icon">
          <Music theme="outline" size="16" fill="currentColor" />
          <span class="music-slash" aria-hidden="true"></span>
        </span>
      </button>
      <button
        type="button"
        :class="['action-btn', 'pet-btn', { active: store.onekoEnabled }]"
        :title="store.onekoEnabled ? '隐藏宠物' : '显示宠物'"
        :aria-label="store.onekoEnabled ? '隐藏宠物' : '显示宠物'"
        :aria-pressed="store.onekoEnabled"
        @click.stop="togglePet"
      >
        <span class="action-icon pet-icon">
          <Cat theme="outline" size="16" fill="currentColor" />
          <span class="pet-slash" aria-hidden="true"></span>
        </span>
      </button>
    </div>
  </Teleport>
</template>

<script setup>
import { mainStore } from "@/store";
import { useFullscreen } from "@/composables/useFullscreen";
import DownloadOne from "@icon-park/vue-next/es/icons/DownloadOne";
import Pushpin from "@icon-park/vue-next/es/icons/Pushpin";
import Refresh from "@icon-park/vue-next/es/icons/Refresh";
import FullScreen from "@icon-park/vue-next/es/icons/FullScreen";
import OffScreen from "@icon-park/vue-next/es/icons/OffScreen";
import Eyes from "@icon-park/vue-next/es/icons/Eyes";
import PreviewCloseOne from "@icon-park/vue-next/es/icons/PreviewCloseOne";
import Music from "@icon-park/vue-next/es/icons/Music";
import Cat from "@icon-park/vue-next/es/icons/Cat";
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
  fixed: {
    type: Boolean,
    default: false,
  },
});

defineEmits(["download", "toggleFixed", "refresh"]);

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

// 切换音乐悬浮球显隐（不影响播放）
const toggleMusicFab = () => {
  store.musicFabVisible = !store.musicFabVisible;
};

// 切换宠物显示/隐藏
const togglePet = () => {
  store.onekoEnabled = !store.onekoEnabled;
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

  .action-btn.active {
    background-color: transparent;
    color: rgb(255 255 255 / 26%);
    opacity: 0.38;
  }

  .pin-btn {
    opacity: 0.18;
  }

  .action-btn:disabled {
    cursor: not-allowed;
    opacity: 0.18;
    transform: none;
  }

  .action-btn:disabled:hover {
    background-color: transparent;
    color: rgb(255 255 255 / 26%);
    opacity: 0.18;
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

  // 音乐悬浮球开关：图标叠加一道斜杠；显示悬浮球时亮起、斜杠淡化，隐藏时斜杠明显
  .music-icon {
    position: relative;
  }

  .music-slash {
    position: absolute;
    left: 50%;
    top: 50%;
    width: 20px;
    height: 1.5px;
    background: currentColor;
    border-radius: 1px;
    transform: translate(-50%, -50%) rotate(45deg);
    transition: opacity 0.2s ease;
  }

  // 隐藏悬浮球（未激活）：略暗，斜杠明显，表示"熄灭"
  .action-btn.music-btn:not(.active) {
    color: rgb(255 255 255 / 20%);
    opacity: 0.32;
  }

  // 显示悬浮球（激活）：与旁边图标一致的默认灰色，斜杠淡化表示"开启"，hover 时才变亮
  .action-btn.music-btn.active {
    .music-slash {
      opacity: 0.3;
    }
  }

  // 音乐按钮 hover：同样变白、加背景（覆盖 :not(.active) 的默认暗色）
  .action-btn.music-btn:hover {
    background-color: rgb(0 0 0 / 52%);
    color: #fff;
    opacity: 1;
  }

  // 宠物开关：图标叠加一道斜杠；显示宠物时亮起、斜杠淡化，隐藏时斜杠明显
  .pet-icon {
    position: relative;
  }

  .pet-slash {
    position: absolute;
    left: 50%;
    top: 50%;
    width: 20px;
    height: 1.5px;
    background: currentColor;
    border-radius: 1px;
    transform: translate(-50%, -50%) rotate(45deg);
    transition: opacity 0.2s ease;
  }

  // 隐藏宠物（未激活）：略暗，斜杠明显，表示"熄灭"
  .action-btn.pet-btn:not(.active) {
    color: rgb(255 255 255 / 20%);
    opacity: 0.32;
  }

  // 显示宠物（激活）：默认灰色，斜杠淡化表示"开启"，hover 时才变亮
  .action-btn.pet-btn.active {
    .pet-slash {
      opacity: 0.3;
    }
  }

  // 宠物按钮 hover：同样变白、加背景
  .action-btn.pet-btn:hover {
    background-color: rgb(0 0 0 / 52%);
    color: #fff;
    opacity: 1;
  }

  .action-icon.spinning {
    animation: bg-refresh-spin 1s linear infinite;
  }

  &.fullscreen-mode {
    opacity: 0;
    transition: opacity 0.2s ease;
  }

  &.fullscreen-mode:hover,
  &.fullscreen-mode:focus-within {
    opacity: 1;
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
