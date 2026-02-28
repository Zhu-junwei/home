<template>
  <button
    type="button"
    class="status-fab"
    aria-label="网站状态"
    @click="openStatus"
  >
    <img class="icon" :src="currentIcon" alt="status-icon" @error="advanceIcon" />
  </button>
</template>

<script setup>
const statusUrl = "https://status.900198.xyz/";
const iconCandidates = ["/images/icon/status.ico"];

const iconIndex = ref(0);
const currentIcon = computed(() => iconCandidates[iconIndex.value] || iconCandidates[0]);

const advanceIcon = () => {
  if (iconIndex.value < iconCandidates.length - 1) {
    iconIndex.value += 1;
  }
};

const openStatus = () => {
  window.open(statusUrl, "_blank", "noopener,noreferrer");
};
</script>

<style lang="scss" scoped>
.status-fab {
  position: fixed;
  left: 16px;
  bottom: 16px;
  width: 34px;
  height: 34px;
  padding: 0;
  border: 0;
  border-radius: 8px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: rgb(0 0 0 / 0%);
  opacity: 0.38;
  z-index: 41;
  cursor: pointer;
  appearance: none;
  transition:
    background-color 0.2s ease,
    opacity 0.2s ease,
    transform 0.2s ease;
  animation: fade 0.5s;

  .icon {
    width: 16px;
    height: 16px;
    border-radius: 6px;
    object-fit: contain;
    opacity: 0.68;
    transition: opacity 0.2s ease;
  }

  &:hover {
    background: rgb(0 0 0 / 52%);
    opacity: 1;
  }

  &:hover .icon {
    opacity: 1;
  }

  &:active {
    transform: scale(0.98);
  }

  @media (max-width: 720px) {
    left: 12px;
    bottom: 12px;
  }
}
</style>
