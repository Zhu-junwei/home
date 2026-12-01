<template>
  <div ref="nekoEl" class="oneko" :style="nekoStyle" @click="onPetClick"></div>
</template>

<script setup>
// =====================================================================
// Oneko 组件 · 移植自 adryd325/oneko.js（GPL-3.0 / MIT）
// https://github.com/adryd325/oneko.js
// 一只 32×32 的像素宠物，追着鼠标光标跑，带待机动画，点它爆爱心
// 支持多种形象（猫/狗/Tomoyo/BSD），话术与口吻随形象自动切换
// =====================================================================
import { ref, onMounted, onBeforeUnmount, computed, watch } from "vue";
import { Solar } from "lunar-javascript";
import { getDeathAnniversaryToday } from "@/utils/getTime.js";
import { mainStore } from "@/store";
const store = mainStore();

const props = defineProps({
  // 精灵图 URL（可换成 /oneko/dog.gif 等）
  src: { type: String, default: "/oneko/sakura.gif" },
  // 移动速度
  speed: { type: Number, default: 10 },
  // 精灵图缩放倍数（默认 1 倍 = 32px）
  scale: { type: Number, default: 1 },
  // 宠物类型：sakura/oneko/tora/dog/tomoyo/bsd，用于区分话术口吻
  type: { type: String, default: "sakura" },
  // 点击宠物时是否爆爱心
  heartsEnabled: { type: Boolean, default: true },
  // 是否允许弹出文字气泡（点击与自动说话共用）
  bubbleEnabled: { type: Boolean, default: true },
});

const nekoEl = ref(null);

const SIZE = 32; // 单个精灵格大小

// 响应式样式：src/scale 变化时 Vue 自动重算背景图，无需手动更新 DOM
const nekoStyle = computed(() => ({
  width: `${SIZE * props.scale}px`,
  height: `${SIZE * props.scale}px`,
  backgroundImage: `url(${props.src})`,
  backgroundSize: `${SIZE * 8 * props.scale}px ${SIZE * 4 * props.scale}px`,
}));
let nekoPosX = 0;
let nekoPosY = 0;
let mousePosX = 0;
let mousePosY = 0;
let frameCount = 0;
let idleTime = 0;
let idleAnimation = null;
let idleAnimationFrame = 0;
// 每次入睡时随机生成的「睡眠总时长」（帧数），睡满才自然醒，让睡眠时长随机且更久
let sleepDuration = 0;
let lastFrameTimestamp = 0;
let rafId = null;
// 是否正处于"待机"状态（带滞回，避免在距离临界点反复横跳）
let isIdle = false;
// 上一帧的方向，用于方向切换时减少抖动
let lastDirection = "";
// 抓墙动画：猫贴边时的抓墙动作帧计数与朝向
let scratchWallAnim = null; // 当前抓墙朝向，如 "scratchWallW"，null 表示未抓墙
let scratchWallFrame = 0;
// 方向切换防抖：记录当前锁定的方向，以及已持续帧数，避免单帧方向突变导致「左右乱跳」
let lockedDirection = "";
let lockedFrames = 0;
// 待机最小持续帧数：进入待机后至少保持这么多帧，避免「走路→站立→走路」快速来回切换
let idleMinFrames = 0;
// 惊醒动画剩余帧数：点击睡着的宠物后，先短暂播放警觉帧，再恢复正常
let wakeAlarmFrames = 0;

// 自动自言自语：随机间隔（15~40 秒）触发一次，猫不在睡觉时说话
let autoTalkTimer = null;
let autoTalkTimerId = null;

// 当前正在显示的气泡元素（用于在宠物移动时让气泡跟随）
let activeBubble = null;

// 将 props.type 映射为话术分类键：猫系 / 小狗 / Tomoyo / BSD
function typeKey() {
  const t = props.type || "sakura";
  if (t === "dog") return "dog";
  if (t === "tomoyo") return "tomoyo";
  if (t === "bsd") return "bsd";
  // sakura / oneko / tora 及其他默认归为猫系
  return "cat";
}

// 通用俏皮话（不区分形象，所有宠物共用）
const wittyCommon = [
  "再点我就把你鼠标吃掉！",
  "你再戳我，我就罢工啦！",
  "别闹，我正忙着追光标呢～",
  "点我啦，是不是爱上我啦？",
  "手手拿开，我要睡觉觉！",
  "戳戳戳，我都要被你戳晕啦！",
  "喂喂，鼠标离我远点，痒！",
  "我数着呢，你已经戳我好多下啦！",
  "再戳下去我要变形啦！",
  "别戳了，我的毛都要被你戳乱了！",
  "你是不是想收留我呀？",
  "嘿嘿，被我发现你在这里摸鱼了！",
  "鼠标轻点，我可娇贵着呢～",
  "你再点，我就滚个圈给你看！",
  "我怀疑你在故意逗我～",
  "别闹啦，我还没睡醒呢！",
  "戳我这么多次，总得给点表示吧？",
  "点吧点吧，反正我今天不用干活～",
  "是不是工作太无聊，只能戳我解闷啦？",
  "再点一下，我就……就再让你点一下！",
  "戳我一时爽，一直戳我……也还行！",
  "你的鼠标是不是迷路了？",
  "再戳我就把你电脑关机！",
  "别点了，我要去追蝴蝶了！",
  "你这么喜欢戳，不如去戳键盘？",
  "再点的话，我就装睡给你看！",
  "点我点到天荒地老，我也还是我～",
  "嘿嘿，我今天状态特别好，随你戳！",
  "戳我这么多次，是不是想约我出去玩？",
  "警告！电量不足，请投喂！",
  "你再点，我就跳到你键盘上踩两脚！",
  "别戳啦，我尾巴都要翘到天上去了！",
  "你是不是程序员呀？这么喜欢点鼠标～",
  "点我可以，但不要打扰我打盹哦！",
  "别点啦，我心跳都要被你点乱了！",
  "你以为我是宠物，其实我是你桌面的守护神！",
  "再戳，我就躲进回收站里！",
  "戳我的人运气都不会太差哦～",
  "点我这么多次，你开心就好～",
  "今天摸鱼被我抓到了吧！",
  "再点，我就把你的进度条藏起来！",
  "我是个小可爱，请对我温柔一点！",
  "戳戳戳，你是在给我按摩吗？",
  "点一下，就可以许愿哦～（假的）",
  "你再点，我就真的开始打呼噜了！",
  "别戳了，我脸都要被你戳红了！",
  "你是不是想让我陪你加班？",
  "我今天心情超好，随便你戳！",
  "再点，我就开启隐身模式！",
  "你的手指不累吗？我看着都累～",
  "戳我这么开心，记得把快乐分享给别人呀！",
];

