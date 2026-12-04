<template>
  <!-- 用 Teleport 挂到 body，脱离 #main 的 transform 层叠上下文，避免被右下角按钮区遮挡 -->
  <Teleport to="body">
    <!-- 悬浮播放按钮 -->
    <div
      v-if="musicEnabled && musicFabVisible"
      ref="fabEl"
      class="player-fab"
      :class="{ playing: isPlaying, dragging: isDragging }"
      :style="{ transform: `translate(${pos.x}px, ${pos.y}px)` }"
      @mousedown.prevent="onDragStart"
      @touchstart="onDragStart"
      @click="onFabClick"
      :title="isPlaying ? '正在播放：' + current.name : '播放音乐'"
    >
      <component :is="isPlaying ? MusicRhythm : Music" size="22" />
    </div>

    <!-- 迷你播放面板：独立 fixed 定位，显示前根据悬浮球位置计算 -->
    <div v-if="musicEnabled" ref="panelEl" v-show="panelOpen" class="player-panel" :class="{ dragging: isDragging }" :style="panelStyle">
      <!-- 封面背景层：原图 contain 完整显示（模糊度按设置）；
           虚化层常驻铺满面板，列表展开时补上下留白、收起时补左右留白，拖拽悬浮球时也保持不变 -->
      <div v-if="coverBgEnabled && coverUrl" class="panel-cover-bg">
        <div
          class="cover-blur"
          :style="{
            backgroundImage: `url(${coverUrl})`,
            filter: `blur(${blankBlur}px) brightness(${musicCoverBrightness})`,
          }"
        ></div>
        <img
          class="cover-art"
          :src="coverUrl"
          alt=""
          :class="{ blurred: musicCoverBlur > 0 }"
          :style="{
            filter: `blur(${musicCoverBlur}px) brightness(${musicCoverBrightness})`,
          }"
        />
      </div>
      <div class="panel-head">
        <div
          class="disc"
          :class="{ spinning: isPlaying }"
          :title="coverBgEnabled ? '点击取消封面背景' : '点击设为面板背景'"
          @click.stop="toggleCoverBg"
        >
          <img v-if="coverUrl" class="disc-cover" :src="coverUrl" alt="" />
          <component v-else :is="MusicCd" size="26" />
        </div>
        <div class="track-info" title="点击定位到播放列表中的当前歌曲" @click="locateCurrentInList">
          <div class="track-name" :title="current.name">{{ current.name }}</div>
          <div class="track-desc">{{ current.artist || "本地音乐" }}</div>
        </div>
        <div class="panel-close" @click="panelOpen = false" title="收起">
          <component :is="Down" size="16" />
        </div>
      </div>

      <div class="panel-progress">
        <div
          class="progress-bar"
          @click="seek"
          @pointerdown="onSeekStart"
          @pointermove="onSeekMove"
          @pointerup="onSeekEnd"
          @pointercancel="onSeekEnd"
        >
          <!-- 已缓存进度：本地已有完整文件时直接画满，否则显示本次会话的 buffered 段 -->
          <div
            v-for="(seg, i) in bufferBars"
            :key="i"
            class="progress-buffer"
            :style="{ left: seg.left + '%', width: seg.width + '%' }"
          ></div>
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
          <component :is="LeftC" size="22" />
        </div>
        <div class="ctrl-btn main" @click="togglePlay" :title="isPlaying ? '暂停' : '播放'">
          <component :is="isPlaying ? Pause : Play" size="26" />
        </div>
        <div class="ctrl-btn" @click="next" title="下一首">
          <component :is="RightC" size="22" />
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
        <div class="panel-foot-right">
          <div
            class="lyric-toggle"
            :class="{ active: lyricsEnabled }"
            @click="lyricsEnabled = !lyricsEnabled"
            :title="lyricsEnabled ? '关闭歌词' : '开启歌词'"
          >
            词
          </div>
          <div class="mode-toggle" @click="cycleMode" :title="currentMode.label">
            <component :is="currentMode.icon" size="16" />
          </div>
          <div class="playlist-toggle" @click="listOpen = !listOpen" title="播放列表">
            <component :is="MusicList" size="16" />
          </div>
        </div>
      </div>

      <!-- 播放列表 -->
      <div v-show="listOpen" ref="playlistEl" class="playlist">
        <div
          v-for="(song, i) in playlist"
          :key="song.src"
          class="playlist-item"
          :class="{ active: i === currentIndex }"
          @click="playAt(i)"
        >
          <span class="item-idx">{{ i + 1 }}</span>
          <span class="item-name">{{ song.name }}</span>
          <span
            class="item-download"
            @click.stop="downloadSong(i)"
            title="下载"
          >
            <component :is="Download" size="14" />
          </span>
          <span v-if="i === currentIndex && isPlaying" class="item-eq">
            <i></i><i></i><i></i>
          </span>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<script setup>
import Music from "@icon-park/vue-next/es/icons/Music";
import MusicCd from "@icon-park/vue-next/es/icons/MusicCd";
import MusicList from "@icon-park/vue-next/es/icons/MusicList";
import MusicRhythm from "@icon-park/vue-next/es/icons/MusicRhythm";
import Play from "@icon-park/vue-next/es/icons/Play";
import Pause from "@icon-park/vue-next/es/icons/Pause";
import LeftC from "@icon-park/vue-next/es/icons/LeftC";
import RightC from "@icon-park/vue-next/es/icons/RightC";
import Down from "@icon-park/vue-next/es/icons/Down";
import Download from "@icon-park/vue-next/es/icons/Download";
import SoundOne from "@icon-park/vue-next/es/icons/SoundOne";
import VolumeMute from "@icon-park/vue-next/es/icons/VolumeMute";
import LoopOnce from "@icon-park/vue-next/es/icons/LoopOnce";
import Shuffle from "@icon-park/vue-next/es/icons/Shuffle";
import LoopOne from "./LoopOne.vue";
import { mainStore } from "@/store";
import { storeToRefs } from "pinia";

// 播放列表：从 public/music-manifest.json 自动加载（由 vite 插件扫描 public/music 目录生成）
// 往 public/music 里加歌曲后刷新即可自动识别，无需手动维护列表
const playlist = ref([]);

// 加载歌曲清单
const loadPlaylist = async () => {
  try {
    const res = await fetch("/music-manifest.json", { cache: "no-store" });
    if (!res.ok) throw new Error("manifest not found");
    const songs = await res.json();
    if (Array.isArray(songs) && songs.length > 0) {
      playlist.value = songs;
    }
  } catch {
    // 清单缺失时留空（无歌曲可播）
    playlist.value = [];
  }
};
const playlistReady = loadPlaylist();

// 播放模式：order 列表循环 / single 单曲循环 / random 随机
const MODES = [
  { key: "order", label: "列表循环", icon: LoopOnce },
  { key: "single", label: "单曲循环", icon: LoopOne },
  { key: "random", label: "随机播放", icon: Shuffle },
];
const store = mainStore();
const {
  musicMode,
  musicAutoPlay,
  musicEnabled,
  musicFabVisible,
  lyricsEnabled,
  musicCoverBlur,
  musicCoverBrightness,
} = storeToRefs(store);
const modeIndex = computed(() => {
  const i = MODES.findIndex((m) => m.key === musicMode.value);
  return i >= 0 ? i : 0;
});
// 列表展开后面板变高，封面按宽度放大后上下会留一条空白；收起时封面按高度缩放，左右会留白。
// 两种情况都用常驻虚化层补边；至少 12px，避免用户把模糊度设为 0 时出现一张带硬边的清晰图
const blankBlur = computed(() => Math.max(musicCoverBlur.value, 12));
const currentMode = computed(() => MODES[modeIndex.value]);

// 切换播放模式（循环切换）
const cycleMode = () => {
  const nextMode = MODES[(modeIndex.value + 1) % MODES.length];
  musicMode.value = nextMode.key;
};

// 计算"下一首"索引：根据当前播放模式
const getNextIndex = (current = currentIndex.value) => {
  if (musicMode.value === "single") return current; // 单曲循环
  if (musicMode.value === "random") {
    if (playlist.value.length <= 1) return 0;
    let idx = current;
    while (idx === current) {
      idx = Math.floor(Math.random() * playlist.value.length);
    }
    return idx;
  }
  return (current + 1) % playlist.value.length; // 列表循环
};

const panelOpen = ref(false);
const listOpen = ref(false);
const playlistEl = ref(null); // 播放列表 DOM，用于定位滚动
const isPlaying = ref(false);
const currentIndex = ref(0);
const currentTime = ref(0);
const duration = ref(0);
const volume = ref(0.7);
const lastVolume = ref(0.7);
const coverUrl = ref(""); // 当前歌曲封面图 blob URL（无封面为空字符串）
const COVER_BG_KEY = "music-player-cover-bg";
const PLAY_STATE_KEY = "music-player-state"; // 播放状态持久化：{ name, time }
// 是否用封面图作为面板背景（默认开启，除非用户手动关闭；持久化记忆）
const coverBgEnabled = ref(
  typeof window === "undefined" || localStorage.getItem(COVER_BG_KEY) !== "0"
);

