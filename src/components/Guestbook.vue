<template>
  <Teleport to="body">
    <Transition name="guestbook-fade">
      <div v-show="store.guestbookOpen" class="guestbook-mask" @click.self="closeGuestbook">
        <div class="guestbook-panel" role="dialog" aria-modal="true" aria-label="留言板">
          <!-- 标题栏 -->
          <header class="gb-head">
            <a
              class="gb-owner"
              :href="ownerGithubUrl"
              target="_blank"
              rel="noreferrer"
              :title="`${ownerName} 的 GitHub`"
              :aria-label="`${ownerName} 的 GitHub 主页`"
            >
              <img
                v-if="!avatarFailed"
                class="gb-avatar"
                :src="avatarUrl"
                :alt="ownerName"
                referrerpolicy="no-referrer"
                @error="avatarFailed = true"
              />
              <span v-else class="gb-avatar gb-avatar--fallback">{{ ownerInitial }}</span>
            </a>
            <div class="gb-head-text">
              <div class="gb-title">
                <span>留言板</span>
                <span class="gb-anon">免登录</span>
              </div>
              <p class="gb-desc">{{ subline }}</p>
            </div>
            <button type="button" class="gb-close" aria-label="关闭留言板" @click="closeGuestbook">
              <CloseSmall theme="outline" size="22" fill="currentColor" />
            </button>
          </header>

          <div class="gb-body">
            <p class="gb-greeting">{{ greeting }}</p>

            <!-- 还没配置服务端地址：给出明确指引，避免访客看到空白 -->
            <div v-if="!serverURL" class="gb-setup">
              <p class="gb-setup-title">留言板还没接上服务端</p>
              <p class="gb-setup-desc">
                在 <code>.env</code> 中填入 <code>VITE_WALINE_SERVER_URL</code>（Waline
                服务端地址）后重启即可。 部署步骤见项目里的说明。
              </p>
            </div>

            <template v-else>
              <div ref="walineHost" class="gb-waline"></div>
              <p v-if="initError" class="gb-error">留言组件加载失败：{{ initError }}</p>
            </template>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<script setup>
import CloseSmall from "@icon-park/vue-next/es/icons/CloseSmall";
import { mainStore } from "@/store";

const store = mainStore();
const walineHost = ref(null);
const initError = ref("");
const commentCount = ref(null);
const avatarFailed = ref(false);

// 整站共用一个留言线程，path 固定，避免路由变化导致评论"消失"
const THREAD_PATH = "/guestbook";

// Waline 服务端地址：留空时展示配置指引，不影响面板本身可用
const serverURL = (import.meta.env.VITE_WALINE_SERVER_URL || "").replace(/\/+$/, "");

const ownerGithub = import.meta.env.VITE_SITE_GITHUB || "Zhu-junwei";
const ownerGithubUrl = `https://github.com/${ownerGithub}`;
const ownerName = import.meta.env.VITE_SITE_AUTHOR || ownerGithub;
const ownerInitial = (ownerName || ownerGithub).charAt(0).toUpperCase();
const avatarUrl =
  import.meta.env.VITE_SITE_AVATAR || `https://github.com/${ownerGithub}.png?size=96`;

// 每天轮换一句欢迎语，避免面板看起来太干
const GREETINGS = [
  "随便坐，写点什么都行。",
  "这里没有算法，只有路过的人和留下的话。",
  "说句晚安也可以，我都会看到。",
  "不必长篇大论，一个字也算数。",
];
const greeting = GREETINGS[Math.floor(Date.now() / 86400000) % GREETINGS.length];

const subline = computed(() => {
  const base = `由 ${ownerName} 维护 · 不用登录 GitHub`;
  if (commentCount.value === null) return `${base}，留个昵称就能说话`;
  if (!commentCount.value) return `${base}，还没有留言，来留第一句吧`;
  return `${base}，已有 ${commentCount.value} 条留言`;
});

