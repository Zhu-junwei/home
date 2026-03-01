import { ref } from "vue";

export const useFullscreen = ({ onError } = {}) => {
  const isFullscreen = ref(false);

  const syncFullscreenState = () => {
    if (typeof document === "undefined") {
      isFullscreen.value = false;
      return;
    }
    isFullscreen.value = Boolean(document.fullscreenElement);
  };

  const toggleFullscreen = async () => {
    if (typeof document === "undefined") return;
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await document.documentElement.requestFullscreen();
      }
    } catch {
      if (typeof onError === "function") onError();
    } finally {
      syncFullscreenState();
    }
  };

  const setupFullscreenListener = () => {
    if (typeof document === "undefined") return;
    syncFullscreenState();
    document.addEventListener("fullscreenchange", syncFullscreenState);
  };

  const cleanupFullscreenListener = () => {
    if (typeof document === "undefined") return;
    document.removeEventListener("fullscreenchange", syncFullscreenState);
  };

  return {
    isFullscreen,
    toggleFullscreen,
    setupFullscreenListener,
    cleanupFullscreenListener,
  };
};
