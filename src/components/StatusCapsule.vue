<template>
  <div class="status-capsule">
    <div class="title">
      <heartbeat theme="two-tone" size="24" />
      <span>生命状态</span>
    </div>
    <div v-if="data" class="all-status">
      <div class="status-item">
        <span class="label">姓名</span>
        <span class="value">{{ data.name }}</span>
      </div>
      <div class="status-item">
        <span class="label">出生日期</span>
        <span class="value">{{ data.birth_date }}</span>
      </div>
      <div class="status-item">
        <span class="label">农历</span>
        <span class="value">{{ data.birth_lunar }}</span>
      </div>
      <div class="status-item">
        <span class="label">状态</span>
        <span class="value" :style="{ color: statusColor }">{{ statusText }}</span>
      </div>

      <!-- 存活：倒计时 -->
      <template v-if="data.status === 'alive'">
        <div class="status-item">
          <span class="label">上次签到</span>
          <span class="value">{{ formatDateTime(data.last_checkin) }}</span>
        </div>
        <div class="capsule-item">
          <div class="item-title">
            <span>距上次</span>
            <span class="remaining">{{ countdownText }}</span>
          </div>
          <el-progress
            :text-inside="true"
            :stroke-width="20"
            :percentage="countdownProgress"
            :color="progressColor"
          />
        </div>
      </template>

      <!-- 已故：仅显示天数 -->
      <template v-else>
        <div class="status-item">
          <span class="label">去世日期</span>
          <span class="value">{{ data.death_date }}</span>
        </div>
        <div class="status-item">
          <span class="label">享年</span>
          <span class="value">{{ data.age_at_death }} 岁</span>
        </div>
        <div class="status-item">
          <span class="label">已故天数</span>
          <span class="value">{{ deathDays }} 天</span>
        </div>
        <div class="status-item">
          <span class="label">原因</span>
          <span class="value reason">{{ data.death_reason }}</span>
        </div>
      </template>
    </div>
  </div>
</template>

<script setup>
import Heartbeat from "@icon-park/vue-next/es/icons/Heartbeat";
import { ElProgress } from "element-plus/es/components/progress/index";
import "element-plus/es/components/progress/style/css";
import { mainStore } from "@/store";

const store = mainStore();
const data = computed(() => store.statusData);

const statusText = computed(() => {
  if (!data.value) return "";
  return data.value.status === "alive" ? "活着" : "已故";
});

const statusColor = computed(() => {
  if (!data.value) return "#efefef";
  return data.value.status === "alive" ? "#67c23a" : "#f56c6c";
});

// 存活时：剩余时间占比，随上次签到后时间流逝从 100% 递减
// 用「当前时间」作为响应式依赖，每分钟更新一次（不做秒级实时跳动）
const now = ref(Date.now());
let timer = null;

const countdown = computed(() => {
  if (!data.value || data.value.status !== "alive") return { days: 0, hours: 0, minutes: 0, total: 0 };
  const lastCheckin = new Date(data.value.last_checkin).getTime();
  const maxMs = (data.value.max_days || 7) * 24 * 60 * 60 * 1000;
  const threshold = lastCheckin + maxMs;
  let remaining = threshold - now.value;
  if (remaining <= 0) return { days: 0, hours: 0, minutes: 0, total: 0 };
  const total = remaining;
  const days = Math.floor(remaining / (24 * 60 * 60 * 1000));
  remaining %= (24 * 60 * 60 * 1000);
  const hours = Math.floor(remaining / (60 * 60 * 1000));
  remaining %= (60 * 60 * 1000);
  const minutes = Math.floor(remaining / (60 * 1000));
  return { days, hours, minutes, total };
});

const countdownText = computed(() => {
  const c = countdown.value;
  if (c.days > 0) return `剩余 ${c.days} 天 ${c.hours} 小时`;
  if (c.hours > 0) return `剩余 ${c.hours} 小时 ${c.minutes} 分钟`;
  return `剩余 ${c.minutes} 分钟`;
});

const countdownProgress = computed(() => {
  if (!data.value || data.value.status !== "alive") return 100;
  const maxMs = (data.value.max_days || 7) * 24 * 60 * 60 * 1000;
  const remaining = countdown.value.total;
  // 剩余时间占比，百分比取整，不显示小数
  return Math.max(0, Math.min(100, Math.round((remaining / maxMs) * 100)));
});

const progressColor = computed(() => {
  const p = countdownProgress.value;
  if (p > 50) return "#67c23a";
  if (p > 20) return "#e6a23c";
  return "#f56c6c";
});

// 已故：计算已故天数
const deathDays = computed(() => {
  if (!data.value || data.value.status !== "alive" || !data.value.death_date) return 0;
  const death = new Date(data.value.death_date);
  const today = new Date();
  const diff = Math.floor((today - death) / (24 * 60 * 60 * 1000));
  return Math.max(0, diff);
});

const formatDateTime = (iso) => {
  if (!iso) return "";
  try {
    const d = new Date(iso);
    const pad = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  } catch {
    return iso;
  }
};

onMounted(() => {
  // 每分钟刷新一次当前时间，让百分比/剩余时间平滑递减，不做秒级跳动
  timer = setInterval(() => {
    now.value = Date.now();
  }, 60 * 1000);
});

onBeforeUnmount(() => {
  if (timer) clearInterval(timer);
});
</script>

<style lang="scss" scoped>
.status-capsule {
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

  .all-status {
    .status-item {
      display: flex;
      flex-direction: row;
      align-items: center;
      justify-content: space-between;
      padding: 0.6rem 0;
      border-bottom: 1px solid rgb(255 255 255 / 8%);

      .label {
        opacity: 0.6;
        font-size: 0.9rem;
      }

      .value {
        font-size: 0.95rem;
        font-family: "Rajdhani", sans-serif;
        font-variant-numeric: tabular-nums;
      }

      &.reason {
        flex-direction: column;
        align-items: flex-start;
        gap: 4px;

        .value {
          font-size: 0.85rem;
          opacity: 0.85;
          line-height: 1.5;
        }
      }
    }

    .capsule-item {
      margin-top: 1rem;
      margin-bottom: 1rem;

      .item-title {
        display: flex;
        flex-direction: row;
        align-items: center;
        justify-content: space-between;
        margin: 0 0 0.5rem;
        font-size: 0.9rem;

        .remaining {
          opacity: 0.6;
          font-size: 0.85rem;
          font-style: oblique;
          font-family: "Rajdhani", sans-serif;
          font-variant-numeric: tabular-nums;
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