// ===== 歌词解析与加载 =====
// 制作人员名单（credit）字段：内嵌 LRC 开头常带一段「作词/作曲/编曲/录音/混音…」等
// 带时间戳的制作信息，它们不是演唱歌词，混进来会导致歌词高亮与歌声错位。这里识别并跳过。
// 注意：只匹配「字段名 + 分隔符」结构，避免误伤正文里含这些词的歌词（如"钢琴单纯的音色"）。
const CREDIT_FIELD_RE =
  /^\s*(作词|作曲|编曲|制作人|制作|配唱|录音|混音|母带|吉他|低音吉他|木吉他|电吉他|钢琴|低音|贝斯|贝司|鼓|大提琴|小提琴|弦乐|和声|合音|监制|企划|发行|录音制作者权|原词|改编词|演唱|词曲|歌曲名称|歌手名称|专辑|词|曲|OP|SP|Arranger|Producer|Recording|Mixing|Guitars?|Bass|Drums?|Musicians?|Vocals?|Engineers?|Arrangement|Studio|Mastering|Background)(工程师|师|助理|棚|室|统筹|公司|经纪|编写|录音|编曲|母带|混音|制作|监制|Producer|Director|Company|Engineer|Studio)?\s*[\s:：/／]/;

// 判断去掉时间标签后的文本是否是制作人员名单行
const isCreditLine = (text) => CREDIT_FIELD_RE.test(text);

// 解析 LRC 文本：返回 [{ time: 秒, text }]，按时间排序
const parseLrc = (lrcText) => {
  const lines = [];
  const timeTag = /\[(\d{1,2}):(\d{1,2})(?:[.:](\d{1,3}))?\]/g;
  const metaTag = /^\[(ti|ar|al|by|offset):(.*)\]$/i;
  let offset = 0;
  for (const raw of lrcText.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    // 元数据（offset 用于整体偏移，单位毫秒）
    const meta = line.match(metaTag);
    if (meta) {
      if (meta[1].toLowerCase() === "offset") {
        offset = parseInt(meta[2], 10) || 0;
      }
      continue;
    }
    // 提取所有时间标签
    let match;
    const times = [];
    timeTag.lastIndex = 0;
    while ((match = timeTag.exec(line)) !== null) {
      const m = parseInt(match[1], 10);
      const s = parseInt(match[2], 10);
      const ms = match[3] ? parseInt(match[3].padEnd(3, "0"), 10) : 0;
      times.push(m * 60 + s + ms / 1000);
    }
    if (times.length === 0) continue;
    const text = line.replace(timeTag, "").trim();
    if (!text) continue;
    // 跳过制作人员名单行（作词/作曲/编曲/录音/混音等），它们不是演唱歌词
    if (isCreditLine(text)) continue;
    // 双语歌词识别：原文 / 译文（如 "英文 / 中文"）
    // 用 "/" 或 "／"（全角）分隔时，拆分为 text（原文）和 translation（译文）
    const { text: main, translation } = splitBilingual(text);
    for (const t of times) {
      const item = { time: t + offset / 1000, text: main };
      if (translation) item.translation = translation;
      lines.push(item);
    }
  }
  lines.sort((a, b) => a.time - b.time);
  return lines;
};

// 识别双语歌词（原文 / 译文），返回 { text, translation }
// 支持 "/"、"／"（全角）作为分隔符，要求两侧都是非空且有实际内容
const splitBilingual = (text) => {
  // 匹配分隔符：半角 "/" 或全角 "／"，前后允许空白
  const m = text.match(/^(.*?)\s*[\/／]\s*(.*)$/);
  if (!m) return { text, translation: "" };
  const left = m[1].trim();
  const right = m[2].trim();
  // 两侧均非空才视为双语；否则保留原文（避免误拆 "A/C"、"2024/1/1" 等）
  if (!left || !right) return { text, translation: "" };
  // 若右侧还包含多个 "/"，说明可能是多个翻译或路径类内容，仅拆第一个分隔符
  return { text: left, translation: right };
};

// 从音频文件内嵌标签中提取歌词
// 支持 MP3（ID3v2 USLT/TXXX 帧）、FLAC（Vorbis Comment LYRICS 字段）、M4A/MP4（ilst ©lyr / ---- Lyrics 字段）
const extractEmbeddedLyrics = async (url) => {
  // 先读文件头判断格式
  try {
    const headRes = await fetch(url, { headers: { Range: "bytes=0-7" } });
    if (!headRes.ok) return null;
    const head = new Uint8Array(await headRes.arrayBuffer());
    if (head.length < 4) return null;
    // FLAC：魔数 "fLaC"
    if (head[0] === 0x66 && head[1] === 0x4c && head[2] === 0x61 && head[3] === 0x43) {
      return await extractFlacLyrics(url);
    }
    // MP3：ID3 头
    if (head[0] === 0x49 && head[1] === 0x44 && head[2] === 0x33) {
      return await extractMp3Lyrics(url);
    }
    // M4A/MP4：第 4-7 字节是 "ftyp"（前面 4 字节是 atom size）
    if (head.length >= 8 && head[4] === 0x66 && head[5] === 0x74 && head[6] === 0x79 && head[7] === 0x70) {
      return await extractM4aLyrics(url);
    }
  } catch {}
  return null;
};

// FLAC：遍历元数据块，找到 VORBIS_COMMENT 中的 LYRICS 字段
const extractFlacLyrics = async (url) => {
  try {
    let pos = 4; // 跳过 "fLaC"
    let last = false;
    // 最多遍历 32 个元数据块（安全上限）
    for (let i = 0; i < 32 && !last; i++) {
      // 读取 4 字节块头（1 字节 type+last 标志 + 3 字节长度）
      const headerRes = await fetch(url, {
        headers: { Range: `bytes=${pos}-${pos + 3}` },
      });
      if (!headerRes.ok) break;
      const header = new Uint8Array(await headerRes.arrayBuffer());
      if (header.length < 4) break;
      last = (header[0] & 0x80) !== 0;
      const type = header[0] & 0x7f;
      const len = (header[1] << 16) | (header[2] << 8) | header[3];
      const dataStart = pos + 4;
      // 只关心 VORBIS_COMMENT（type 4）
      if (type === 4) {
        const dataRes = await fetch(url, {
          headers: { Range: `bytes=${dataStart}-${dataStart + len - 1}` },
        });
        if (!dataRes.ok) break;
        const block = new Uint8Array(await dataRes.arrayBuffer());
        const lyrics = parseVorbisLyrics(block);
        if (lyrics) return lyrics;
      }
      pos = dataStart + len;
    }
  } catch {}
  return null;
};

// 解析 Vorbis Comment 块，提取 LYRICS 字段
const parseVorbisLyrics = (block) => {
  try {
    let o = 0;
    const readU32LE = () => {
      const v = block[o] | (block[o + 1] << 8) | (block[o + 2] << 16) | (block[o + 3] << 24);
      o += 4;
      return v >>> 0;
    };
    if (block.length < 8) return null;
    const vendorLen = readU32LE();
    o += vendorLen; // 跳过 vendor
    const count = readU32LE();
    for (let i = 0; i < count; i++) {
      const clen = readU32LE();
      if (o + clen > block.length) break;
      const comment = new TextDecoder("utf-8").decode(block.slice(o, o + clen));
      o += clen;
      const eq = comment.indexOf("=");
      if (eq < 0) continue;
      const key = comment.slice(0, eq);
      if (key.toUpperCase() === "LYRICS") {
        const text = comment.slice(eq + 1).trim();
        if (text) return text;
      }
    }
  } catch {}
  return null;
};

