import { h, ref } from "vue";
import SpaCandle from "@icon-park/vue-next/es/icons/SpaCandle";
import { ElMessage } from "element-plus/es/components/message/index";
import dayjs from "dayjs";
import solarlunar from "solarlunar";

// 时钟
export const getCurrentTime = () => {
  const time = new Date();
  const year = time.getFullYear();
  const month = String(time.getMonth() + 1).padStart(2, "0");
  const day = String(time.getDate()).padStart(2, "0");
  const hour = String(time.getHours()).padStart(2, "0");
  const minute = String(time.getMinutes()).padStart(2, "0");
  const second = String(time.getSeconds()).padStart(2, "0");
  const weekday = ["星期日", "星期一", "星期二", "星期三", "星期四", "星期五", "星期六"];

  return {
    year,
    month,
    day,
    hour,
    minute,
    second,
    weekday: weekday[time.getDay()],
  };
};

// 时光胶囊
export const getTimeCapsule = () => {
  const now = dayjs();
  const dayText = {
    day: "今日",
    week: "本周",
    month: "本月",
    year: "今年",
  };

  /**
   * 计算时间差
   * @param {String} unit 时间单位：day/week/month/year
   */
  const getDifference = (unit) => {
    const diffUnit = unit === "day" ? "hour" : "day";
    const start = now.startOf(unit);
    const end = now.endOf(unit);
    const total = end.diff(start, diffUnit) + 1;
    let passed = now.diff(start, diffUnit);

    // dayjs 默认周起始是周日，这里改为周一开始计算
    if (unit === "week") {
      passed = (passed + 6) % 7;
    }

    const remaining = total - passed;
    const percentage = (passed / total) * 100;

    return {
      name: dayText[unit],
      total,
      passed,
      remaining,
      percentage: percentage.toFixed(2),
    };
  };

  return {
    day: getDifference("day"),
    week: getDifference("week"),
    month: getDifference("month"),
    year: getDifference("year"),
  };
};

// 默哀模式
const anniversaries = {
  "4.4": "清明节",
  "5.12": "汶川大地震纪念日",
  "12.13": "南京大屠杀死难者国家公祭日",
};

// 动态死亡纪念日（来自生命状态），格式：{ "M.D": { name, year } }
const deathAnniversaries = {};

// 死亡纪念日注册版本号：注册后递增，用于触发节日灯笼重新计算（忌日优先）
const memorialVersion = ref(0);

// 注册死亡纪念日：根据死亡日期，往后每年的同月同日都是一个周年纪念日
export const registerDeathAnniversary = (deathDate, name = "") => {
  if (!deathDate) return;
  const d = new Date(deathDate);
  if (Number.isNaN(d.getTime())) return;
  const key = `${d.getMonth() + 1}.${d.getDate()}`;
  deathAnniversaries[key] = {
    deathDate: d,
    name,
  };
  memorialVersion.value += 1;
};

// 获取死亡纪念日注册版本号（供响应式依赖使用）
export const getMemorialVersion = () => memorialVersion.value;

// 计算已故几年（截至今天）
const calcDeathYears = (deathDate) => {
  const now = new Date();
  const d = new Date(deathDate);
  let years = now.getFullYear() - d.getFullYear();
  // 未到当年忌日则减一
  if (
    now.getMonth() < d.getMonth() ||
    (now.getMonth() === d.getMonth() && now.getDate() < d.getDate())
  ) {
    years -= 1;
  }
  return years;
};

// 判断某天（"M.D" 格式）是否为忌日/纪念日（固定纪念日或死亡纪念日）
const isMemorialDay = (key) =>
  Object.prototype.hasOwnProperty.call(anniversaries, key) ||
  Object.prototype.hasOwnProperty.call(deathAnniversaries, key);