// 评论区条数：服务端不可达时静默失败，只影响副标题文案
const fetchCount = async () => {
  if (!serverURL) return;
  try {
    const res = await fetch(
      `${serverURL}/api/comment?path=${encodeURIComponent(THREAD_PATH)}&type=count`,
    );
    if (!res.ok) return;
    const count = Number((await res.text()).trim());
    if (Number.isFinite(count)) commentCount.value = count;
  } catch {
    // 忽略：网络异常或跨域未放行
  }
};

let walineInstance = null;

// 首次打开时才加载 Waline（约 100KB），不拖慢首屏
const mountWaline = async () => {
  if (!serverURL || walineInstance || !walineHost.value) return;

  try {
    // 样式与逻辑一起懒加载：不打开留言板就不下载，首屏 CSS 也更轻
    const [{ init }] = await Promise.all([
      import("@waline/client/full"),
      import("@waline/client/style"),
    ]);

    walineInstance = init({
      el: walineHost.value,
      serverURL,
      path: THREAD_PATH,
      lang: "zh-CN",
      // 关键：禁用登录，访客只填昵称即可留言
      login: "disable",
      meta: ["nick", "mail", "link"],
      requiredMeta: ["nick"],
      commentSorting: "latest",
      pageSize: 20,
      search: false,
      noRss: true,
      // 默认会把图片转成 base64 存库，容易撑爆数据库，先关掉
      imageUploader: false,
      emoji: [
        "https://cdn.jsdelivr.net/npm/@waline/emojis@1.1.0/weibo",
        "https://cdn.jsdelivr.net/npm/@waline/emojis@1.1.0/bilibili",
      ],
    });

    fetchCount();
  } catch (error) {
    initError.value = error?.message || "未知错误";
  }
};

const closeGuestbook = () => {
  store.guestbookOpen = false;
};

const onKeydown = (event) => {
  if (event.key === "Escape" && store.guestbookOpen) {
    closeGuestbook();
  }
};

watch(
  () => store.guestbookOpen,
  (open) => {
    if (!open) return;
    nextTick(mountWaline);
    fetchCount();
  },
  { immediate: true },
);

onMounted(() => {
  window.addEventListener("keydown", onKeydown);
  // 支持通过 /#guestbook 直接打开留言板（便于分享外部链接）
  if (window.location.hash === "#guestbook") {
    store.guestbookOpen = true;
  }
});

onBeforeUnmount(() => {
  window.removeEventListener("keydown", onKeydown);
});
</script>

<style lang="scss" scoped>
.guestbook-mask {
  position: fixed;
  inset: 0;
  z-index: 60;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
  background-color: rgb(0 0 0 / 42%);
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);

  @media (max-width: 720px) {
    padding: 10px;
  }
}

.guestbook-panel {
  display: flex;
  flex-direction: column;
  width: min(92vw, 880px);
  max-height: 88vh;
  border-radius: 14px;
  border: 1px solid rgb(255 255 255 / 10%);
  background-color: rgb(22 22 26 / 72%);
  box-shadow: 0 24px 70px rgb(0 0 0 / 45%);
  backdrop-filter: blur(16px);
  -webkit-backdrop-filter: blur(16px);
  overflow: hidden;
  animation: gb-panel-in 0.28s cubic-bezier(0.22, 1, 0.36, 1);

  @media (max-width: 720px) {
    width: 100%;
    max-height: 92vh;
    border-radius: 12px;
  }
}

