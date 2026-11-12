// 音乐清单生成插件：扫描 public/music 目录，生成 music-manifest.json 供前端自动识别歌曲
import { readdirSync, writeFileSync, readFileSync } from "node:fs";
import { resolve, sep, join } from "node:path";

// 支持的音频扩展名
const AUDIO_EXT = [".mp3", ".flac", ".wav", ".ogg", ".m4a", ".aac"];

const MUSIC_DIR = resolve(process.cwd(), "public/music");
const OUT_FILE = resolve(process.cwd(), "public/music-manifest.json");

// 从文件名推断歌名与歌手（格式："歌手 - 歌名" 或纯歌名）
const parseName = (filename) => {
  const base = filename.replace(/\.[^.]+$/, ""); // 去扩展名
  const parts = base.split(/\s+-\s+/);
  if (parts.length >= 2) {
    return { artist: parts[0].trim(), name: parts.slice(1).join(" - ").trim() };
  }
  return { artist: "", name: base.trim() };
};

// ===== 音频内嵌 artist 标签解析（文件名无歌手时兜底） =====

// 读取 ID3v2 标签中的文本帧（返回原始字节）
const readId3Frame = (buf, frameId) => {
  if (buf.length < 10 || buf[0] !== 0x49 || buf[1] !== 0x44 || buf[2] !== 0x33) return null;
  const flags = buf[5];
  const size =
    ((buf[6] & 0x7f) << 21) |
    ((buf[7] & 0x7f) << 14) |
    ((buf[8] & 0x7f) << 7) |
    (buf[9] & 0x7f);
  const tagEnd = 10 + size;
  let pos = 10;
  if (flags & 0x40) {
    pos +=
      ((buf[pos] & 0x7f) << 21) |
      ((buf[pos + 1] & 0x7f) << 14) |
      ((buf[pos + 2] & 0x7f) << 7) |
      (buf[pos + 3] & 0x7f);
  }
  while (pos + 10 <= tagEnd && pos + 10 <= buf.length) {
    const id = String.fromCharCode(buf[pos], buf[pos + 1], buf[pos + 2], buf[pos + 3]);
    if (id === "\0\0\0\0" || id.charCodeAt(0) === 0) break;
    const fsize =
      (buf[pos + 4] << 24) | (buf[pos + 5] << 16) | (buf[pos + 6] << 8) | buf[pos + 7];
    if (fsize <= 0 || pos + 10 + fsize > tagEnd) break;
    if (id === frameId) {
      return buf.slice(pos + 10, pos + 10 + fsize);
    }
    pos += 10 + fsize;
  }
  return null;
};

// 解码 ID3 文本帧（TPE1 等，结构：编码(1) + 文本）
const decodeId3Text = (body) => {
  if (!body || body.length < 2) return "";
  const enc = body[0];
  const content = body.slice(1);
  try {
    if (enc === 0) return new TextDecoder("latin1").decode(content).replace(/\0+$/g, "").trim();
    if (enc === 1 || enc === 2) {
      // UTF-16（可能带 BOM）
      let u8;
      if (content[0] === 0xff && content[1] === 0xfe) {
        u8 = content.slice(2); // 已是大端序，textdecoder utf-16le 可能需调整，这里统一处理
        const view = content.slice(2);
        // UTF-16LE
        const arr = [];
        for (let i = 0; i + 1 < view.length; i += 2) arr.push(view[i] | (view[i + 1] << 8));
        return String.fromCharCode(...arr).replace(/\0+$/g, "").trim();
      }
      if (content[0] === 0xfe && content[1] === 0xff) {
        const view = content.slice(2);
        const arr = [];
        for (let i = 0; i + 1 < view.length; i += 2) arr.push((view[i] << 8) | view[i + 1]);
        return String.fromCharCode(...arr).replace(/\0+$/g, "").trim();
      }
      return new TextDecoder("utf-16").decode(content).replace(/\0+$/g, "").trim();
    }
    if (enc === 3) return new TextDecoder("utf-8").decode(content).replace(/\0+$/g, "").trim();
  } catch {}
  return "";
};

// MP3：从 ID3v2 的 TPE1 帧读取 artist
const readMp3Artist = (buf) => {
  const frame = readId3Frame(buf, "TPE1");
  return decodeId3Text(frame);
};

