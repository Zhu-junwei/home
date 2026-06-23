<template>
  <div
    ref="calendarRef"
    :class="['year-calendar', { 'six-cols': calendarColumns === 6 }]"
  >
    <div class="title">
      <div class="year-switch">
        <button type="button" class="year-btn" @click="goPrevYear">{{ labels.prevYear }}</button>
        <button type="button" class="year-btn" @click="goNextYear">{{ labels.nextYear }}</button>
        <button
          v-if="!isViewingCurrentYear"
          type="button"
          class="year-btn year-btn-current"
          @click="backToCurrentYear"
        >
          {{ labels.currentYear }}
        </button>
      </div>
      <div class="year-center">
        <div class="year-main">{{ displayYear }}</div>
        <div class="year-sub">{{ yearMetaText }}</div>
      </div>
    </div>

    <div class="calendar-scroll">
      <div class="year-grid">
        <section
          v-for="month in displayedMonths"
          :key="month.month"
          class="month-card"
        >
          <div class="month-title">
            {{ month.label }}
          </div>
          <div class="week-row">
            <span v-for="week in weekNames" :key="week">{{ week }}</span>
          </div>
          <div class="day-grid">
            <div
              v-for="(cell, idx) in month.cells"
              :key="idx"
              :class="[
                'day',
                {
                  empty: !cell,
                  today: cell?.isToday,
                  holiday: cell?.isHoliday,
                  term: cell?.isTerm,
                  'rest-day': cell?.showRestTag,
                  'rest-highlight': cell?.isRestDay,
                },
              ]"
              @mouseenter="onDayMouseEnter(cell, $event)"
              @mousemove="onDayMouseMove($event)"
              @mouseleave="clearDayHover"
              @click="onDayClick(cell, $event)"
            >
              <template v-if="cell">
                <span class="day-num">{{ cell.day }}</span>
                <span v-if="cell.showRestTag" class="status-tag rest-tag">{{ labels.restMark }}</span>
                <span v-else-if="cell.isWorkdayOnWeekend" class="status-tag work-tag">{{
                  labels.workMark
                }}</span>
                <span class="day-label">{{ cell.displayText }}</span>
              </template>
            </div>
          </div>
        </section>
      </div>
    </div>

    <div
      v-if="hoverDetail.visible && hoverDetail.data"
      ref="detailCardRef"
      :class="['detail-popover', { mobile: isTouchMode }]"
      :style="detailPopoverStyle"
      @click.stop
    >
      <button v-if="isTouchMode" type="button" class="detail-close" @click.stop="clearDayHover">关闭</button>
      <div class="detail-head">
        <span class="lunar-head">{{ hoverDetail.data.lunarShort }}</span>
        <span class="date-head">{{ hoverDetail.data.date }}</span>
        <span class="week">{{ hoverDetail.data.week }}</span>
      </div>
      <div class="detail-main">
        <div class="detail-col left-col">
          <div class="detail-row detail-distance">
            <span class="k">{{ labels.detailDistance }}</span>
            <span class="v">{{ hoverDetail.data.distance }}</span>
          </div>
          <div class="detail-row detail-ganzhi">
            <span class="k">{{ labels.detailGanzhi }}</span>
            <span class="v">{{ hoverDetail.data.ganzhi }}</span>
          </div>
          <div v-if="hoverDetail.data.tags.length" class="detail-row detail-fest">
            <span class="k">{{ labels.detailFest }}</span>
            <span class="v">{{ hoverDetail.data.tags.join(" / ") }}</span>
          </div>
        </div>
        <div class="detail-col right-col">
          <div class="detail-row detail-animal">
            <span class="k">{{ labels.detailAnimal }}</span>
            <span class="v">{{ hoverDetail.data.animal }}</span>
          </div>
          <div class="detail-row detail-constellation">
            <span class="k">{{ labels.detailConstellation }}</span>
            <span class="v">{{ hoverDetail.data.xingzuo }}</span>
          </div>
        </div>
      </div>
      <div class="detail-row detail-yi">
        <span class="k">{{ labels.detailYi }}</span>
        <span class="v">{{ hoverDetail.data.yi }}</span>
      </div>
      <div class="detail-row detail-ji">
        <span class="k">{{ labels.detailJi }}</span>
        <span class="v">{{ hoverDetail.data.ji }}</span>
      </div>
    </div>
  </div>