// 各形象专属的俏皮话（拟声词、口吻贴合形象）
const wittyByType = {
  // 猫系：sakura / oneko / tora
  cat: [
    "喵～人家也是有脾气的！",
    "喵呜！本喵可是有尊严的！",
    "你这么喜欢我，不如给我买条小鱼干？",
    "喵喵喵？你是有多闲呀～",
    "本喵今天心情好，饶了你！",
    "点我可以，记得给我带小鱼干！",
    "喵生艰难，还要被你戳……",
    "本喵困了，戳我不如给我盖被子～",
    "你是不是忘了给家里主子买猫粮？",
    "点我点到天荒地老，我也是只猫～",
    "警告！本喵电量不足，请投喂小鱼干！",
    "本喵掐指一算，你今天会摸鱼一整天！",
    "再点，我就使出祖传的喵喵拳！",
    "喵～今天的你，比昨天更爱戳我了！",
    "你这鼠标，比逗猫棒还烦人！",
    "本喵宣布，你是本年度最佳铲屎官！",
    "本喵在线营业，点一下，喵一声！",
    "喵！你今天摸鱼被我抓到了吧！",
    "本喵的梦想是：小鱼干自由！",
    "喵喵拳警告！第三次！",
    "本喵今天心情超好，随便你戳！",
  ],
  // 小狗
  dog: [
    "汪汪！人家也是有脾气的！",
    "汪！本汪可是有尊严的！",
    "你这么喜欢我，不如给我根骨头？",
    "汪汪汪？你是有多闲呀～",
    "本汪今天心情好，饶了你！",
    "点我可以，记得给我带根骨头！",
    "汪生艰难，还要被你戳……",
    "本汪困了，戳我不如给我铺个狗窝～",
    "你是不是忘了给狗狗准备狗粮？",
    "点我点到天荒地老，我也是只狗～",
    "警告！本汪电量不足，请投喂骨头！",
    "本汪掐指一算，你今天会摸鱼一整天！",
    "再点，我就使出祖传的汪汪拳！",
    "汪～今天的你，比昨天更爱戳我了！",
    "你这鼠标，比飞盘还烦人！",
    "本汪宣布，你是本年度最佳铲屎官！",
    "本汪在线营业，点一下，汪一声！",
    "汪！你今天摸鱼被我抓到了吧！",
    "本汪的梦想是：骨头自由！",
    "汪汪拳警告！第三次！",
    "本汪今天心情超好，随便你戳！",
  ],
  // Tomoyo（小女孩）
  tomoyo: [
    "哼～人家也是有脾气的！",
    "呜～我可是有尊严的！",
    "你这么喜欢我，不如给我颗糖果？",
    "诶诶诶？你是有多闲呀～",
    "本小姐今天心情好，饶了你！",
    "点我可以，记得给我带颗糖果！",
    "人生艰难，还要被你戳……",
    "我困啦，戳我不如给我盖被子～",
    "你是不是忘了给小可爱准备零食？",
    "点我点到天荒地老，我也还是我～",
    "警告！本小姐电量不足，请投喂糖果！",
    "本小姐掐指一算，你今天会摸鱼一整天！",
    "再点，我就使出祖传的连环巴掌！",
    "诶～今天的你，比昨天更爱戳我了！",
    "你这鼠标，比作业还烦人！",
    "本小姐宣布，你是本年度最佳铲屎官！",
    "本小姐在线营业，点一下，笑一个！",
    "嘿嘿！你今天摸鱼被我抓到了吧！",
    "本小姐的梦想是：糖果自由！",
    "连环巴掌警告！第三次！",
    "本小姐今天心情超好，随便你戳！",
  ],
  // BSD（小恶魔）
  bsd: [
    "嘿～人家也是有脾气的！",
    "哼哼！我可是有尊严的！",
    "你这么喜欢我，不如给我点能量？",
    "哦？你是有多闲呀～",
    "本尊今天心情好，饶了你！",
    "点我可以，记得给我充点电！",
    "代码都写完了吗？还戳我……",
    "本尊困了，戳我不如让我休眠～",
    "你是不是忘了给系统打补丁？",
    "点我点到天荒地老，我也还是我～",
    "警告！本尊电量不足，请连接电源！",
    "本尊掐指一算，你今天会摸鱼一整天！",
    "再点，我就使出祖传的 fork 攻击！",
    "嘿～今天的你，比昨天更爱戳我了！",
    "你这鼠标，比 segfault 还烦人！",
    "本尊宣布，你是本年度最佳 root！",
    "本尊在线运行，点一下，回一句！",
    "嘿！你今天摸鱼被我抓到了吧！",
    "本尊的梦想是：uptime 100%！",
    "kernel panic 警告！第三次！",
    "本尊今天状态超稳，随便你戳！",
  ],
};

// 获取「俏皮话」池：通用 + 当前形象专属
function getWittyPool() {
  return wittyCommon.concat(wittyByType[typeKey()] || []);
}

// 精灵图坐标表（256×128 = 8列×4行，每格32×32）
const spriteSets = {
  idle: [[-3, -3]],
  alert: [[-7, -3]],
  scratchSelf: [
    [-5, 0],
    [-6, 0],
  ],
  scratchWallN: [
    [0, 0],
    [0, -1],
  ],
  scratchWallS: [
    [-7, -1],
    [-6, -2],
  ],
  scratchWallE: [
    [-2, -2],
    [-2, -3],
  ],
  scratchWallW: [
    [-4, 0],
    [-4, -1],
  ],
  // 动耳朵（睡前前奏第 1 段）：正面蹲坐 + 换耳朵姿势两个姿态，
  // 坐标沿用最初引入该动画时的版本，不是临时编造。
  ear: [
    [-3, -3],
    [-7, 0],
  ],
  tired: [[-3, -2]],
  sleeping: [
    [-2, 0],
    [-2, -1],
  ],
  N: [
    [-1, -2],
    [-1, -3],
  ],
  NE: [
    [0, -2],
    [0, -3],
  ],
  E: [
    [-3, 0],
    [-3, -1],
  ],
  SE: [
    [-5, -1],
    [-5, -2],
  ],
  S: [
    [-6, -3],
    [-7, -2],
  ],
  SW: [
    [-5, -3],
    [-6, -1],
  ],
  W: [
    [-4, -2],
    [-4, -3],
  ],
  NW: [
    [-1, 0],
    [-1, -1],
  ],
};

function setSprite(name, frame) {
  // 空方向（鼠标在猫附近，八方向判定全不满足）时回退到待机帧，避免读到 undefined
  if (!name || !spriteSets[name]) name = "idle";
  const sprite = spriteSets[name][frame % spriteSets[name].length];
  nekoEl.value.style.backgroundPosition = `${sprite[0] * SIZE}px ${sprite[1] * SIZE}px`;
}

function resetIdleAnimation() {
  idleAnimation = null;
  idleAnimationFrame = 0;
}

