import { createApp } from "vue";
import "@/style/style.scss";
import App from "@/App.vue";
// 引入 pinia
import { createPinia } from "pinia";
import piniaPluginPersistedstate from "pinia-plugin-persistedstate";
// swiper
import "swiper/css";

const app = createApp(App);
const pinia = createPinia();
pinia.use(piniaPluginPersistedstate);

app.use(pinia);
app.mount("#app");

/**
 * =========================
 * PWA 更新提示（修正版）
 * =========================
 *
 * 设计目标：
 * 1. 新打开页面 / 首次接管 → 不提示
 * 2. 真正 Service Worker 更新 → 提示
 * 3. 不重复弹窗
 */
if ("serviceWorker" in navigator) {
  let hasShownUpdateTip = false;

  navigator.serviceWorker.addEventListener("controllerchange", () => {
    /**
     * 如果当前页面之前没有 controller，
     * 说明这是首次被 Service Worker 接管（不是更新）
     */
    if (!navigator.serviceWorker.controller) {
      return;
    }

    if (hasShownUpdateTip) return;
    hasShownUpdateTip = true;

    console.log("站点已更新，刷新后生效");

    // Element Plus 提示
    ElMessage({
      message: "站点已更新，刷新后生效",
      type: "success",
      showClose: true,
      duration: 0,
    });
  });
}