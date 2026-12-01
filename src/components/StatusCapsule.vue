<template>
  <div class="status-capsule">
    <div class="title">
      <div class="avatar" @click="openPreview" title="点击查看大图">
        <img :src="avatarUrl" alt="头像" />
      </div>
      <heartbeat
        theme="two-tone"
        size="24"
        :fill="heartFill"
        :class="{ 'heart-live': data && data.status === 'alive' }"
      />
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

      <!-- 已故 -->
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
        <!-- 忌日倒计时：进入纪念范围后显示 -->
        <div v-if="anniversaryCountdown" class="status-item">
          <span class="label">纪念</span>
          <span class="value">{{ anniversaryCountdownText }}</span>
        </div>
        <div class="status-item">
          <span class="label">原因</span>
          <span class="value reason">{{ data.death_reason }}</span>
        </div>
      </template>
    </div>

    <!-- 头像放大预览：Teleport 到 body，全屏遮罩，点击关闭 -->
    <Teleport to="body">
      <Transition name="preview-fade">
        <div v-if="previewVisible" class="avatar-preview-mask" @click="closePreview">
          <img :src="avatarUrl" alt="头像大图" @click.stop />
          <div class="preview-close" @click="closePreview">×</div>
        </div>
      </Transition>
    </Teleport>
  </div>
</template>

<script setup>
import Heartbeat from "@icon-park/vue-next/es/icons/Heartbeat";
import { ElProgress } from "element-plus/es/components/progress/index";
import "element-plus/es/components/progress/style/css";
import { mainStore } from "@/store";

const store = mainStore();
const data = computed(() => store.statusData);

// 头像：项目根目录照片（复制到 public/images/avatar.jpg 作为静态资源）
const avatarUrl = "/images/avatar.jpg";
const previewVisible = ref(false);
const openPreview = () => {
  previewVisible.value = true;
};
const closePreview = () => {
  previewVisible.value = false;
};

const statusText = computed(() => {
  if (!data.value) return "";
  return data.value.status === "alive" ? "活着" : "已故";
});

const statusColor = computed(() => {
  if (!data.value) return "#efefef";
  return data.value.status === "alive" ? "#67c23a" : "#f56c6c";
});

// 心形图标颜色：存活红色，已故保持默认灰
const heartFill = computed(() =>
  data.value && data.value.status === "alive"
    ? ["#ff4d4f", "#ff4d4f"]
    : ["#333", "#2f88ff"]
);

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

// 已故：忌日倒计时
// 纪念范围随去世年份变化：1 年→7 天，3 年→3 天，7 年+→1 天
// 忌日 = 去世日期的月日，每年一次
const anniversaryData = computed(() => {
  if (!data.value || data.value.status !== "alive" || !data.value.death_date) return null;
  const death = new Date(data.value.death_date);
  const today = new Date(now.value);

  // 计算已故年数
  let yearsSinceDeath = today.getFullYear() - death.getFullYear();
  if (today.getMonth() < death.getMonth() ||
      (today.getMonth() === death.getMonth() && today.getDate() < death.getDate())) {
    yearsSinceDeath--;
  }
  yearsSinceDeath = Math.max(0, yearsSinceDeath);

  // 根据年数确定纪念范围
  let memorialRange;
  if (yearsSinceDeath >= 7) memorialRange = 1;
  else if (yearsSinceDeath >= 3) memorialRange = 3;
  else memorialRange = 7;

  // 今年的忌日
  const thisYearAnniversary = new Date(today.getFullYear(), death.getMonth(), death.getDate());
  let nextAnniversary;
  if (thisYearAnniversary >= today) {
    nextAnniversary = thisYearAnniversary;
  } else {
    nextAnniversary = new Date(today.getFullYear() + 1, death.getMonth(), death.getDate());
  }

  const diffMs = nextAnniversary.getTime() - today.getTime();
  const diffDays = Math.ceil(diffMs / (24 * 60 * 60 * 1000));

  return { days: diffDays, total: diffMs, range: memorialRange, years: yearsSinceDeath };
});