function idle() {
  idleTime += 1;

  // 待机动画触发：待机约 3 秒（30 帧）后才有概率触发，
  // 概率约 1.5%/帧，让「入睡前奏/挠痒」能自然出现，而不会频繁乱切
  if (
    idleTime > 30 &&
    Math.floor(Math.random() * 66) === 0 &&
    idleAnimation == null
  ) {
    // 待机动画候选：入睡前奏 + 挠痒（scratchSelf），保持原有动画完整。
  // 之前「画面左右/上下移动」的真正原因不是这些帧，而是全局 *:hover 的
  // transition 让 background-position 在两帧之间做补间滑动（见 .oneko 样式）。
  const availableIdleAnimations = ["sleep", "scratchSelf"];
    if (nekoPosX < 32) availableIdleAnimations.push("scratchWallW");
    if (nekoPosY < 32) availableIdleAnimations.push("scratchWallN");
    if (nekoPosX > window.innerWidth - 32) availableIdleAnimations.push("scratchWallE");
    if (nekoPosY > window.innerHeight - 32) availableIdleAnimations.push("scratchWallS");
    // 待机越久越倾向于入睡：idleTime 超过约 6 秒（60 帧）时，入睡权重翻倍
    if (idleTime > 60) availableIdleAnimations.push("sleep");
    idleAnimation =
      availableIdleAnimations[Math.floor(Math.random() * availableIdleAnimations.length)];
    // 若选中入睡，则随机生成本次睡眠总时长：前奏 45 帧（动耳朵→挠痒→打瞌睡）
    // + 睡觉 120~360 帧（约 12~36 秒）。睡满才自然醒，每次时长都不同
    if (idleAnimation === "sleep") {
      sleepDuration = 45 + 120 + Math.floor(Math.random() * 240);
    }
  }

  switch (idleAnimation) {
    // 完整入睡前奏：动耳朵 → 挠痒 → 打瞌睡 → 睡着（四段全保留，不做删减）。
    // 之前「画面左右/上下移动」的根因不是这些帧，而是全局 *:hover 的
    // transition 让 background-position 在两帧之间做补间滑动（见 .oneko 样式）。
    case "sleep": {
      // 樱花猫：动耳朵延长到 30 帧（约 3 秒），循环 6 次，其余形象保持原 10 帧
      const earEnd = props.type === "sakura" ? 30 : 10;
      const preludeEnd = props.type === "sakura" ? 65 : 45;
      if (idleAnimationFrame < earEnd) {
        // 阶段 1：动耳朵（ear 两帧，每 5 帧切换）
        setSprite("ear", Math.floor(idleAnimationFrame / 5));
      } else if (idleAnimationFrame < earEnd + 20) {
        // 阶段 2：挠痒（scratchSelf 两帧，每帧停留 2 拍，约 2 秒）
        setSprite("scratchSelf", Math.floor((idleAnimationFrame - earEnd) / 2));
      } else if (idleAnimationFrame < preludeEnd) {
        // 阶段 3：打瞌睡（tired 单帧，停顿约 1.5 秒）
        setSprite("tired", 0);
      } else if (idleAnimationFrame < sleepDuration) {
        // 阶段 4：睡着（sleeping 两帧交替，每 3 帧切一张，自然的呼吸起伏）
        setSprite("sleeping", Math.floor((idleAnimationFrame - preludeEnd) / 3));
      } else {
        // 睡够本次随机时长后自然醒来
        resetIdleAnimation();
        return;
      }
      break;
    }
    case "scratchWallN":
    case "scratchWallS":
    case "scratchWallE":
    case "scratchWallW":
    case "scratchSelf":
      // 挠痒/抓墙动画：每 2 帧切一张（约 0.2 秒/帧），动作流畅不拖沓
      setSprite(idleAnimation, Math.floor(idleAnimationFrame / 2));
      if (idleAnimationFrame > 11) resetIdleAnimation();
      break;
    default:
      setSprite("idle", 0);
      return;
  }
  idleAnimationFrame += 1;
}

// 点击宠物统一入口：先处理「睡着时被戳醒」，再播放爱心/说话
function onPetClick() {
  // 睡觉（含动耳朵、挠痒、打瞌睡的前奏）时被点击 → 警觉惊醒
  if (isSleeping()) {
    wakeAlarmFrames = 16; // 约 1.6 秒的警觉帧，够看清「被惊醒」的反应
    resetIdleAnimation();
    sleepDuration = 0;
    idleTime = 0;
    isIdle = true; // 保持停住，不要立刻弹起来追鼠标
    idleMinFrames = 8;
  } else {
    // 没在睡觉：清零待机计时，避免点完立刻插入 alert 待机帧
    idleTime = 0;
  }
  explodeHearts();
}

function explodeHearts() {
  const parent = nekoEl.value.parentElement;
  const rect = nekoEl.value.getBoundingClientRect();
  const scrollLeft = window.scrollX || document.documentElement.scrollLeft;
  const scrollTop = window.scrollY || document.documentElement.scrollTop;
  const centerX = rect.left + rect.width / 2 + scrollLeft;
  const centerY = rect.top + rect.height / 2 + scrollTop;

  // 爱心动效受全局开关控制：关掉后点击不再冒爱心
  if (props.heartsEnabled) {
    for (let i = 0; i < 10; i++) {
      const heart = document.createElement("div");
      heart.className = "oneko-heart";
      heart.textContent = "❤";
      const offsetX = (Math.random() - 0.5) * 50;
      const offsetY = (Math.random() - 0.5) * 50;
      heart.style.left = `${centerX + offsetX - 16}px`;
      heart.style.top = `${centerY + offsetY - 16}px`;
      heart.style.transform = `translate(-50%, -50%) rotate(${Math.random() * 360}deg)`;
      parent.appendChild(heart);
      setTimeout(() => parent.removeChild(heart), 1000);
    }
  }

  // 弹字开关关闭时，只惊/只爆爱心，不说话
  if (!props.bubbleEnabled) return;

  // 点一下宠物就播一句俏皮话（不再要求连点多次）
  const bubbleX = rect.left + rect.width / 2;
  const bubbleY = rect.top + rect.height / 2;

  // 忌日/纪念范围内：点击优先说悼念的话
  const memorial = getDeathAnniversaryToday();
  const countdown = getMemorialCountdown();
  if (memorial && Math.random() < 0.6) {
    const line = memorialLines[Math.floor(Math.random() * memorialLines.length)];
    showBubble(line, bubbleX, bubbleY, parent);
    return;
  }
  if (countdown && Math.random() < 0.45) {
    const line = memorialCountdownLines[Math.floor(Math.random() * memorialCountdownLines.length)];
    showBubble(line, bubbleX, bubbleY, parent);
    return;
  }

  // 30% 概率用「一言」内容，其余用本地俏皮话
  if (Math.random() < 0.3) {
    fetchHitokoto(bubbleX, bubbleY, parent, getWittyPool());
    return;
  }
  sayWittyLine(bubbleX, bubbleY, parent);
}

// 在宠物上方弹出一个俏皮话气泡
function sayWittyLine(centerX, centerY, parent) {
  const pool = getWittyPool();
  const line = pool[Math.floor(Math.random() * pool.length)];
  showBubble(line, centerX, centerY, parent);
}

