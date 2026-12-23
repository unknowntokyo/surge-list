/**
 * 订阅提醒：Egern 小组件 / 定时提醒。
 * 支持桌面小、中、大号及三种锁屏组件，按剩余天数排序。
 * 桌面小/中/大号统一采用自适应卡片网格与随品牌色联动的发光圆点进度条（横/竖同源 SVG）。
 *
 * SUB_1～SUB_20：名称|日期|金额|周期|颜色，中间字段留空即用默认值。
 * 日期：D 仅用于每月第D天；YYYY/M/D 为原始扣费锚点（1970～2100）。
 * 月末/闰日保留原始日号，勿用被钳制的2/28代替1/31或2/29；未来首期不显示进度点。
 * 金额：可选，条目与通知原样显示；月均支持非负数、.99、规范千分位和前/后缀币种。
 * 周期：默认1M；支持1M/3M/1Y/30D及月/年/3个月/30天，上限120M/10Y/3660D。
 * 颜色：可选#RRGGBB，未填时按品牌或名称取色。
 * 示例：SUB_1="Claude Pro|15|$20"；SUB_2="域名|2025/9/10|¥120|1Y"。
 *
 * REMIND_DAYS：提前提醒天数，默认"1,0"；空值或非法值回退默认。
 *   同一订阅同一续费期的同一档位只推一次；漏跑补最近档位，不追溯已过期续费。
 * NOTIFY：默认true；小组件刷新、定时或手动运行时都会检查并发通知（已修改）。
 * TZ_OFFSET：固定时区偏移-12～14小时，默认8，不自动处理夏令时。
 * SHOW_TOTAL：默认true；按币种显示月均，按天周期以30天折算，不换汇。
 *   人民币¥/￥/元/CNY/RMB统一为¥并合计；其他币种保留原标识，顺序按SUB_n。
 *   最多显示两种，如$84.90 + ¥120/月；小号双币种独占一行，多出币种用+N提示。
 *   未填或无法解析的金额不计入；原始条目价格与通知不变。
 * 组件1天内标红、3天内标橙。通知调用与存储非事务，写入失败后可能重发。
 */

// 名称包含关键字即使用对应品牌色；未命中的按名称哈希取色
const BRANDS = [
  [/claude|anthropic|ANT/i, "#D97757"],
  [/chatgpt|openai|gpt|RESIP/i, "#10A37F"],
  [/gemini|google/i, "#4285F4"],
  [/grok|x\.ai|xai/i, "#6E6E73"],
  [/perplexity/i, "#20808D"],
  [/cursor/i, "#5B5BD6"],
  [/copilot|github/i, "#8250DF"],
  [/midjourney/i, "#E4572E"],
  [/deepseek/i, "#4D6BFE"],
  [/kimi|moonshot/i, "#1A73E8"],
  [/surge/i, "#CB30E0"],
  [/netflix/i, "#E50914"],
  [/spotify/i, "#1DB954"],
  [/youtube/i, "#FF0000"],
  [/disney/i, "#113CCF"],
  [/icloud|apple|app store/i, "#0A84FF"],
  [/microsoft|office|365|xbox/i, "#0078D4"],
  [/notion/i, "#6E6E73"],
  [/adobe/i, "#FA0F00"],
  [/1password/i, "#0572EC"],
  [/哔哩|bilibili|b站/i, "#FB7299"],
  [/爱奇艺|iqiyi/i, "#00BE06"],
  [/腾讯|qq|微信/i, "#12B7F5"],
  [/网易云/i, "#C20C0C"],
  [/优酷/i, "#1EBCFF"],
  [/京东/i, "#E1251B"],
  [/淘宝|88vip|天猫|Ali/i, "#FF6A00"]
];
const FALLBACK_COLORS = ["#FF9500", "#34C759", "#30B0C7", "#AF52DE", "#FF2D55", "#5856D6"];

const C = {
  main: { light: "#1C1E26", dark: "#F5F6F8" },
  secondary: { light: "#4B5160", dark: "#C4C8D2" },
  muted: { light: "#5E6472", dark: "#A0A6B4" },
  red: { light: "#D92D20", dark: "#FF6B63" },
  orange: { light: "#C45A08", dark: "#FFB340" },
  green: { light: "#34C759", dark: "#30D158" },
  panelBg: { light: "#F3F4F8", dark: "#222329" },
  panelBorder: { light: "rgba(28, 30, 38, 0.08)", dark: "rgba(255, 255, 255, 0.095)" },
  divider: { light: "rgba(28, 30, 38, 0.08)", dark: "rgba(255, 255, 255, 0.08)" }
};

const DAY_MS = 86400000;
const MAX_SUBS = 20;
const NOTIFY_KEY = "sub_reminder:notified:v2";
const WEEK = ["日", "一", "二", "三", "四", "五", "六"];

// ---------- 基础工具 ----------