</template>

<script setup>
import solarlunar from "solarlunar";

const props = defineProps({
  initialYear: {
    type: Number,
    default: null,
  },
});

const labels = {
  prevYear: "上一年",
  nextYear: "下一年",
  currentYear: "回到今年",
  detailDistance: "距离今天：",
  detailLunar: "农历：",
  detailGanzhi: "干支：",
  detailAnimal: "属相：",
  detailConstellation: "星座：",
  detailFest: "节日/节气：",
  detailYi: "宜：",
  detailJi: "忌：",
  none: "无",
  restMark: "休",
  workMark: "班",
  todaySuffix: "是今天",
  distancePrefix: "距今 ",
  daySuffix: " 天",
  pastSuffix: " 天前",
};

const weekNames = ["日", "一", "二", "三", "四", "五", "六"];
const monthLabels = ["1月", "2月", "3月", "4月", "5月", "6月", "7月", "8月", "9月", "10月", "11月", "12月"];

const solarHolidayMap = {
  "1-1": "元旦",
  "5-1": "劳动节",
  "10-1": "国庆节",
};

const lunarHolidayMap = {
  "1-1": "春节",
  "1-15": "元宵",
  "5-5": "端午",
  "7-7": "七夕",
  "8-15": "中秋",
  "9-9": "重阳",
  "12-8": "腊八",
  "12-23": "小年",
};

const now = ref(new Date());
const displayYear = ref(now.value.getFullYear());
const holidayYearMap = ref({});

const calendarRef = ref(null);
const detailCardRef = ref(null);
const calendarColumns = ref(4);

const hoverDetail = ref({
  visible: false,
  x: 0,
  y: 0,
  data: null,
});
const isTouchMode = ref(false);

let timer = null;
let detailBuildToken = 0;
let solarClassCache = null;
let solarClassPromise = null;
let calendarResizeObserver = null;
const holidayInFlight = new Map();
const HOLIDAY_CACHE_PREFIX = "year-calendar-holiday-cache-v1:";

const pad = (val) => String(val).padStart(2, "0");
const currentYear = computed(() => now.value.getFullYear());
const isViewingCurrentYear = computed(() => displayYear.value === currentYear.value);
const yearMetaText = computed(() => {
  const lunar = solarlunar.solar2lunar(displayYear.value, 7, 1);
  return `${lunar.gzYear}年 ${lunar.animal}`;
});
const detailPopoverStyle = computed(() =>
  isTouchMode.value ? {} : { left: `${hoverDetail.value.x}px`, top: `${hoverDetail.value.y}px` },
);

const calcDayDistance = (year, month, day) => {
  const targetUTC = Date.UTC(year, month - 1, day);
  const nowUTC = Date.UTC(now.value.getFullYear(), now.value.getMonth(), now.value.getDate());
  return Math.round((targetUTC - nowUTC) / 86400000);
};

const getDistanceOnlyText = (year, month, day) => {
  const diff = calcDayDistance(year, month, day);
  if (diff === 0) return "今天";
  if (diff > 0) return `距今 ${diff} 天`;
  return `${Math.abs(diff)} 天前`;
};

const isWeekend = (year, monthIndex, day) => {
  const weekDay = new Date(year, monthIndex, day).getDay();
  return weekDay === 0 || weekDay === 6;
};

const getApiRestState = (dateText) => {
  const apiDay = holidayYearMap.value[dateText];
  if (!apiDay || typeof apiDay.holiday !== "boolean") return null;
  return apiDay.holiday;
};

const getHolidayCacheKey = (year) => `${HOLIDAY_CACHE_PREFIX}${year}`;

const readHolidayCache = (year) => {
  try {
    const raw = window.localStorage.getItem(getHolidayCacheKey(year));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;
    return parsed;
  } catch {
    return null;
  }
};

const writeHolidayCache = (year, data) => {
  try {
    window.localStorage.setItem(getHolidayCacheKey(year), JSON.stringify(data));
  } catch {
    // ignore storage quota / private mode errors
  }
};

