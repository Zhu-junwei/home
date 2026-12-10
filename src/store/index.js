import { defineStore } from "pinia";

// 默认壁纸类型：0 默认壁纸，1 每日一图，2 随机风景，3 随机动漫
const DEFAULT_COVER_TYPE = "0";
// 本地持久化配置版本号：需要触发一次迁移时递增此值
const PERSIST_VERSION = 3;

export const mainStore = defineStore("main", {
  state: () => {
    return {
      imgLoadStatus: false, // 壁纸加载状态
      innerWidth: null, // 当前窗口宽度
      coverType: DEFAULT_COVER_TYPE, // 壁纸种类
      siteStartShow: true, // 建站日期显示
      backgroundShow: false, // 壁纸展示状态
      backgroundPreviewMode: false, // 背景预览模式
      wallpaperFixed: false, // 固定当前壁纸
      boxOpenState: false, // 盒子开启状态
      boxContentType: "capsule", // 盒子内容类型
      calendarFocusYear: null, // 日历聚焦年份
      statusData: null, // 生命状态数据
      mobileOpenState: false, // 移动端开启状态
      mobileFuncState: false, // 移动端功能区开启状态
      setOpenState: false, // 设置页面开启状态
      guestbookOpen: false, // 留言板开启状态（不持久化）
      footerBlur: false, // 底栏模糊
      musicEnabled: true, // 音乐组件开关
      musicFabVisible: true, // 悬浮球显示开关（隐藏悬浮球但不影响播放）
      musicAutoPlay: false, // 音乐自动播放
      musicMode: "order", // 播放模式：order 列表循环 / single 单曲循环 / random 随机
      lyricsEnabled: true, // 歌词显示开关
      musicCoverBlur: 0, // 封面背景模糊度（px，0~20）
      musicCoverBrightness: 0.55, // 封面背景亮度（0.3~1.5）
      onekoType: "sakura", // 宠物形象：sakura/oneko/tora/dog/tomoyo/bsd
      onekoEnabled: true, // 宠物显示开关
      onekoHeartsEnabled: true, // 点击宠物时的爱心动效开关
      onekoBubbleEnabled: true, // 宠物弹字（气泡文字）开关，默认开启
      // 歌词共享状态（不持久化）：由 MusicPlayer 更新，Lyrics 组件订阅显示
      musicNow: {
        title: "", // 当前歌曲名
        currentTime: 0, // 当前播放秒数
        lyrics: [], // 歌词行数组 [{ time, text }]
        lyricIndex: -1, // 当前高亮歌词行索引
      },
      persistVersion: 0, // 本地配置版本号（用于迁移）
    };
  },
  getters: {
    // 获取页面宽度
    getInnerWidth(state) {
      return state.innerWidth;
    },
  },
  actions: {
    // 更改当前页面宽度
    setInnerWidth(value) {
      this.innerWidth = value;
      if (value >= 720) {
        this.mobileOpenState = false;
        this.mobileFuncState = false;
      }
    },
    // 更改壁纸加载状态
    setImgLoadStatus(value) {
      this.imgLoadStatus = value;
    },
    // 本地持久化迁移：版本升级时覆盖需要刷新的默认配置
    runPersistMigration() {
      if (this.persistVersion >= PERSIST_VERSION) return;
      this.coverType = DEFAULT_COVER_TYPE;
      this.musicCoverBlur = 0; // 默认封面模糊度改为 0
      this.persistVersion = PERSIST_VERSION;
    },
  },
  persist: {
    key: "data",
    storage: window.localStorage,
    paths: ["coverType", "siteStartShow", "footerBlur", "persistVersion", "wallpaperFixed", "musicEnabled", "musicFabVisible", "musicAutoPlay", "musicMode", "lyricsEnabled", "musicCoverBlur", "musicCoverBrightness", "onekoType", "onekoEnabled", "onekoHeartsEnabled", "onekoBubbleEnabled"],
  },
});
