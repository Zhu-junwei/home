<template>
  <footer id="footer" :class="[store.footerBlur ? 'blur' : null, lyricsShowing ? 'lyrics-on' : null]">
    <Transition name="fade" mode="out-in">
      <div v-if="!store.playerState || !store.playerLrcShow" class="power dock-panel">
        <span class="footer-item">
          <span :class="startYear < fullYear ? 'c-hidden' : 'hidden'">Copyright&nbsp;</span>
          &copy;
          <span v-if="startYear < fullYear" class="site-start">
            {{ startYear }}
            -
          </span>
          {{ fullYear }}
          <a :href="siteUrl">{{ siteAuthor }}</a>
        </span>
        <span class="divider hidden" aria-hidden="true">|</span>
        <span class="footer-item hidden">
          <span class="meta-label">原作</span>
          <a :href="config.github" target="_blank">
            {{ config.author }}
          </a>
        </span>
        <span class="divider" aria-hidden="true" v-if="siteIcp">|</span>
        <span class="footer-item">
          <a v-if="siteIcp" href="https://beian.miit.gov.cn" target="_blank">
            {{ siteIcp }}
          </a>
        </span>
      </div>
    </Transition>
  </footer>
</template>

<script setup>
import { mainStore } from "@/store";
import config from "@/../package.json";

const store = mainStore();
const fullYear = new Date().getFullYear();

// 歌词是否正在显示：歌词显示时禁用底栏版权 hover 浮现，避免鼠标移到底部时弹出
const lyricsShowing = computed(
  () => store.lyricsEnabled && store.musicEnabled && store.musicNow.title,
);

const startYear = ref(import.meta.env.VITE_SITE_START?.length >= 4 ? import.meta.env.VITE_SITE_START.substring(0, 4) : null);
const siteIcp = ref(import.meta.env.VITE_SITE_ICP);
const siteAuthor = ref(import.meta.env.VITE_SITE_AUTHOR);
const siteUrl = computed(() => {
  const url = import.meta.env.VITE_SITE_URL;
  if (!url) return "#";
  if (!url.startsWith("http://") && !url.startsWith("https://")) {
    return "//" + url;
  }
  return url;
});
</script>

<style lang="scss" scoped>
#footer {
  width: 100%;
  position: absolute;
  bottom: 0;
  left: 0;
  height: 62px;
  text-align: center;
  z-index: 20;

  .dock-trigger {
    position: absolute;
    left: 0;
    bottom: 0;
    width: 100%;
    height: 18px;
  }

  .dock-panel {
    position: absolute;
    left: 50%;
    bottom: 8px;
    transform: translate(-50%, 22px) scale(0.92);
    transform-origin: center bottom;
    opacity: 0;
    pointer-events: none;
    transition:
      transform 0.28s cubic-bezier(0.22, 1, 0.36, 1),
      opacity 0.2s ease;
    padding: 0 18px;
    min-height: 38px;
    line-height: 38px;
    border-radius: 14px;
    background: rgb(0 0 0 / 26%);
    backdrop-filter: blur(10px);
    box-shadow: 0 10px 24px rgb(0 0 0 / 25%);
  }

  &:hover .dock-panel,
  &:focus-within .dock-panel {
    transform: translate(-50%, 0) scale(1);
    opacity: 1;
    pointer-events: auto;
  }

  // 歌词显示时：禁止 hover 弹出 copyright
  &.lyrics-on:hover .dock-panel,
  &.lyrics-on:focus-within .dock-panel {
    transform: translate(-50%, 22px) scale(0.92);
    opacity: 0;
    pointer-events: none;
  }

  .power {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 12px;
    font-size: 0.78rem;
    color: rgb(255 255 255 / 55%);
    word-break: keep-all;
    white-space: nowrap;
  }

  .footer-item {
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }

  .meta-label {
    color: inherit;
    font-size: 1em;
    font-weight: inherit;
    letter-spacing: 0;
    line-height: inherit;
    padding: 0;
    border-radius: 0;
    background: none;
  }

  .divider {
    color: rgb(255 255 255 / 30%);
  }

  &.blur {
    font-size: 0.72rem;
  }

  .fade-enter-active,
  .fade-leave-active {
    transition: opacity 0.15s ease-in-out;
  }

  @media (max-width: 720px) {
    font-size: 0.78rem;

    .dock-panel {
      width: calc(100% - 14px);
      padding: 0 10px;
      gap: 8px;
    }

    &.blur {
      font-size: 0.72rem;
    }

    .power > span:first-of-type {
      display: none;
    }
  }

  @media (max-width: 560px) {
    .c-hidden {
      display: none;
    }
  }

  @media (max-width: 480px) {
    .hidden {
      display: none;
    }
  }

  a {
    color: rgb(200 220 240 / 68%);
    text-decoration: none;
  }

  a:hover {
    color: rgb(222 236 250 / 82%);
  }
}
</style>