// 通用气泡显示（自动说话和点击说话共用）
// duration：气泡停留时长（毫秒），默认 2.5 秒；一言等较长内容可传更久
function showBubble(line, centerX, centerY, parent, duration = 2500) {
  // 弹字开关关闭：点击说话 / 自动说话 / 一言统一在这里拦截
  if (!props.bubbleEnabled) return;
  // 新气泡出现前，先移除旧气泡，避免快速连续说话时多个气泡重叠、
  // 旧气泡残留在「原来的位置」不再跟随宠物
  if (activeBubble && activeBubble.parentElement) {
    activeBubble.parentElement.removeChild(activeBubble);
  }
  activeBubble = null;

  const bubble = document.createElement("div");
  bubble.className = "oneko-bubble";
  bubble.textContent = line;

  // 气泡改为 fixed 定位，锚点取宠物「头顶中心」，
  // 用 translate(-50%, -100%) 让气泡底边始终贴在头顶上方，无论文字折多少行都不挡头
  bubble.style.left = `${centerX}px`;
  bubble.style.top = `${centerY - 16}px`;

  // 关键：必须挂在宠物所在的同一个容器（#main）里，而不是 document.body。
  // 原因：#app 是 z-index:0 的层叠上下文，宠物 z-index 再大也只在这个上下文内部比较；
  // 挂到 body 的气泡处于根层叠上下文，会整体盖在宠物之上。
  // 挪进同一容器后，气泡 z-index 低于宠物，就会被压在精灵图后面，
  // 底部那个小箭头（::after）也会一并躲到宠物图片后面。
  (parent || document.body).appendChild(bubble);

  // 记录当前气泡，供 frame() 循环跟随宠物位置
  activeBubble = bubble;

  // duration 毫秒后自动消失
  setTimeout(() => {
    if (bubble.parentElement) bubble.parentElement.removeChild(bubble);
    if (activeBubble === bubble) activeBubble = null;
  }, duration);
}

// 通用自言自语话术（不区分形象，所有宠物共用）
const selfTalkCommon = [
  "今天天气真不错，适合晒晒太阳～",
  "有点无聊，谁来陪我玩呀？",
  "鼠标又跑哪去了？",
  "咦，这里怎么空荡荡的？",
  "打个哈欠……今天也好困哦。",
  "要不要去追个蝴蝶呢？",
  "主人什么时候回来呀～",
  "这个角落看起来很适合打盹。",
  "今天也要元气满满！",
  "咦，窗外飞过一只小鸟！",
  "不知道今晚的饭是什么呢？",
  "发呆中……请勿打扰。",
  "伸个懒腰好舒服。",
  "这里待着真安心。",
  "要不要巡视一下我的地盘？",
  "风好轻，云好白，心情好闲～",
  "突然想打个滚。",
  "主人主人，看我一眼嘛！",
  "是不是该起来活动活动了？",
  "耳朵竖起来，听听有没有好吃的～",
  "这个阳光的位置，我包了！",
  "好安静呀，安静得想睡觉。",
  "嗯……好像闻到一股香味？",
  "闲下来的时候，最适合想事情啦。",
  "窗外的那片云，好像一条鱼呀。",
  "尾巴今天也很有精神呢。",
  "要不要数数自己有几根胡须？",
  "趴着趴着，就有点犯困了……",
  "这个角度看世界，好像都不一样了。",
  "好想喝一口甜甜的牛奶呀。",
  "是谁在想我？",
  "伸个懒腰，骨头都咔咔响～",
  "咦，地上怎么有根头发？",
  "安安静静待着，也挺好的。",
  "要不要回忆一下昨天的美梦？",
  "风从窗户缝里溜进来了，好舒服。",
  "这个午后的光，暖洋洋的。",
  "突然想数星星（虽然现在没有）。",
  "待会儿会不会有人来摸摸我？",
  "我好像越来越喜欢这个角落了。",
  "发会儿呆，时间就溜走了。",
  "嗯，今天也是想好吃的一天。",
  "耳朵动一动，听听有没有脚步声。",
  "这个姿势最舒服了，保持住！",
  "要不要打个盹？就一下下……",
  "好像有只小飞虫，要不要去抓？算了……",
  "安静的时候，能听见自己的心跳。",
  "今天也要好好休息呀。",
  "尾巴轻轻扫过，把烦恼都扫走～",
  "好想有个人陪我一起发呆。",
  "这个角落，已经被我捂热啦。",
  "舒服得想呼噜呼噜。",
  "待着待着，就想去吃点什么。",
  "世界那么大，我先睡一会儿。",
  "嗯，今天的心情是慵懒的奶白色。",
  "偶尔放空，也是一种充电。",
  "这个午后，时间都慢下来了。",
  "要不要再伸个懒腰？算了，就这样吧。",
  "好想听一首轻柔的歌呀。",
  "窗边的阳光，像棉花糖一样暖。",
  "今天的我也很可爱呢。",
  "发呆的时候，思绪会飞去哪里呢？",
  "就这样安静地待着，也很好。",
];

// 各形象专属的自言自语话术
const selfTalkByType = {
  // 猫系：sakura / oneko / tora
  cat: [
    "喵……小鱼干的味道，好想再吃一次……",
    "喵喵喵，唱首歌给自己听～",
    "好想有一根逗猫棒呀。",
    "吃饱了就困，这就是猫生呀～",
    "喵～伸个懒腰好舒服。",
    "今天的小鱼干配额用完了吗？",
    "喵生如此多娇～",
    "喵～今天也要做个安静的乖猫。",
    "做只猫真好，想睡就睡。",
    "猫的一生，就是吃和睡呀～",
    "喵～舒服得想呼噜呼噜。",
    "做一只慵懒的猫，是件幸福的事。",
    "喵生三大乐事：晒太阳、吃饭、睡觉。",
    "做猫的快乐，就是这么简单～",
    "喵～今天的我也很可爱呢。",
  ],
  // 小狗
  dog: [
    "汪……骨头的味道，好想再啃一次……",
    "汪汪汪，唱首歌给自己听～",
    "好想有一根飞盘呀。",
    "吃饱了就困，这就是汪生呀～",
    "汪～伸个懒腰好舒服。",
    "今天的狗粮配额用完了吗？",
    "汪生如此多娇～",
    "汪～今天也要做个乖巧的狗狗。",
    "做只狗真好，想跑就跑。",
    "狗的一生，就是玩和吃呀～",
    "汪～舒服得想摇尾巴。",
    "做一只快乐的狗，是件幸福的事。",
    "汪生三大乐事：遛弯、捡球、吃饭。",
    "做狗的快乐，就是这么简单～",
    "汪～今天的我也很可爱呢。",
  ],
  // Tomoyo（小女孩）
  tomoyo: [
    "嗯……糖果的味道，好想再吃一颗……",
    "啦啦啦，唱首歌给自己听～",
    "好想有一个新发卡呀。",
    "吃饱了就困，这就是人生呀～",
    "嗯～伸个懒腰好舒服。",
    "今天的零食配额用完了吗？",
    "人生如此多娇～",
    "嗯～今天也要做个安静的小可爱。",
    "做个小女孩真好，想笑就笑。",
    "我的世界，就是吃和玩呀～",
    "嗯～舒服得想蹦蹦跳跳。",
    "做个快乐的小女孩，是件幸福的事。",
    "三大乐事：吃糖、画画、看动画片。",
    "做个小可爱的快乐，就是这么简单～",
    "嗯～今天的我也很可爱呢。",
  ],
  // BSD（小恶魔）
  bsd: [
    "嗯……内存还有不少，好想再跑个进程……",
    "嗡嗡嗡，给自己哼首歌～",
    "好想有个新的 fork 呀。",
    "跑完就休眠，这就是守护进程呀～",
    "嘿～伸个懒腰（重启一下）好舒服。",
    "今天的 CPU 配额用完了吗？",
    "进程如此多娇～",
    "嘿～今天也要做个稳定的守护进程。",
    "做个 daemon 真好，想跑就跑。",
    "系统的命，就是 uptime 和稳定呀～",
    "嘿～舒服得想自我重启。",
    "做一个安静的守护进程，是件幸福的事。",
    "三大乐事：运行、睡眠、再运行。",
    "做 daemon 的快乐，就是这么简单～",
    "嘿～今天的我也很稳定呢。",
  ],
};