const pad2 = n => String(n).padStart(2, "0");
const daysInMonth = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate(); // m 为 1–12
const toMs = (y, m, d) => Date.UTC(y, m - 1, d);
const isoOf = ms => {
  const d = new Date(ms);
  return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`;
};

// 从锚点起加 k 个月，日号超出当月时取月末（1/31 → 2/28 → 3/31）
function addMonths(y, m, d, k) {
  const total = y * 12 + (m - 1) + k;
  const ny = Math.floor(total / 12);
  const nm = (total % 12) + 1;
  return toMs(ny, nm, Math.min(d, daysInMonth(ny, nm)));
}

function today(tzOffsetHours) {
  const nowMs = Date.now();
  const local = new Date(nowMs + tzOffsetHours * 3600000);
  const todayMs = toMs(local.getUTCFullYear(), local.getUTCMonth() + 1, local.getUTCDate());
  const localMinutes = local.getUTCHours() * 60 + local.getUTCMinutes();
  // 下一次刷新：本地次日 00:01；小组件早间静音期（07:30 前）如有到期提醒则改排当天 07:30
  const refreshMs = todayMs + DAY_MS + 60000 - tzOffsetHours * 3600000;
  const morningMs = todayMs + (7 * 60 + 30) * 60000 - tzOffsetHours * 3600000;
  return {
    todayMs,
    isQuiet: localMinutes < 7 * 60 + 30,
    refreshIso: new Date(refreshMs).toISOString(),
    morningIso: morningMs > nowMs ? new Date(morningMs).toISOString() : null
  };
}

function hash(str) {
  let h = 0;
  for (const ch of str) h = (h * 31 + ch.codePointAt(0)) >>> 0;
  return h;
}

function brandColor(name) {
  const hit = BRANDS.find(([re]) => re.test(name));
  return hit ? hit[1] : FALLBACK_COLORS[hash(name) % FALLBACK_COLORS.length];
}

const hexRgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const rgba = (hex, alpha) => {
  const [r, g, b] = hexRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
};

// ---------- 解析配置 ----------

function parseCycle(raw) {
  const s = String(raw || "").trim().toUpperCase().replace("个月", "M").replace("月", "M").replace("年", "Y").replace("天", "D");
  if (!s) return { unit: "M", n: 1 };
  const m = s.match(/^(\d*)\s*([MYD])$/);
  if (!m) return null;
  const n = Number(m[1] || 1);
  const limit = { D: 3660, M: 120, Y: 10 }[m[2]];
  if (!(n >= 1 && n <= limit)) return null;
  return m[2] === "Y" ? { unit: "M", n: n * 12 } : { unit: m[2], n };
}

// 统一币种归一化：人民币别名（含 CN¥/CN￥）归为 ¥，纯字母与地区前缀符号转大写；原始金额展示文案保持用户输入。
function normalizeCur(raw) {
  const s = String(raw || "").trim();
  if (!s) return "";
  if (/^(?:¥|￥|元|CNY|RMB|CN[¥￥])$/i.test(s)) return "¥";
  if (/^[A-Za-z]+$/.test(s)) return s.toUpperCase();
  if (/^[A-Za-z]{1,3}[$¥￥€£]$/.test(s)) return s.toUpperCase().replace("￥", "¥");
  return s;
}

const isValidCurToken = tok => !tok || /^[$¥￥€£₩₽₹元]$/.test(tok) || /^[A-Za-z]+$/.test(tok) || /^[A-Za-z]{1,3}[$¥￥€£]$/.test(tok);

// 完整匹配：前缀币种 + 非负数字 + 后缀币种；小数点固定为点，不猜测地区格式。
function parseAmount(raw) {
  const s = String(raw || "").trim();
  if (!s) return null;
  // 识别误写在金额位的周期标记（如漏打空金额分隔符的 "域名|2026/9/10|1Y"、"13Y"、"年"）。
  if (/^(?:\d+\s*)?(?:[MYD]|个月|月|年|天)$/i.test(s)) {
    return { text: s, value: null, cur: "", suspiciousCycle: true };
  }
  const m = s.match(/^([A-Za-z$¥￥€£₩₽₹元]*)\s*((?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?|\.\d+)\s*([A-Za-z$¥￥€£₩₽₹元]*)$/);
  const value = m ? Number(m[2].replace(/,/g, "")) : NaN;
  if (!m || !Number.isFinite(value) || !isValidCurToken(m[1]) || !isValidCurToken(m[3])) {
    return { text: s, value: null, cur: "" };
  }
  const c1 = normalizeCur(m[1]), c2 = normalizeCur(m[3]);
  // 归一化后再比对前后缀币种：接受 "¥20元" / "￥99 CNY"，拒绝 "$20 USD"。
  if (c1 && c2 && c1 !== c2) {
    return { text: s, value: null, cur: "" };
  }
  return { text: s, value, cur: c1 || c2 };
}

function parseSubs(env, errors) {
  const subs = [];
  for (let i = 1; i <= MAX_SUBS; i++) {
    const raw = env[`SUB_${i}`];
    if (!raw || !String(raw).trim()) continue;
    const fields = String(raw).split("|").map(s => s.replace(/[\r\n]+/g, " ").trim());
    const [name, dateRaw, amountRaw, cycleRaw, colorRaw] = fields;
    const cycle = parseCycle(cycleRaw);
    const amount = parseAmount(amountRaw);
    let anchor = null;

    const full = (dateRaw || "").match(/^(\d{4})([\/\-.])(\d{1,2})\2(\d{1,2})$/);
    const dayOnly = (dateRaw || "").match(/^(\d{1,2})$/);
    if (full) {
      const y = Number(full[1]), m = Number(full[3]), d = Number(full[4]);
      if (y >= 1970 && y <= 2100 && m >= 1 && m <= 12 && d >= 1 && d <= daysInMonth(y, m)) anchor = { y, m, d };
    } else if (dayOnly && cycle && cycle.unit === "M" && cycle.n === 1) {
      const d = Number(dayOnly[1]);
      if (d >= 1 && d <= 31) anchor = { y: 2000, m: 1, d };
    }

    if (!name || !anchor || !cycle || fields.length > 5 || (amount?.suspiciousCycle && !cycleRaw)) {
      errors.push(`SUB_${i} 格式有误`);
      continue;
    }
    const validColor = /^#[0-9A-Fa-f]{6}$/.test(colorRaw || "");
    if (colorRaw && !validColor) console.log(`[SubReminder] SUB_${i} 颜色格式有误，已回退品牌色: ${colorRaw}`);
    const color = validColor ? colorRaw.toUpperCase() : brandColor(name);
    const identity = `s_${hash(`${name}\0${anchor.y}/${anchor.m}/${anchor.d}\0${cycle.unit}${cycle.n}`).toString(36)}`;
    subs.push({ id: `SUB_${i}`, identity, slot: i, name, anchor, cycle, amount, color });
  }
  return subs;
}

// ---------- 计算续费日 ----------

function nthRenewal(sub, k) {
  const { y, m, d } = sub.anchor;
  return sub.cycle.unit === "D" ? toMs(y, m, d) + k * sub.cycle.n * DAY_MS : addMonths(y, m, d, k * sub.cycle.n);
}

function cycleText(cycle) {
  if (cycle.unit === "D") return `${cycle.n}天`;
  if (cycle.n === 1) return "月";
  if (cycle.n % 12 === 0) return cycle.n === 12 ? "年" : `${cycle.n / 12}年`;
  return `${cycle.n}个月`;
}

function computeRenewal(sub, todayMs) {
  const anchorMs = toMs(sub.anchor.y, sub.anchor.m, sub.anchor.d);
  // 先估一个接近今天的 k，再前后微调，避免从锚点逐期循环
  const approxDays = sub.cycle.unit === "D" ? sub.cycle.n : sub.cycle.n * 30.44;
  let k = Math.max(0, Math.floor((todayMs - anchorMs) / DAY_MS / approxDays) - 1);
  while (nthRenewal(sub, k) < todayMs) k++;
  while (k > 0 && nthRenewal(sub, k - 1) >= todayMs) k--;

  const nextMs = nthRenewal(sub, k);
  // 首次扣费尚未发生时没有实际周期进度；其余周期始终从原始锚点推算。
  const hasProgress = anchorMs <= todayMs;
  const prevMs = k > 0 ? nthRenewal(sub, k - 1) : nthRenewal(sub, -1);
  const diff = Math.round((nextMs - todayMs) / DAY_MS);
  const span = Math.max(1, Math.round((nextMs - prevMs) / DAY_MS));
  const nd = new Date(nextMs);
  const cyc = cycleText(sub.cycle);
  return {
    ...sub,
    renewalK: k,
    nextIso: isoOf(nextMs),
    month: nd.getUTCMonth() + 1,
    day: nd.getUTCDate(),
    week: `周${WEEK[nd.getUTCDay()]}`,
    diff,
    hasProgress,
    progress: Math.min(1, Math.max(0, 1 - diff / span)),
    price: sub.amount ? sub.amount.value == null ? sub.amount.text : `${sub.amount.text}/${cyc}` : `每${cyc}`
  };
}

function perMonthOf(it) {
  const a = it.amount;
  if (!a || a.value == null) return null;
  const v = it.cycle.unit === "D" ? a.value * (30 / it.cycle.n) : a.value / it.cycle.n;
  return Number.isFinite(v) && Number.isFinite(v * 100) && v <= 1e12 ? v : null;
}

function monthlyTotals(items) {
  const totals = new Map();
  let counted = 0;
  for (const it of [...items].sort((a, b) => a.slot - b.slot)) {
    const perMonth = perMonthOf(it);
    if (perMonth == null) continue;
    const cur = normalizeCur(it.amount.cur);
    const nextSum = (totals.get(cur) || 0) + perMonth;
    if (!Number.isFinite(nextSum) || nextSum > 1e12) continue;
    totals.set(cur, nextSum);
    counted++;
  }
  const list = [...totals].map(([cur, v]) => {
    // 统一十进制定点四舍五入，消除如 2.01/2 与 0.67+0.67/2 的浮点边界差异。
    const cents = v < 1e6 ? Math.floor(Math.round(v * 1e9) / 1e7 + 0.5) : Math.round(v * 100);
    const num = cents % 100 === 0 ? String(cents / 100) : (cents / 100).toFixed(2);
    // 人民币统一为¥，其他符号原样在前；字母货币代码保留一个分隔空格。
    return /^[A-Za-z]+$/.test(cur) ? `${num} ${cur}` : `${cur}${num}`;
  });
  return { totals: list, omitted: items.length - counted };
}

const dayShort = diff => (diff === 0 ? "今天" : diff === 1 ? "明天" : `${diff}天`);
const whenText = diff => (diff <= 1 ? `${dayShort(diff)}续费` : `${diff}天后续费`);

// ---------- 提醒 ----------

function parseRemindDays(raw, errors) {
  const tokens = String(raw ?? "").trim().split(/[、，,\s]+/).map(s => s.trim()).filter(Boolean);
  if (!tokens.length) return [0, 1];
  if (tokens.some(s => !/^\d+$/.test(s) || Number(s) > 60)) {
    errors.push("REMIND_DAYS 有误，已使用 1,0");
    return [0, 1];
  }
  return [...new Set(tokens.map(Number))].sort((a, b) => a - b);
}

function parseTimezone(raw, errors) {
  const s = String(raw ?? "").trim();
  if (!s) return 8;
  const n = Number(s);
  if (!/^[+-]?(?:\d+(?:\.\d+)?|\.\d+)$/.test(s) || !Number.isFinite(n) || n < -12 || n > 14) {
    errors.push("TZ_OFFSET 有误，已使用 UTC+8");
    return 8;
  }
  return n;
}

// 在当前尚未过去的续费期窗口内补最接近的一个档位；跨过续费日后不追溯上一期。
const remindStage = (diff, remindDays) => remindDays.find(n => n >= diff);

function notifyIfNeeded(ctx, items, remindDays, todayMs) {
  if (typeof ctx.notify !== "function" || typeof ctx.storage?.getJSON !== "function" || typeof ctx.storage?.setJSON !== "function") return;
  let state;
  try {
    state = ctx.storage.getJSON(NOTIFY_KEY);
  } catch (e) {
    console.log(`[SubReminder] read notify state failed; skipped: ${e}`);
    return; // 无法读取去重状态时跳过本轮，避免把未知状态当成未提醒。
  }
  let dirty = false;
  if (state == null) state = {};
  else if (typeof state !== "object" || Array.isArray(state) || ![Object.prototype, null].includes(Object.getPrototypeOf(state))) {
    console.log("[SubReminder] invalid notify state; reset");
    state = {};
    dirty = true;
  }
  // 留出 2 天时区宽限，避免不同 TZ_OFFSET 实例在跨日交错窗口提前清理彼此的有效去重记录。
  const cleanupCutoffIso = isoOf(todayMs - 2 * DAY_MS);
  for (const key of Object.keys(state)) {
    const m = key.match(/^(?:SUB_\d+|s_[0-9a-z]+)@(\d{4}-\d{2}-\d{2})@(\d+)$/);
    if (!m || m[1] < cleanupCutoffIso || Number(m[2]) > 60 || !Number.isFinite(state[key]) || state[key] < 0) {
      delete state[key];
      dirty = true;
    }
  }
  const maxRemind = remindDays[remindDays.length - 1];
  const due = [];
  for (const it of items) {
    // 同一订阅单轮仅检查最近一期，避免短周期叠加长提前天数时单次推送几十期。
    if (it.diff > maxRemind) continue;
    const stage = remindStage(it.diff, remindDays);
    if (stage === undefined) continue;
    const key = `${it.identity}@${it.nextIso}@${stage}`;
    const legacyKey = `${it.id}@${it.nextIso}@${stage}`;
    if (Object.hasOwn(state, key) || Object.hasOwn(state, legacyKey)) continue;
    due.push({ it, diff: it.diff, month: it.month, day: it.day, key });
  }
  if (due.length) {
    due.sort((a, b) => a.diff - b.diff || a.it.slot - b.it.slot);
    const lines = due.map(({ it, diff, month, day }) => {
      const when = diff <= 1 ? whenText(diff) : `${whenText(diff)}（${month}/${day}）`;
      return `${it.name}${it.amount ? ` ${it.amount.text}` : ""}：${when}`;
    });
    // 调用失败让入口的通知隔离层记录；成功后才更新去重状态，失败可重试。
    ctx.notify({ title: "🕹️ 订阅提醒", body: lines.join("\n"), sound: true });
    for (const { key } of due) state[key] = Date.now();
    dirty = true;
  }
  if (dirty) ctx.storage.setJSON(NOTIFY_KEY, state);
}

// ---------- 小组件元素 ----------

const mkText = (text, size, weight, color, opts = {}) => ({
  type: "text", text: String(text ?? ""), font: { size, weight }, textColor: color,
  maxLines: 1, minScale: 0.82, ...opts
});
const mkRow = (children, gap = 0, opts = {}) => ({ type: "stack", direction: "row", alignItems: "center", gap, children, ...opts });
const mkCol = (children, gap = 0, opts = {}) => ({ type: "stack", direction: "column", alignItems: "start", gap, children, ...opts });
const mkSpacer = length => length != null ? { type: "spacer", length } : { type: "spacer" };

// Egern 会把直接带 flex 的文本居中；左对齐弹性文本与定宽右对齐文本一律由容器承接宽度。
const mkFlexLeft = (text, size, weight, color, opts = {}) =>
  mkRow([mkText(text, size, weight, color, opts), mkSpacer()], 0, { flex: 1 });
const mkFixedRight = (text, width, size, weight, color, opts = {}) =>
  mkRow([mkSpacer(), mkText(text, size, weight, color, { textAlign: "right", ...opts })], 0, { width });

const mkHDivider = () => mkRow([mkCol([], 0, { flex: 1, height: 0.5, backgroundColor: C.divider })], 0, { height: 0.5 });
const mkVDivider = () => mkCol([mkSpacer()], 0, { width: 1, backgroundColor: C.divider });
const mkDot = (color, size = 5.5) => ({
  type: "stack", width: size, height: size, borderRadius: size / 2, backgroundColor: accentColor(color), children: []
});

const BG = {
  type: "linear",
  colors: [{ light: "#FFFFFF", dark: "#1E1F24" }, { light: "#F2F3F7", dark: "#121316" }],
  startPoint: { x: 0, y: 0 },
  endPoint: { x: 1, y: 1 }
};

const mix = (brand, base, ratio) => {
  const a = hexRgb(brand), b = hexRgb(base);
  return "#" + a.map((v, i) => Math.round(v * ratio + b[i] * (1 - ratio)).toString(16).padStart(2, "0")).join("").toUpperCase();
};
const luminance = color => hexRgb(color).map(v => v / 255).reduce(
  (sum, v, i) => sum + [0.2126, 0.7152, 0.0722][i] * (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4), 0
);

// 统一亮度保护色：供色点、卡片细描边与单字符串内联 SVG 在深/浅双色下同色且不与浅色灰轨撞色。
function accentColor(hex) {
  let c = hex;
  if (luminance(c) < 0.14) {
    for (let r = 0.08; r <= 0.72 && luminance(c) < 0.16; r += 0.04) c = mix("#FFFFFF", hex, r);
  } else if (luminance(c) > 0.50) {
    for (let r = 0.08; r <= 0.76 && luminance(c) > 0.34; r += 0.04) c = mix("#4B5160", hex, r);
  }
  return c;
}

// 先求满足次文字 4.5 对比度的最大安全染色强度，再按比例派生渐变各停点，避免极端黑/白品牌色两段重合。
function maxTintStrength(color, mode, base, targetRatio) {
  const text = luminance(C.muted[mode]);
  let strength = targetRatio;
  while (strength > 0) {
    const bg = mix(color, base, strength);
    if ((Math.max(text, luminance(bg)) + 0.05) / (Math.min(text, luminance(bg)) + 0.05) >= 4.5) break;
    strength = Math.max(0, strength - 0.01);
  }
  return strength;
}

function buildRadialStops(color, lightMax, darkMax, fractions) {
  const lMax = maxTintStrength(color, "light", "#FAF6F2", lightMax);
  const dMax = maxTintStrength(color, "dark", "#1B1D24", darkMax);
  return fractions.map(f => ({
    light: mix(color, "#FAF6F2", lMax * f),
    dark: mix(color, "#1B1D24", dMax * f)
  }));
}

const cardGradient = (it, endRadius = 125) => ({
  type: "radial",
  colors: buildRadialStops(it.color, 0.22, 0.30, [1.0, 0.50, 0.17]),
  stops: [0, 0.52, 1.0],
  center: { x: 0.18, y: 0.12 },
  startRadius: 0,
  endRadius
});
const subtleCardGradient = (it, endRadius = 105) => ({
  type: "radial",
  colors: buildRadialStops(it.color, 0.09, 0.12, [1.0, 0.25]),
  stops: [0, 1.0],
  center: { x: 0.20, y: 0.15 },
  startRadius: 0,
  endRadius
});
const cardBorder = it => {
  const c = accentColor(it.color);
  return { light: rgba(c, 0.24), dark: rgba(c, 0.34) };
};
const heroShadow = it => ({
  shadowColor: { light: rgba(accentColor(it.color), 0.14), dark: "rgba(0, 0, 0, 0.32)" },
  shadowRadius: 8,
  shadowOffset: { x: 0, y: 3 }
});
const subShadow = {
  shadowColor: { light: "rgba(15, 23, 42, 0.06)", dark: "rgba(0, 0, 0, 0.20)" },
  shadowRadius: 5,
  shadowOffset: { x: 0, y: 2 }
};
const dayColor = diff => diff <= 1 ? C.red : diff <= 3 ? C.orange : C.main;
const errorSummary = opts => `${opts.errors.length}项配置有误`;

function monthlyRateText(opts) {
  if (!opts.showTotal || !opts.totals.length) return "";
  const values = opts.totals.map(value => value.trim());
  const visible = values.slice(0, 2).join(" + ");
  const more = values.length > 2 ? ` +${values.length - 2}` : "";
  return `${visible}/月${more}`;
}

function mkTitle(opts) {
  const rate = monthlyRateText(opts);
  const note = opts.errors.length ? errorSummary(opts) : rate;
  return mkRow([
    { type: "image", src: "sf-symbol:bell.circle.fill", width: 15, height: 15, color: C.main },
    mkText("订阅提醒", 14.5, "bold", C.main),
    ...(note
      ? [mkRow([
        mkSpacer(),
        mkText(note, 12.5, "medium", opts.errors.length ? C.red : C.green, { textAlign: "right", minScale: 0.72 })
      ], 0, { flex: 1 })]
      : [mkSpacer()])
  ], 5, { height: 20 });
}

const widget = (opts, children, padding = [11, 13, 11, 13], gap = 8) => ({
  type: "widget", padding, gap, refreshAfter: opts.refreshIso, backgroundGradient: BG, children
});

const datePrice = (it, long = false) => `${long ? `${it.month}月${it.day}日 ${it.week}` : `${it.month}/${it.day}`} · ${it.price}`;

// ---------- 横/竖品牌色发光圆点进度条（纯 SVG 1.1，无 rgba / # / %） ----------

function hProgressSrc(progress, color, width, height = 9) {
  const compact = height <= 9;
  const tight = height <= 10;
  const pad = tight ? 5.0 : 5.5;
  const haloR = compact ? 4.0 : (tight ? 4.4 : 5);
  const dotR = compact ? 2.3 : (tight ? 2.5 : 2.8);
  const cy = +(height / 2).toFixed(1);
  const span = Math.max(1, width - pad * 2);
  let active = "";
  if (progress != null) {
    const [r, g, b] = hexRgb(accentColor(color));
    const p = Math.min(1, Math.max(0, progress));
    const px = +(pad + span * p).toFixed(1);
    const fill = px > pad
      ? `<line x1='${pad}' y1='${cy}' x2='${px}' y2='${cy}' stroke='rgb(${r},${g},${b})' stroke-opacity='0.65' stroke-width='2' stroke-linecap='round'/>`
      : "";
    active = `${fill}<circle cx='${px}' cy='${cy}' r='${haloR}' fill='rgb(${r},${g},${b})' fill-opacity='0.30'/><circle cx='${px}' cy='${cy}' r='${dotR}' fill='rgb(${r},${g},${b})'/>`;
  }
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 ${width} ${height}'><line x1='${pad}' y1='${cy}' x2='${+(width - pad).toFixed(1)}' y2='${cy}' stroke='rgb(142,142,147)' stroke-opacity='0.32' stroke-width='2' stroke-linecap='round'/>${active}</svg>`;
  return `data:image/svg+xml,${svg}`;
}