// MP3：从 ID3v2 标签中提取 USLT 内嵌歌词帧
// 分两阶段：先读标签头确定 USLT 帧位置（USLT 可能在封面图 APIC 大帧之后），再单独 fetch 该帧内容
const extractMp3Lyrics = async (url) => {
  try {
    // 1. 读文件头，拿到 ID3 标签总大小
    const headRes = await fetch(url, { headers: { Range: "bytes=0-262143" } });
    if (!headRes.ok) return null;
    const headBuf = new Uint8Array(await headRes.arrayBuffer());
    if (headBuf.length < 10 || headBuf[0] !== 0x49 || headBuf[1] !== 0x44 || headBuf[2] !== 0x33) {
      return null;
    }
    const flags = headBuf[5];
    const majorVersion = headBuf[3];
    const size =
      ((headBuf[6] & 0x7f) << 21) |
      ((headBuf[7] & 0x7f) << 14) |
      ((headBuf[8] & 0x7f) << 7) |
      (headBuf[9] & 0x7f);
    const tagEnd = 10 + size;

    // 2. 遍历帧头，找到 USLT 帧（可能有大封面帧，需要按帧头大小跳读）
    let pos = 10;
    // 处理扩展头（ID3v2.3/v2.4 flag bit 6）
    if (flags & 0x40) {
      const extSize =
        ((headBuf[pos] & 0x7f) << 21) |
        ((headBuf[pos + 1] & 0x7f) << 14) |
        ((headBuf[pos + 2] & 0x7f) << 7) |
        (headBuf[pos + 3] & 0x7f);
      pos += extSize; // 扩展头本身 + 大小字段
    }
    while (pos + 10 <= tagEnd) {
      // 帧头需要 10 字节；若超出已读范围，再 fetch 帧头区域
      let frameHead;
      if (pos + 10 <= headBuf.length) {
        frameHead = headBuf.slice(pos, pos + 10);
      } else {
        const fh = await fetch(url, { headers: { Range: `bytes=${pos}-${pos + 9}` } });
        if (!fh.ok) break;
        frameHead = new Uint8Array(await fh.arrayBuffer());
        if (frameHead.length < 10) break;
      }
      const id = String.fromCharCode(frameHead[0], frameHead[1], frameHead[2], frameHead[3]);
      if (id === "\0\0\0\0" || id.charCodeAt(0) === 0) break;
      const frameSize = readFrameSize(frameHead.slice(4, 8), majorVersion);
      if (frameSize <= 0 || pos + 10 + frameSize > tagEnd) break;

      // USLT 帧（标准歌词）或 TXXX 帧（自定义帧，ffmpeg 转 FLAC→MP3 时歌词会放这里）
      if (id === "USLT" || id === "TXXX") {
        const bodyRes = await fetch(url, {
          headers: { Range: `bytes=${pos + 10}-${pos + 10 + frameSize - 1}` },
        });
        if (!bodyRes.ok) return null;
        const body = new Uint8Array(await bodyRes.arrayBuffer());
        // 解析帧体：返回解码后的文本（可能为 null）
        // USLT 是标准歌词帧，无论有无时间轴都应接受；TXXX 需通过 isLyricsLike 判断
        const text = decodeTextFrame(body, id);
        if (text && (id === "USLT" || isLyricsLike(text))) return text;
      }
      pos += 10 + frameSize;
    }
  } catch {}
  return null;
};

// M4A/MP4：从 ilst 元数据中提取歌词（©lyr 字段，或 ---- 自定义 atom 中 name="Lyrics" 的 data）
// MP4 atom 结构：moov -> udta -> meta(跳过4字节version/flags) -> ilst -> 歌词 atom
// 由于 moov 位置可能在前或后（faststart/非faststart），直接读取整个文件（M4A 一般不大）
const extractM4aLyrics = async (url) => {
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const buf = new Uint8Array(await res.arrayBuffer());

    // 解析单个 atom：读取 [start, end) 范围内的顶层 atom 列表
    const readAtoms = (start, end) => {
      const atoms = [];
      let p = start;
      while (p + 8 <= end) {
        let size = (buf[p] << 24) | (buf[p + 1] << 16) | (buf[p + 2] << 8) | buf[p + 3];
        let type = "";
        for (let i = 0; i < 4; i++) type += String.fromCharCode(buf[p + 4 + i]);
        let dataStart = p + 8;
        if (size === 1) {
          // 64 位大小（极少见，用高 32 位近似）
          size = (buf[p + 8] << 24) | (buf[p + 9] << 16) | (buf[p + 10] << 8) | buf[p + 11];
          dataStart = p + 16;
        }
        if (size < 8 || size > end - p) break;
        atoms.push({ type, size, start: p, dataStart });
        p += size;
      }
      return atoms;
    };

    // 1. 顶层找 moov
    const top = readAtoms(0, buf.length);
    const moov = top.find((a) => a.type === "moov");
    if (!moov) return null;

    // 2. moov 下找 udta
    const udta = readAtoms(moov.dataStart, moov.start + moov.size).find((a) => a.type === "udta");
    if (!udta) return null;

    // 3. udta 下找 meta
    const meta = readAtoms(udta.dataStart, udta.start + udta.size).find((a) => a.type === "meta");
    if (!meta) return null;

    // meta 的 dataStart 之后有 4 字节 version/flags，然后才是 ilst
    const ilst = readAtoms(meta.dataStart + 4, meta.start + meta.size).find((a) => a.type === "ilst");
    if (!ilst) return null;

    // 4. 遍历 ilst 下所有 atom，找歌词
    const items = readAtoms(ilst.dataStart, ilst.start + ilst.size);
    for (const item of items) {
      // 方式一：直接的 ©lyr atom（type 首字节 0xA9）
      if (item.type.charCodeAt(0) === 0xa9 && item.type.slice(1) === "lyr") {
        const text = parseM4aDataAtom(item, buf);
        if (text && isLyricsLike(text)) return text;
      }
      // 方式二：---- 自定义 atom（mean=com.apple.iTunes, name=Lyrics）
      if (item.type === "----") {
        const subs = readAtoms(item.dataStart, item.start + item.size);
        let name = "";
        let dataText = null;
        for (const s of subs) {
          if (s.type === "name") {
            // name 结构：4 字节 version/flags + UTF-8 文本
            name = decodeM4aText(buf.slice(s.dataStart + 4, s.start + s.size));
          } else if (s.type === "data") {
            dataText = parseM4aDataAtom(s, buf);
          }
        }
        if (name.toLowerCase() === "lyrics" && dataText && isLyricsLike(dataText)) {
          return dataText;
        }
      }
    }
  } catch {}
  return null;
};

// 解析 M4A 的 data atom：前 4 字节是 type/flags（0x1 表示 UTF-8 文本），之后是内容
// 解析 M4A 的 data atom：前 4 字节是 type/flags（0x1 表示 UTF-8 文本），之后是内容
const parseM4aDataAtom = (atom, buf) => {
  const payload = atom.dataStart + 4;
  const len = atom.start + atom.size - payload;
  if (len <= 0) return null;
  // 用 UTF-8 解码（歌词通常为 UTF-8）
  return decodeM4aText(buf.slice(payload, payload + len));
};

// 解码 M4A 文本（UTF-8，去除末尾可能的填充）
const decodeM4aText = (bytes) => {
  if (!bytes) return "";
  let text = new TextDecoder("utf-8").decode(bytes);
  // 去除末尾的 \0 或空白
  text = text.replace(/\0+$/g, "").trim();
  return text;
};

// 判断文本是否像歌词（含 LRC 时间轴）
const isLyricsLike = (text) => /\[\d{1,2}:\d{1,2}(?:[.:]\d{1,3})?\]/.test(text);

// 解码 ID3 文本帧（USLT / TXXX）：
// USLT 结构：编码(1) + 语言(3) + 描述符(以\0结尾) + 文本
// TXXX 结构：编码(1) + 描述符(以\0结尾) + 文本（无语言字段）
const decodeTextFrame = (body, id) => {
  try {
    const enc = body[0];
    let i = 1;
    // USLT 多一个 3 字节语言字段
    if (id === "USLT") i += 3;
    // 跳过描述符（按编码，可能带 BOM）
    if (enc === 0 || enc === 3) {
      // Latin1 / UTF-8：单字节 \0 结尾
      while (i < body.length && body[i] !== 0) i++;
      i++; // 跳过 \0
    } else {
      // UTF-16：双字节 \0\0 结尾（先跳过可选 BOM）
      if (body[i] === 0xff && body[i + 1] === 0xfe) i += 2;
      else if (body[i] === 0xfe && body[i + 1] === 0xff) i += 2;
      while (i + 1 < body.length && !(body[i] === 0 && body[i + 1] === 0)) i += 2;
      i += 2;
    }
    const content = body.slice(i);
    let text = "";
    if (enc === 0) text = new TextDecoder("latin1").decode(content);
    else if (enc === 1) text = decodeUtf16(content, "le");
    else if (enc === 2) text = decodeUtf16(content, "be");
    else text = new TextDecoder("utf-8").decode(content);
    // 去除末尾的 \0 填充
    text = text.replace(/\0+$/g, "").trim();
    return text || null;
  } catch {
    return null;
  }
};

// 解码 UTF-16，处理 BOM 和可能的字节序
const decodeUtf16 = (bytes, byteOrder) => {
  let data = bytes;
  // 跳过 BOM
  if (data.length >= 2 && data[0] === 0xff && data[1] === 0xfe) {
    byteOrder = "le";
    data = data.slice(2);
  } else if (data.length >= 2 && data[0] === 0xfe && data[1] === 0xff) {
    byteOrder = "be";
    data = data.slice(2);
  }
  return new TextDecoder(byteOrder === "le" ? "utf-16le" : "utf-16be").decode(data);
};

// ===== 封面提取 =====
// 读取 ID3v2 帧大小：v2.4 使用 syncsafe（每字节高位置 0），v2.3 及以下用普通大端
const readFrameSize = (head, majorVersion) => {
  if (majorVersion >= 4) {
    return ((head[0] & 0x7f) << 21) | ((head[1] & 0x7f) << 14) | ((head[2] & 0x7f) << 7) | (head[3] & 0x7f);
  }
  return (head[0] << 24) | (head[1] << 16) | (head[2] << 8) | head[3];
};