// 获取「自言自语」话术池：通用 + 当前形象专属
function getSelfTalkPool() {
  return selfTalkCommon.concat(selfTalkByType[typeKey()] || []);
}

// 判断猫当前是否在睡觉/入睡前奏（这段时间不自动说话）
function isSleeping() {
  return idleAnimation === "sleep";
}

// 忌日（死亡纪念日）的缅怀话术，语气温柔克制
const memorialLines = [
  "今天是个特别的日子，我会一直记得你。",
  "你走了，但有些东西永远留在这里。",
  "风轻轻吹过，好像你还在身边。",
  "我会替你好好看看这个世界。",
  "有些想念，藏在心里，不必说出口。",
  "愿你在另一个世界，安好。",
  "时间会走，但记忆不会。",
  "今天，静静地想念你。",
  "你曾来过，这本身就是一件很美好的事。",
  "我会记得，一直记得。",
];

// 纪念范围内的倒计时缅怀话术（忌日临近，语气更轻更含蓄）
const memorialCountdownLines = [
  "快到那个日子了，我心里装着你。",
  "日子近了，想念也近了。",
  "再过几天，就是那个特别的日子。",
  "时间在走，对你的想念没变。",
  "快到忌日了，安静地想念你。",
  "日子一天天近了，你在我心里。",
  "就快到那天了，我会记得。",
  "临近那个日子，愿你安好。",
  "还差几天，但想念早已抵达。",
  "时间逼近，记忆愈发清晰。",
];

// 获取忌日倒计时信息（纪念范围内返回天数，范围外返回 null）
// 纪念范围随已故年数变化：1 年→7 天，3 年→3 天，7 年+→1 天
function getMemorialCountdown() {
  const statusData = store.statusData;
  if (!statusData || statusData.status !== "alive" || !statusData.death_date) return null;

  const death = new Date(statusData.death_date);
  const today = new Date();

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

  if (diffDays > memorialRange) return null;
  return { days: diffDays, range: memorialRange };
}

// 按形象返回「拟声词」（用于把通用祝福里的口吻贴合当前宠物）
function onomatopoeia() {
  switch (typeKey()) {
    case "dog":
      return "汪";
    case "tomoyo":
      return "嘿嘿";
    case "bsd":
      return "嗡嗡";
    default:
      return "喵";
  }
}