const loadHolidayYear = async (year) => {
  const cached = readHolidayCache(year);
  if (cached) {
    holidayYearMap.value = cached;
    return;
  }

  if (holidayInFlight.has(year)) {
    holidayYearMap.value = await holidayInFlight.get(year);
    return;
  }

  const request = (async () => {
    try {
      const response = await fetch(`https://timor.tech/api/holiday/year/${year}`);
      if (!response.ok) throw new Error(`status ${response.status}`);
      const data = await response.json();
      if (data?.code !== 0 || typeof data?.holiday !== "object" || !data.holiday) {
        throw new Error("invalid holiday payload");
      }

      const nextMap = {};
      Object.values(data.holiday).forEach((item) => {
        if (item?.date) nextMap[item.date] = item;
      });
      writeHolidayCache(year, nextMap);
      return nextMap;
    } catch (error) {
      console.warn("[YearCalendar] holiday api fallback to weekend mode:", error);
      return {};
    }
  })();

  holidayInFlight.set(year, request);
  try {
    holidayYearMap.value = await request;
  } finally {
    holidayInFlight.delete(year);
  }
};

const getLunarMonthDayText = (lunar) => {
  const monthRaw = lunar.getMonthInChinese() || "";
  const month = monthRaw.includes("月") ? monthRaw : `${monthRaw}月`;
  return `${month}${lunar.getDayInChinese()}`;
};

const getSolarClass = async () => {
  if (solarClassCache) return solarClassCache;
  if (!solarClassPromise) {
    solarClassPromise = import("lunar-javascript")
      .then((mod) => {
        const solarClass = mod?.Solar || mod?.default?.Solar;
        if (!solarClass) {
          throw new Error("missing Solar from lunar-javascript");
        }
        solarClassCache = solarClass;
        return solarClass;
      })
      .catch((error) => {
        solarClassPromise = null;
        throw error;
      });
  }
  return solarClassPromise;
};

const buildDayDetailFallback = (cell) => {
  const lunarInfo = solarlunar.solar2lunar(cell.year, cell.month, cell.day);
  const tags = [lunarInfo.term, lunarInfo.festival, lunarInfo.lunarFestival].filter(Boolean);
  const week = weekNames[new Date(cell.year, cell.month - 1, cell.day).getDay()];
  return {
    date: cell.dateText,
    week: `星期${week}`,
    lunarShort: `${lunarInfo.monthCn || ""}${lunarInfo.dayCn || ""}`,
    distance: getDistanceOnlyText(cell.year, cell.month, cell.day),
    lunar: `${lunarInfo.gzYear || ""}年${lunarInfo.monthCn || ""}${lunarInfo.dayCn || ""}`,
    ganzhi: `${lunarInfo.gzYear || ""}年${lunarInfo.gzMonth || ""}月${lunarInfo.gzDay || ""}日`,
    animal: lunarInfo.animal || labels.none,
    xingzuo: lunarInfo.astro || labels.none,
    tags,
    yi: labels.none,
    ji: labels.none,
  };
};

const buildDayDetail = async (cell) => {
  try {
    const Solar = await getSolarClass();
    const solar = Solar.fromYmd(cell.year, cell.month, cell.day);
    const lunar = solar.getLunar();
    const tags = [lunar.getJieQi(), ...lunar.getFestivals(), ...lunar.getOtherFestivals()].filter(Boolean);
    const yiList = lunar.getDayYi();
    const jiList = lunar.getDayJi();
    return {
      date: cell.dateText,
      week: `星期${lunar.getWeekInChinese()}`,
      lunarShort: getLunarMonthDayText(lunar),
      distance: getDistanceOnlyText(cell.year, cell.month, cell.day),
      lunar: `${lunar.getYearInChinese()}年${lunar.getMonthInChinese()}${lunar.getDayInChinese()}`,
      ganzhi: `${lunar.getYearInGanZhiExact()}年${lunar.getMonthInGanZhiExact()}月${lunar.getDayInGanZhiExact2()}日`,
      animal: lunar.getYearShengXiaoExact(),
      xingzuo: solar.getXingZuo(),
      tags,
      yi: yiList.length ? yiList.join(" / ") : labels.none,
      ji: jiList.length ? jiList.join(" / ") : labels.none,
    };
  } catch (error) {
    console.warn("[YearCalendar] lunar-javascript load failed, using fallback detail:", error);
    return buildDayDetailFallback(cell);
  }
};