.gb-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  padding: 16px 20px 14px;
  border-bottom: 1px solid rgb(255 255 255 / 8%);
  flex-shrink: 0;

  .gb-owner {
    flex-shrink: 0;
    width: 38px;
    height: 38px;
    border-radius: 50%;
    overflow: hidden;
    border: 1px solid rgb(255 255 255 / 16%);
    transition:
      transform 0.25s,
      border-color 0.25s;

    &:hover {
      transform: scale(1.06);
      border-color: rgb(255 255 255 / 40%);
    }
  }

  .gb-avatar {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  .gb-avatar--fallback {
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 0.95rem;
    font-weight: 600;
    color: rgb(255 255 255 / 80%);
    background-color: rgb(255 255 255 / 12%);
  }

  .gb-head-text {
    min-width: 0;
    margin-right: auto;
  }

  .gb-title {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 8px;
    font-size: 1.05rem;
    font-weight: 500;
    line-height: 1.4;
    letter-spacing: 0.5px;
    color: #f2f2f2;
  }

  .gb-anon {
    padding: 1px 8px;
    border-radius: 999px;
    border: 1px solid rgb(57 159 255 / 35%);
    background-color: rgb(57 159 255 / 14%);
    font-size: 0.68rem;
    font-weight: 400;
    line-height: 1.6;
    letter-spacing: 0.5px;
    color: rgb(140 199 255 / 95%);
  }

  .gb-desc {
    margin: 4px 0 0;
    font-size: 0.74rem;
    line-height: 1.5;
    color: rgb(255 255 255 / 45%);
  }

  @media (max-width: 720px) {
    padding: 14px 16px 12px;

    .gb-owner {
      width: 34px;
      height: 34px;
    }

    .gb-desc {
      font-size: 0.7rem;
    }
  }
}

.gb-close {
  flex-shrink: 0;
  width: 32px;
  height: 32px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 0;
  border: 0;
  border-radius: 8px;
  color: rgb(255 255 255 / 55%);
  background: transparent;
  cursor: pointer;
  transition:
    color 0.2s,
    background-color 0.2s,
    transform 0.2s;

  &:hover {
    color: #fff;
    background-color: rgb(255 255 255 / 10%);
  }

  &:active {
    transform: scale(0.94);
  }
}

.gb-greeting {
  margin: 0 0 12px;
  padding: 0 6px;
  font-size: 0.78rem;
  line-height: 1.6;
  letter-spacing: 0.2px;
  color: rgb(255 255 255 / 42%);
}

.gb-body {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
  padding: 14px 14px 18px;
  scrollbar-width: thin;
  scrollbar-color: rgb(255 255 255 / 25%) transparent;

  &::-webkit-scrollbar {
    width: 6px;
  }

  &::-webkit-scrollbar-thumb {
    border-radius: 3px;
    background-color: rgb(255 255 255 / 22%);
  }
}

// 未配置服务端时的指引面板
.gb-setup {
  padding: 28px 20px;
  border-radius: 10px;
  border: 1px dashed rgb(255 255 255 / 14%);
  background-color: rgb(255 255 255 / 4%);
  text-align: center;

  .gb-setup-title {
    margin: 0 0 8px;
    font-size: 0.9rem;
    color: rgb(255 255 255 / 78%);
  }

  .gb-setup-desc {
    margin: 0;
    font-size: 0.76rem;
    line-height: 1.75;
    color: rgb(255 255 255 / 48%);
  }

  code {
    padding: 1px 5px;
    border-radius: 4px;
    background-color: rgb(255 255 255 / 10%);
    font-family: inherit;
    font-size: 0.94em;
    color: rgb(160 210 255 / 92%);
  }
}

.gb-error {
  margin: 12px 6px 0;
  font-size: 0.76rem;
  color: #ff9b9b;
}