// 从音频文件提取内嵌封面，返回 { mime, data: Uint8Array } 或 null
const extractCover = async (url) => {
  try {
    const headRes = await fetch(url, { headers: { Range: "bytes=0-11" } });
    if (!headRes.ok) return null;
    const head = new Uint8Array(await headRes.arrayBuffer());
    if (head.length < 4) return null;
    if (head[0] === 0x66 && head[1] === 0x4c && head[2] === 0x61 && head[3] === 0x43) {
      return await extractFlacCover(url);
    }
    if (head[0] === 0x49 && head[1] === 0x44 && head[2] === 0x33) {
      return await extractMp3Cover(url);
    }
    // MP4/M4A 容器：文件头是 size(4字节) + "ftyp"，ftyp 在第 4~7 字节
    if (head.length >= 8 && head[4] === 0x66 && head[5] === 0x74 && head[6] === 0x79 && head[7] === 0x70) {
      return await extractM4aCover(url);
    }
  } catch {}
  return null;
};

// MP3：从 ID3v2 的 APIC 帧提取封面
const extractMp3Cover = async (url) => {
  try {
    const headRes = await fetch(url, { headers: { Range: "bytes=0-262143" } });
    if (!headRes.ok) return null;
    const headBuf = new Uint8Array(await headRes.arrayBuffer());
    if (headBuf.length < 10 || headBuf[0] !== 0x49 || headBuf[1] !== 0x44 || headBuf[2] !== 0x33) {
      return null;
    }
    const flags = headBuf[5];
    const majorVersion = headBuf[3];
    const size =
      ((headBuf[6] & 0x7f) << 21) |
      ((headBuf[7] & 0x7f) << 14) |
      ((headBuf[8] & 0x7f) << 7) |
      (headBuf[9] & 0x7f);
    const tagEnd = 10 + size;
    let pos = 10;
    if (flags & 0x40) {
      const extSize =
        ((headBuf[pos] & 0x7f) << 21) |
        ((headBuf[pos + 1] & 0x7f) << 14) |
        ((headBuf[pos + 2] & 0x7f) << 7) |
        (headBuf[pos + 3] & 0x7f);
      pos += extSize;
    }
    while (pos + 10 <= tagEnd) {
      let frameHead;
      if (pos + 10 <= headBuf.length) {
        frameHead = headBuf.slice(pos, pos + 10);
      } else {
        const fh = await fetch(url, { headers: { Range: `bytes=${pos}-${pos + 9}` } });
        if (!fh.ok) break;
        frameHead = new Uint8Array(await fh.arrayBuffer());
        if (frameHead.length < 10) break;
      }
      const id = String.fromCharCode(frameHead[0], frameHead[1], frameHead[2], frameHead[3]);
      if (id === "\0\0\0\0" || id.charCodeAt(0) === 0) break;
      const frameSize = readFrameSize(frameHead.slice(4, 8), majorVersion);
      if (frameSize <= 0 || pos + 10 + frameSize > tagEnd) break;
      if (id === "APIC") {
        const bodyRes = await fetch(url, {
          headers: { Range: `bytes=${pos + 10}-${pos + 10 + frameSize - 1}` },
        });
        if (!bodyRes.ok) return null;
        const body = new Uint8Array(await bodyRes.arrayBuffer());
        // APIC 结构：编码(1) + MIME(以\0结尾) + 图片类型(1) + 描述(以\0结尾) + 图片数据
        let i = 1;
        // MIME 类型（始终为 Latin1 单字节 \0 结尾）
        const mimeStart = i;
        while (i < body.length && body[i] !== 0) i++;
        const mime = new TextDecoder("latin1").decode(body.slice(mimeStart, i));
        i++; // 跳过 \0
        i++; // 跳过图片类型(1字节)
        // 描述字段格式多变（可能为空、带 BOM、甚至是非标准路径+填充），
        // 不精确跳过，而是直接搜索图片魔数定位真正的图片数据起点，最健壮。
        let dataStart = -1;
        for (let j = i; j + 1 < body.length; j++) {
          // JPEG: FF D8 FF，PNG: 89 50 4E 47
          if (
            (body[j] === 0xff && body[j + 1] === 0xd8 && body[j + 2] === 0xff) ||
            (body[j] === 0x89 && body[j + 1] === 0x50 && body[j + 2] === 0x4e && body[j + 3] === 0x47)
          ) {
            dataStart = j;
            break;
          }
        }
        if (dataStart < 0) return null;
        const imgData = body.slice(dataStart);
        if (imgData.length > 0) return { mime: mime || "image/jpeg", data: imgData };
      }
      pos += 10 + frameSize;
    }
  } catch {}
  return null;
};

// FLAC：从 PICTURE 元数据块提取封面
const extractFlacCover = async (url) => {
  try {
    let pos = 4;
    let last = false;
    for (let i = 0; i < 32 && !last; i++) {
      const headerRes = await fetch(url, { headers: { Range: `bytes=${pos}-${pos + 3}` } });
      if (!headerRes.ok) break;
      const header = new Uint8Array(await headerRes.arrayBuffer());
      if (header.length < 4) break;
      last = (header[0] & 0x80) !== 0;
      const type = header[0] & 0x7f;
      const len = (header[1] << 16) | (header[2] << 8) | header[3];
      const dataStart = pos + 4;
      if (type === 6) {
        // PICTURE 块
        const dataRes = await fetch(url, {
          headers: { Range: `bytes=${dataStart}-${dataStart + len - 1}` },
        });
        if (!dataRes.ok) return null;
        const block = new Uint8Array(await dataRes.arrayBuffer());
        // PICTURE 结构：type(4大端) + mimeLen(4大端) + mime + descLen(4大端) + desc + 宽(4)+高(4)+深度(4)+颜色数(4) + dataLen(4大端) + data
        let o = 0;
        const readU32BE = () => {
          const v = (block[o] << 24) | (block[o + 1] << 16) | (block[o + 2] << 8) | block[o + 3];
          o += 4;
          return v >>> 0;
        };
        if (block.length < 8) return null;
        readU32BE(); // 图片类型
        const mimeLen = readU32BE();
        const mime = new TextDecoder("latin1").decode(block.slice(o, o + mimeLen));
        o += mimeLen;
        const descLen = readU32BE();
        o += descLen; // 跳过描述
        o += 16; // 宽(4)+高(4)+深度(4)+颜色数(4)
        const dataLen = readU32BE();
        const imgData = block.slice(o, o + dataLen);
        if (imgData.length > 0) return { mime: mime || "image/jpeg", data: imgData };
      }
      pos = dataStart + len;
    }
  } catch {}
  return null;
};

// M4A：从 MP4 容器的 covr atom 提取封面（moov → udta → meta → ilst → covr → data）
const extractM4aCover = async (url) => {
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const buf = new Uint8Array(await res.arrayBuffer());

    const readAtoms = (start, end) => {
      const atoms = [];
      let p = start;
      while (p + 8 <= end) {
        let size = (buf[p] << 24) | (buf[p + 1] << 16) | (buf[p + 2] << 8) | buf[p + 3];
        let type = "";
        for (let i = 0; i < 4; i++) type += String.fromCharCode(buf[p + 4 + i]);
        let dataStart = p + 8;
        if (size === 1) {
          size = (buf[p + 8] << 24) | (buf[p + 9] << 16) | (buf[p + 10] << 8) | buf[p + 11];
          dataStart = p + 16;
        }
        if (size < 8 || size > end - p) break;
        atoms.push({ type, size, start: p, dataStart });
        p += size;
      }
      return atoms;
    };

    const top = readAtoms(0, buf.length);
    const moov = top.find((a) => a.type === "moov");
    if (!moov) return null;

    const udta = readAtoms(moov.dataStart, moov.start + moov.size).find((a) => a.type === "udta");
    if (!udta) return null;

    const meta = readAtoms(udta.dataStart, udta.start + udta.size).find((a) => a.type === "meta");
    if (!meta) return null;

    // meta 的 dataStart 之后有 4 字节 version/flags，然后才是 ilst
    const ilst = readAtoms(meta.dataStart + 4, meta.start + meta.size).find((a) => a.type === "ilst");
    if (!ilst) return null;

    // 遍历 ilst 找 covr atom
    const items = readAtoms(ilst.dataStart, ilst.start + ilst.size);
    for (const item of items) {
      if (item.type !== "covr") continue;
      // covr 内含一个 data atom：data 的 payload 是 type/flags(4字节) + 图片二进制
      const dataAtom = readAtoms(item.dataStart, item.start + item.size).find((a) => a.type === "data");
      if (!dataAtom) continue;
      // data atom 结构：size(4) + "data"(4) + type indicator(4) + locale(4) + 图片二进制
      const payload = dataAtom.dataStart + 8; // 跳过 type indicator + locale 共 8 字节
      const len = dataAtom.start + dataAtom.size - payload;
      if (len <= 0) continue;
      const imgData = buf.slice(payload, payload + len);
      // 根据图片魔数判断 MIME
      let mime = "image/jpeg";
      if (imgData[0] === 0x89 && imgData[1] === 0x50) mime = "image/png";
      else if (imgData[0] === 0x47 && imgData[1] === 0x49) mime = "image/gif";
      else if (imgData[0] === 0x42 && imgData[1] === 0x4d) mime = "image/bmp";
      else if (imgData[0] === 0xff && imgData[1] === 0xd8) mime = "image/jpeg";
      if (imgData.length > 0) return { mime, data: imgData };
    }
  } catch {}
  return null;
};

