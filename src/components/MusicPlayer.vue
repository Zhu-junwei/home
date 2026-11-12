<template>
  <div class="music-player">
    <!-- 悬浮播放按钮 -->
    <Transition name="fade">
      <div
        v-show="!panelOpen"
        class="player-fab"
        :class="{ playing: isPlaying }"
        @click="panelOpen = true"
        :title="isPlaying ? '正在播放：' + current.name : '播放音乐'"
      >
        <component :is="isPlaying ? MusicRhythm : Music" size="22" />
      </div>
    </Transition>

    <!-- 迷你播放面板 -->
    <Transition name="panel">
      <div v-show="panelOpen" class="player-panel">
        <div class="panel-head">
          <div class="disc" :class="{ spinning: isPlaying }">
            <component :is="MusicCd" size="26" />
          </div>
          <div class="track-info">
            <div class="track-name" :title="current.name">{{ current.name }}</div>
            <div class="track-desc">{{ current.artist || "本地音乐" }} · {{ playlist.length }} 首</div>
          </div>
          <div class="panel-close" @click="panelOpen = false" title="收起">
            <component :is="Down" size="16" />
          </div>
        </div>

        <div class="panel-progress">
          <div class="progress-bar" @click="seek">
            <div class="progress-fill" :style="{ width: progress + '%' }"></div>
            <div class="progress-thumb" :style="{ left: progress + '%' }"></div>
          </div>
          <div class="time-row">
            <span class="time">{{ formatTime(currentTime) }}</span>
            <span class="time">{{ formatTime(duration) }}</span>
          </div>
        </div>

        <div class="panel-controls">
          <div class="ctrl-btn" @click="prev" title="上一首">
            <component :is="PlayOnce" size="18" class="flip" />
          </div>
          <div class="ctrl-btn main" @click="togglePlay" :title="isPlaying ? '暂停' : '播放'">
            <component :is="isPlaying ? Pause : Play" size="26" />
          </div>
          <div class="ctrl-btn" @click="next" title="下一首">
            <component :is="PlayOnce" size="18" />
          </div>
        </div>

        <div class="panel-foot">
          <div class="volume" title="音量">
            <component :is="volumeIcon" size="16" @click="toggleMute" />
            <input
              class="volume-slider"
              type="range"
              min="0"
              max="100"
              :value="volume * 100"
              @input="onVolume"
            />
          </div>
          <div class="playlist-toggle" @click="listOpen = !listOpen" title="播放列表">
            <component :is="MusicList" size="16" />
          </div>
        </div>

        <!-- 播放列表 -->
        <Transition name="list">
          <div v-show="listOpen" class="playlist">
            <div
              v-for="(song, i) in playlist"
              :key="song.src"
              class="playlist-item"
              :class="{ active: i === currentIndex }"
              @click="playAt(i)"
            >
              <span class="item-idx">{{ i + 1 }}</span>
              <span class="item-name">{{ song.name }}</span>
              <span v-if="i === currentIndex && isPlaying" class="item-eq">
                <i></i><i></i><i></i>
              </span>
            </div>
          </div>
        </Transition>
      </div>
    </Transition>
  </div>
</template>

<script setup>
import Music from "@icon-park/vue-next/es/icons/Music";
import MusicCd from "@icon-park/vue-next/es/icons/MusicCd";
import MusicList from "@icon-park/vue-next/es/icons/MusicList";
import MusicRhythm from "@icon-park/vue-next/es/icons/MusicRhythm";
import Play from "@icon-park/vue-next/es/icons/Play";
import Pause from "@icon-park/vue-next/es/icons/Pause";
import PlayOnce from "@icon-park/vue-next/es/icons/PlayOnce";
import Down from "@icon-park/vue-next/es/icons/Down";
import SoundOne from "@icon-park/vue-next/es/icons/SoundOne";
import VolumeMute from "@icon-park/vue-next/es/icons/VolumeMute";

// 播放列表：音频文件放在 public/music/ 目录
const playlist = [
  { name: "坚强", artist: "本地音乐", src: "/music/坚强.mp3" },
  { name: "痴心绝对", artist: "本地音乐", src: "/music/痴心绝对.mp3" },
  { name: "约定", artist: "本地音乐", src: "/music/约定.mp3" },
  { name: "远山少年", artist: "本地音乐", src: "/music/远山少年.mp3" },
];

const panelOpen = ref(false);
const listOpen = ref(false);
const isPlaying = ref(false);
const currentIndex = ref(0);
const currentTime = ref(0);
const duration = ref(0);
const volume = ref(0.7);
const lastVolume = ref(0.7);

const audio = new Audio();
audio.preload = "metadata";

