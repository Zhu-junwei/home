<template>
  <div class="time-capsule">
    <div class="title">
      <hourglass-full theme="two-tone" size="24" :fill="['#efefef', '#00000020']" />
      <span>时光胶囊</span>
    </div>
    <div v-if="timeData" class="all-capsule">
      <div v-for="(item, tag, index) in timeData" :key="index" class="capsule-item">
        <div class="item-title">
          <span class="percentage">
            {{ item.name }}已过
            <strong>{{ item.passed }}</strong>
            {{ tag === "day" ? "小时" : "天" }}
          </span>
          <span class="remaining">
            剩余&nbsp;{{ item.remaining }}&nbsp;{{ tag === "day" ? "小时" : "天" }}
          </span>
        </div>
        <ElProgress :text-inside="true" :stroke-width="20" :percentage="parseFloat(item.percentage)" />
      </div>
      <!-- 建站日期 -->
      <div v-if="store.siteStartShow" class="capsule-item start">
        <div class="item-title">{{ startDateText }}</div>
      </div>
    </div>
  </div>
</template>

<script setup>
import HourglassFull from "@icon-park/vue-next/es/icons/HourglassFull";
import { ElProgress } from "element-plus/es/components/progress/index";
import "element-plus/es/components/progress/style/css";
import { getTimeCapsule, siteDateStatistics } from "@/utils/getTime.js";
import { mainStore } from "@/store";

const store = mainStore();

// 进度条数据
const timeData = ref(getTimeCapsule());
const startDate = ref(import.meta.env.VITE_SITE_START);
const timeInterval = ref(null);
const startDateText = computed(() =>
  startDate.value ? siteDateStatistics(new Date(startDate.value)) : null,
);

const updateCapsule = () => {
  timeData.value = getTimeCapsule();
};

onMounted(() => {
  // 首次立即计算，避免“本站已苟活”出现延迟
  updateCapsule();
  // 胶囊数据无需每秒刷新，按分钟更新更轻
  timeInterval.value = setInterval(updateCapsule, 60 * 1000);
});

onBeforeUnmount(() => {
  clearInterval(timeInterval.value);
});
</script>

<style lang="scss" scoped>
.time-capsule {
  width: 100%;

  .title {
    display: flex;
    flex-direction: row;
    align-items: center;
    margin: 0.2rem 0 1.5rem;
    font-size: 1.1rem;

    .i-icon {
      display: flex;
      justify-content: center;
      align-items: center;
      margin-right: 6px;
    }
  }

  .all-capsule {
    .capsule-item {
      margin-bottom: 1rem;

      .item-title {
        display: flex;
        flex-direction: row;
        align-items: center;
        justify-content: space-between;
        margin: 1rem 0 0.5rem;
        font-size: 0.95rem;

        .remaining {
          opacity: 0.6;
          font-size: 0.85rem;
          font-style: oblique;
          font-family: "Rajdhani", sans-serif;
          font-variant-numeric: tabular-nums;
        }

        .percentage strong {
          font-family: "Rajdhani", sans-serif;
          font-variant-numeric: tabular-nums;
        }
      }

      &:last-child {
        margin-bottom: 0;
      }

      &.start {
        .item-title {
          justify-content: center;
          opacity: 0.8;
          font-size: 0.85rem;
        }
      }
    }
  }

  :deep(.el-progress-bar__innerText) {
    font-family: "Rajdhani", sans-serif;
    font-variant-numeric: tabular-nums;
    letter-spacing: 0.4px;
  }
}
</style>
