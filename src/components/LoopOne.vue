<script setup>
// 自定义"单曲循环"图标：循环箭头 + 中心数字 1
// 风格与 icon-park 图标一致（viewBox 0 0 48 48，stroke 描边）
defineProps({
  size: { type: [String, Number], default: 16 },
});
</script>

<template>
  <svg
    :width="size"
    :height="size"
    viewBox="0 0 48 48"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
  >
    <!-- 循环圆弧（开口的圆） -->
    <path
      d="M43.8233 25.2305C43.7019 25.9889 43.5195 26.727 43.2814 27.4395C42.763 28.9914 41.9801 30.4222 40.9863 31.6785C38.4222 34.9201 34.454 37 30 37H16C9.39697 37 4 31.6785 4 25C4 18.3502 9.39624 13 16 13H44"
      stroke="currentColor"
      stroke-width="4"
      stroke-linecap="round"
      stroke-linejoin="round"
    />
    <!-- 循环箭头（右上） -->
    <path
      d="M38 7L44 13L38 19"
      stroke="currentColor"
      stroke-width="4"
      stroke-linecap="round"
      stroke-linejoin="round"
    />
    <!-- 中心数字 1 -->
    <path
      d="M24 21V32"
      stroke="currentColor"
      stroke-width="4"
      stroke-linecap="round"
    />
    <path
      d="M21 20H27"
      stroke="currentColor"
      stroke-width="4"
      stroke-linecap="round"
    />
  </svg>
</template>
