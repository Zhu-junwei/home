<template>
  <div class="hitokoto cards" @click.stop>
    <Transition name="el-fade-in-linear" mode="out-in">
      <div :key="hitokotoData.text" class="content" @click="updateHitokoto">
        <button
          class="copy-btn"
          type="button"
          aria-label="复制一言"
          title="复制一言"
          @click.stop="copyHitokoto"
        >
          <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <rect x="7" y="6" width="10" height="13" rx="2.2" />
            <path d="M10 4.5h4a1.5 1.5 0 0 1 1.5 1.5V7h-7V6a1.5 1.5 0 0 1 1.5-1.5Z" />
            <path d="M9.5 10h5" />
            <path d="M9.5 13h5" />
          </svg>
        </button>
        <div
          v-show="showLoadingCorner"
          :class="['loading-corner', { leaving: loadingLeaving }]"
          aria-hidden="true"
        >
          <span class="dot" />
          <span class="dot" />
          <span class="dot" />
        </div>
        <template v-if="isFetching && !hitokotoData.text">
          <div class="loading-block">
            <span class="dot" />
            <span class="dot" />
            <span class="dot" />
          </div>
        </template>
        <template v-else>
          <span class="text">{{ hitokotoData.text }}</span>
          <span class="from">
            -
            <span v-if="hitokotoData.from_who && hitokotoData.from_who !== hitokotoData.from">
              {{ hitokotoData.from_who }}
            </span>
            《{{ hitokotoData.from }}》
          </span>
        </template>
      </div>
    </Transition>
  </div>
</template>

<script setup>
import { getHitokoto } from "@/api";
import { ElMessage } from "element-plus/es/components/message/index";

const CACHE_KEY = "home_hitokoto_cache_v1";
const fallbackPool = [
  { text: "把今天过好，就是对明天最稳的交代。", from: "默认", from_who: "" },
  { text: "路慢慢走，光会一点点亮。", from: "默认", from_who: "" },
  { text: "不用着急，一切都在变好的路上。", from: "默认", from_who: "" },
];

const pickFallback = (excludeText = "") => {
  if (!fallbackPool.length) return { text: "", from: "默认", from_who: "" };
  if (fallbackPool.length === 1) return fallbackPool[0];
  let next = fallbackPool[Math.floor(Math.random() * fallbackPool.length)];
  let guard = 0;
  while (next.text === excludeText && guard < 8) {
    next = fallbackPool[Math.floor(Math.random() * fallbackPool.length)];
    guard += 1;
  }
  return next;
};

const hitokotoData = reactive({
  text: "",
  from: "",
  from_who: "",
});
const isFetching = ref(false);
const recentTexts = ref([]);
const showLoadingCorner = ref(false);
const loadingLeaving = ref(false);
const loadingHideTimer = ref(null);

const saveHitokotoCache = () => {
  if (!hitokotoData.text) return;
  try {
    localStorage.setItem(
      CACHE_KEY,
      JSON.stringify({
        text: hitokotoData.text,
        from: hitokotoData.from,
        from_who: hitokotoData.from_who,
      }),
    );
  } catch {
    // ignore localStorage failure
  }
};

const restoreHitokotoCache = () => {
  try {
    const cache = localStorage.getItem(CACHE_KEY);
    if (!cache) return;
    const parsed = JSON.parse(cache);
    if (!parsed?.text) return;
    hitokotoData.text = parsed.text;
    hitokotoData.from = parsed.from || "一言";
    hitokotoData.from_who = parsed.from_who || "";
    pushRecentText(parsed.text);
  } catch {
    // ignore cache parse failure
  }
};

const applyFallback = (excludeText = "") => {
  Object.assign(hitokotoData, pickFallback(excludeText));
};

const pushRecentText = (text) => {
  if (!text) return;
  recentTexts.value.unshift(text);
  recentTexts.value = Array.from(new Set(recentTexts.value)).slice(0, 8);
};

const fetchUniqueHitokoto = async (excludeText = "") => {
  let candidate = null;
  for (let i = 0; i < 4; i += 1) {
    const result = await getHitokoto();
    if (!result?.hitokoto) continue;
    if (!candidate) candidate = result;
    if (result.hitokoto !== excludeText && !recentTexts.value.includes(result.hitokoto)) {
      return result;
    }
  }
  return candidate;
};

const showLoading = () => {
  if (loadingHideTimer.value) {
    clearTimeout(loadingHideTimer.value);
    loadingHideTimer.value = null;
  }
  loadingLeaving.value = false;
  showLoadingCorner.value = true;
};

const hideLoadingWithFade = () => {
  if (!showLoadingCorner.value) return;
  loadingLeaving.value = true;
  if (loadingHideTimer.value) clearTimeout(loadingHideTimer.value);
  loadingHideTimer.value = setTimeout(() => {
    showLoadingCorner.value = false;
    loadingLeaving.value = false;
    loadingHideTimer.value = null;
  }, 220);
};