const updateDetailPosition = (event) => {
  const rootRect = calendarRef.value?.getBoundingClientRect();
  if (!rootRect) return;
  const gap = 8;
  const cardWidth = detailCardRef.value?.offsetWidth || 320;
  const cardHeight = detailCardRef.value?.offsetHeight || 220;

  let x = event.clientX - rootRect.left + gap;
  if (x + cardWidth > rootRect.width - 8) {
    x = event.clientX - rootRect.left - cardWidth - gap;
  }

  let y = event.clientY - rootRect.top + gap;
  if (y + cardHeight > rootRect.height - 8) {
    y = event.clientY - rootRect.top - cardHeight - gap;
  }
  if (y < 8) y = 8;

  hoverDetail.value.x = x;
  hoverDetail.value.y = y;
};

const updateInteractionMode = () => {
  const coarsePointer = window.matchMedia("(hover: none), (pointer: coarse)").matches;
  isTouchMode.value = coarsePointer || window.innerWidth <= 760;
};

const updateCalendarColumns = () => {
  const width = calendarRef.value?.clientWidth || window.innerWidth;
  calendarColumns.value = width >= 1500 ? 6 : 4;
};

const handleDocumentClick = (event) => {
  if (!isTouchMode.value || !hoverDetail.value.visible) return;
  const target = event.target;
  if (!(target instanceof Element)) return;
  if (target.closest(".day")) return;
  if (detailCardRef.value?.contains(target)) return;
  clearDayHover();
};

const onDayMouseEnter = async (cell, event) => {
  if (!cell || isTouchMode.value) return;
  const token = ++detailBuildToken;
  const detail = await buildDayDetail(cell);
  if (token !== detailBuildToken || isTouchMode.value) return;
  hoverDetail.value.visible = true;
  hoverDetail.value.data = detail;
  nextTick(() => {
    if (token !== detailBuildToken) return;
    updateDetailPosition(event);
  });
};

const onDayMouseMove = (event) => {
  if (isTouchMode.value || !hoverDetail.value.visible) return;
  updateDetailPosition(event);
};

const onDayClick = async (cell) => {
  if (!cell || !isTouchMode.value) return;
  if (hoverDetail.value.visible && hoverDetail.value.data?.date === cell.dateText) {
    clearDayHover();
    return;
  }
  const token = ++detailBuildToken;
  const detail = await buildDayDetail(cell);
  if (token !== detailBuildToken || !isTouchMode.value) return;
  hoverDetail.value.visible = true;
  hoverDetail.value.data = detail;
};

const clearDayHover = () => {
  detailBuildToken += 1;
  hoverDetail.value.visible = false;
  hoverDetail.value.data = null;
};

const scrollToCurrentMonth = () => {
  if (displayYear.value !== currentYear.value) return;
  nextTick(() => {
    const el = calendarRef.value;
    if (!el) return;
    const container = el.querySelector(".calendar-scroll");
    if (!container) return;
    const cards = container.querySelectorAll(".month-card");
    const target = cards[now.value.getMonth()];
    if (!target) return;
    const cr = container.getBoundingClientRect();
    const tr = target.getBoundingClientRect();
    container.scrollTop += tr.top - cr.top;
  });
};

const scrollToTop = () => {
  nextTick(() => {
    const el = calendarRef.value;
    if (!el) return;
    const container = el.querySelector(".calendar-scroll");
    if (container) container.scrollTop = 0;
  });
};

const goPrevYear = () => {
  displayYear.value -= 1;
  clearDayHover();
};

const goNextYear = () => {
  displayYear.value += 1;
  clearDayHover();
};

const backToCurrentYear = () => {
  displayYear.value = currentYear.value;
  clearDayHover();
};

const getLunarHoliday = (year, month, day, lunarInfo) => {
  const lunarKey = `${lunarInfo.lMonth}-${lunarInfo.lDay}`;
  if (lunarHolidayMap[lunarKey]) return lunarHolidayMap[lunarKey];

  if (lunarInfo.isLeap) return "";

  const tomorrow = new Date(year, month - 1, day + 1);
  const tomorrowLunar = solarlunar.solar2lunar(
    tomorrow.getFullYear(),
    tomorrow.getMonth() + 1,
    tomorrow.getDate(),
  );
  if (tomorrowLunar.lMonth === 1 && tomorrowLunar.lDay === 1) return "除夕";
  return "";
};

