<template>
  <Teleport to="body">
    <Transition name="guestbook-fade">
      <div v-show="store.guestbookOpen" class="guestbook-mask" @click.self="closeGuestbook">
        <div class="guestbook-panel" role="dialog" aria-modal="true" aria-label="留言板">
          <!-- 标题栏 -->
          <header class="gb-head">
            <!-- 留言板和 GitHub 无关，用书写气泡符号代替头像，也不做外链 -->
            <span class="gb-icon" aria-hidden="true">
              <CommentOne theme="outline" size="21" fill="currentColor" :stroke-width="3" />
            </span>
            <div class="gb-head-text">
              <div class="gb-title">留言板</div>
            </div>
            <button
              type="button"
              class="gb-write"
              :class="{ 'is-open': editorOpen }"
              :aria-expanded="editorOpen"
              @click="toggleEditor"
            >
              {{ editorOpen ? "收起" : "写留言" }}
            </button>
            <button type="button" class="gb-close" aria-label="关闭留言板" @click="closeGuestbook">
              <CloseSmall theme="outline" size="22" fill="currentColor" />
            </button>
          </header>

          <div class="gb-body">
            <!-- 还没配置服务端地址：给出明确指引，避免访客看到空白 -->
            <div v-if="!serverURL" class="gb-setup">
              <p class="gb-setup-title">留言板还没接上服务端</p>
              <p class="gb-setup-desc">
                在 <code>.env</code> 中填入 <code>VITE_WALINE_SERVER_URL</code>（Waline
                服务端地址）后重启即可。 部署步骤见项目里的说明。
              </p>
            </div>

            <template v-else>
              <!-- 默认是浏览态：只看留言，点「写留言」才展开输入框 -->
              <div
                ref="walineHost"
                class="gb-waline"
                :class="{ 'gb-waline--reading': !editorOpen }"
              ></div>
              <p v-if="initError" class="gb-error">留言组件加载失败：{{ initError }}</p>
              <p v-if="editorOpen" class="gb-media-tip">
                音视频不用上传，直接贴一条直链就行（mp4 / webm / mp3 / m4a），会变成播放器
              </p>
            </template>
          </div>
        </div>

        <!-- 点留言里的缩略图看大图（图片是 base64，开新标签不好用，就地放大更稳） -->
        <div v-if="previewImage" class="gb-image-view" @click.self="previewImage = ''">
          <img :src="previewImage" alt="查看大图" @click="previewImage = ''" />
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<script setup>
import CloseSmall from "@icon-park/vue-next/es/icons/CloseSmall";
import CommentOne from "@icon-park/vue-next/es/icons/CommentOne";
import { mainStore } from "@/store";

const store = mainStore();
const walineHost = ref(null);
const initError = ref("");

// 整站共用一个留言线程，path 固定，避免路由变化导致评论"消失"
const THREAD_PATH = "/guestbook";

// Waline 服务端地址：留空时展示配置指引，不影响面板本身可用
const serverURL = (import.meta.env.VITE_WALINE_SERVER_URL || "").replace(/\/+$/, "");

// 只看留言本身：不额外抓取计数，避免和 Waline 自己的列表打架
let walineInstance = null;
let cardsObserver = null;

// 默认浏览态：打开先看留言，点「写留言」才展开输入框
const editorOpen = ref(false);
// 点留言里的缩略图就地放大，不跳走页面
const previewImage = ref("");

/* ---------------- 图片上传 ---------------- */
// 图片存在 R2（Worker 的 /img 路由），评论正文里只留一条短链接。
// 浏览器端仍然先压一道：手机随手拍的原图动辄好几 MB，直接上传又慢又费额度。
// 服务端硬上限 1MB，这里把压缩目标对齐成同一个数。
const MAX_IMAGE_BYTES = 1024 * 1024;
const MAX_SOURCE_BYTES = 12 * 1024 * 1024;
const MAX_IMAGES_PER_COMMENT = 4;
const MAX_IMAGE_EDGE = 1600;
const IMAGE_TYPES = ["image/png", "image/jpeg", "image/webp", "image/gif"];

