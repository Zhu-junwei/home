<template>
  <a class="status-link cards" :href="statusUrl" target="_blank" rel="noopener noreferrer">
    <img class="icon" :src="currentIcon" alt="status-icon" @error="advanceIcon" />
    <span class="title">网站状态</span>
  </a>
</template>

<script setup>
const statusUrl = "https://status.900198.xyz/";
const iconCandidates = ["https://status.900198.xyz/favicon.ico", "/images/icon/favicon.ico"];

const iconIndex = ref(0);
const currentIcon = computed(() => iconCandidates[iconIndex.value] || iconCandidates[0]);

const advanceIcon = () => {
  if (iconIndex.value < iconCandidates.length - 1) {
    iconIndex.value += 1;
  }
};
</script>

<style lang="scss" scoped>
.status-link {
  margin-top: 0.75rem;
  max-width: 460px;
  width: 100%;
  height: 54px;
  padding: 0 0.9rem;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.7rem;
  line-height: 1;
  animation: fade 0.5s;

  .icon {
    width: 24px;
    height: 24px;
    border-radius: 6px;
    object-fit: contain;
    flex-shrink: 0;
  }

  .title {
    font-size: 0.98rem;
    line-height: 1;
  }

  &:hover {
    text-decoration: none;
  }

  @media (max-width: 840px) {
    max-width: 100%;
  }
}
</style>