const getDisplayText = (lunarInfo, solarHoliday, lunarHoliday) => {
  if (solarHoliday) return solarHoliday;
  if (lunarHoliday) return lunarHoliday;
  if (lunarInfo.isTerm && lunarInfo.term) return lunarInfo.term;
  if (lunarInfo.dayCn === "初一") return lunarInfo.monthCn;
  return lunarInfo.dayCn;
};

const getMonthCells = (year, monthIndex) => {
  const month = monthIndex + 1;
  const firstWeekDay = new Date(year, monthIndex, 1).getDay();
  const daysInMonth = new Date(year, month, 0).getDate();
  const cells = [];

  for (let i = 0; i < firstWeekDay; i += 1) cells.push(null);

  for (let day = 1; day <= daysInMonth; day += 1) {
    const lunarInfo = solarlunar.solar2lunar(year, month, day);
    const solarHoliday = solarHolidayMap[`${month}-${day}`] || "";
    const lunarHoliday = getLunarHoliday(year, month, day, lunarInfo);
    const dateText = `${year}-${pad(month)}-${pad(day)}`;
    const weekend = isWeekend(year, monthIndex, day);
    const apiRestState = getApiRestState(dateText);
    const showRestTag = apiRestState === true;
    const isRestDay = apiRestState === true || (weekend && apiRestState !== false);
    const isWorkdayOnWeekend = weekend && apiRestState === false;
    const isToday =
      day === now.value.getDate() &&
      monthIndex === now.value.getMonth() &&
      year === now.value.getFullYear();

    cells.push({
      year,
      month,
      day,
      dateText,
      isToday,
      isHoliday: Boolean(solarHoliday || lunarHoliday),
      isTerm: Boolean(lunarInfo.isTerm && lunarInfo.term),
      showRestTag,
      isRestDay,
      isWorkdayOnWeekend,
      displayText: getDisplayText(lunarInfo, solarHoliday, lunarHoliday),
    });
  }

  while (cells.length % 7 !== 0) cells.push(null);
  while (cells.length < 42) cells.push(null);
  return cells;
};

const months = computed(() =>
  monthLabels.map((label, idx) => ({
    month: idx + 1,
    label,
    cells: getMonthCells(displayYear.value, idx),
  })),
);
const displayedMonths = computed(() => months.value);

onMounted(async () => {
  if (Number.isInteger(props.initialYear)) {
    displayYear.value = props.initialYear;
  }
  updateInteractionMode();
  updateCalendarColumns();
  scrollToCurrentMonth();
  await loadHolidayYear(displayYear.value);
  scrollToCurrentMonth();
  timer = setInterval(() => {
    now.value = new Date();
  }, 60 * 1000);
  window.addEventListener("resize", updateInteractionMode);
  window.addEventListener("resize", updateCalendarColumns);
  if (typeof ResizeObserver !== "undefined" && calendarRef.value) {
    calendarResizeObserver = new ResizeObserver(() => updateCalendarColumns());
    calendarResizeObserver.observe(calendarRef.value);
  }
  document.addEventListener("click", handleDocumentClick, true);
});

watch(displayYear, async (year) => {
  await loadHolidayYear(year);
  if (year === currentYear.value) {
    scrollToCurrentMonth();
  } else {
    scrollToTop();
  }
});

watch(currentYear, (newYear, oldYear) => {
  if (displayYear.value === oldYear) {
    displayYear.value = newYear;
  }
});

onBeforeUnmount(() => {
  if (timer) clearInterval(timer);
  window.removeEventListener("resize", updateInteractionMode);
  window.removeEventListener("resize", updateCalendarColumns);
  if (calendarResizeObserver) {
    calendarResizeObserver.disconnect();
    calendarResizeObserver = null;
  }
  document.removeEventListener("click", handleDocumentClick, true);
});
</script>