const current = computed(() => playlist[currentIndex.value] || { name: "", artist: "" });

const progress = computed(() => {
  if (!duration.value) return 0;
  return Math.min(100, (currentTime.value / duration.value) * 100);
});

const volumeIcon = computed(() => (volume.value === 0 ? VolumeMute : SoundOne));

const formatTime = (sec) => {
  if (!sec || Number.isNaN(sec)) return "00:00";
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
};

const load = (index) => {
  const song = playlist[index];
  if (!song) return;
  audio.src = song.src;
  currentIndex.value = index;
  audio.play().catch(() => {});
};

const playAt = (index) => {
  load(index);
  isPlaying.value = true;
};

const togglePlay = () => {
  if (!audio.src) {
    load(currentIndex.value);
    isPlaying.value = true;
    return;
  }
  if (audio.paused) {
    audio.play().catch(() => {});
    isPlaying.value = true;
  } else {
    audio.pause();
    isPlaying.value = false;
  }
};

const next = () => {
  const nextIndex = (currentIndex.value + 1) % playlist.length;
  load(nextIndex);
  isPlaying.value = true;
};

const prev = () => {
  // 播放超过 3 秒则重播当前，否则切上一首
  if (audio.currentTime > 3) {
    audio.currentTime = 0;
    return;
  }
  const prevIndex = (currentIndex.value - 1 + playlist.length) % playlist.length;
  load(prevIndex);
  isPlaying.value = true;
};

const seek = (e) => {
  if (!duration.value) return;
  const rect = e.currentTarget.getBoundingClientRect();
  const ratio = (e.clientX - rect.left) / rect.width;
  audio.currentTime = ratio * duration.value;
};

const onVolume = (e) => {
  volume.value = e.target.value / 100;
  audio.volume = volume.value;
};

const toggleMute = () => {
  if (volume.value > 0) {
    lastVolume.value = volume.value;
    volume.value = 0;
    audio.volume = 0;
  } else {
    volume.value = lastVolume.value || 0.7;
    audio.volume = volume.value;
  }
};

// 音频事件
audio.addEventListener("timeupdate", () => {
  currentTime.value = audio.currentTime;
});
audio.addEventListener("loadedmetadata", () => {
  duration.value = audio.duration;
});
audio.addEventListener("ended", () => {
  next();
});
audio.addEventListener("play", () => {
  isPlaying.value = true;
});
audio.addEventListener("pause", () => {
  isPlaying.value = false;
});

// 初始化音量
audio.volume = volume.value;

onBeforeUnmount(() => {
  audio.pause();
  audio.src = "";
});
</script>

<style lang="scss" scoped>
.music-player {
  position: fixed;
  right: 18px;
  bottom: 18px;
  z-index: 30;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 10px;
}

/* 悬浮按钮 */
.player-fab {
  width: 44px;
  height: 44px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgb(0 0 0 / 30%);
  backdrop-filter: blur(10px);
  color: rgb(255 255 255 / 85%);
  cursor: pointer;
  box-shadow: 0 6px 18px rgb(0 0 0 / 25%);
  transition: transform 0.25s, background 0.25s;
  .i-icon {
    display: flex;
  }
  &:hover {
    transform: scale(1.08);
    background: rgb(0 0 0 / 45%);
  }
  &:active {
    transform: scale(0.94);
  }
  &.playing {
    color: #ffd666;
    animation: fab-breathe 2.4s ease-in-out infinite;
  }
}

/* 面板 */
.player-panel {
  width: 300px;
  border-radius: 16px;
  background: rgb(20 20 24 / 78%);
  backdrop-filter: blur(16px);
  box-shadow: 0 12px 32px rgb(0 0 0 / 35%);
  padding: 14px 16px;
  color: #eee;
  overflow: hidden;
}

.panel-head {
  display: flex;
  align-items: center;
  gap: 12px;
}

.disc {
  width: 40px;
  height: 40px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgb(255 255 255 / 8%);
  color: #ffd666;
  flex-shrink: 0;
  &.spinning {
    animation: spin 6s linear infinite;
  }
  .i-icon {
    display: flex;
  }
}

.track-info {
  flex: 1;
  min-width: 0;
}

.track-name {
  font-size: 0.95rem;
  font-weight: 600;
  color: #fff;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.track-desc {
  font-size: 0.72rem;
  color: rgb(255 255 255 / 45%);
  margin-top: 2px;
}

.panel-close {
  cursor: pointer;
  color: rgb(255 255 255 / 50%);
  padding: 4px;
  display: flex;
  &:hover {
    color: #fff;
  }
}

.panel-progress {
  margin-top: 12px;
}

