// import axios from "axios";
/**
 * 一言
 */

// 获取一言数据
export const getHitokoto = async () => {
  const url = new URL("https://v1.hitokoto.cn");
  url.searchParams.set("encode", "json");
  url.searchParams.set("_ts", `${Date.now()}`);
  url.searchParams.set("_r", `${Math.random()}`);

  const res = await fetch(url.toString(), {
    cache: "no-store",
    headers: {
      "Cache-Control": "no-cache, no-store, max-age=0, must-revalidate",
      Pragma: "no-cache",
    },
  });
  return await res.json();
};

/**
 * 壁纸
 */
const REMOTE_WALLPAPER_FACTORIES = {
  2: [() => `https://picsum.photos/1920/1080?random=${Date.now()}`],
  3: [
    () => `https://www.loliapi.com/acg/?r=${Date.now()}`,
    () => `https://img.xjh.me/random_img.php?return=302&type=bg&ctype=acg&r=${Date.now()}`,
  ],
};

export const WALLPAPER_LOCAL_MAX = 10;

export const getLocalWallpaperUrl = (index) => `/images/background${index}.jpg`;

export const getCoverWallpaperSourceCount = (type) => {
  const numericType = Number(type);
  const sources = REMOTE_WALLPAPER_FACTORIES[numericType] || [];
  return sources.length;
};

export const getCoverWallpaperUrl = (type, { localBgIndex = 1, sourceIndex = 0 } = {}) => {
  const numericType = Number(type);
  if (numericType === 0) return getLocalWallpaperUrl(localBgIndex);
  if (numericType === 1) return `https://bw.900198.xyz/img/latest?t=${Date.now()}`;
  if (numericType === 2 || numericType === 3) {
    const list = REMOTE_WALLPAPER_FACTORIES[numericType] || [];
    const createUrl = list[sourceIndex] || list[0];
    return createUrl ? createUrl() : "";
  }
  return "";
};