// 将封面数据转成 blob URL
// 与歌词同理，用加载序号防止快速切歌时旧封面结果晚到覆盖新封面
let coverLoadSeq = 0;
const loadCover = async (song) => {
  const seq = ++coverLoadSeq;
  // 释放旧的 blob URL
  if (coverUrl.value) URL.revokeObjectURL(coverUrl.value);
  coverUrl.value = "";

  const cover = await getCover(song);
  if (seq !== coverLoadSeq) return; // 期间已切歌，丢弃本次结果
  if (cover) {
    const blob = new Blob([cover.data], { type: cover.mime });
    coverUrl.value = URL.createObjectURL(blob);
  }
};

// ===== 封面缓存（IndexedDB）：避免每次切歌/刷新都重新解析音频头部 =====
const COVER_DB_NAME = "music-player";
const COVER_STORE = "covers";
let coverDb = null;

// 打开/初始化 IndexedDB
const openCoverDb = () =>
  new Promise((resolve, reject) => {
    if (coverDb) return resolve(coverDb);
    if (typeof indexedDB === "undefined") return reject(new Error("no indexedDB"));
    const req = indexedDB.open(COVER_DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(COVER_STORE)) {
        db.createObjectStore(COVER_STORE);
      }
    };
    req.onsuccess = () => {
      coverDb = req.result;
      resolve(coverDb);
    };
    req.onerror = () => reject(req.error);
  });

