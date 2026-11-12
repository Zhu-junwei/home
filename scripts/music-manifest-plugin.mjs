// 音乐清单生成插件：扫描 public/music 目录，生成 music-manifest.json 供前端自动识别歌曲
import { readdirSync, writeFileSync, mkdirSync } from "node:fs";
import { join, resolve, relative, sep } from "node:path";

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
      return {
        name,
        artist: artist || "本地音乐",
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