const loadImage = (src) =>
  new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("浏览器打不开这个图片格式"));
    image.src = src;
  });

const canvasToBlob = (canvas, type, quality) =>
  new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("图片压缩失败，换一张试试"))),
      type,
      quality,
    );
  });

// 逐级降质量、必要时换 JPEG / 缩边，直到落进 1MB
const compressImage = async (image, mime) => {
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d");
  let scale = Math.min(1, MAX_IMAGE_EDGE / Math.max(image.width, image.height));
  let type = mime;

  for (let round = 0; round < 6; round++) {
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    context.clearRect(0, 0, canvas.width, canvas.height);
    // JPEG 没有透明通道，先铺白，否则透明区域会变黑
    if (type === "image/jpeg") {
      context.fillStyle = "#fff";
      context.fillRect(0, 0, canvas.width, canvas.height);
    }
    context.drawImage(image, 0, 0, canvas.width, canvas.height);

    let quality = 0.86;
    for (let step = 0; step < 4; step++) {
      const blob = await canvasToBlob(canvas, type, quality);
      if (blob.size <= MAX_IMAGE_BYTES) return blob;
      quality -= 0.16;
    }

    // PNG 压不动就换 JPEG 再试
    if (type === "image/png") type = "image/jpeg";
    else scale *= 0.72;
  }

  throw new Error("这张图压不到 1MB 以内，换张小一点的吧");
};

// 已经插进编辑器的图片数量（Waline 先写占位再上传，所以占位也算一张）
const insertedImageCount = () => {
  const value = walineHost.value?.querySelector(".wl-editor")?.value || "";
  return (value.match(/!\[[^\]]*\]\(/g) || []).length;
};

// 上传到 Worker 的 /img，拿回一条 https://<serverURL>/img/<sha256>.<ext>
const uploadToR2 = async (blob, filename) => {
  const form = new FormData();
  form.append("file", blob, filename || "image");

  let response;
  try {
    response = await fetch(`${serverURL}/img`, { method: "POST", body: form });
  } catch (error) {
    // 走到这里通常是请求没能拿到响应（跨域被拦、断网、被扩展拦截）。
    // 具体原因留在控制台，弹给用户的别写「检查网络」误导人。
    console.error("[guestbook] 图片上传请求失败", error);
    throw new Error("图片上传失败，请稍后重试");
  }

  let payload = null;
  try {
    payload = await response.json();
  } catch {
    // 网关错误时响应体不是 JSON，走下面的通用提示
  }

  if (!response.ok || !payload?.url) {
    throw new Error(payload?.errmsg || `图片上传失败（${response.status}）`);
  }

  return payload.url;
};