// 读取封面缓存（返回 { mime, data: ArrayBuffer } 或 null）
const readCoverCache = async (key) => {
  try {
    const db = await openCoverDb();
    return await new Promise((resolve) => {
      const tx = db.transaction(COVER_STORE, "readonly");
      const req = tx.objectStore(COVER_STORE).get(key);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
};

// 写入封面缓存（key → { mime, data }）
const writeCoverCache = async (key, mime, data) => {
  try {
    const db = await openCoverDb();
    await new Promise((resolve) => {
      const tx = db.transaction(COVER_STORE, "readwrite");
      tx.objectStore(COVER_STORE).put({ mime, data }, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // 缓存失败静默忽略，不影响封面显示
  }
};

// 封面缓存版本：换了音频文件内嵌的封面后把它 +1，旧缓存自然失效（key 里带版本号）
// v2：修正《同桌的你》等来自合辑碟的错误封面
const COVER_CACHE_VERSION = 2;

// 获取封面：优先缓存，未命中则提取并缓存
const getCover = async (song) => {
  const key = `${song.name || song.src}@v${COVER_CACHE_VERSION}`;
  const cached = await readCoverCache(key);
  if (cached && cached.data) return cached;
  const extracted = await extractCover(song.src);
  if (extracted && extracted.data) {
    // data 为 Uint8Array，转成 ArrayBuffer 便于结构化克隆存储
    const buf = extracted.data.buffer.slice(
      extracted.data.byteOffset,
      extracted.data.byteOffset + extracted.data.byteLength,
    );
    writeCoverCache(key, extracted.mime, buf);
  }
  return extracted;
};

// 切换封面作为面板背景
const toggleCoverBg = () => {
  if (!coverUrl.value) return; // 无封面不可切换
  coverBgEnabled.value = !coverBgEnabled.value;
  try {
    localStorage.setItem(COVER_BG_KEY, coverBgEnabled.value ? "1" : "0");
  } catch {}
};

// 加载歌词：优先音频内嵌歌词（MP3 USLT / FLAC LYRICS / M4A ©lyr），
// 内嵌歌词拿不到时，最后才请求同名 .lrc 文件（歌词基本都内嵌在歌曲里，能省掉这层请求）
// 用「加载序号」防止异步竞态：快速切歌时，上一首歌较慢的读取结果会晚到，
// 若不加校验会覆盖掉当前歌曲的歌词，导致「显示的歌词是上一首/别的歌」。
let lyricLoadSeq = 0;
const loadLyrics = async (song) => {
  const musicNow = store.musicNow;
  const seq = ++lyricLoadSeq; // 本次加载的唯一序号
  musicNow.title = song.name;
  musicNow.lyrics = [];
  musicNow.lyricIndex = -1;

  // 只有自己仍是最新一次加载时，才允许写入结果（否则说明期间又切了歌，结果作废）
  const isCurrent = () => seq === lyricLoadSeq;

  // 1. 优先音频内嵌歌词（MP3 USLT 帧 / FLAC Vorbis LYRICS / M4A ilst ©lyr）
  const embedded = await extractEmbeddedLyrics(song.src);
  if (!isCurrent()) return; // 期间已切歌，丢弃本次结果
  if (embedded) {
    // 先尝试按 LRC 解析（内嵌歌词常是带时间轴的 LRC 格式）
    const lrcLines = parseLrc(embedded);
    if (lrcLines.length > 0) {
      musicNow.lyrics = lrcLines;
      return;
    }
    // 不是 LRC，按纯文本逐行平铺（无时间高亮）
    const plain = embedded
      .split(/\r?\n/)
      .map((t) => t.trim())
      .filter(Boolean)
      .map((text) => {
        const { text: main, translation } = splitBilingual(text);
        const item = { time: -1, text: main };
        if (translation) item.translation = translation;
        return item;
      });
    if (plain.length > 0) {
      musicNow.lyrics = plain;
      return;
    }
  }

  // 2. 兜底：内嵌没有歌词时，才尝试同名 .lrc 文件（与音频同目录、同 base 名）
  const lrcUrl = song.src.replace(/\.\w+$/, "") + ".lrc";
  try {
    const res = await fetch(lrcUrl);
    if (!isCurrent()) return;
    if (res.ok) {
      const text = await res.text();
      if (!isCurrent()) return;
      const lines = parseLrc(text);
      if (lines.length > 0) musicNow.lyrics = lines;
    }
  } catch {}
};

// 根据当前播放时间更新高亮歌词行
const syncLyric = () => {
  syncLyricWithTime(currentTime.value);
};
// 用指定时间同步歌词高亮（拖动悬浮球期间 currentTime 响应式值不更新，改为直接传 audio 时间）
const syncLyricWithTime = (t) => {
  const musicNow = store.musicNow;
  const lyrics = musicNow.lyrics;
  if (!lyrics || lyrics.length === 0) return;
  let idx = -1;
  for (let i = 0; i < lyrics.length; i++) {
    if (lyrics[i].time >= 0 && lyrics[i].time <= t) idx = i;
    else if (lyrics[i].time > t) break;
  }
  if (idx !== musicNow.lyricIndex) musicNow.lyricIndex = idx;
};


// 位置与拖拽：pos 代表按钮左上角像素坐标，默认放在右侧中间靠窗
const POS_KEY = "music-player-pos";
const FAB_SIZE = 44; // 按钮直径
const getDefaultPos = () => {
  if (typeof window === "undefined") return { x: 0, y: 0 };
  // 右侧中间：按钮贴右 16px，垂直居中
  return { x: window.innerWidth - FAB_SIZE - 16, y: window.innerHeight / 2 - FAB_SIZE / 2 };
};
const loadPos = () => {
  let p = null;
  try {
    const raw = localStorage.getItem(POS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (typeof parsed.x === "number" && typeof parsed.y === "number") p = parsed;
    }
  } catch {}
  if (!p) p = getDefaultPos();
  // 恢复后立即夹紧到当前窗口内，避免上次窗口更大时保存的位置落在浏览器外
  if (typeof window !== "undefined") {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    p.x = Math.min(Math.max(p.x, 8), vw - FAB_SIZE - 8);
    p.y = Math.min(Math.max(p.y, 8), vh - FAB_SIZE - 8);
  }
  return p;
};
const pos = reactive(loadPos());
const fabEl = ref(null);
const panelEl = ref(null);
const savePos = () => {
  try {
    localStorage.setItem(POS_KEY, JSON.stringify({ x: pos.x, y: pos.y }));
  } catch {}
};

// 面板定位：面板固定贴在悬浮球左上方（pos），随球移动，不做换侧翻转
// 面板用 transform 平移定位（GPU 合成，不触发 layout/paint），拖球时实时跟随不卡顿
// 球与面板之间的间距（横向：面板右边缘到球左边缘；纵向：面板底边到球顶）
// 取负值：面板以「右下角」贴球，而球是圆形，其外接方框的左下/左上角是空白，
// 让面板角部略微压进球的外接框（约 6px），面板角才正好贴着圆的边缘，视觉上真正贴合。
const PANEL_GAP = -6;

const panelStyle = computed(() => {
  const vw = window.innerWidth;
  const vh = window.innerHeight;

  // 球位于面板右下角：面板右边缘 = 球左边缘 - PANEL_GAP
  const right = vw - pos.x + PANEL_GAP;
  // 面板底边 = 球顶 - PANEL_GAP
  const bottom = vh - pos.y + PANEL_GAP;

  // 面板始终贴球，不做换侧/超屏约束（允许面板超出浏览器，仅保证悬浮球在可视区内）
  return {
    transform: `translate(${-right}px, ${-bottom}px)`,
  };
});

// 拖拽状态
let dragging = false;
const isDragging = ref(false); // 拖拽中标记（拖拽时只关掉循环动画，虚化保持）
let dragStartX = 0;
let dragStartY = 0;
let startPosX = 0;
let startPosY = 0;
let moved = false;
let lastDx = 0;
let lastDy = 0;

const clampPos = () => {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  pos.x = Math.min(Math.max(pos.x, 8), vw - FAB_SIZE - 8);
  pos.y = Math.min(Math.max(pos.y, 8), vh - FAB_SIZE - 8);
};

// 提取指针坐标（兼容 mouse / touch）
const getPoint = (e) => {
  if (e.touches && e.touches.length) {
    return { x: e.touches[0].clientX, y: e.touches[0].clientY };
  }
  if (e.changedTouches && e.changedTouches.length) {
    return { x: e.changedTouches[0].clientX, y: e.changedTouches[0].clientY };
  }
  return { x: e.clientX, y: e.clientY };
};

const onDragStart = (e) => {
  if (e.button !== undefined && e.button !== 0) return;
  dragging = true;
  moved = false;
  const p = getPoint(e);
  dragStartX = p.x;
  dragStartY = p.y;
  startPosX = pos.x;
  startPosY = pos.y;
  // 初始化 pendingX/Y 为起始位置，防止用户只点击不拖拽时
  // onDragEnd 用未更新的 pendingX=0/pendingY=0 把按钮夹到左上角
  pendingX = startPosX;
  pendingY = startPosY;
  isDragging.value = true;
};

// 拖拽期间直接把球和面板的 transform 写到 DOM，绕过 Vue 响应式渲染，
// 用 requestAnimationFrame 合并高频 touchmove，避免移动端（尤其切歌后组件状态多）卡顿/慢
let dragRaf = null;
let pendingX = 0;
let pendingY = 0;
const applyDragTransform = () => {
  dragRaf = null;
  const fab = fabEl.value;
  if (fab) fab.style.transform = `translate(${pendingX}px, ${pendingY}px)`;
  const panel = panelEl.value;
  if (panel) {
    // 面板定位逻辑与 panelStyle 一致：球位于面板右下角
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const right = vw - pendingX + PANEL_GAP;
    const bottom = vh - pendingY + PANEL_GAP;
    panel.style.transform = `translate(${-right}px, ${-bottom}px)`;
  }
};

const onDragMove = (e) => {
  if (!dragging) return;
  const p = getPoint(e);
  lastDx = p.x - dragStartX;
  lastDy = p.y - dragStartY;
  if (Math.abs(lastDx) > 4 || Math.abs(lastDy) > 4) moved = true;
  pendingX = startPosX + lastDx;
  pendingY = startPosY + lastDy;
  if (dragRaf == null) {
    dragRaf = requestAnimationFrame(applyDragTransform);
  }
};

const onDragEnd = () => {
  if (!dragging) return;
  dragging = false;
  isDragging.value = false;
  if (dragRaf != null) {
    cancelAnimationFrame(dragRaf);
    dragRaf = null;
  }
  // 夹紧边界（pos 为按钮左上角）
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const fx = Math.min(Math.max(pendingX, 8), vw - FAB_SIZE - 8);
  const fy = Math.min(Math.max(pendingY, 8), vh - FAB_SIZE - 8);
  // 最终位置同步回响应式 pos（触发一次 Vue 更新），并持久化
  pos.x = fx;
  pos.y = fy;
  savePos();
  // 拖拽结束，补一次进度同步，避免拖拽期间进度条「卡住」的观感
  if (audio.src) {
    currentTime.value = audio.currentTime;
    syncLyric();
    syncBuffered();
  }
};

const onFabClick = () => {
  if (moved) return; // 拖拽结束后不触发点击
  panelOpen.value = !panelOpen.value; // 点击切换显示/隐藏面板
};

const audio = new Audio();
audio.preload = "metadata";

const current = computed(() => playlist.value[currentIndex.value] || { name: "", artist: "" });

const progress = computed(() => {
  if (!duration.value) return 0;
  return Math.min(100, (currentTime.value / duration.value) * 100);
});

// ===== 文件级「已缓存」标记 =====
// buffered 是「本次会话读到哪」的瞬时值，会被浏览器回收、暂停即停，没法当「本地是否已有
// 这个文件」的指示灯。这里退一步按文件记：
//   · 完整播完一遍（ended），或
//   · 某次会话里 buffered 已经读到文件末尾（说明完整下载过）
// 就记为已缓存并写进 localStorage，此后这首歌的缓存条直接画满，直到用户清掉站点数据。
const CACHED_SONGS_KEY = "music-player-cached-songs";
const readCachedSongs = () => {
  try {
    const raw = localStorage.getItem(CACHED_SONGS_KEY);
    const arr = raw ? JSON.parse(raw) : [];
    return Array.isArray(arr) ? arr.filter((s) => typeof s === "string") : [];
  } catch {
    return [];
  }
};
const cachedSongs = ref(readCachedSongs());
const isCurrentCached = computed(
  () => !!current.value.src && cachedSongs.value.includes(current.value.src)
);
const markCached = (src) => {
  if (!src || cachedSongs.value.includes(src)) return;
  cachedSongs.value = [...cachedSongs.value, src];
  try {
    localStorage.setItem(CACHED_SONGS_KEY, JSON.stringify(cachedSongs.value));
  } catch {}
};

// ===== 已缓存进度（媒体 buffered 时间轴）=====
// buffered 可能是多段（例如跳到未缓存位置后浏览器会另起一段），所以按段渲染，
// 每段给出 left/width 百分比，避免把中间的未缓存空洞也画成"已缓存"
const bufferedSegments = ref([]);
const syncBuffered = () => {
  if (dragging) return; // 拖拽悬浮球期间不写响应式状态，松手后由 onDragEnd 补一次
  const d = duration.value || audio.duration;
  if (!d || !Number.isFinite(d) || d <= 0) {
    if (bufferedSegments.value.length) bufferedSegments.value = [];
    return;
  }
  const ranges = audio.buffered;
  const segs = [];
  for (let i = 0; i < ranges.length; i++) {
    const start = ranges.start(i);
    const end = ranges.end(i);
    if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) continue;
    segs.push({
      left: Math.max(0, Math.min(100, (start / d) * 100)),
      width: Math.max(0, Math.min(100, ((end - start) / d) * 100)),
    });
  }
  // 读到文件末尾（容差 0.5s）说明完整下载过，直接升格为「本地已缓存」
  if (ranges.length && ranges.end(ranges.length - 1) >= d - 0.5) {
    markCached(current.value.src);
  }
  // 变化小于 0.05% 时不更新，避免 progress 事件高频触发无意义的重渲染
  const prev = bufferedSegments.value;
  if (
    prev.length === segs.length &&
    segs.every(
      (s, i) => Math.abs(s.left - prev[i].left) < 0.05 && Math.abs(s.width - prev[i].width) < 0.05
    )
  ) {
    return;
  }
  bufferedSegments.value = segs;
};

// 本地已有完整文件时直接画满；否则回落到本次会话的真实 buffered 段
const bufferBars = computed(() =>
  isCurrentCached.value ? [{ left: 0, width: 100 }] : bufferedSegments.value
);

const volumeIcon = computed(() => (volume.value === 0 ? VolumeMute : SoundOne));

const formatTime = (sec) => {
  if (!sec || Number.isNaN(sec)) return "00:00";
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
};

const load = (index) => {
  const song = playlist.value[index];
  if (!song) return;
  audio.src = song.src;
  bufferedSegments.value = []; // 换源后旧缓存段立即清空，等新歌的 buffered 事件再补
  currentIndex.value = index;
  audio.play().catch(() => {});
  // 加载歌词
  loadLyrics(song);
  // 加载封面
  loadCover(song);
  // 记录当前播放的歌曲（用于刷新/下次打开恢复）
  savePlayState(song.name, 0);
};

const playAt = (index) => {
  load(index);
  isPlaying.value = true;
};

// 点击面板顶部歌曲信息：定位到播放列表中的当前歌曲（列表未展示则先展开）
const locateCurrentInList = async () => {
  if (!listOpen.value) listOpen.value = true;
  await nextTick();
  const el = playlistEl.value;
  if (!el) return;
  const activeItem = el.querySelector(".playlist-item.active");
  if (activeItem) {
    activeItem.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }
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
  // 手动点"下一曲"时，无论播放模式（含单曲循环）都强制切到下一首
  const nextIndex =
    musicMode.value === "single"
      ? (currentIndex.value + 1) % playlist.value.length
      : getNextIndex();
  load(nextIndex);
  isPlaying.value = true;
};

const prev = () => {
  // 点"上一首"直接切到上一曲
  const prevIndex = (currentIndex.value - 1 + playlist.value.length) % playlist.value.length;
  load(prevIndex);
  isPlaying.value = true;
};

const seek = (e) => {
  if (!duration.value) return;
  const rect = e.currentTarget.getBoundingClientRect();
  let ratio = (e.clientX - rect.left) / rect.width;
  ratio = Math.min(Math.max(ratio, 0), 1);
  audio.currentTime = ratio * duration.value;
};

// 进度条拖动（支持鼠标 + 触摸）：pointerdown 开始拖动并实时 seek，pointerup 结束
let seeking = false;
const onSeekStart = (e) => {
  if (!duration.value) return;
  seeking = true;
  // 捕获指针，确保拖动到进度条外也能持续响应
  e.currentTarget.setPointerCapture?.(e.pointerId);
  applySeek(e);
};
const onSeekMove = (e) => {
  if (!seeking) return;
  applySeek(e);
};
const onSeekEnd = () => {
  seeking = false;
  // 拖拽结束后补一次歌词同步，确保歌词定位到最终位置
  if (audio.src) {
    currentTime.value = audio.currentTime;
    syncLyric();
  }
};
const applySeek = (e) => {
  if (!duration.value) return;
  const rect = e.currentTarget.getBoundingClientRect();
  let ratio = (e.clientX - rect.left) / rect.width;
  ratio = Math.min(Math.max(ratio, 0), 1);
  const t = ratio * duration.value;
  audio.currentTime = t;
  // 拖动进度条时实时同步歌词：seeking 期间浏览器会暂停派发 timeupdate，
  // 歌词高亮依赖 currentTime，这里手动同步，让歌词与进度条一起实时滚动
  currentTime.value = t;
  syncLyric();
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

// 下载歌曲：通过 <a download> 触发浏览器下载；可传索引下载指定歌曲，默认下载当前播放
const downloadSong = (index) => {
  const song = playlist.value[index ?? currentIndex.value];
  if (!song) return;
  const a = document.createElement("a");
  a.href = song.src;
  // 下载文件名用歌曲名，保留原扩展名
  const ext = song.src.split(".").pop() || "mp3";
  a.download = `${song.name}.${ext}`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
};

// 保存播放状态：记录当前歌曲名与播放秒数，刷新/下次打开时恢复
const savePlayState = (name, time) => {
  try {
    localStorage.setItem(PLAY_STATE_KEY, JSON.stringify({ name, time }));
  } catch {
    // localStorage 不可用时静默失败
  }
};

// 音频事件
audio.addEventListener("timeupdate", () => {
  const t = audio.currentTime;
  if (dragging) {
    // 拖拽悬浮球期间：不更新进度条相关的响应式状态（currentTime / savePlayState），
    // 避免高频 timeupdate 与 touchmove 争抢主线程导致拖动卡顿；
    // 但歌词同步仍要保留 —— 歌词高亮只写 pinia 里的 lyricIndex，更新极轻，
    // 否则拖动悬浮球时歌词会「停住」不往下滚
    syncLyricWithTime(t);
    return;
  }
  currentTime.value = t;
  syncLyric();
  // 每 2 秒节流保存一次播放进度（时间戳取整，避免频繁写 localStorage）
  if (Math.floor(t) % 2 === 0) savePlayState(current.value.name, t);
});
audio.addEventListener("loadedmetadata", () => {
  duration.value = audio.duration;
  syncBuffered();
});
// 已缓存进度：progress 在下载过程中持续触发；seek / 重载后 buffered 也会变，一并同步
audio.addEventListener("progress", syncBuffered);
audio.addEventListener("loadeddata", syncBuffered);
audio.addEventListener("canplay", syncBuffered);
audio.addEventListener("canplaythrough", syncBuffered);
audio.addEventListener("seeking", syncBuffered);
audio.addEventListener("seeked", syncBuffered);
audio.addEventListener("durationchange", syncBuffered);
audio.addEventListener("ended", () => {
  // 自然播放结束：完整听过一遍，记为本地已缓存（缓存条之后直接画满）
  markCached(playlist.value[currentIndex.value]?.src);
  // 按播放模式决定下一首（单曲循环则循环当前曲）
  const idx = getNextIndex();
  load(idx);
  isPlaying.value = true;
});
audio.addEventListener("play", () => {
  isPlaying.value = true;
});
audio.addEventListener("pause", () => {
  isPlaying.value = false;
});

// 初始化音量
audio.volume = volume.value;

// ===== 系统媒体键 / Media Session：接管键盘「上一曲/下一曲/播放暂停」及蓝牙耳机、手机锁屏控制 =====
// 1. Media Session API：声明播放元数据与四个操作，系统媒体键（播放/暂停/上一曲/下一曲）会回调到这些 handler
const setupMediaSession = () => {
  if (!("mediaSession" in navigator)) return; // 不支持时静默跳过
  const applyMetadata = () => {
    const song = current.value;
    if (!song || !song.name) return;
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: song.name,
        artist: song.artist || "本地音乐",
        album: "本地音乐",
        // 有封面时带上封面，系统媒体控制条会显示
        ...(coverUrl.value ? { artwork: [{ src: coverUrl.value, sizes: "512x512", type: "image/jpeg" }] } : {}),
      });
    } catch {}
  };
  try {
    navigator.mediaSession.setActionHandler("play", () => {
      if (!musicEnabled.value) return; // 音乐组件已关闭，不响应
      if (!audio.src) load(currentIndex.value);
      audio.play().catch(() => {});
      isPlaying.value = true;
    });
    navigator.mediaSession.setActionHandler("pause", () => {
      if (!musicEnabled.value) return;
      audio.pause();
      isPlaying.value = false;
    });
    navigator.mediaSession.setActionHandler("previoustrack", () => {
      if (!musicEnabled.value) return;
      prev();
    });
    navigator.mediaSession.setActionHandler("nexttrack", () => {
      if (!musicEnabled.value) return;
      next();
    });
  } catch {}
  // 歌曲/封面变化时刷新元数据
  watch([currentIndex, coverUrl], applyMetadata);
  applyMetadata();
};

// 2. 键盘媒体键 keydown 兜底：Media Session 某些环境下不派发 keydown，这里直接监听键盘媒体键
const MEDIA_KEYS = new Set([
  "MediaPlayPause",
  "MediaPlay",
  "MediaPause",
  "MediaTrackNext",
  "MediaTrackPrevious",
  "MediaStop",
]);
const onMediaKey = (e) => {
  // 音乐组件已关闭时，不响应任何媒体键
  if (!musicEnabled.value) return;
  // 用户正在输入框/可编辑区域打字时，不拦截媒体键
  const t = e.target;
  if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName || ""))) return;
  if (!MEDIA_KEYS.has(e.key)) return;
  e.preventDefault();
  switch (e.key) {
    case "MediaPlay":
    case "MediaPause":
    case "MediaPlayPause":
      togglePlay();
      break;
    case "MediaTrackNext":
      next();
      break;
    case "MediaTrackPrevious":
      prev();
      break;
    case "MediaStop":
      audio.pause();
      isPlaying.value = false;
      break;
  }
};
window.addEventListener("keydown", onMediaKey);