const anniversaryCountdown = computed(() => {
  const d = anniversaryData.value;
  if (!d || d.days > d.range) return null;
  return { days: d.days, total: d.total, range: d.range };
});

const anniversaryCountdownText = computed(() => {
  const c = anniversaryCountdown.value;
  if (!c) return "";
  if (c.days <= 0) return "今天";
  if (c.days === 1) return "明天";
  return `${c.days}天`;
});

const anniversaryProgress = computed(() => {
  const c = anniversaryCountdown.value;
  if (!c) return 100;
  const maxMs = c.range * 24 * 60 * 60 * 1000;
  const remaining = Math.min(c.total, maxMs);
  return Math.max(0, Math.min(100, Math.round((remaining / maxMs) * 100)));
});

const anniversaryProgressColor = computed(() => {
  const p = anniversaryProgress.value;
  if (p > 50) return "#67c23a";
  if (p > 20) return "#e6a23c";
  return "#f56c6c";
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
  // ESC 关闭头像放大预览
  window.addEventListener("keydown", onKeydown);
});

onBeforeUnmount(() => {
  if (timer) clearInterval(timer);
  window.removeEventListener("keydown", onKeydown);
});

const onKeydown = (e) => {
  if (e.key === "Escape") closePreview();
};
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

    .avatar {
      width: 34px;
      height: 34px;
      border-radius: 50%;
      overflow: hidden;
      flex-shrink: 0;
      cursor: pointer;
      border: 2px solid rgb(255 255 255 / 30%);
      box-shadow: 0 2px 8px rgb(0 0 0 / 30%);
      transition: transform 0.2s ease, box-shadow 0.2s ease;

      &:hover {
        transform: scale(1.08);
        box-shadow: 0 4px 12px rgb(0 0 0 / 40%);
      }

      img {
        width: 100%;
        height: 100%;
        object-fit: cover;
        display: block;
      }
    }

    .i-icon {
      display: flex;
      justify-content: center;
      align-items: center;
      margin-right: 6px;

      // 存活时：心形跳动
      &.heart-live {
        :deep(svg) {
          animation: heart-beat 1s ease-in-out infinite;
          transform-origin: center;
        }
      }
    }
  }

  @keyframes heart-beat {
    0%,
    100% {
      transform: scale(1);
    }
    14% {
      transform: scale(1.25);
    }
    28% {
      transform: scale(1);
    }
    42% {
      transform: scale(1.25);
    }
    70% {
      transform: scale(1);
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

<style lang="scss">
/* 头像放大预览遮罩（Teleport 到 body，需全局样式） */
.avatar-preview-mask {
  position: fixed;
  inset: 0;
  z-index: 9999;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgb(0 0 0 / 82%);
  backdrop-filter: blur(6px);
  cursor: zoom-out;

  img {
    max-width: 86vw;
    max-height: 86vh;
    border-radius: 10px;
    box-shadow: 0 12px 48px rgb(0 0 0 / 60%);
    object-fit: contain;
  }

  .preview-close {
    position: absolute;
    top: 18px;
    right: 24px;
    width: 40px;
    height: 40px;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 32px;
    line-height: 1;
    color: rgb(255 255 255 / 80%);
    cursor: pointer;
    border-radius: 50%;
    background: rgb(255 255 255 / 10%);
    transition: background 0.2s, color 0.2s;

    &:hover {
      background: rgb(255 255 255 / 22%);
      color: #fff;
    }
  }
}

/* 放大预览淡入淡出 */
.preview-fade-enter-active,
.preview-fade-leave-active {
  transition: opacity 0.2s ease;
}
.preview-fade-enter-from,
.preview-fade-leave-to {
  opacity: 0;
}
</style>