function vProgressSrc(progress, color, height, width = 12) {
  const compact = height < 24;
  const pad = compact ? 4.0 : 4.8;
  const cx = +(width / 2).toFixed(1);
  const span = Math.max(1, height - pad * 2);
  const trackW = compact ? 1.6 : 1.8;
  const haloR = compact ? 3.6 : 4.3;
  const dotR = compact ? 2.0 : 2.4;
  const bottom = +(height - pad).toFixed(1);
  let active = "";
  if (progress != null) {
    const [r, g, b] = hexRgb(accentColor(color));
    const p = Math.min(1, Math.max(0, progress));
    const py = +(bottom - span * p).toFixed(1);
    const fill = py < bottom
      ? `<line x1='${cx}' y1='${bottom}' x2='${cx}' y2='${py}' stroke='rgb(${r},${g},${b})' stroke-opacity='0.65' stroke-width='${trackW}' stroke-linecap='round'/>`
      : "";
    active = `${fill}<circle cx='${cx}' cy='${py}' r='${haloR}' fill='rgb(${r},${g},${b})' fill-opacity='0.30'/><circle cx='${cx}' cy='${py}' r='${dotR}' fill='rgb(${r},${g},${b})'/>`;
  }
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 ${width} ${height}'><line x1='${cx}' y1='${pad}' x2='${cx}' y2='${bottom}' stroke='rgb(142,142,147)' stroke-opacity='0.32' stroke-width='${trackW}' stroke-linecap='round'/>${active}</svg>`;
  return `data:image/svg+xml,${svg}`;
}