// 自动播放：开启后尝试在首次可交互时播放（浏览器可能拦截，需静默失败）
onMounted(async () => {
  await playlistReady;

  // 恢复上次播放位置：加载上次歌曲并跳到对应时间，但不自动播放（保持暂停）
  if (playlist.value.length > 0 && !audio.src) {
    let restored = false;
    try {
      const raw = localStorage.getItem(PLAY_STATE_KEY);
      if (raw) {
        const { name, time } = JSON.parse(raw);
        const idx = playlist.value.findIndex((s) => s.name === name);
        if (idx >= 0) {
          currentIndex.value = idx;
          const song = playlist.value[idx];
          audio.src = song.src;
          const target = Number(time) || 0;
          const jump = () => {
            if (Number.isFinite(audio.duration) && audio.duration > 0) {
              audio.currentTime = Math.min(target, audio.duration - 1);
            } else {
              // 时长未就绪时稍后重试
              audio.addEventListener("loadedmetadata", jump, { once: true });
            }
          };
          jump();
          loadLyrics(song);
          loadCover(song);
          restored = true;
        }
      }
    } catch {
      // 状态损坏时忽略
    }

    // 开启自动播放时，恢复后继续播放；否则停留在暂停状态
    if (musicAutoPlay.value) {
      audio.play().catch(() => {});
      isPlaying.value = true;
    }
    // 未恢复任何歌曲且开启自动播放时，从第一首开始
    if (!restored && musicAutoPlay.value) {
      load(0);
      isPlaying.value = true;
    }
  }

  // 窗口尺寸变化时，把悬浮球夹紧回可见区域（防止窗口变小后球跑到浏览器外无法操作）
  const onResize = () => clampPos();
  window.addEventListener("resize", onResize);
  resizeCleanup = onResize;

  // 注册系统媒体键控制（Media Session + 键盘媒体键兜底）
  setupMediaSession();
});

// 组件开关关闭时停止播放，并清空系统媒体控制条的元数据
watch(musicEnabled, (val) => {
  if (!val) {
    audio.pause();
    isPlaying.value = false;
    try {
      if ("mediaSession" in navigator) navigator.mediaSession.metadata = null;
    } catch {}
  }
});

// 隐藏悬浮球时同步收起面板，避免面板残留（不影响播放）
watch(musicFabVisible, (val) => {
  if (!val) panelOpen.value = false;
});

// resize 监听引用，卸载时移除
let resizeCleanup = null;