// M4A：从 MP4 容器的 ilst 读取 ©ART atom 的 artist
const readM4aArtist = (buf) => {
  const readAtoms = (start, end) => {
    const atoms = [];
    let p = start;
    while (p + 8 <= end && p + 8 <= buf.length) {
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
  if (!moov) return "";
  const udta = readAtoms(moov.dataStart, moov.start + moov.size).find((a) => a.type === "udta");
  if (!udta) return "";
  const meta = readAtoms(udta.dataStart, udta.start + udta.size).find((a) => a.type === "meta");
  if (!meta) return "";
  const ilst = readAtoms(meta.dataStart + 4, meta.start + meta.size).find((a) => a.type === "ilst");
  if (!ilst) return "";

  const items = readAtoms(ilst.dataStart, ilst.start + ilst.size);
  for (const item of items) {
    // ©ART：type 首字节 0xA9，后 3 字节 "ART"
    if (item.type.charCodeAt(0) === 0xa9 && item.type.slice(1) === "ART") {
      const dataAtom = readAtoms(item.dataStart, item.start + item.size).find((a) => a.type === "data");
      if (!dataAtom) continue;
      const payload = dataAtom.dataStart + 8; // 跳过 type indicator + locale
      const len = dataAtom.start + dataAtom.size - payload;
      if (len <= 0) continue;
      try {
        return new TextDecoder("utf-8").decode(buf.slice(payload, payload + len)).replace(/\0+$/g, "").trim();
      } catch {}
    }
  }
  return "";
};

// 读取音频文件的 artist 标签（按文件头魔数分发）
const extractArtist = (filePath) => {
  // 先读前 8 字节判断格式
  let head;
  try {
    head = readFileSync(filePath);
  } catch {
    return "";
  }
  if (head.length < 8) return "";
  // FLAC：fLaC（暂不解析，后续可补）
  if (head[0] === 0x66 && head[1] === 0x4c && head[2] === 0x61 && head[3] === 0x43) return "";
  // MP3：ID3（标签在文件头，只需头部）
  if (head[0] === 0x49 && head[1] === 0x44 && head[2] === 0x33) {
    const buf = head.length > 512 * 1024 ? head.slice(0, 512 * 1024) : head;
    return readMp3Artist(buf);
  }
  // M4A/MP4：ftyp 在第 4~7 字节（moov 通常在文件尾，需读完整文件）
  if (head[4] === 0x66 && head[5] === 0x74 && head[6] === 0x79 && head[7] === 0x70) {
    return readM4aArtist(head);
  }
  return "";
};

const scan = () => {
  let entries = [];
  try {
    entries = readdirSync(MUSIC_DIR);
  } catch {
    return [];
  }
  return entries
    .filter((f) => {
      const lower = f.toLowerCase();
      return AUDIO_EXT.some((ext) => lower.endsWith(ext));
    })
    .sort((a, b) => a.localeCompare(b, "zh"))
    .map((f) => {
      const { artist, name } = parseName(f);
      // 文件名无"歌手 - "前缀时，回退到音频内嵌 artist 标签
      let finalArtist = artist;
      if (!finalArtist) {
        const filePath = join(MUSIC_DIR, f);
        finalArtist = extractArtist(filePath);
      }
      return {
        name,
        artist: finalArtist || "本地音乐",
        // 统一使用正斜杠，避免 Windows 路径分隔符
        src: "/music/" + f.split(sep).join("/"),
      };
    });
};

const writeManifest = () => {
  const songs = scan();
  const payload = JSON.stringify(songs, null, 2);
  writeFileSync(OUT_FILE, payload, "utf8");
  // 同时写入 src/assets 一份作为构建兜底（可选）
  return songs;
};

export const musicManifestPlugin = () => {
  let prevPayload = "";

  const write = () => {
    const songs = scan();
    const payload = JSON.stringify(songs, null, 2);
    if (payload === prevPayload) return;
    prevPayload = payload;
    writeFileSync(OUT_FILE, payload, "utf8");
  };

  return {
    name: "music-manifest-plugin",
    // 配置解析时先生成一次
    configResolved() {
      write();
    },
    // 开发时监听 music 目录变化，实时更新清单
    configureServer(server) {
      write();
      server.watcher.add(MUSIC_DIR);
      server.watcher.on("add", (p) => {
        if (p.startsWith(MUSIC_DIR)) write();
      });
      server.watcher.on("unlink", (p) => {
        if (p.startsWith(MUSIC_DIR)) write();
      });
    },
    // 构建时生成最终清单
    buildStart() {
      write();
    },
  };
};