// Waline 的全部色值都来自 :root 变量，这里在容器上整体覆盖为深色玻璃风格
.gb-waline {
  --waline-font-size: 0.84rem;
  --waline-white: #fff;
  --waline-light-grey: rgb(255 255 255 / 55%);
  --waline-dark-grey: rgb(255 255 255 / 42%);
  --waline-theme-color: #399fff;
  --waline-active-color: #62b3ff;
  --waline-color: rgb(255 255 255 / 82%);
  --waline-bg-color: rgb(255 255 255 / 4%);
  --waline-bg-color-light: rgb(255 255 255 / 6%);
  --waline-bg-color-hover: rgb(255 255 255 / 10%);
  --waline-border-color: rgb(255 255 255 / 12%);
  --waline-disable-bg-color: rgb(255 255 255 / 6%);
  --waline-disable-color: rgb(255 255 255 / 28%);
  --waline-code-bg-color: rgb(0 0 0 / 45%);
  --waline-bq-color: rgb(255 255 255 / 6%);
  --waline-avatar-size: 2.45rem;
  --waline-m-avatar-size: 1.7rem;
  --waline-badge-color: #399fff;
  --waline-info-bg-color: rgb(255 255 255 / 8%);
  --waline-info-color: rgb(255 255 255 / 48%);
  --waline-info-font-size: 0.68em;
  --waline-border: 1px solid var(--waline-border-color);
  --waline-box-shadow: none;

  :deep(.wl-panel) {
    margin: 0;
    padding: 0;
    background-color: transparent;
  }

  // 输入区：Waline 默认只有一条虚线分隔，在半透明面板里几乎看不见，
  // 这里把每个输入框做成独立的浅色卡片
  :deep(.wl-header) {
    gap: 8px;
    padding: 0 0 12px;
    border-bottom: 0;
    overflow: visible;
  }

  :deep(.wl-header-item) {
    padding: 7px 11px;
    border: 1px solid var(--waline-border-color);
    border-radius: 8px;
    background-color: rgb(255 255 255 / 4%);
    transition:
      border-color 0.2s,
      background-color 0.2s;
  }

  :deep(.wl-header-item:focus-within) {
    border-color: rgb(57 159 255 / 55%);
    background-color: rgb(57 159 255 / 8%);
  }

  :deep(.wl-input) {
    width: 100%;
    padding: 3px 0;
    background-color: transparent;
    font-size: 0.82rem;
  }

  :deep(.wl-editor) {
    box-sizing: border-box;
    width: 100%;
    min-height: 88px;
    margin: 10px 0 0;
    padding: 10px 12px;
    border: 1px solid var(--waline-border-color);
    border-radius: 8px;
    background-color: rgb(255 255 255 / 4%);
    font-size: 0.82rem;
    line-height: 1.7;
    transition: border-color 0.2s;
  }

  :deep(.wl-editor:focus) {
    border-color: rgb(57 159 255 / 55%);
  }

  :deep(.wl-btn) {
    border-radius: 8px;
  }

  :deep(.wl-btn.primary) {
    background-color: var(--waline-theme-color);
  }

  :deep(.wl-count) {
    font-size: 0.95rem;
    font-weight: 500;
  }

  :deep(.wl-card) {
    padding: 0.6rem 0;
    border-bottom: 1px solid rgb(255 255 255 / 8%);
  }

  // 表情面板默认跟随 --waline-bg-color（半透明），在玻璃面板上会糊掉；
  // 同时它自带的 1.25em 左偏移在窄屏会把面板顶出容器，这里贴齐左侧
  :deep(.wl-emoji-popup) {
    inset-inline-start: 0;
    max-width: 420px;
    border-radius: 10px;
    background-color: rgb(30 30 36 / 98%);
    box-shadow: 0 16px 40px rgb(0 0 0 / 48%);
    backdrop-filter: blur(10px);
  }

  :deep(.wl-card:last-child) {
    border-bottom: 0;
  }

  :deep(.wl-comment) {
    background-color: transparent;
  }

  :deep(.wl-empty) {
    padding: 26px 0;
    color: rgb(255 255 255 / 38%);
  }

  :deep(.wl-power) {
    color: rgb(255 255 255 / 30%);
    opacity: 0.7;
  }

  :deep(a) {
    color: #62b3ff;
  }

  :deep(.wl-markdown) {
    color: rgb(255 255 255 / 78%);
  }
}

.guestbook-fade-enter-active,
.guestbook-fade-leave-active {
  transition: opacity 0.22s ease;
}

.guestbook-fade-enter-from,
.guestbook-fade-leave-to {
  opacity: 0;
}

@keyframes gb-panel-in {
  from {
    opacity: 0;
    transform: translateY(12px) scale(0.98);
  }

  to {
    opacity: 1;
    transform: translateY(0) scale(1);
  }
}
</style>