// 判断「今天」是否为死亡忌日（来自生命状态接口的 death_date 注册的纪念日）
// 返回该忌日信息 { name, years }，非忌日返回 null
export const getDeathAnniversaryToday = () => {
  const now = new Date();
  const key = `${now.getMonth() + 1}.${now.getDate()}`;
  if (!Object.prototype.hasOwnProperty.call(deathAnniversaries, key)) return null;
  const { deathDate, name } = deathAnniversaries[key];
  return {
    name,
    years: calcDeathYears(deathDate),
  };
};

// 在页面注入灰色滤镜（默哀）
export const applyMemorialGray = () => {
  if (!document.getElementById("memorial-gray-style")) {
    const gray = document.createElement("style");
    gray.id = "memorial-gray-style";
    gray.innerHTML = "html{filter: grayscale(100%)}";
    document.head.appendChild(gray);
  }
};

export const checkDays = () => {
  const myDate = new Date();
  const mon = myDate.getMonth() + 1;
  const date = myDate.getDate();
  const key = `${mon}.${date}`;

  let message = "";
  let shouldGray = false;

  // 固定纪念日
  if (Object.prototype.hasOwnProperty.call(anniversaries, key)) {
    message = `今天是${anniversaries[key]}`;
    shouldGray = true;
  }
  // 死亡周年纪念日
  if (Object.prototype.hasOwnProperty.call(deathAnniversaries, key)) {
    const { deathDate, name } = deathAnniversaries[key];
    const years = calcDeathYears(deathDate);
    const who = name ? `${name}逝世` : "逝世";
    const yearText = years > 0 ? `${years}周年` : "忌日";
    message = message
      ? `${message}；${who}${yearText}`
      : `今天是${who}${yearText}纪念日`;
    shouldGray = true;
  }

  if (!shouldGray) return;

  applyMemorialGray();

  ElMessage({
    message,
    duration: 14000,
    icon: h(SpaCandle, { theme: "filled", fill: "#efefef" }),
  });
};


// 节日红灯笼：返回当前是否处于挂灯笼的节日，以及左右灯笼文字
// 春节（正月初一）、国庆（10.1）、元旦（1.1）、中秋（八月十五）
// 若当天为忌日（默哀日），优先进入默哀，不挂灯笼
export const getFestivalLantern = () => {
  const now = new Date();
  const mon = now.getMonth() + 1;
  const date = now.getDate();
  const key = `${mon}.${date}`;

  // 忌日优先：默哀日不挂红灯笼
  if (isMemorialDay(key)) {
    return { active: false, left: "", right: "" };
  }

  // 固定阳历节日
  const solarFestivals = {
    "1.1": { left: "元", right: "旦" },
    "10.1": { left: "国", right: "庆" },
  };

  if (Object.prototype.hasOwnProperty.call(solarFestivals, key)) {
    return { active: true, ...solarFestivals[key] };
  }

  // 农历节日（春节、中秋）
  try {
    const lunar = solarlunar.solar2lunar(now.getFullYear(), mon, date);
    // 正月初一 = 春节
    if (lunar && lunar.lMonth === 1 && lunar.lDay === 1) {
      return { active: true, left: "春", right: "节" };
    }
    // 八月十五 = 中秋
    if (lunar && lunar.lMonth === 8 && lunar.lDay === 15) {
      return { active: true, left: "中", right: "秋" };
    }
  } catch {
    // 农历计算失败时忽略，不影响其它逻辑
  }

  return { active: false, left: "", right: "" };
};

// 建站日期统计
export const siteDateStatistics = (startDate) => {
  if (!(startDate instanceof Date) || Number.isNaN(startDate.getTime())) return "";

  const currentDate = new Date();
  let years = currentDate.getFullYear() - startDate.getFullYear();
  let months = currentDate.getMonth() - startDate.getMonth();
  let days = currentDate.getDate() - startDate.getDate();

  if (days < 0) {
    months--;
    const lastMonth = new Date(currentDate.getFullYear(), currentDate.getMonth(), 0);
    days += lastMonth.getDate();
  }

  if (months < 0) {
    years--;
    months += 12;
  }

  return `本站已经苟活了 ${years} 年 ${months} 月 ${days} 天`;
};