function mkHProgressImg(it, width, height = 9) {
  return { type: "image", src: hProgressSrc(it.hasProgress ? it.progress : null, it.color, width, height), width, height };
}

function mkHProgressLeft(it, width, height = 9) {
  return mkRow([mkHProgressImg(it, width, height), mkSpacer()], 0, { height });
}

function mkVProgress(it, height, width = 12) {
  const src = vProgressSrc(it.hasProgress ? it.progress : null, it.color, height, width);
  return { type: "image", src, width, height };
}

function mkBigDays(it, size, railH = null) {
  const digits = String(it.diff).length;
  let digitSize = size;
  if (it.diff === 0) digitSize = Math.max(18, Math.round(size * 0.78));
  else if (digits === 3) digitSize = size >= 27 ? Math.round(size * 0.85) : Math.min(size, 21);
  else if (digits === 4) digitSize = Math.max(16, Math.round(size * 0.74));
  else if (digits >= 5) digitSize = Math.max(14, Math.round(size * 0.64));
  const unitSize = size >= 27 ? 10.5 : 10;
  const bottomPad = size >= 27 ? 3 : 2;
  return mkRow([
    mkText(it.diff === 0 ? "今天" : it.diff, digitSize, "bold", dayColor(it.diff)),
    ...(it.diff === 0 ? [] : [mkCol([mkText("天", unitSize, "medium", C.muted)], 0, { padding: [0, 0, bottomPad, 0] })])
  ], 2, { alignItems: "end", ...(railH != null ? { height: railH } : {}) });
}