const getHitokotoData = async () => {
  if (isFetching.value) return;
  isFetching.value = true;
  showLoading();
  try {
    const result = await fetchUniqueHitokoto(hitokotoData.text);
    if (!result?.hitokoto) throw new Error("invalid hitokoto payload");
    hitokotoData.text = result.hitokoto;
    hitokotoData.from = result.from || "一言";
    hitokotoData.from_who = result.from_who || "";
    pushRecentText(result.hitokoto);
    saveHitokotoCache();
  } catch (error) {
    if (!hitokotoData.text) applyFallback();
  } finally {
    isFetching.value = false;
    hideLoadingWithFade();
  }
};

const updateHitokoto = () => {
  getHitokotoData();
};

const copyHitokoto = async () => {
  if (!hitokotoData.text) return;
  const copyText = hitokotoData.text;
  try {
    await navigator.clipboard.writeText(copyText);
    ElMessage({ message: "已复制一言", grouping: true });
  } catch {
    const textarea = document.createElement("textarea");
    textarea.value = copyText;
    textarea.setAttribute("readonly", "true");
    textarea.style.position = "fixed";
    textarea.style.opacity = "0";
    textarea.style.pointerEvents = "none";
    document.body.appendChild(textarea);
    textarea.select();
    const copied = document.execCommand("copy");
    document.body.removeChild(textarea);
    ElMessage({
      message: copied ? "已复制一言" : "复制失败，请重试",
      grouping: true,
      type: copied ? "success" : "error",
    });
  }
};

onMounted(() => {
  restoreHitokotoCache();
  getHitokotoData();
});

onBeforeUnmount(() => {
  if (loadingHideTimer.value) clearTimeout(loadingHideTimer.value);
});
</script>

<style lang="scss" scoped>
.hitokoto {
  width: 100%;
  height: 100%;
  padding: 20px;
  animation: fade 0.5s;

  .content {
    height: 100%;
    display: flex;
    flex-direction: column;
    justify-content: space-evenly;
    position: relative;

    .copy-btn {
      position: absolute;
      top: -12px;
      right: -10px;
      width: 18px;
      height: 18px;
      border: 0;
      padding: 0;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      border-radius: 50%;
      background: rgb(255 255 255 / 20%);
      opacity: 0;
      cursor: pointer;
      pointer-events: none;

      svg {
        width: 12px;
        height: 12px;
        shape-rendering: geometricprecision;
        vector-effect: non-scaling-stroke;
      }

      svg rect,
      svg path {
        fill: none;
        stroke: rgb(255 255 255 / 50%);
        stroke-width: 1.8;
        stroke-linecap: round;
        stroke-linejoin: round;
        transition: stroke 0.14s ease;
      }
    }

    .text {
      font-size: 1.06rem;
      line-height: 1.72;
      font-weight: 500;
      letter-spacing: 0.2px;
      color: rgb(255 255 255 / 96%);
      font-family: "Noto Serif SC", "Source Han Serif SC", "Songti SC", "STSong", serif;
      word-break: break-word;
      text-overflow: ellipsis;
      overflow: hidden;
      display: -webkit-box;
      -webkit-line-clamp: 3;
      -webkit-box-orient: vertical;
      line-clamp: 3;
      text-shadow: 0 1px 1px rgb(0 0 0 / 20%);
    }

    .from {
      margin-top: 12px;
      font-weight: 600;
      align-self: flex-end;
      font-size: 0.86rem;
      letter-spacing: 0.3px;
      color: rgb(218 236 255 / 86%);
      font-family: "PingFang SC", "Microsoft YaHei", "Segoe UI", sans-serif;
      display: inline-flex;
      align-items: center;
      gap: 4px;
    }

    .loading-block {
      height: 100%;
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
    }

    .loading-corner {
      position: absolute;
      top: -8px;
      left: 0;
      z-index: 2;
      display: inline-flex;
      align-items: center;
      gap: 4px;
      pointer-events: none;
      transition:
        opacity 0.22s ease,
        transform 0.22s ease;
    }

    .loading-corner.leaving {
      opacity: 0;
      transform: translateY(-6px) scale(0.92);
    }

    .dot {
      width: 5px;
      height: 5px;
      border-radius: 50%;
      background: rgb(255 255 255 / 82%);
      animation: hitokoto-dot 0.9s ease-in-out infinite;
    }

    .dot:nth-child(2) {
      animation-delay: 0.15s;
    }

    .dot:nth-child(3) {
      animation-delay: 0.3s;
    }
  }

  &:hover .copy-btn,
  &:focus-within .copy-btn {
    opacity: 1;
    pointer-events: auto;
    background: rgb(255 255 255 / 3%);
  }

  &:hover .copy-btn:hover,
  &:focus-within .copy-btn:hover,
  &:focus-within .copy-btn:focus-visible {
    background: rgb(255 255 255 / 16%);
    outline: none;
  }

  &:hover .copy-btn:hover svg rect,
  &:hover .copy-btn:hover svg path,
  &:focus-within .copy-btn:focus-visible svg rect,
  &:focus-within .copy-btn:focus-visible svg path {
    stroke: rgb(255 255 255 / 90%);
  }
}

@keyframes hitokoto-dot {
  0%,
  80%,
  100% {
    opacity: 0.3;
    transform: scale(0.75);
  }

  40% {
    opacity: 1;
    transform: scale(1);
  }
}
</style>