// Waline 的自定义上传器：入参是 File，返回一条可直接写进 Markdown 的图片地址
const uploadImage = async (file) => {
  if (!IMAGE_TYPES.includes(file.type)) throw new Error("只能上传 png / jpg / webp / gif 图片");
  if (file.size > MAX_SOURCE_BYTES) throw new Error("图片太大了，请小于 12MB");
  if (insertedImageCount() >= MAX_IMAGES_PER_COMMENT) {
    throw new Error(`一条留言最多 ${MAX_IMAGES_PER_COMMENT} 张图`);
  }

  // 小图原样上传，保留 png 透明和 gif 动图
  if (file.size <= MAX_IMAGE_BYTES) return uploadToR2(file, file.name);
  if (file.type === "image/gif") throw new Error("动图请压到 1MB 以内再传");

  const objectUrl = URL.createObjectURL(file);

  try {
    const image = await loadImage(objectUrl);
    const blob = await compressImage(image, file.type === "image/png" ? "image/png" : "image/jpeg");

    return uploadToR2(blob, file.name);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
};

/* ---------------- 挂载 Waline ---------------- */
// 图片已经是真实 URL 了，给每张补上原生懒加载：滚动到附近才下载，
// 一页里就算挂了十几张图也不会一起挤首屏
const markLazyImages = () => {
  walineHost.value?.querySelectorAll(".wl-content img:not([data-lazy])").forEach((image) => {
    image.loading = "lazy";
    image.decoding = "async";
    image.dataset.lazy = "1";
  });
};

/* ---------------- 留言里的音频 / 视频 ---------------- */
// 服务端渲染 Markdown 时固定 html:false（markdown-it），所以在留言里写
// <video> / <audio> 标签只会被转义成一行文字，浏览器不会当成元素。
// 这里不认标签、只认链接：正文里指向媒体文件的链接就地换成原生播放器。
// 用法就是粘贴一条直链，或者写成 [说明](直链)，两条路都会走到这里。
const MEDIA_KINDS = {
  mp4: "video",
  m4v: "video",
  webm: "video",
  ogv: "video",
  mov: "video",
  mp3: "audio",
  m4a: "audio",
  aac: "audio",
  wav: "audio",
  ogg: "audio",
  opus: "audio",
  flac: "audio",
};

const mediaKindOf = (href) => {
  try {
    const url = new URL(href, window.location.href);
    const ext = url.pathname.split(".").pop()?.toLowerCase() || "";

    return MEDIA_KINDS[ext] || "";
  } catch {
    return "";
  }
};

// dn1 上的同名文件换过内容（HEVC 换成 H.264），但浏览器可能已经按旧的响应头
// 把 HEVC 缓存住了，直接改内容不一定会重新拉。加一个版本参数换缓存键，
// 只对我们自己的媒体域名生效，别去动别人的签名链接。
const MEDIA_CACHE_TAG = "20261213";

const withMediaCacheTag = (href) => {
  try {
    const url = new URL(href, window.location.href);
    if (url.hostname === "dn1.900198.xyz" && !url.search) {
      url.searchParams.set("v", MEDIA_CACHE_TAG);
    }

    return url.toString();
  } catch {
    return href;
  }
};

// 录音在页面内播：默认只露一个「播放录音」按钮，点了才赋 src 并 play()。
// 这样既是明确的点击目标，也把加载动作放在用户手势和「已入 DOM」之后——
// 有些手机内核对「脚本创建、插入前就带 src」的 <audio> 会干脆不加载，控件一直灰着。
// 万一这个内核确实放不出（试过 m4a 和 mp3 都不行），才把下面那条
// 「用系统播放器打开」的直链亮出来，不硬把用户往新标签页里赶。
const AUDIO_PLAY_TEXT = "播放录音";
const AUDIO_ERROR_TEXT = "加载失败，用下面的链接打开";
const AUDIO_FALLBACK_TEXT = "用系统播放器打开";

const createPlayer = (kind, href, anchor) => {
  // 播放器会被塞进 <p> 里（Waline 的段落），所以容器用 span + display:flex：
  // 放 div 属于块级元素嵌在段落内，是最常见的非法嵌套
  const box = document.createElement("span");
  box.className = `gb-media-box gb-media-box--${kind}`;

  const src = withMediaCacheTag(href);

  // 录音：按钮 → 点了在页面内播，不跳新标签页
  if (kind === "audio") {
    const player = document.createElement("audio");
    player.controls = true;
    player.playsInline = true;
    player.preload = "none"; // 点了才拉，别让一屏好几条录音一起抢带宽
    player.className = "gb-media gb-media--audio";

    const trigger = document.createElement("button");
    trigger.type = "button";
    trigger.className = "gb-audio-play";
    trigger.textContent = AUDIO_PLAY_TEXT;

    // 兜底直链：默认只是一行小字，页内播放失败时才变亮
    const link = document.createElement("a");
    link.href = src;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.className = "gb-media-link";
    link.textContent = AUDIO_FALLBACK_TEXT;

    box.append(trigger, player, link);
    anchor.replaceWith(box);

    // 同一段录音备了一份 mp3：万一这机器不吃 m4a，先自己换过去试，别急着报错
    const mp3Src = src.replace(/\.m4a(?=\?|$)/i, ".mp3");
    const hasMp3 = mp3Src !== src;
    let triedMp3 = false;

    const playFrom = (url) => {
      player.src = url;
      player.load();
      const started = player.play();
      if (started?.catch) started.catch(() => {});
    };

    trigger.addEventListener("click", () => {
      box.classList.remove("is-error");
      box.classList.add("is-active");
      playFrom(src);
    });

    player.addEventListener("error", () => {
      if (!triedMp3 && hasMp3) {
        triedMp3 = true;
        link.href = mp3Src;
        playFrom(mp3Src);

        return;
      }

      box.classList.remove("is-active");
      box.classList.add("is-error");
      trigger.textContent = AUDIO_ERROR_TEXT;
    });

    return box;
  }

  const player = document.createElement(kind);
  player.controls = true;
  player.playsInline = true;
  player.className = `gb-media gb-media--${kind}`;
  player.preload = "metadata";

  // 播放器下面留一条原始地址：想另存 / 换设备打开时还有入口，
  // 视频本身也不至于变成一段没法带走的流。
  const link = document.createElement("a");
  link.href = src;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  link.className = "gb-media-link";
  link.textContent = "打开原视频";

  box.append(player, link);

  anchor.replaceWith(box);
  // 先入 DOM 再赋 src：顺序反过来，部分移动端内核会直接放弃加载
  player.src = src;
  player.load();

  return box;
};

// 历史上有人整段粘贴过 <video ...> / <audio ...> 标签：被转义后，
// 标签残片会以纯文本散在播放器两侧（形如 `<video ... src="` 和 `"></video>`）。
// 只在这些残片所在的段落已经有播放器时才清理，避免误删正常讨论标签的文字。
const dropEscapedTagFragments = (content) => {
  if (!content.querySelector(".gb-media-box")) return;

  const walker = document.createTreeWalker(content, NodeFilter.SHOW_TEXT);
  const junk = [];

  while (walker.nextNode()) {
    const node = walker.currentNode;
    const text = node.nodeValue.trim();
    if (!text) continue;
    if (/^<\s*(?:video|audio)\b/i.test(text) || /<\/\s*(?:video|audio)\s*>$/i.test(text)) {
      junk.push(node);
    }
  }

  junk.forEach((node) => node.remove());
};

// 注意：播放器里自己带了一条「打开原视频/原音频」的 <a>，地址同样以 .mp4/.m4a 结尾。
// 如果把它也算进来，替换出来的新链接会在下一轮 MutationObserver 里再次被替换，
// 无限生成播放器直接把页面卡死。所以这里必须排除自己插入的链接。
const ENHANCE_LINK_RE = "a[href]:not(.gb-media-link)";

// 有些直链本身没有扩展名（录音 App 复制出来的地址常见，例如
// `https://.../2026年09月21日 21点56分新起点康复医院`），靠后缀认不出类型。
// 这时看它前面那段被转义的标签开头：`<audio ... src="` 还是 `<video ... src="`。
// 一条注释里的 <video>/<audio> 标签会被 markdown 转义成文字，但 URL 仍会被
// 自动识别成链接，所以播放器能从链接旁边把类型捡回来。
const kindFromTag = (anchor) => {
  let prev = anchor.previousSibling;
  while (prev && prev.nodeType === Node.TEXT_NODE && !prev.nodeValue.trim()) {
    prev = prev.previousSibling;
  }

  const text = prev?.nodeType === Node.TEXT_NODE ? prev.nodeValue : "";
  if (/<\s*audio\b[^<]*$/i.test(text)) return "audio";
  if (/<\s*video\b[^<]*$/i.test(text)) return "video";

  return "";
};

const enhanceMedia = () => {
  walineHost.value?.querySelectorAll(".wl-content").forEach((content) => {
    content.querySelectorAll(ENHANCE_LINK_RE).forEach((anchor) => {
      if (anchor.closest(".gb-media-box")) return;
      const kind = mediaKindOf(anchor.getAttribute("href")) || kindFromTag(anchor);
      if (!kind) return;
      createPlayer(kind, anchor.href, anchor);
    });

    dropEscapedTagFragments(content);
  });
};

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
      // 只要昵称，不要邮箱和网址
      meta: ["nick"],
      requiredMeta: ["nick"],
      commentSorting: "latest",
      pageSize: 20,
      search: false,
      noRss: true,
      // 允许插图：走上面的压缩，再以 base64 随评论存进 D1
      imageUploader: uploadImage,
      emoji: [
        "https://cdn.jsdelivr.net/npm/@waline/emojis@1.1.0/weibo",
        "https://cdn.jsdelivr.net/npm/@waline/emojis@1.1.0/bilibili",
      ],
    });

    // 上传按钮的悬浮提示写清限制，别等访客选完图才被拦下来
    const uploadLabel = walineHost.value?.querySelector('label[for="wl-image-upload"]');
    if (uploadLabel) {
      uploadLabel.title = `上传图片（自动压缩到 ${Math.round(
        MAX_IMAGE_BYTES / 1024 / 1024,
      )}MB 以内，每条最多 ${MAX_IMAGES_PER_COMMENT} 张；音视频请贴直链）`;
    }

    // 提交成功后 Waline 会把新留言插进列表：这里自动收起输入区，回到浏览态
    // （init 返回时列表可能还没渲染完，所以监听整个宿主子树，而不是具体的 .wl-cards）
    if (walineHost.value && typeof MutationObserver !== "undefined") {
      cardsObserver = new MutationObserver((records) => {
        markLazyImages();
        enhanceMedia();
        if (!editorOpen.value) return;
        const added = records.some((record) =>
          [...record.addedNodes].some(
            (node) =>
              node.nodeType === 1 &&
              (node.classList.contains("wl-card-item") || node.classList.contains("wl-card")),
          ),
        );
        if (added) editorOpen.value = false;
      });
      cardsObserver.observe(walineHost.value, { childList: true, subtree: true });
    }

    // 留言里的插图点一下就地放大；表情（alt 带冒号 / .wl-emoji）不参与
    walineHost.value?.addEventListener("click", (event) => {
      const image = event.target.closest?.(".wl-content img");
      if (image) {
        const isEmoji =
          image.classList.contains("wl-emoji") || (image.getAttribute("alt") || "").startsWith(":");
        if (!isEmoji) previewImage.value = image.src;
        return;
      }

      // 浏览态下点某条留言的「回复」：Waline 是把回复写进顶部编辑器的，
      // 编辑器收着就会没反应，这里顺手把它展开并聚焦
      if (editorOpen.value || !event.target.closest?.(".wl-reply")) return;
      editorOpen.value = true;
      nextTick(() => walineHost.value?.querySelector(".wl-editor")?.focus({ preventScroll: true }));
    });
  } catch (error) {
    initError.value = error?.message || "未知错误";
  }
};