// ---------- 空态 ----------

function emptyWidget(opts, small) {
  const hasErr = opts.errors.length > 0;
  const header = small
    ? mkRow([
      { type: "image", src: "sf-symbol:bell.circle.fill", width: 13, height: 13, color: C.main },
      mkText("订阅提醒", 12, "bold", C.main),
      mkSpacer()
    ], 4, { height: 16 })
    : mkTitle(opts);
  const headline = hasErr ? (small ? errorSummary(opts) : "请检查订阅配置") : "还没有订阅";
  return widget(opts, [
    header,
    mkSpacer(),
    mkRow([mkText(headline, small ? 14 : 15, "semibold", hasErr ? C.red : C.main), mkSpacer()]),
    mkRow([mkText("在模块中配置 SUB_1～SUB_20", 11, "regular", C.muted, { maxLines: 2 }), mkSpacer()]),
    mkSpacer()
  ], small ? 12 : [12, 13, 12, 13], 6);
}

// ---------- 小号（统一 Bento 左轴视觉 + 左对齐发光进度条） ----------

function renderSmall(items, opts) {
  const hero = items[0], next = items[1];
  const rate = monthlyRateText(opts);
  const hasErr = opts.errors.length > 0;
  const subNote = hasErr ? errorSummary(opts) : rate;
  const rateRow = subNote
    ? mkRow([mkText(subNote, 10, "medium", hasErr ? C.red : C.green, { minScale: 0.75 }), mkSpacer()], 0, { height: 13, padding: [0, 5, 0, 5] })
    : mkRow([mkText(`共${items.length}项订阅`, 10, "medium", C.muted), mkSpacer()], 0, { height: 13, padding: [0, 5, 0, 5] });

  const extra = items.length > 2 ? `+${items.length - 2}` : "";
  const bottom = next
    ? mkRow([
      mkDot(next.color, 5),
      mkFlexLeft(next.name, 11, "medium", C.main, { minScale: 0.78 }),
      mkText(dayShort(next.diff), 11, "semibold", dayColor(next.diff)),
      ...(extra ? [mkText(extra, 9.5, "medium", C.muted)] : [])
    ], 4.5, { height: 15, padding: [0, 5, 0, 5] })
    : mkRow([mkText(`每${cycleText(hero.cycle)}自动续费`, 10.5, "regular", C.muted), mkSpacer()], 0, { height: 15, padding: [0, 5, 0, 5] });

  return {
    type: "widget",
    padding: [9, 6, 9, 6],
    gap: 0,
    refreshAfter: opts.refreshIso,
    backgroundGradient: cardGradient(hero, 175),
    children: [
      mkRow([
        { type: "image", src: "sf-symbol:bell.circle.fill", width: 13, height: 13, color: C.main },
        mkText("订阅提醒", 12, "bold", C.main),
        mkSpacer()
      ], 4, { height: 15, padding: [0, 5, 0, 5] }),
      mkSpacer(1),
      rateRow,
      mkSpacer(),
      mkRow([mkText(hero.name, 12, "semibold", C.main, { minScale: 0.78 }), mkSpacer()], 0, { height: 16, padding: [0, 5, 0, 5] }),
      mkSpacer(1),
      mkRow([mkBigDays(hero, 24, 25), mkSpacer()], 0, { height: 25, padding: [0, 5, 0, 5] }),
      mkSpacer(1),
      mkRow([mkText(datePrice(hero), 9.5, "medium", C.secondary, { minScale: 0.75 }), mkSpacer()], 0, { height: 13, padding: [0, 5, 0, 5] }),
      mkSpacer(2),
      mkHProgressLeft(hero, 132, 9),
      mkSpacer(),
      mkRow([mkCol([], 0, { flex: 1, height: 0.5, backgroundColor: C.divider })], 0, { height: 0.5, padding: [0, 5, 0, 5] }),
      mkSpacer(3),
      bottom
    ]
  };
}