<style lang="scss" scoped>
.year-calendar {
  width: 100%;
  position: relative;
  height: 100%;
  min-height: 0;
  display: flex;
  flex-direction: column;

  .title {
    position: relative;
    z-index: 20;
    display: flex;
    align-items: center;
    justify-content: flex-start;
    gap: 10px;
    margin: 0.2rem 0 0.6rem;
    padding: 0.2rem 10px 0.4rem;
    min-height: 44px;
    border-radius: 8px;
    background: linear-gradient(180deg, rgb(0 0 0 / 36%), rgb(0 0 0 / 22%));
    border: 1px solid rgb(255 255 255 / 10%);
    box-shadow: 0 6px 14px rgb(0 0 0 / 14%);
    backdrop-filter: blur(8px);
    -webkit-backdrop-filter: blur(8px);

    .year-switch {
      display: flex;
      align-items: center;
      gap: 6px;
      z-index: 1;
    }

    .year-btn {
      border: 0;
      border-radius: 5px;
      padding: 3px 8px;
      font-size: 0.72rem;
      color: #fff;
      background: rgb(255 255 255 / 16%);
      cursor: pointer;
      transition: none !important;
    }

    .year-btn-current {
      background: rgb(78 166 255 / 38%);
    }

    .year-center {
      position: absolute;
      left: 50%;
      top: 0;
      transform: translateX(-50%);
      text-align: center;
      pointer-events: none;
      line-height: 1.1;
    }

    .year-main {
      font-size: 1.2rem;
      font-weight: 700;
      letter-spacing: 0.6px;
    }

    .year-sub {
      margin-top: 3px;
      font-size: 0.72rem;
      opacity: 0.82;
    }

  }

  .calendar-scroll {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    overflow-x: hidden;
    scrollbar-gutter: stable;
    padding-right: 2px;
  }

  .detail-popover {
    position: absolute;
    z-index: 1001;
    width: min(400px, calc(100% - 16px));
    border-radius: 10px;
    padding: 10px 11px;
    background: rgb(8 13 22 / 78%);
    border: 1px solid rgb(255 255 255 / 22%);
    box-shadow: 0 10px 28px rgb(0 0 0 / 30%);
    font-size: 0.72rem;
    line-height: 1.55;
    pointer-events: none;

    &.mobile {
      position: fixed;
      left: 50% !important;
      top: auto !important;
      bottom: calc(12px + env(safe-area-inset-bottom));
      transform: translateX(-50%);
      width: min(94vw, 420px);
      z-index: 1200;
      pointer-events: auto;
    }

    .detail-close {
      position: absolute;
      top: 8px;
      right: 8px;
      border: 0;
      border-radius: 5px;
      padding: 1px 8px;
      font-size: 0.68rem;
      color: rgb(255 255 255 / 88%);
      background: rgb(255 255 255 / 12%);
      cursor: pointer;
    }

    .detail-head {
      display: grid;
      grid-template-columns: 1fr auto 1fr;
      align-items: center;
      gap: 6px;
      margin-bottom: 7px;
      padding-bottom: 6px;
      border-bottom: 1px dashed rgb(255 255 255 / 28%);
      font-size: 0.82rem;
      font-weight: 600;

      .lunar-head {
        opacity: 0.86;
        text-align: left;
      }

      .date-head {
        text-align: center;
      }

      .week {
        opacity: 0.86;
        font-weight: 500;
        color: rgb(161 209 255 / 92%);
        text-align: right;
      }
    }

    .detail-main {
      position: relative;
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      column-gap: 10px;
      margin-bottom: 6px;
      padding-bottom: 2px;

      &::after {
        content: "";
        position: absolute;
        left: 50%;
        top: 0;
        bottom: 0;
        border-left: 1px dashed rgb(255 255 255 / 24%);
        transform: translateX(-0.5px);
      }
    }

    .detail-col {
      display: flex;
      flex-direction: column;
      gap: 4px;
      min-width: 0;
    }

    .left-col {
      padding-right: 8px;
    }

    .right-col {
      padding-left: 8px;
    }

    .detail-row {
      display: flex;
      align-items: flex-start;
      gap: 4px;
      color: rgb(255 255 255 / 92%);
      min-width: 0;
      padding: 1px 0;
    }

    .detail-ganzhi .v {
      padding-top: 2px;
      color: #ffd5a8;
    }

    .detail-distance .v {
      color: #dceeff;
    }

    .detail-animal .v {
      color: #c7f0d2;
    }

    .detail-constellation .v {
      color: #c7e3ff;
    }

    .detail-yi {
      margin-top: 6px;
      padding: 2px 4px;
      border-radius: 4px;
      background: rgb(67 160 71 / 16%);
      border-left: 2px solid rgb(67 160 71 / 65%);
    }

    .detail-ji {
      padding: 2px 4px;
      border-radius: 4px;
      background: rgb(229 57 53 / 16%);
      border-left: 2px solid rgb(229 57 53 / 65%);
    }

    .k {
      width: auto;
      min-width: 72px;
      color: rgb(255 255 255 / 72%);
      letter-spacing: 0.2px;
      flex-shrink: 0;
      white-space: nowrap;
    }

    .v {
      min-width: 0;
      word-break: break-word;
    }
  }

  .year-grid {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 12px;
  }

  &.six-cols {
    .year-grid {
      grid-template-columns: repeat(6, minmax(0, 1fr));
    }
  }

  .month-card {
    border-radius: 8px;
    padding: 10px 8px 8px;
    background: rgb(0 0 0 / 22%);
  }

  .month-title {
    font-size: 0.92rem;
    margin-bottom: 8px;
    text-align: center;
    opacity: 0.94;
  }

  .week-row {
    display: grid;
    grid-template-columns: repeat(7, minmax(0, 1fr));
    margin-bottom: 4px;

    span {
      font-size: 0.67rem;
      opacity: 0.58;
      text-align: center;
    }
  }

  .day-grid {
    display: grid;
    grid-template-columns: repeat(7, minmax(0, 1fr));
    gap: 3px;
  }

  .day {
    min-height: 40px;
    border-radius: 5px;
    border: 1px solid transparent;
    display: flex;
    align-items: center;
    justify-content: flex-start;
    flex-direction: column;
    position: relative;
    padding-top: 4px;
    background: rgb(255 255 255 / 5%);
    transition: none !important;

    &:not(.empty) {
      cursor: pointer;
    }

    &:not(.empty):hover {
      border-color: rgb(255 255 255 / 38%);
    }

    &.empty {
      background: transparent;
      border-color: transparent;
    }

    .day-num {
      line-height: 1;
      font-size: 0.78rem;
      opacity: 0.95;
      transition: none !important;
    }

    .day-label {
      margin-top: 3px;
      font-size: 0.58rem;
      line-height: 1.1;
      opacity: 0.85;
      max-width: 100%;
      padding: 0 2px;
      text-align: center;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      transition: none !important;
    }

    &.holiday .day-label {
      color: #ffb2b2;
      opacity: 0.95;
    }

    &.term .day-label {
      color: #ffd28a;
      opacity: 0.95;
    }

    &.rest-day .day-num {
      color: #ffd8b8;
    }

    &.rest-highlight:not(.today) .day-num {
      color: #ffd2a8;
    }

    &.rest-highlight:not(.today) {
      background: rgb(255 188 138 / 18%);

      .day-label {
        color: #ffe4cb;
        opacity: 0.95;
      }
    }

    &.rest-highlight:not(.today):hover {
      background: rgb(255 188 138 / 24%);
    }

    .status-tag {
      position: absolute;
      top: 0;
      right: 0;
      width: 14px;
      height: 14px;
      border-radius: 50%;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      padding: 0;
      font-size: 0.52rem;
      line-height: 1;
      color: #fff;
      transform: translate(30%, -30%) scale(0.9);
      transform-origin: center;
      transition: none !important;
    }

    .rest-tag {
      background: rgb(242 101 101 / 80%);
    }

    .work-tag {
      background: rgb(78 166 255 / 85%);
    }

    &.today {
      background: rgb(64 158 255 / 18%);
      border-color: rgb(64 158 255 / 60%);
      color: #e8f3ff;

      .day-num {
        font-weight: 700;
      }
    }

    &.today:hover {
      border-color: rgb(64 158 255 / 60%);
    }
  }

  @media (max-width: 1180px) {
    .year-grid {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }

  @media (max-width: 760px) {
    .detail-popover.mobile {
      width: min(96vw, 420px);
      padding: 12px 12px 10px;

      .detail-head {
        padding-right: 42px;
      }

      .k {
        min-width: 70px;
      }
    }

    .title {
      margin-bottom: 0.45rem;
      padding: 0.2rem 8px 0.35rem;
      flex-wrap: wrap;
      min-height: auto;
      justify-content: center;

      .year-switch {
        width: 100%;
        justify-content: center;
      }

      .year-center {
        position: static;
        transform: none;
        width: 100%;
        text-align: center;
        pointer-events: auto;
      }

    }

    .year-grid {
      grid-template-columns: repeat(1, minmax(0, 1fr));
    }
  }
}
</style>