const toggleEditor = async () => {
  editorOpen.value = !editorOpen.value;
  if (!editorOpen.value) return;

  await nextTick();
  const host = walineHost.value;
  host?.querySelector(".wl-comment")?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  host?.querySelector(".wl-editor")?.focus({ preventScroll: true });
};

const closeGuestbook = () => {
  previewImage.value = "";
  store.guestbookOpen = false;
};

const onKeydown = (event) => {
  if (event.key !== "Escape" || !store.guestbookOpen) return;
  // Esc 先关大图，再关面板
  if (previewImage.value) {
    previewImage.value = "";
    return;
  }
  closeGuestbook();
};

watch(
  () => store.guestbookOpen,
  (open) => {
    if (!open) return;
    // 每次打开都回到浏览态，先看留言
    editorOpen.value = false;
    nextTick(mountWaline);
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
  cardsObserver?.disconnect();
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

.gb-image-view {
  position: fixed;
  inset: 0;
  z-index: 70;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
  background-color: rgb(0 0 0 / 80%);
  backdrop-filter: blur(4px);
  -webkit-backdrop-filter: blur(4px);
  cursor: zoom-out;
  animation: gb-image-in 0.18s ease-out;

  img {
    max-width: 92vw;
    max-height: 88vh;
    border-radius: 10px;
    box-shadow: 0 24px 70px rgb(0 0 0 / 55%);
    cursor: zoom-out;
  }

  @media (max-width: 720px) {
    padding: 12px;
  }
}

@keyframes gb-image-in {
  from {
    opacity: 0;
  }

  to {
    opacity: 1;
  }
}

.gb-head {
  display: flex;
  // 标识块 38px、标题行高更矮，靠 center 让三者中线对齐，标题才不会浮在标识上方
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 16px 20px 14px;
  border-bottom: 1px solid rgb(255 255 255 / 8%);
  flex-shrink: 0;

  // 不是头像，是「留言」标识：圆角方块 + 气泡线稿，和左侧社交图标的观感一致
  .gb-icon {
    flex-shrink: 0;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 38px;
    height: 38px;
    border-radius: 11px;
    border: 1px solid rgb(57 159 255 / 32%);
    background: linear-gradient(160deg, rgb(57 159 255 / 24%), rgb(57 159 255 / 8%));
    color: rgb(191 225 255 / 95%);
    box-shadow: inset 0 1px 0 rgb(255 255 255 / 8%);

    :deep(.i-icon) {
      display: block;
    }
  }

  .gb-head-text {
    min-width: 0;
    margin-right: auto;
    display: flex;
    align-items: center;
  }

  .gb-title {
    font-size: 1.05rem;
    font-weight: 500;
    line-height: 1.4;
    letter-spacing: 0.5px;
    color: #f2f2f2;
  }

  @media (max-width: 720px) {
    padding: 14px 16px 12px;

    .gb-icon {
      width: 34px;
      height: 34px;
      border-radius: 10px;
    }
  }
}

// 「写留言」：浏览态是蓝色主线按钮，展开后变成低调的收起按钮
.gb-write {
  flex-shrink: 0;
  height: 30px;
  padding: 0 12px;
  border: 1px solid rgb(57 159 255 / 45%);
  border-radius: 999px;
  background-color: rgb(57 159 255 / 16%);
  color: #bfe1ff;
  font-size: 0.78rem;
  letter-spacing: 0.5px;
  cursor: pointer;
  transition:
    background-color 0.2s,
    border-color 0.2s,
    color 0.2s;

  &:hover {
    background-color: rgb(57 159 255 / 28%);
    color: #fff;
  }

  &:active {
    transform: scale(0.97);
  }

  &.is-open {
    border-color: rgb(255 255 255 / 16%);
    background-color: rgb(255 255 255 / 8%);
    color: rgb(255 255 255 / 65%);

    &:hover {
      background-color: rgb(255 255 255 / 14%);
      color: #fff;
    }
  }

  @media (max-width: 720px) {
    height: 28px;
    padding: 0 10px;
    font-size: 0.74rem;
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

// 写留言时才出现的提示：音视频贴直链即可，不用找上传口
.gb-media-tip {
  margin: 12px 6px 0;
  font-size: 0.72rem;
  line-height: 1.7;
  color: rgb(255 255 255 / 42%);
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

  // 全局 * 是 user-select: none（整站更像桌面应用），但留言内容必须能选中复制，
  // 否则想摘一条留言、地址或图片链接都做不到。这里在留言区域内重新允许选中
  &,
  & * {
    user-select: text;
    -webkit-user-select: text;
  }

  // 纯操作控件不留选区：按钮、表情面板、底部 Powered by 选中只会拖出一片蓝
  :deep(.wl-btn),
  :deep(.wl-header label),
  :deep(.wl-emoji-popup),
  :deep(.wl-power),
  :deep(.wl-reaction-item) {
    user-select: none;
    -webkit-user-select: none;
  }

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

  // 浏览态：整块输入区（含昵称、编辑器、工具栏）先收起来，只留留言列表
  &.gb-waline--reading :deep(.wl-comment) {
    display: none;
  }

  // 留言里的插图：缩略图大小，圆角；点一下看大图（大图弹层见 .gb-image-view）
  :deep(.wl-content img) {
    max-width: 260px;
    max-height: 160px;
    width: auto;
    height: auto;
    border-radius: 8px;
    cursor: zoom-in;
    transition: filter 0.2s;
  }

  :deep(.wl-content img:hover) {
    filter: brightness(1.08);
  }

  // 表情：Waline 自己渲染的带 .wl-emoji，服务端渲染出来的则是 alt=":name:"，
  // 两种都按文字里的小图标处理，否则会按图片原始尺寸（64px）撑大一行
  :deep(.wl-content img.wl-emoji),
  :deep(.wl-content img[alt^=":"]) {
    display: inline-block;
    width: 1.5em;
    height: 1.5em;
    max-width: none;
    max-height: none;
    margin: 0 0.1em;
    vertical-align: -0.28em;
    border-radius: 0;
    background: none;
  }

  // 留言里的音视频：由正文里的直链就地换成的原生播放器
  :deep(.gb-media-box) {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 6px;
    margin: 10px 0;
  }

  :deep(.gb-media) {
    width: 100%;
    max-height: 420px;
    border-radius: 8px;
    background-color: rgb(0 0 0 / 45%);
    outline: none;
  }

  // 竖屏视频按 100% 宽铺满会被拉成扁盒子，两侧留一大片黑边，看着像“视频坏了”。
  // 这里让宽度跟画面比例走，只受容器宽和 60vh 高限制，竖屏就窄窄一条居中。
  :deep(.gb-media--video) {
    align-self: center;
    width: auto;
    max-width: 100%;
    max-height: 60vh;
    background-color: #000;
  }

  // audio 没有画面，给一个固定矮条，别被 max-height / 100% 撑出空白
  :deep(.gb-media--audio) {
    height: 40px;
    background-color: rgb(255 255 255 / 6%);
  }

  // 录音的入口按钮：点一下才开始加载并播放，不用对着灰条猜要不要点
  :deep(.gb-audio-play) {
    display: inline-flex;
    align-items: center;
    gap: 9px;
    max-width: 100%;
    margin: 2px 0;
    padding: 8px 15px;
    border: 1px solid rgb(255 255 255 / 14%);
    border-radius: 999px;
    background-color: rgb(255 255 255 / 8%);
    color: rgb(255 255 255 / 86%);
    font-size: 0.82rem;
    line-height: 1.2;
    letter-spacing: 0.02em;
    cursor: pointer;
    transition:
      background-color 0.18s ease,
      border-color 0.18s ease;

    // 播放三角，跟着文字颜色走，别多引一个图标组件
    &::before {
      content: "";
      flex: none;
      width: 0;
      height: 0;
      border-style: solid;
      border-width: 5px 0 5px 8px;
      border-color: transparent transparent transparent currentcolor;
    }

    &:hover {
      background-color: rgb(255 255 255 / 14%);
      border-color: rgb(255 255 255 / 24%);
    }
  }

  // 录音在页面内播：点按钮之前不显示原生控件，避免一条没加载的灰条吓人
  :deep(.gb-media-box--audio .gb-media) {
    display: none;
  }

  :deep(.gb-media-box--audio.is-active .gb-media) {
    display: block;
  }

  :deep(.gb-media-box--audio.is-active .gb-audio-play) {
    display: none;
  }

  :deep(.gb-media-box--audio.is-error .gb-audio-play) {
    color: #ff9a6b;
    border-color: rgb(255 154 107 / 38%);
  }

  // 兜底直链：默认很淡，只有页内播放真的失败了才需要它
  :deep(.gb-media-box--audio.is-error .gb-media-link) {
    color: #62b3ff;
    font-size: 0.75rem;
    text-decoration: underline;
  }

  :deep(.gb-media-link) {
    font-size: 0.7rem;
    color: rgb(255 255 255 / 42%);
    text-decoration: none;

    &:hover {
      color: #62b3ff;
      text-decoration: underline;
    }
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