onBeforeUnmount(() => {
  if (resizeCleanup) window.removeEventListener("resize", resizeCleanup);
  window.removeEventListener("mousemove", onMove);
  window.removeEventListener("mouseup", onUp);
  window.removeEventListener("touchmove", onMove);
  window.removeEventListener("touchend", onUp);
  // 移除系统媒体键监听
  window.removeEventListener("keydown", onMediaKey);
  // 卸载前保存一次最终播放位置，保证刷新/关闭时进度准确
  if (audio.src) savePlayState(current.value.name, audio.currentTime);
  audio.pause();
  audio.src = "";
});

// 统一分发：仅悬浮球拖拽
const onMove = (e) => {
  onDragMove(e);
};
const onUp = () => {
  onDragEnd();
};

window.addEventListener("mousemove", onMove);
window.addEventListener("mouseup", onUp);
window.addEventListener("touchmove", onMove, { passive: false });
window.addEventListener("touchend", onUp);
</script>

<style lang="scss" scoped>
/* 悬浮按钮 */
.player-fab {
  position: fixed;
  left: 0;
  top: 0;
  z-index: 50;
  width: 44px;
  height: 44px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgb(0 0 0 / 30%);
  backdrop-filter: blur(10px);
  color: rgb(255 255 255 / 85%);
  cursor: grab;
  box-shadow: 0 6px 18px rgb(0 0 0 / 25%);
  transition: background 0.25s, box-shadow 0.25s;
  touch-action: none;
  user-select: none;
  will-change: transform;
  &:active {
    cursor: grabbing;
  }
  .i-icon {
    display: flex;
  }
  &:hover {
    background: rgb(0 0 0 / 45%);
  }
  &.playing {
    color: #ffd666;
    animation: fab-breathe 2.4s ease-in-out infinite;
  }
  &.dragging {
    /* 拖拽时保留毛玻璃，只加深底色让球在移动中更清晰 */
    background: rgb(0 0 0 / 55%);
    transition: none;
    animation: none;
  }
}

/* 面板：锚定右下角，用 transform 平移定位（GPU 合成，拖球时实时跟随不掉帧） */
.player-panel {
  position: fixed;
  right: 0;
  bottom: 0;
  z-index: 49;
  width: 300px;
  border-radius: 16px;
  /* 常态即为透明玻璃：去掉毛玻璃 blur，用半透明背景，能直接看清后面的壁纸/内容 */
  background: rgb(0 0 0 / 40%);
  box-shadow: 0 12px 32px rgb(0 0 0 / 35%);
  padding: 14px 16px;
  color: #eee;
  overflow: hidden;
  /* 必须显式关闭过渡：全局 `*:hover { transition: all 0.3s }` 会让被手指点过的面板
     （移动端 :hover 会一直粘住）对所有属性套上 0.3s 过渡。拖球时每帧写
     panel.style.transform 都会变成一段新的 0.3s 补间动画，动画永远跑不完，
     于是拖动又慢又跟手差；重新点一次悬浮球、hover 移走后才会恢复顺滑。
     面板本身没有任何需要的过渡效果，直接关掉。scoped 样式带 [data-v-*] 属性
     选择器，特异性高于全局 *:hover，可稳定覆盖。 */
  transition: none;
  /* 不再使用 will-change: transform：它强制面板创建独立 GPU 合成层，
     嵌套在其中的播放列表滚动时需要额外的合成步骤，移动端容易导致卡顿。
     拖球时的 transform 动画由 applyDragTransform 直接操作 DOM，不需要这个提示。 */
}

/* 拖拽悬浮球期间：只关掉高开销的循环动画（唱片旋转、频谱跳动），
   封面虚化/毛玻璃保持原样——虚化层已独立成合成层，移动时不需要重新计算滤镜 */
.player-panel.dragging {
  background: rgb(0 0 0 / 40%);
  .disc.spinning {
    animation: none;
  }
  .item-eq i {
    animation: none;
  }
}

/* 封面背景容器：只负责定位与裁边，不铺任何底色，四周留白直接透出面板玻璃 */
.panel-cover-bg {
  position: absolute;
  inset: 0;
  z-index: 0;
  overflow: hidden;
  pointer-events: none;
}

/* 虚化层：常驻铺满整个面板——列表展开时补封面上下留白，收起时补封面左右留白 */
.cover-blur {
  position: absolute;
  inset: 0;
  background-size: cover;
  background-position: center;
  background-repeat: no-repeat;
  /* 略放大避免 blur 边缘露白；translateZ(0) 让虚化层独立成一个合成层，
     拖动悬浮球移动面板时直接复用已烘焙好的模糊结果，不必逐帧重算滤镜（之前拖拽掉帧的根源） */
  transform: scale(1.15) translateZ(0);
}

/* 原图层：contain 完整显示整张封面、不裁切，留白处保持透明 */
.cover-art {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: contain;
  object-position: center;
  display: block;
  pointer-events: none;

  /* 调了模糊度时略放大，避免 blur 把边缘糊出一圈透明缺口 */
  &.blurred {
    transform: scale(1.08);
  }
}

/* 面板内容置于背景层之上 */
.player-panel > :not(.panel-cover-bg) {
  position: relative;
  z-index: 1;
}

.panel-head {
  display: flex;
  align-items: center;
  gap: 12px;
  cursor: default;
  user-select: none;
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
  overflow: hidden;
  &.spinning {
    animation: spin 6s linear infinite;
  }
  .i-icon {
    display: flex;
  }
}

.disc-cover {
  width: 100%;
  height: 100%;
  object-fit: cover;
  border-radius: 50%;
  display: block;
}

.track-info {
  flex: 1;
  min-width: 0;
  cursor: pointer;
}

.track-name {
  font-size: 0.95rem;
  font-weight: 600;
  color: #fff;
  /* 封面背景开启时文字会压在图上/透明玻璃上，加一层淡投影保证可读性 */
  text-shadow: 0 1px 3px rgb(0 0 0 / 45%);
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
  // 扩大触摸命中区域（视觉仍是 4px，但上下各扩展 10px 便于手指点按/拖动）
  touch-action: none;
  &::before {
    content: "";
    position: absolute;
    left: 0;
    right: 0;
    top: -10px;
    bottom: -10px;
  }
}

/* 已缓存进度：压在轨道底色上、已播放进度之下，用更淡的白表示"已下载但未播放" */
.progress-buffer {
  position: absolute;
  top: 0;
  height: 100%;
  border-radius: 3px;
  background: rgb(255 255 255 / 26%);
  /* buffered 是按块跳变的，加一点过渡让增长更顺滑 */
  transition: left 0.2s linear, width 0.2s linear;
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
    background: rgb(255 255 255 / 10%);
    color: #fff;
    align-items: center;
    justify-content: center;
    &:hover {
      color: #ffd666;
      background: rgb(255 255 255 / 18%);
    }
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

.panel-foot-right {
  display: flex;
  align-items: center;
  gap: 14px;
}

.mode-toggle {
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  height: 22px;
  color: #ffd666;
  &:hover {
    color: #fff;
  }
  .i-icon {
    display: flex;
  }
}

.lyric-toggle {
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 18px;
  height: 22px;
  font-size: 13px;
  font-weight: 600;
  line-height: 1;
  color: rgb(255 255 255 / 35%);
  transition: color 0.25s, text-shadow 0.25s;
  &:hover {
    color: #fff;
  }
  // 开启状态：金色高亮
  &.active {
    color: #ffd666;
    text-shadow: 0 0 8px rgb(255 214 102 / 60%);
  }
}

.playlist-toggle {
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  height: 22px;
  &:hover {
    color: #fff;
  }
  .i-icon {
    display: flex;
  }
}

.playlist {
  margin-top: 12px;
  max-height: 160px;
  overflow-y: auto;
  border-top: 1px solid rgb(255 255 255 / 10%);
  padding-top: 6px;

  // iOS 惯性滚动：必须加在 overflow 容器上，否则列表滚动像鼠标滚轮（无惯性、不流畅）
  -webkit-overflow-scrolling: touch;
  // 提示浏览器此元素滚动位置会变化，让浏览器提前优化滚动合成
  will-change: scroll-position;

  // 自定义半透明滚动条，不影响下方封面背景
  scrollbar-width: thin;
  scrollbar-color: rgb(255 255 255 / 25%) transparent;

  &::-webkit-scrollbar {
    width: 6px;
  }
  &::-webkit-scrollbar-track {
    background: transparent;
  }
  &::-webkit-scrollbar-thumb {
    background: rgb(255 255 255 / 25%);
    border-radius: 3px;
    &:hover {
      background: rgb(255 255 255 / 40%);
    }
  }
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
  /* 列表直接压在封面图上，加一层淡投影保证可读（不加底色，保持封面通透） */
  text-shadow: 0 1px 3px rgb(0 0 0 / 50%);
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

.item-download {
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  color: rgb(255 255 255 / 45%);
  opacity: 0;
  transition: opacity 0.15s, color 0.15s;
  &:hover {
    color: #ffd666;
  }
}

// 鼠标移到歌曲行上才显示下载按钮
.playlist-item:hover .item-download {
  opacity: 1;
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
  transition: opacity 0.25s ease;
}
.panel-enter-from,
.panel-leave-to {
  opacity: 0;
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
  .player-panel {
    width: 260px;
  }
}
</style>