// 获取当天是否为节日/特殊日，若是则返回对应的话术（数组，可随机抽取）
// 返回 null 表示不是特殊节日
function getHolidayLines() {
  const now = new Date();
  const m = now.getMonth() + 1; // 月份 1~12
  const d = now.getDate();
  const wd = now.getDay(); // 0=周日

  // 农历生日：农历三月廿四（按农历换算，阳历日期每年浮动）
  // 注：默认按「正三月」计算，不包含闰三月
  try {
    const lunar = Solar.fromYmd(now.getFullYear(), m, d).getLunar();
    if (lunar.getMonth() === 3 && lunar.getDay() === 24) {
      const o = onomatopoeia();
      return [
        "生日快乐！🎂 又长大一岁啦，要开开心心的哦～",
        `今天是你农历生日呀，${o}${o}${o}，许个愿吧！`,
        `生日快乐！我给你唱首歌：${o}${o}${o}${o}${o}～`,
        "又老……不对，又成熟一岁啦，生日快乐！",
        "生日这天，最该吃好吃的、做喜欢的事～",
        `${o}～今天的主角是你，生日快乐！`,
        "祝你生日快乐，天天有好运！",
      ];
    }
  } catch (e) {
    // 农历换算失败时静默跳过，不影响其他节日判断
  }

  // 具体日期节日
  if (m === 1 && d === 1) {
    const o = onomatopoeia();
    return [
      "新年快乐！新的一年也要好好吃饭呀～",
      `元旦啦，${o}${o}${o}，祝你好运连连！`,
      "新的一年，愿所有美好如期而至！",
      "元旦快乐，过去的一年辛苦啦～",
      "新年第一天，元气满满地出发吧！",
    ];
  }
  if (m === 2 && d === 14) {
    return [
      "情人节快乐～今天也要被爱包围哦！",
      "今天空气中都是甜甜的味道呢。",
      "愿你所爱之人，也在爱你～",
      "情人节快乐，记得给自己也准备份小礼物呀！",
      "有爱在心，每天都是情人节～",
    ];
  }
  if (m === 3 && d === 8) {
    return [
      "妇女节快乐，向所有了不起的她们致敬～",
      "今天，把最好的祝福送给每一位闪闪发光的她！",
      "妇女节快乐，愿她们都被温柔以待～",
      "致敬每一份不被定义的力量！",
    ];
  }
  if (m === 3 && d === 12) {
    return [
      "植树节，一起种下绿色的希望吧～",
      "种一棵树，为地球添一抹绿～",
      "植树节快乐，愿你心里也有一片森林～",
      "今天适合种树，也适合种下好心情～",
    ];
  }
  if (m === 4 && d === 1) {
    return [
      "愚人节快乐！不过我可不骗人哦～",
      "今天说啥都别太当真呀，嘿嘿。",
      "愚人节快乐，今天整蛊要温柔一点哦～",
      "小心！今天每句话都可能是玩笑～",
      "祝你今天不被骗，或者被骗了也很开心！",
    ];
  }
  if (m === 5 && d === 1) {
    return [
      "劳动节快乐，辛苦啦，记得好好休息～",
      "五一快乐，致敬每一位努力生活的人！",
      "劳动最光荣，休息也光荣～",
      "假期愉快，好好给自己充充电吧～",
    ];
  }
  if (m === 5 && d === 4) {
    return [
      "青年节快乐，愿我们都永远年轻～",
      "五四青年节，愿你永远热血、永远向前！",
      "青年节快乐，青春正好，未来可期～",
      "愿你历尽千帆，归来仍是少年！",
    ];
  }
  if (m === 6 && d === 1) {
    return [
      "儿童节快乐，愿你永葆童心！",
      "今天谁还不是个宝宝呢～",
      "六一快乐，记得给心里的小朋友也放个假～",
      "愿你心里永远住着一个长不大的小孩～",
    ];
  }
  if (m === 9 && d === 10) {
    return [
      "教师节快乐，感谢每一位辛勤的老师～",
      "教师节快乐，谢谢那些照亮过我们的人～",
      "桃李不言，下自成蹊，致敬每一位老师！",
      "今天想对老师说声：您辛苦了～",
    ];
  }
  if (m === 10 && d === 1) {
    return [
      "国庆节快乐，祝福祖国繁荣昌盛！",
      "国庆长假，出去玩要开心哦～",
      "盛世华诞，与国同庆！",
      "愿山河无恙，国泰民安～",
      "国庆快乐，好好享受这美好的假期吧！",
    ];
  }
  if (m === 11 && d === 11) {
    return [
      "双十一啦，理性购物，捂好钱包哦～",
      "双十一快乐，剁手要适度呀～",
      "今天买东西，明天可能要喝西北风～",
      "购物车里是不是已经满了？冷静冷静！",
    ];
  }
  if (m === 12 && d === 24) {
    return [
      "平安夜快乐，愿你平平安安～",
      "平安夜，愿你和家人平安喜乐～",
      "今晚记得吃个苹果，讨个好彩头～",
      "平安夜快乐，愿岁岁平安～",
    ];
  }
  if (m === 12 && d === 25) {
    return [
      "圣诞快乐！今天会不会收到礼物呢～",
      "圣诞快乐，愿你被温暖和幸福包围～",
      "圣诞老人今天会不会路过你的窗边呢～",
      "愿你的圣诞，有礼物也有爱～",
    ];
  }
  if (m === 12 && d === 31) {
    return [
      "跨年夜啦，一起迎接新的一年吧～",
      "明年也要开开心心哦！",
      "跨年快乐，和过去的一年好好告别～",
      "今晚倒数的时候，记得许个愿呀～",
      "新的一年，愿我们都能更好！",
    ];
  }

  // 农历节日（按公历近似，避免引入复杂农历库，用常见近似日期）
  // 春节、中秋、端午等公历日期每年浮动，这里用常见近似区间提示
  // 端午节（约 5月底~6月中），这里不精确匹配，只做周末提示

  // 周末问候
  if (wd === 0) {
    return [
      "周末啦，好好放松一下吧～",
      "周日愉快，明天又要上班咯，今天尽情休息～",
      "周日好呀，抓住周末的小尾巴～",
      "周末的时光，就该慢悠悠地过～",
      "今天适合赖床、晒太阳、发呆～",
    ];
  }
  if (wd === 6) {
    return [
      "周末快乐，睡个懒觉也不错呀～",
      "周六啦，把一周的疲惫都放下吧～",
      "周末愉快，做点喜欢的事吧～",
      "周六好呀，今天终于可以放飞自我啦～",
      "周末到了，愿你有一整天的好心情～",
    ];
  }

  return null;
}

// 自动自言自语：随机间隔触发，猫不在睡觉时说话
function scheduleAutoTalk() {
  // 随机间隔 15~40 秒（随意、但不挨得太近）
  const delay = 15000 + Math.random() * 25000;
  autoTalkTimerId = setTimeout(() => {
    autoTalk();
    scheduleAutoTalk(); // 递归安排下一次
  }, delay);
}

function autoTalk() {
  // 弹字开关关闭：直接不自动说话（也不再请求一言接口）
  if (!props.bubbleEnabled) return;
  // 猫在睡觉时不说话
  if (isSleeping()) return;

  // 只在猫停下（待机）时说话，奔跑/追鼠标时不说话
  if (!isIdle) return;

  const el = nekoEl.value;
  if (!el || !el.isConnected) return;

  const parent = el.parentElement;
  const rect = el.getBoundingClientRect();
  // 气泡为 fixed 定位（视口坐标），直接取 getBoundingClientRect 结果即可
  const centerX = rect.left + rect.width / 2;
  const centerY = rect.top + rect.height / 2;

  // 忌日（死亡纪念日）优先：当天是忌日，或在纪念范围内，说缅怀的话
  const memorial = getDeathAnniversaryToday();
  const countdown = getMemorialCountdown();
  if (memorial && Math.random() < 0.5) {
    const line = memorialLines[Math.floor(Math.random() * memorialLines.length)];
    showBubble(line, centerX, centerY, parent);
    return;
  }
  if (countdown && Math.random() < 0.35) {
    const line = memorialCountdownLines[Math.floor(Math.random() * memorialCountdownLines.length)];
    showBubble(line, centerX, centerY, parent);
    return;
  }

  // 节假日优先：当天是节日时，一定概率说节日话术
  const holidayLines = getHolidayLines();
  if (holidayLines && Math.random() < 0.4) {
    const line = holidayLines[Math.floor(Math.random() * holidayLines.length)];
    showBubble(line, centerX, centerY, parent);
    return;
  }

  // 30% 概率从「一言」API 获取一句随机的话（保持内容更新）
  if (Math.random() < 0.3) {
    fetchHitokoto(centerX, centerY, parent);
    return;
  }

  // 其余情况：从本地话术随机取一句
  const pool = getSelfTalkPool();
  const line = pool[Math.floor(Math.random() * pool.length)];
  showBubble(line, centerX, centerY, parent);
}

// 从「一言」(Hitokoto) API 获取一句随机的话
// fallbackPool：失败时回退的话术池（默认自言自语池；点击场景传俏皮话池）
// 失败时回退到对应话术，保证始终有话说
function fetchHitokoto(centerX, centerY, parent, fallbackPool = null) {
  const fallback = () => {
    const pool = fallbackPool || getSelfTalkPool();
    const line = pool[Math.floor(Math.random() * pool.length)];
    showBubble(line, centerX, centerY, parent);
  };
  fetch("https://v1.hitokoto.cn/?c=a&c=b&c=c&c=d&encode=json")
    .then((res) => {
      if (!res.ok) throw new Error("bad status");
      return res.json();
    })
    .then((data) => {
      if (!data || !data.hitokoto) throw new Error("no hitokoto");
      // 只展示内容，不拼接出处
      let line = data.hitokoto;
      // 过长则截断，避免气泡撑爆
      if (line.length > 60) line = line.slice(0, 50) + "…";
      // 一言内容值得多看一会儿，停留更久（6 秒）
      showBubble(line, centerX, centerY, parent, 6000);
    })
    .catch(fallback);
}

