import { h } from "vue";
import SpaCandle from "@icon-park/vue-next/es/icons/SpaCandle";
import { ElMessage } from "element-plus/es/components/message/index";
import dayjs from "dayjs";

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
  "7.7": "中国人民抗日战争纪念日",
  "9.18": "九一八事变纪念日",
  "12.13": "南京大屠杀死难者国家公祭日",
};

export const checkDays = () => {
  const myDate = new Date();
  const mon = myDate.getMonth() + 1;
  const date = myDate.getDate();
  const key = `${mon}.${date}`;

  if (Object.prototype.hasOwnProperty.call(anniversaries, key)) {
    const message = `今天是${anniversaries[key]}`;

    if (!document.getElementById("memorial-gray-style")) {
      const gray = document.createElement("style");
      gray.id = "memorial-gray-style";
      gray.innerHTML = "html{filter: grayscale(100%)}";
      document.head.appendChild(gray);
    }

    ElMessage({
      message,
      duration: 14000,
      icon: h(SpaCandle, { theme: "filled", fill: "#efefef" }),
    });
  }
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
