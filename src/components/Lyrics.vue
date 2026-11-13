<template>
  <Teleport to="body">
    <div v-if="visible" class="lyrics">
      <!-- 同步歌词：只显示当前行及上下各一行（共 3 行） -->
      <div v-if="hasTimedLyrics" class="lyrics-window">
        <div
          v-for="line in visibleLines"
          :key="line.index"
          class="lyrics-line"
          :class="{ active: line.index === lyricIndex }"
        >
          <div class="lyrics-main">{{ line.text }}</div>
          <div v-if="line.translation" class="lyrics-trans">{{ line.translation }}</div>
        </div>
      </div>
      <!-- 无时间轴歌词：平铺显示 -->
      <div v-else-if="hasPlainLyrics" class="lyrics-plain">
        <div v-for="(line, i) in lyrics" :key="i" class="lyrics-line plain">
          <div class="lyrics-main">{{ line.text }}</div>
          <div v-if="line.translation" class="lyrics-trans">{{ line.translation }}</div>
        </div>
      </div>
      <div v-else class="lyrics-empty">暂无歌词</div>
    </div>
  </Teleport>
</template>

<script setup>
import { mainStore } from "@/store";

const store = mainStore();
const musicNow = store.musicNow;

// 是否显示歌词：歌词开关开启、有歌词且音乐组件开启
const visible = computed(() => {
  return store.lyricsEnabled && store.musicEnabled && musicNow.title;
});
const lyrics = computed(() => musicNow.lyrics || []);
const lyricIndex = computed(() => musicNow.lyricIndex);

// 有带时间轴的歌词
const hasTimedLyrics = computed(() => lyrics.value.some((l) => l.time >= 0));
// 只有无时间轴歌词（内嵌非同步歌词）
const hasPlainLyrics = computed(() => lyrics.value.length > 0 && !hasTimedLyrics.value);

// 只取当前行及前后各一行（共 3 行）
const visibleLines = computed(() => {
  const all = lyrics.value;
  const idx = lyricIndex.value;
  const result = [];
  for (let i = idx - 1; i <= idx + 1; i++) {
    if (i >= 0 && i < all.length) {
      result.push({ index: i, text: all[i].text, translation: all[i].translation });
    }
  }
  return result;
});
</script>

<style lang="scss" scoped>
.lyrics {
  position: fixed;
  left: 50%;
  bottom: 14px;
  transform: translateX(-50%);
  z-index: 45;
  max-width: min(70vw, 560px);
  text-align: center;
  pointer-events: auto;
  cursor: text;

  // 覆盖全局 user-select:none，允许歌词文字被选中复制
  &,
  & * {
    user-select: text;
    -webkit-user-select: text;
  }

  .lyrics-window {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 4px;
  }

  .lyrics-line {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 2px;
    min-height: 30px;
    line-height: 30px;
    font-size: 15px;
    color: rgb(255 255 255 / 45%);
    transition: color 0.3s, font-size 0.3s;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    max-width: 100%;

    .lyrics-main {
      max-width: 100%;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      color: inherit;
      transition: color 0.3s, font-size 0.3s, text-shadow 0.3s;
    }

    .lyrics-trans {
      max-width: 100%;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      font-size: 12px;
      line-height: 18px;
      color: rgb(255 255 255 / 38%);
      transition: color 0.3s, font-size 0.3s, text-shadow 0.3s;
    }

    &.active {
      color: #ffd666;
      font-size: 18px;
      font-weight: 600;
      text-shadow: 0 0 12px rgb(255 214 102 / 60%);

      .lyrics-main {
        color: #ffd666;
        font-size: 18px;
        font-weight: 600;
        text-shadow: 0 0 12px rgb(255 214 102 / 60%);
      }

      .lyrics-trans {
        font-size: 14px;
        font-weight: 600;
        color: #ffd666;
        text-shadow: 0 0 12px rgb(255 214 102 / 60%);
      }
    }

    &.plain {
      color: rgb(255 255 255 / 70%);
    }
  }

  .lyrics-plain {
    max-height: 120px;
    overflow-y: auto;
    padding: 0 16px;
    mask-image: linear-gradient(to bottom, transparent, #000 15%, #000 85%, transparent);
    -webkit-mask-image: linear-gradient(to bottom, transparent, #000 15%, #000 85%, transparent);
  }

  .lyrics-empty {
    font-size: 13px;
    color: rgb(255 255 255 / 30%);
    letter-spacing: 1px;
  }
}

/* 移动端 */
@media (max-width: 480px) {
  .lyrics {
    max-width: 86vw;
    bottom: 8px;
    // 歌词挂载在 body 顶层（z-index 45），会盖住底部菜单/功能卡片切换按钮。
    // 移动端让歌词点击穿透，避免挡住下方按钮的点击（歌词仍正常显示）。
    pointer-events: none;
  }
}
</style>