// ---------- 中号（设计 1：1+2 苹果 Bento 黄金构图 + 全条目自适应） ----------

function mkMediumPanorama(hero) {
  const kv = (k, v, bold = false, mutedVal = false) => mkRow([
    mkText(k, 10.5, "regular", C.muted),
    mkSpacer(),
    mkText(v, 11.5, bold ? "semibold" : "medium", mutedVal ? C.muted : C.main, { textAlign: "right", minScale: 0.75 })
  ], 2, { height: 16 });
  const amountVal = hero.amount ? hero.amount.text : "未填";
  return mkRow([
    mkCol([
      mkRow([mkText(hero.name, 13.5, "semibold", C.main, { minScale: 0.78 }), mkSpacer()], 0, { height: 17, padding: [0, 5, 0, 5] }),
      mkSpacer(),
      mkRow([mkBigDays(hero, 32, 32), mkSpacer()], 0, { height: 32, padding: [0, 5, 0, 5] }),
      mkSpacer(5),
      mkHProgressLeft(hero, 132, 9)
    ], 0, { flex: 1 }),
    mkVDivider(),
    mkCol([
      mkSpacer(),
      kv("下次续费", `${hero.month}/${hero.day} ${hero.week}`),
      mkSpacer(6),
      kv("单次金额", amountVal, Boolean(hero.amount), !hero.amount),
      mkSpacer(6),
      kv("扣费周期", `每${cycleText(hero.cycle)}`),
      mkSpacer()
    ], 0, { width: 118 })
  ], 12, {
    flex: 1,
    padding: [10, 12, 7, 7],
    borderRadius: 14,
    backgroundGradient: cardGradient(hero, 260),
    borderWidth: 0.75,
    borderColor: cardBorder(hero),
    ...heroShadow(hero)
  });
}

function mkMediumCompactList(restAll, totalCount) {
  const hasOverflow = restAll.length > 4;
  const visible = hasOverflow ? restAll.slice(0, 3) : restAll;
  const children = [];
  for (const it of visible) {
    if (children.length) children.push(mkHDivider());
    children.push(mkRow([
      mkDot(it.color, 5),
      mkFlexLeft(it.name, 12, "medium", C.main, { minScale: 0.75 }),
      mkFixedRight(it.price, 50, 10.5, "regular", C.muted, { minScale: 0.62 }),
      mkFixedRight(dayShort(it.diff), 34, 11.5, "bold", dayColor(it.diff), { minScale: 0.72 })
    ], 4, { flex: 1 }));
  }
  if (hasOverflow) {
    children.push(mkHDivider());
    children.push(mkRow([
      mkText(`还有 ${restAll.length - 3} 项订阅`, 10.5, "medium", C.muted),
      mkSpacer(),
      mkText(`共 ${totalCount} 项`, 10, "medium", C.muted)
    ], 4, { height: 18 }));
  }
  return mkCol(children, 0, {
    flex: 1,
    padding: [4, 9, 4, 9],
    borderRadius: 14,
    backgroundColor: C.panelBg,
    borderWidth: 0.75,
    borderColor: C.panelBorder,
    ...subShadow
  });
}

function renderMedium(items, opts) {
  let body;
  if (items.length === 1) {
    body = mkMediumPanorama(items[0]);
  } else if (items.length === 2) {
    // 左右主次宽卡（28:25 == 1.12:1）
    body = mkRow(items.map((it, idx) => mkCol([
      mkRow([mkText(it.name, 12.5, "semibold", C.main, { minScale: 0.78 }), mkSpacer()], 0, { height: 16, padding: [0, 5, 0, 5] }),
      mkSpacer(),
      mkRow([mkBigDays(it, 26, 27), mkSpacer()], 0, { height: 27, padding: [0, 5, 0, 5] }),
      mkSpacer(),
      mkRow([mkText(datePrice(it), 10.5, "medium", C.secondary, { minScale: 0.75 }), mkSpacer()], 0, { height: 14, padding: [0, 5, 0, 5] }),
      mkSpacer(4),
      mkHProgressLeft(it, idx === 0 ? 140 : 124, 9)
    ], 0, {
      flex: idx === 0 ? 28 : 25,
      padding: [9, 5, 6, 5],
      borderRadius: 14,
      backgroundGradient: idx === 0 ? cardGradient(it, 145) : subtleCardGradient(it, 125),
      borderWidth: 0.75,
      borderColor: idx === 0 ? cardBorder(it) : C.panelBorder,
      ...(idx === 0 ? heroShadow(it) : subShadow)
    })), 9, { flex: 1 });
  } else if (items.length === 3) {
    // 1+2 苹果 Bento 黄金构图：左 1 方主卡 + 右 2 两行横条进度卡
    const hero = items[0], rightItems = items.slice(1);
    const leftHero = mkCol([
      mkRow([mkText(hero.name, 12.5, "semibold", C.main, { minScale: 0.78 }), mkSpacer()], 0, { height: 16, padding: [0, 5, 0, 5] }),
      mkSpacer(),
      mkRow([mkBigDays(hero, 27, 28), mkSpacer()], 0, { height: 28, padding: [0, 5, 0, 5] }),
      mkSpacer(),
      mkRow([mkText(datePrice(hero), 10, "medium", C.secondary, { minScale: 0.74 }), mkSpacer()], 0, { height: 13, padding: [0, 5, 0, 5] }),
      mkSpacer(4),
      mkHProgressLeft(hero, 106, 9)
    ], 0, {
      width: 116,
      padding: [9, 5, 6, 5],
      borderRadius: 14,
      backgroundGradient: cardGradient(hero, 140),
      borderWidth: 0.75,
      borderColor: cardBorder(hero),
      ...heroShadow(hero)
    });
    const rightCol = mkCol(rightItems.map(it => mkCol([
      mkSpacer(),
      mkRow([
        mkText(it.name, 12.5, "semibold", C.main, { minScale: 0.76 }),
        mkText(`${it.month}/${it.day}`, 10, "regular", C.muted),
        mkSpacer(),
        mkText(dayShort(it.diff), 13.5, "bold", dayColor(it.diff), { textAlign: "right", minScale: 0.78 })
      ], 5, { height: 15, padding: [0, 0, 0, 5] }),
      mkSpacer(3.5),
      mkRow([
        mkHProgressImg(it, 92, 9),
        mkSpacer(),
        mkText(it.price, 10.5, "medium", C.secondary, { textAlign: "right", minScale: 0.72 })
      ], 6, { height: 13.5 }),
      mkSpacer()
    ], 0, {
      flex: 1,
      padding: [5, 10, 5, 5],
      borderRadius: 13,
      backgroundGradient: subtleCardGradient(it, 155),
      borderWidth: 0.75,
      borderColor: C.panelBorder,
      ...subShadow
    })), 7, { flex: 1 });
    body = mkRow([leftHero, rightCol], 8, { flex: 1 });
  } else if (items.length === 4) {
    // 2×2 四宫格横条卡：与 3 条右卡同源的两行横向进度条语法
    const mkTile = (it, isFirst) => mkCol([
      mkSpacer(),
      mkRow([
        mkText(it.name, 11.5, "semibold", C.main, { minScale: 0.76 }),
        mkSpacer(),
        mkText(dayShort(it.diff), 12.5, "bold", dayColor(it.diff), { textAlign: "right", minScale: 0.78 })
      ], 4, { height: 15, padding: [0, 0, 0, 5] }),
      mkSpacer(3.5),
      mkRow([
        mkHProgressImg(it, 68, 9),
        mkSpacer(),
        mkText(it.price, 10, "medium", C.secondary, { textAlign: "right", minScale: 0.70 })
      ], 5, { height: 13 }),
      mkSpacer()
    ], 0, {
      flex: 1,
      padding: [5, 9, 5, 4],
      borderRadius: 12,
      ...(isFirst
        ? { backgroundGradient: cardGradient(it, 130), borderColor: cardBorder(it), ...heroShadow(it) }
        : { backgroundColor: C.panelBg, borderColor: C.panelBorder, ...subShadow }),
      borderWidth: 0.75
    });
    body = mkCol([
      mkRow([mkTile(items[0], true), mkTile(items[1], false)], 7, { flex: 1 }),
      mkRow([mkTile(items[2], false), mkTile(items[3], false)], 7, { flex: 1 })
    ], 7, { flex: 1 });
  } else {
    // ≥5 条：左主卡（104pt 统一左轴语法）+ 右等高定宽紧凑列表（超 5 条底部显余量）
    const hero = items[0], restAll = items.slice(1);
    const leftHero = mkCol([
      mkRow([mkText(hero.name, 12, "semibold", C.main, { minScale: 0.76 }), mkSpacer()], 0, { height: 15, padding: [0, 5, 0, 5] }),
      mkSpacer(),
      mkRow([mkBigDays(hero, 25, 26), mkSpacer()], 0, { height: 26, padding: [0, 5, 0, 5] }),
      mkSpacer(),
      mkRow([mkText(datePrice(hero), 9.5, "medium", C.secondary, { minScale: 0.72 }), mkSpacer()], 0, { height: 13, padding: [0, 5, 0, 5] }),
      mkSpacer(4),
      mkHProgressLeft(hero, 94, 9)
    ], 0, {
      width: 104,
      padding: [8, 5, 5, 5],
      borderRadius: 14,
      backgroundGradient: cardGradient(hero, 125),
      borderWidth: 0.75,
      borderColor: cardBorder(hero),
      ...heroShadow(hero)
    });
    body = mkRow([leftHero, mkMediumCompactList(restAll, items.length)], 8, { flex: 1 });
  }

  return widget(opts, [mkTitle(opts), body], [11, 13, 11, 13], 8);
}

