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
