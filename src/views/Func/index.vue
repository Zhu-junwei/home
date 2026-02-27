<template>
  <div :class="[store.mobileFuncState ? 'function mobile' : 'function']">
    <ElRow :gutter="20">
      <ElCol :span="12">
        <div class="left">
          <Hitokoto />
        </div>
      </ElCol>

      <ElCol :span="12">
        <div class="right cards" @click="openYearOverview">
          <div class="time">
            <div class="date">
              <span>{{ currentTime.year }} 年</span>
              <span>{{ currentTime.month }} 月</span>
              <span>{{ currentTime.day }} 日</span>
              <span class="sm-hidden">{{ currentTime.weekday }}</span>
            </div>
            <div class="text">
              <span>{{ currentTime.hour }}:{{ currentTime.minute }}:{{ currentTime.second }}</span>
            </div>
          </div>
        </div>
      </ElCol>
    </ElRow>
  </div>
</template>

<script setup>
import { getCurrentTime } from "@/utils/getTime";
import { mainStore } from "@/store";
import Hitokoto from "@/components/Hitokoto.vue";
import { ElRow } from "element-plus/es/components/row/index";
import { ElCol } from "element-plus/es/components/col/index";
import "element-plus/es/components/row/style/css";
import "element-plus/es/components/col/style/css";

const store = mainStore();

const currentTime = ref({});
const nowDate = ref(new Date());
const timeInterval = ref(null);

const updateTimeData = () => {
  nowDate.value = new Date();
  currentTime.value = getCurrentTime();
};

const openYearOverview = () => {
  store.calendarFocusYear = nowDate.value.getFullYear();
  store.boxContentType = "calendar";
  store.boxOpenState = true;
};

onMounted(() => {
  updateTimeData();
  timeInterval.value = setInterval(updateTimeData, 1000);
});

onBeforeUnmount(() => {
  clearInterval(timeInterval.value);
});
</script>

<style lang="scss" scoped>
.function {
  height: 165px;
  display: flex;
  flex-direction: row;
  align-items: center;
  justify-content: space-between;

  &.mobile {
    .el-row {
      .el-col {
        &:nth-of-type(1) {
          display: contents;
        }

        &:nth-of-type(2) {
          display: none;
        }
      }
    }
  }

  .el-row {
    height: 100%;
    width: 100%;
    margin: 0 !important;

    .el-col {
      &:nth-of-type(1) {
        padding-left: 0 !important;
      }

      &:nth-of-type(2) {
        padding-right: 0 !important;
      }

      @media (max-width: 910px) {
        &:nth-of-type(1) {
          display: none;
        }

        &:nth-of-type(2) {
          padding: 0 !important;
          flex: none;
          max-width: none;
          width: 100%;
        }
      }
    }

    .left,
    .right {
      width: 100%;
      height: 165px;
    }

    .right {
      position: relative;
      overflow: hidden;
      cursor: pointer;
      animation: fade 0.5s;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 10px 12px;

      .time {
        font-size: 1.1rem;
        text-align: center;

        .date {
          text-overflow: ellipsis;
          overflow-x: hidden;
          white-space: nowrap;
        }

        .text {
          margin-top: 18px;
          font-size: 3.25rem;
          letter-spacing: 2px;
          font-family: "Rajdhani", sans-serif;
          font-variant-numeric: tabular-nums;
        }
      }
    }
  }
}
</style>