// ---------- 大号 / 特大号（统一 Bento 视觉 + 列表行竖向品牌色发光进度条） ----------

function estPriceWidth(s) {
  let w = 0;
  for (const ch of String(s)) w += ch.codePointAt(0) >= 0x2E80 ? 11.5 : (ch === " " ? 3.5 : 6.8);
  return w;
}

function mkLargeList(restAll, totalCount, maxVisible, extraLarge = false) {
  const hasOverflow = restAll.length > maxVisible;
  const visible = hasOverflow ? restAll.slice(0, maxVisible - 1) : restAll;
  const detailed = !hasOverflow && visible.length <= (maxVisible === 5 ? 3 : 4);
  const maxPriceNat = visible.reduce((m, it) => Math.max(m, estPriceWidth(it.price)), 0);
  const priceWidth = Math.max(64, Math.min(extraLarge ? 120 : 86, Math.ceil(maxPriceNat * 0.78) + 4));
  const children = [];
  for (const it of visible) {
    if (children.length) children.push(mkHDivider());
    const nameBlock = mkCol([
      mkRow([mkText(it.name, detailed ? 13.5 : 12.5, "semibold", C.main, { minScale: 0.78 }), mkSpacer()], 0, { height: detailed ? 18 : 17 }),
      ...(detailed ? [mkRow([mkText(`${it.month}月${it.day}日 ${it.week}`, 10.5, "regular", C.muted), mkSpacer()], 0, { height: 14 })] : [])
    ], detailed ? 2 : 0, { flex: 1 });
    children.push(mkRow([
      mkVProgress(it, detailed ? 28 : 20, detailed ? 12 : 10),
      nameBlock,
      mkFixedRight(it.price, priceWidth, 11.5, "regular", C.secondary, { minScale: 0.70 }),
      mkFixedRight(dayShort(it.diff), 46, detailed ? 14 : 13, "bold", dayColor(it.diff), { minScale: 0.76 })
    ], 8, { flex: 1 }));
  }
  if (hasOverflow) {
    children.push(mkHDivider());
    children.push(mkRow([
      mkText(`还有 ${restAll.length - (maxVisible - 1)} 项订阅未显示`, 11, "medium", C.muted),
      mkSpacer(),
      mkText(`共 ${totalCount} 项`, 10.5, "medium", C.muted)
    ], 4, { height: 22 }));
  }
  return mkCol(children, 0, {
    flex: 1,
    padding: [6, 12, 6, 8],
    borderRadius: 14,
    backgroundColor: C.panelBg,
    borderWidth: 0.75,
    borderColor: C.panelBorder,
    ...subShadow
  });
}

function renderLarge(items, opts, extraLarge = false) {
  const hero = items[0], restAll = items.slice(1);
  // 有未计入金额的说明时少排一行，给页脚留出空间。
  const maxVisible = opts.omitted ? 5 : 6;
  const heroCard = mkCol([
    mkRow([
      mkBigDays(hero, 38, 38),
      mkCol([
        mkRow([mkText(hero.name, 15.5, "bold", C.main, { minScale: 0.78 }), mkSpacer()], 0, { height: 18 }),
        mkRow([mkText(`${hero.month}月${hero.day}日 ${hero.week}`, 11, "regular", C.muted), mkSpacer()], 0, { height: 14 }),
        mkRow([mkText(hero.price, 12, "semibold", C.secondary, { minScale: 0.76 }), mkSpacer()], 0, { height: 15 })
      ], 1, { flex: 1 })
    ], 12, { padding: [0, 5, 0, 5] }),
    mkHProgressLeft(hero, extraLarge ? 420 : 274, 10)
  ], 7, {
    padding: [11, 8, 8, 8],
    borderRadius: 16,
    backgroundGradient: cardGradient(hero, extraLarge ? 420 : 260),
    borderWidth: 0.75,
    borderColor: cardBorder(hero),
    ...heroShadow(hero)
  });

  const list = restAll.length
    ? mkLargeList(restAll, items.length, maxVisible, extraLarge)
    : mkCol([
      mkSpacer(),
      mkRow([mkSpacer(), mkText("当前仅配置 1 项订阅", 12.5, "regular", C.muted), mkSpacer()]),
      mkSpacer()
    ], 0, {
      flex: 1,
      padding: 12,
      borderRadius: 14,
      backgroundColor: C.panelBg,
      borderWidth: 0.75,
      borderColor: C.panelBorder,
      ...subShadow
    });

  return widget(opts, [
    mkTitle(opts),
    heroCard,
    list,
    ...(opts.omitted ? [mkRow([mkText(`${opts.omitted}项金额未计入月均`, 11, "regular", C.muted), mkSpacer()])] : [])
  ], 14, 11);
}