// 归一化方向：与 oneko 原版语义一致 —— direction 表示「猫朝哪个方向追鼠标」
// diffX = nekoPosX - mousePosX，diffY = nekoPosY - mousePosY
// 猫在鼠标下方(diffY>0) → 往上走 → "N"；猫在鼠标右边(diffX>0) → 往左走 → "W"
function computeDirection(diffX, diffY, distance) {
  if (distance < 1) return ""; // 几乎重合，无方向

  const nx = diffX / distance;
  const ny = diffY / distance;

  let dir = "";
  if (ny > 0.5) dir += "N"; // 猫在下方，朝上追
  else if (ny < -0.5) dir += "S"; // 猫在上方，朝下追
  if (nx > 0.5) dir += "W"; // 猫在右边，朝左追
  else if (nx < -0.5) dir += "E"; // 猫在左边，朝右追

  // 死区（鼠标几乎在猫正中心，方向不确定）时返回空串，由调用方决定回退，
  // 不再在函数内部沿用上一帧方向 —— 避免「旧方向 → 反方向」的左右乱跳
  return dir;
}

function frame() {
  frameCount += 1;
  const diffX = nekoPosX - mousePosX;
  const diffY = nekoPosY - mousePosY;
  const distance = Math.sqrt(diffX ** 2 + diffY ** 2);

  // 被点击惊醒：先定格警觉帧一小段时间，再回到正常行为
  if (wakeAlarmFrames > 0) {
    wakeAlarmFrames -= 1;
    setSprite("alert", 0);
    applyPosition();
    return;
  }

  // 计算当前是否贴边、以及贴的是哪面墙
  // 猫中心最小到 16px（此时猫边缘正好贴墙），用 20px 的判定让猫真正贴到墙边
  // （中心 16~20px，边缘离墙 0~4px）才触发抓墙；同时要求鼠标在墙外侧方向，
  // 即「猫想追墙外的鼠标却被墙挡住」，这样离墙远时不抓、鼠标移回墙内猫就离开
  const edgeMargin = 20;
  let atWall = null;
  if (nekoPosX <= edgeMargin && mousePosX < nekoPosX) atWall = "scratchWallW";
  else if (nekoPosX >= window.innerWidth - edgeMargin && mousePosX > nekoPosX) atWall = "scratchWallE";
  else if (nekoPosY <= edgeMargin && mousePosY < nekoPosY) atWall = "scratchWallN";
  else if (nekoPosY >= window.innerHeight - edgeMargin && mousePosY > nekoPosY) atWall = "scratchWallS";

  // 抓墙状态：只要还贴着同一面墙，就持续抓墙，不被移动逻辑打断（消除抖动）
  if (atWall) {
    // 换了一面墙 → 重置抓墙动画
    if (scratchWallAnim !== atWall) {
      scratchWallAnim = atWall;
      scratchWallFrame = 0;
    }
    // 抓墙 2 帧，每 2 帧切一张，动作更流畅
    setSprite(scratchWallAnim, Math.floor(scratchWallFrame / 2));
    scratchWallFrame += 1;
    return;
  }

  // 不在墙边 → 清空抓墙状态，恢复追鼠标
  scratchWallAnim = null;
  scratchWallFrame = 0;

  // 待机滞回：进入待机阈值 48px，退出待机阈值 72px
  // 阈值拉开更大间距，避免鼠标停在猫身上（人手微抖）时在临界点反复横跳
  if (isIdle) {
    // 待机最小持续：进入待机后至少保持 8 帧（约 0.8 秒），
    // 但仅当鼠标仍在附近时才维持 —— 若鼠标已明显移开（distance > 72），
    // 立即退出待机去追，避免「鼠标移开了、宠物却卡在站立」的错位
    if (idleMinFrames > 0 && distance < 72) {
      idleMinFrames -= 1;
      idle();
      return;
    }
    if (distance < 72) {
      idle();
      return;
    }
    isIdle = false;
    idleMinFrames = 0;
  } else if (distance < 48) {
    isIdle = true;
    // 重新进入待机时，清零 idleTime，避免残留的 alert 顿挫在临界波动时反复触发
    idleTime = 0;
    // 设置待机最小持续帧数
    idleMinFrames = 8;
    idle();
    return;
  }

  idleAnimation = null;
  idleAnimationFrame = 0;

  // 警觉：只有当猫确实静止待机了较久（idleTime 累积到 30 帧以上，约 3 秒）、
  // 现在要开始追逐远处目标时，才短暂显示 alert 帧。
  // 这样鼠标快速划过猫身上（distance 短暂 <48 又 >48）时，不会触发 alert，
  // 避免「行走→待机→alert→行走」的画面乱跳。
  if (idleTime > 30) {
    setSprite("alert", 0);
    idleTime = Math.min(idleTime, 37);
    idleTime -= 1;
    return;
  }

  // 八方向（带死区回退 + 方向防抖）
  const direction = computeDirection(diffX, diffY, distance);

  // 方向为空（鼠标几乎在猫正中心，方向不确定）→ 显示待机帧，不移动也不乱跳
  if (!direction) {
    lockedDirection = "";
    lockedFrames = 0;
    setSprite("idle", 0);
    return;
  }

  // 方向防抖：方向变化后，需连续若干帧保持同一新方向才真正切换，
  // 避免鼠标快速移动/微抖时方向在 E/W/N/S 之间单帧跳变造成「左右乱跳」
  if (direction !== lockedDirection) {
    if (lockedFrames < 2) {
      // 新方向还没「站稳」，沿用上一帧锁定的方向（若还没锁定，就用当前方向）
      lockedFrames += 1;
      const useDir = lockedDirection || direction;
      setSprite(useDir, frameCount);
      // 沿用旧方向时也按旧方向移动，并同步 DOM 位置（否则防抖期间位置滞后、结束时跳变）
      moveNeko(useDir, diffX, diffY, distance);
      applyPosition();
      return;
    }
    // 新方向连续出现，正式切换
    lockedDirection = direction;
    lockedFrames = 0;
  } else {
    lockedFrames += 1;
  }

  lastDirection = direction;
  setSprite(direction, frameCount);
  moveNeko(direction, diffX, diffY, distance);

  applyPosition();
}

// 按方向移动猫（把位置更新抽出来，供防抖分支复用）
function moveNeko(direction, diffX, diffY, distance) {
  nekoPosX -= (diffX / distance) * props.speed;
  nekoPosY -= (diffY / distance) * props.speed;

  nekoPosX = Math.min(Math.max(16, nekoPosX), window.innerWidth - 16);
  nekoPosY = Math.min(Math.max(16, nekoPosY), window.innerHeight - 16);
}

