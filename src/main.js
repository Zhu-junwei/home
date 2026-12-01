import { createApp } from "vue";
import "@/style/style.scss";
import "element-plus/es/components/message/style/css";
import App from "@/App.vue";
// 引入 pinia
import { createPinia } from "pinia";
import piniaPluginPersistedstate from "pinia-plugin-persistedstate";
import { mainStore } from "@/store";
// swiper
import "swiper/css";

const app = createApp(App);
const pinia = createPinia();
pinia.use(piniaPluginPersistedstate);

app.use(pinia);

const store = mainStore();
// 首次启动执行本地持久化迁移
store.runPersistMigration();

if ("serviceWorker" in navigator) {
  // 主动检查 SW 更新，降低用户看到旧版本的时间
  const checkSwUpdate = async () => {
    try {
      const registration = await navigator.serviceWorker.getRegistration();
      if (registration) {
        await registration.update();
      }
    } catch {
      // ignore update check errors
    }
  };

  let refreshing = false;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (refreshing) return;
    refreshing = true;
    window.location.reload();
  });

  window.addEventListener("load", () => {
    void checkSwUpdate();
    window.setInterval(() => {
      void checkSwUpdate();
    }, 60 * 1000);
  });

  window.addEventListener("focus", () => {
    void checkSwUpdate();
  });
}

app.mount("#app");

// 预加载生命状态：页面挂载后立即后台拉取，用户点击 Logo 时秒开
import { preloadStatus } from "@/composables/useStatus";
// 等首屏渲染完再发请求，不阻塞交互
setTimeout(() => {
  preloadStatus();
}, 500);