// ---------- 锁屏组件 ----------

function renderAccessory(family, items, opts) {
  const base = children => ({ type: "widget", refreshAfter: opts.refreshIso, children });
  const first = items[0], error = opts.errors.length ? errorSummary(opts) : "";
  if (!first) return base([mkText(error || "无订阅", 12, "medium", "#FFFFFF")]);
  if (family === "accessoryInline") {
    return base([mkText(error ? `${error} · ${first.name}` : `${first.name} · ${whenText(first.diff)}`, 12, "medium", "#FFFFFF")]);
  }
  if (family === "accessoryCircular") {
    // 错误优先占据名称行；单色锁屏保留圆环轨道，未来首期不绘制进度弧。
    const name = error ? `${opts.errors.length}项配置有误` : Array.from(first.name).slice(0, 5).join("");
    return base([mkRow([mkSpacer(), mkCol([
      mkSpacer(),
      mkRow([
        mkText(first.diff === 0 ? "今天" : first.diff, first.diff === 0 ? 17 : String(first.diff).length > 4 ? 13.5 : String(first.diff).length > 3 ? 16 : 22, "bold", "#FFFFFF"),
        ...(first.diff === 0 ? [] : [mkText("天", 8.5, "medium", "#FFFFFFCC")])
      ], 2, { alignItems: "end" }),
      mkText(name, 9, "medium", "#FFFFFFCC", { textAlign: "center" }), mkSpacer()
    ], 1, { width: 64, height: 64, alignItems: "center", padding: [0, 6, 0, 6], backgroundImage: ringSrc(first.hasProgress ? first.progress : null) }), mkSpacer()])]);
  }
  const row = (it, size, weight) => {
    const digits = String(it.diff).length;
    const dayW = digits >= 4 ? 48 : digits === 3 ? 40 : 34;
    return mkRow([
      mkFlexLeft(it.name, size, weight, "#FFFFFF", { minScale: 0.78 }),
      mkFixedRight(dayShort(it.diff), dayW, size, "semibold", "#FFFFFF", { minScale: 0.76 })
    ], 4, { height: size >= 13 ? 17 : 15 });
  };
  return base([
    row(first, 13.5, "semibold"), mkSpacer(1),
    mkText(error || datePrice(first), 10.5, "regular", "#FFFFFFCC"), mkSpacer(2),
    ...(items[1] ? [row(items[1], 12, "medium")] : [])
  ]);
}

function ringSrc(progress) {
  const stroke = 4.7, radius = 50 - stroke / 2 - 0.5, length = 2 * Math.PI * radius;
  let arc = "";
  if (progress != null && progress > 0) {
    if (progress >= 1) {
      arc = `<circle cx='50' cy='50' r='${radius}' fill='none' stroke='white' stroke-width='${stroke}'/>`;
    } else {
      // 补偿圆头线帽在两端的额外延伸，确保未满 100% 时仍留出清晰缺口。
      const dashLen = Math.max(0.5, (length - stroke * 1.4) * progress);
      arc = `<circle cx='50' cy='50' r='${radius}' fill='none' stroke='white' stroke-width='${stroke}' stroke-linecap='round' stroke-dasharray='${dashLen.toFixed(1)} ${length.toFixed(1)}' transform='rotate(-90 50 50)'/>`;
    }
  }
  return `data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><circle cx='50' cy='50' r='${radius}' fill='none' stroke='white' stroke-opacity='0.20' stroke-width='${stroke}'/>${arc}</svg>`;
}

// ---------- 入口 ----------

export default async function (ctx = {}) {
  try {
    const env = ctx.env || {}, errors = [];
    const tz = parseTimezone(env.TZ_OFFSET, errors);
    const t = today(tz), remindDays = parseRemindDays(env.REMIND_DAYS, errors);
    const items = parseSubs(env, errors).map(sub => computeRenewal(sub, t.todayMs)).sort((a, b) => a.diff - b.diff || a.slot - b.slot);
    if (errors.length) console.log(`[SubReminder] ${errors.join("；")}`);
    // NOTIFY 为全局开关；定时和手动不受静音限制，小组件刷新在本地 07:30 前静音并排期到 07:30 补推。
    const isEnvOff = v => /^(?:false|0|no|off|disabled|关闭|否)$/i.test(String(v ?? "true").trim());
    let refreshIso = t.refreshIso;
    if (!isEnvOff(env.NOTIFY)) {
      if (ctx.widgetFamily && t.isQuiet) {
        const maxRemind = remindDays[remindDays.length - 1];
        if (t.morningIso && items.some(it => it.diff <= maxRemind)) {
          refreshIso = t.morningIso;
        }
      } else {
        try {
          notifyIfNeeded(ctx, items, remindDays, t.todayMs);
        } catch (e) {
          console.log(`[SubReminder] notification phase failed: ${e}`);
        }
      }
    }
    if (!ctx.widgetFamily) return;
    const showTotal = !isEnvOff(env.SHOW_TOTAL);
    const { totals, omitted } = monthlyTotals(items);
    const opts = {
      showTotal, totals,
      // 只有标题实际显示月均时（无配置错误且有月均），"未计入月均"的说明才有意义，否则不占大号列表的行位。
      omitted: !errors.length && showTotal && totals.length ? omitted : 0,
      errors, refreshIso
    };
    const family = String(ctx.widgetFamily);
    if (family.startsWith("accessory")) return renderAccessory(family, items, opts);
    if (!items.length) return emptyWidget(opts, family === "systemSmall");
    if (family === "systemSmall") return renderSmall(items, opts);
    if (family === "systemMedium") return renderMedium(items, opts);
    return renderLarge(items, opts, family === "systemExtraLarge");
  } catch (e) {
    console.log(`[SubReminder] failed: ${e}`);
    if (!ctx.widgetFamily) return;
    // 此兜底不读取环境、时区或当前日期，入口任意阶段失败仍可返回组件。
    return { type: "widget", padding: 8, children: [mkText("订阅提醒出错", 12, "medium", C.red)] };
  }
}