.progress-bar {
  position: relative;
  height: 4px;
  background: rgb(255 255 255 / 14%);
  border-radius: 3px;
  cursor: pointer;
}

.progress-fill {
  position: absolute;
  left: 0;
  top: 0;
  height: 100%;
  background: linear-gradient(90deg, #ffd666, #ff9a3c);
  border-radius: 3px;
}

.progress-thumb {
  position: absolute;
  top: 50%;
  width: 10px;
  height: 10px;
  border-radius: 50%;
  background: #fff;
  transform: translate(-50%, -50%);
  box-shadow: 0 1px 4px rgb(0 0 0 / 4);
}

.time-row {
  display: flex;
  justify-content: space-between;
  margin-top: 6px;
}

.time {
  font-size: 0.68rem;
  color: rgb(255 255 255 / 40%);
  font-variant-numeric: tabular-nums;
}

.panel-controls {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 22px;
  margin-top: 10px;
}

.ctrl-btn {
  cursor: pointer;
  color: rgb(255 255 255 / 70%);
  display: flex;
  transition: color 0.2s, transform 0.2s;
  .i-icon {
    display: flex;
  }
  &:hover {
    color: #fff;
  }
  &:active {
    transform: scale(0.9);
  }
  &.main {
    width: 46px;
    height: 46px;
    border-radius: 50%;
    background: linear-gradient(135deg, #ffd666, #ff9a3c);
    color: #1a1a1a;
    align-items: center;
    justify-content: center;
    &:hover {
      color: #1a1a1a;
      filter: brightness(1.08);
    }
  }
  .flip {
    transform: scaleX(-1);
  }
}

.panel-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: 12px;
  color: rgb(255 255 255 / 55%);
}

.volume {
  display: flex;
  align-items: center;
  gap: 6px;
  cursor: pointer;
  .i-icon {
    display: flex;
  }
}

.volume-slider {
  -webkit-appearance: none;
  appearance: none;
  width: 70px;
  height: 3px;
  border-radius: 2px;
  background: rgb(255 255 255 / 18%);
  outline: none;
  cursor: pointer;
  &::-webkit-slider-thumb {
    -webkit-appearance: none;
    width: 10px;
    height: 10px;
    border-radius: 50%;
    background: #ffd666;
    cursor: pointer;
  }
}

.playlist-toggle {
  cursor: pointer;
  display: flex;
  &:hover {
    color: #fff;
  }
}

.playlist {
  margin-top: 12px;
  max-height: 160px;
  overflow-y: auto;
  border-top: 1px solid rgb(255 255 255 / 10%);
  padding-top: 6px;
}

.playlist-item {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 7px 6px;
  border-radius: 8px;
  cursor: pointer;
  font-size: 0.82rem;
  color: rgb(255 255 255 / 70%);
  transition: background 0.15s;
  &:hover {
    background: rgb(255 255 255 / 8%);
  }
  &.active {
    color: #ffd666;
    background: rgb(255 255 255 / 8%);
  }
}

.item-idx {
  width: 16px;
  text-align: center;
  color: rgb(255 255 255 / 35%);
  font-variant-numeric: tabular-nums;
}

.item-name {
  flex: 1;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.item-eq {
  display: flex;
  align-items: flex-end;
  gap: 2px;
  height: 12px;
  i {
    width: 3px;
    background: #ffd666;
    animation: eq 0.8s ease-in-out infinite;
    &:nth-child(1) { height: 8px; animation-delay: 0s; }
    &:nth-child(2) { height: 12px; animation-delay: 0.2s; }
    &:nth-child(3) { height: 6px; animation-delay: 0.4s; }
  }
}

/* 动画 */
@keyframes spin {
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
}

@keyframes fab-breathe {
  0%, 100% { box-shadow: 0 6px 18px rgb(255 214 102 / 20%); }
  50% { box-shadow: 0 6px 24px rgb(255 214 102 / 45%); }
}

@keyframes eq {
  0%, 100% { transform: scaleY(0.4); }
  50% { transform: scaleY(1); }
}

/* 过渡 */
.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.2s ease;
}
.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}

.panel-enter-active,
.panel-leave-active {
  transition: opacity 0.25s ease, transform 0.25s ease;
}
.panel-enter-from,
.panel-leave-to {
  opacity: 0;
  transform: translateY(12px) scale(0.96);
}

.list-enter-active,
.list-leave-active {
  transition: opacity 0.2s ease, max-height 0.25s ease;
}
.list-enter-from,
.list-leave-to {
  opacity: 0;
  max-height: 0;
}

/* 移动端适配 */
@media (max-width: 480px) {
  .music-player {
    right: 10px;
    bottom: 10px;
  }
  .player-panel {
    width: 260px;
  }
}
</style>