function applyPosition() {
  nekoEl.value.style.left = `${nekoPosX - 16}px`;
  nekoEl.value.style.top = `${nekoPosY - 16}px`;

  // 气泡跟随：宠物移动时，用 getBoundingClientRect 获取宠物实际视口位置，
  // 锚点取「头顶中心」，气泡用 translate(-50%, -100%) 让底边贴头顶上方，
  // 这样气泡无论多高（手机上文字折多行）都不会压到宠物的头
  if (activeBubble) {
    const rect = nekoEl.value.getBoundingClientRect();
    activeBubble.style.left = `${rect.left + rect.width / 2}px`;
    activeBubble.style.top = `${rect.top}px`;
  }
}

function onAnimationFrame(timestamp) {
  if (!nekoEl.value.isConnected) return;
  if (!lastFrameTimestamp) lastFrameTimestamp = timestamp;
  if (timestamp - lastFrameTimestamp > 100) {
    lastFrameTimestamp = timestamp;
    frame();
  }
  rafId = window.requestAnimationFrame(onAnimationFrame);
}

function onMouseMove(event) {
  // 鼠标在音乐播放面板（悬浮球 .player-fab / 面板 .player-panel）或右下角操作按钮区
  // （.download-zone，含宠物开关/音乐开关等）上时，不更新鼠标位置 —— 避免操作面板时
  // 宠物跟着面板上的鼠标乱跑。
  // 注意：不再排除宠物本体（.oneko）—— 鼠标在宠物身上移动时照常更新 mousePos，
  // 让宠物动画/追鼠标不受干扰；「点击计数」由独立的 click 事件负责，与移动无关。
  const target = event.target;
  if (target && target.closest) {
    if (
      target.closest(".player-fab") ||
      target.closest(".player-panel") ||
      target.closest(".download-zone")
    ) {
      return;
    }
  }
  mousePosX = event.clientX;
  mousePosY = event.clientY;
}

// 鼠标移出浏览器窗口时（relatedTarget 为空说明真的离开了窗口），
// 把鼠标目标推到窗口外的方向，让猫能追到墙边并触发贴墙抓墙，
// 而不是 mousePos 冻结在移出前的位置、猫停在半路到不了墙边
function onMouseOut(event) {
  if (event.relatedTarget) return; // 只是移动到子元素，不是离开窗口

  const el = event.currentTarget;
  const x = event.clientX;
  const y = event.clientY;

  // 判断从哪一面离开：clientX/Y 越界或贴近边缘，就把 mousePos 推向墙外
  if (x <= 0) {
    mousePosX = -40; // 左墙外
  } else if (x >= (el.innerWidth || window.innerWidth)) {
    mousePosX = (el.innerWidth || window.innerWidth) + 40; // 右墙外
  }
  if (y <= 0) {
    mousePosY = -40; // 上墙外
  } else if (y >= (el.innerHeight || window.innerHeight)) {
    mousePosY = (el.innerHeight || window.innerHeight) + 40; // 下墙外
  }
}

// 关闭弹字开关时，立刻移除正在显示的气泡，避免残留在屏幕上
watch(
  () => props.bubbleEnabled,
  (enabled) => {
    if (enabled) return;
    if (activeBubble && activeBubble.parentElement) {
      activeBubble.parentElement.removeChild(activeBubble);
    }
    activeBubble = null;
  },
);

onMounted(() => {
  const el = nekoEl.value;
  nekoPosX = Math.random() * (window.innerWidth - 32) + 16;
  nekoPosY = Math.random() * (window.innerHeight - 32) + 16;
  mousePosX = nekoPosX;
  mousePosY = nekoPosY;

  el.style.left = `${nekoPosX - 16}px`;
  el.style.top = `${nekoPosY - 16}px`;

  document.addEventListener("mousemove", onMouseMove);
  // 鼠标移出窗口时也更新目标位置，让猫能追到墙边抓墙
  document.addEventListener("mouseout", onMouseOut);
  rafId = window.requestAnimationFrame(onAnimationFrame);

  // 启动自动自言自语
  scheduleAutoTalk();
});

onBeforeUnmount(() => {
  document.removeEventListener("mousemove", onMouseMove);
  document.removeEventListener("mouseout", onMouseOut);
  cancelAnimationFrame(rafId);
  // 清理自动说话定时器
  if (autoTalkTimerId) clearTimeout(autoTalkTimerId);
});
</script>

<style scoped>
.oneko {
  position: fixed;
  z-index: 2147483647;
  pointer-events: auto;
  image-rendering: pixelated;
  image-rendering: crisp-edges;
  /* 关键修复：全局 `*:hover { transition: 0.3s }` 会在鼠标压到宠物上时，
     给本元素的所有属性（left / top / background-position）套上 0.3s 补间，
     于是精灵帧切换被「拉丝」成滑动：横向帧 → 画面左右移动，纵向帧 → 画面上下移动。
     宠物是逐帧动画，必须彻底禁用过渡。 */
  transition: none !important;
}
</style>

<style>
/* 爆爱心的动画样式（全局，因为爱心是动态追加到 body 的） */
@keyframes onekoHeartBurst {
  0% {
    transform: scale(0);
    opacity: 1;
  }
  100% {
    transform: scale(1);
    opacity: 0;
  }
}
.oneko-heart {
  position: absolute;
  font-size: 2em;
  animation: onekoHeartBurst 1s ease-out;
  animation-fill-mode: forwards;
  color: #ab9df2;
  user-select: none;
  z-index: 2147483646;
  pointer-events: none;
}

/* 俏皮话气泡：fixed 定位（跟随宠物），半透明毛玻璃风格，与页面卡片一致 */
.oneko-bubble {
  position: fixed;
  transform: translate(-50%, -100%);
  padding: 10px 16px;
  background: rgb(0 0 0 / 25%);
  backdrop-filter: blur(10px);
  -webkit-backdrop-filter: blur(10px);
  color: rgb(255 255 255 / 92%);
  font-size: 14px;
  line-height: 1.5;
  border-radius: 16px;
  box-shadow: 0 6px 20px rgb(0 0 0 / 30%);
  white-space: normal;
  max-width: 320px;
  /* 与宠物同处 #main 的层叠上下文：比宠物的 2147483647 小 1，
     保证气泡本体和它下方的箭头都画在宠物精灵图后面 */
  z-index: 2147483646;
  pointer-events: none;
  user-select: none;
  animation: onekoBubbleIn 0.3s ease-out;
}

/* 气泡下方的小三角尾巴 */
.oneko-bubble::after {
  content: "";
  position: absolute;
  bottom: -8px;
  left: 50%;
  transform: translateX(-50%);
  border-width: 8px 8px 0 8px;
  border-style: solid;
  border-color: rgb(0 0 0 / 25%) transparent transparent transparent;
}

@keyframes onekoBubbleIn {
  0% {
    opacity: 0;
    transform: translate(-50%, -100%) translateY(8px) scale(0.8);
  }
  100% {
    opacity: 1;
    transform: translate(-50%, -100%) translateY(0) scale(1);
  }
}
</style>
