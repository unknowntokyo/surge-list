/**
 * =======================================
 * 📌 时光倒数小组件
 *
 * ✨ 主要功能：
 * • 双模式运行：支持中号桌面小组件（generic）与每日定时推送（schedule，如 0 8 * * *）。
 * • 节日计算：内置农历算法数组，支持计算法定节假日、民俗节日、国际节日和专属纪念日倒计时。
 * • 官方假期：法定分类优先使用 NateScarlet/holiday-cn 官方放假数据，并支持连续假期智能合并与 2025+ 法定新规兜底。
 * • 时区基准：采用 UTC+8（北京时间）固定时区进行日期、倒计时与刷新时间计算。
 * • 自定义配置：支持最多 6 个专属纪念日，支持公历与农历（每年/一次性）、公历 2/29 自动跳至下一个闰年。
 * • 排序与显示：支持按倒数天数及分类优先级排序，支持常用节日别名与跨分类置顶（置顶最多展示 2 项）。
 * • 状态响应：可根据工作日、周末、法定放假日和调休工作日状态切换背景渐变色。
 * • 当天提醒：节日 / 专属日期首日支持系统通知提醒（定时任务按所配 cron 准点推送，纯 cron 失败重试可配合小组件刷新或追加兜底 cron；小组件刷新在北京时间 08:02 后兜底补推，凌晨不打扰，失败自动安排 10 分钟后重试）。
 *
 * ⚙️ 环境变量说明：
 *
 * 可用环境变量：
 *
 * 1. ENABLE_PRIORITY_SORT
 *    同天数冲突时是否启用节日优先级排序。
 *    默认：true
 *
 * 2. ENABLE_EXCLUSIVE_WEIGHT
 *    专属纪念日是否提高显示权重（需配合 ENABLE_PRIORITY_SORT=true 生效）。
 *    默认：true
 *
 * 3. ENABLE_AUTO_THEME
 *    是否启用周末 / 法定放假日 / 调休工作日背景主题判断。
 *    默认：true
 *
 * 4. ENABLE_NOTIFY
 *    是否在节日 / 专属纪念日首日发送系统通知提醒。
 *    默认：true
 *
 * 5. PINNED_HOLIDAY
 *    指定需要置顶显示的节日名称，支持常用别名（如 国庆→国庆节、五一→劳动节）。
 *    多个名称可用以下任意符号分隔：、 ， , / ; ；
 *    留空或填 - / 无 表示不置顶。
 *
 *    限制：最多 12 项、总长度最多 120 字符、单项最多 20 字符。
 *
 * 6. EXCLUSIVE_NAME_1 ~ EXCLUSIVE_NAME_6 与 EXCLUSIVE_DATE_1 ~ EXCLUSIVE_DATE_6
 *    专属纪念日名称与日期（配对使用）。
 *
 *    日期支持以下格式（支持 /、-、／ 分隔）：
 *    • 公历每年：M/D（如 5/20、2/29 自动计算至下一个闰年）
 *    • 公历一次性：YYYY/M/D（如 2028/10/15）
 *    • 农历每年：L M/D 或 农历M/D（如 L12/3、农历12/3；小月无三十自动顺退廿九，暂不支持闰月）
 *    • 农历一次性：LYYYY/M/D 或 农历YYYY/M/D（如 L2026/7/13，不含小月顺退）
 *
 * ✅ 配置示例：
 *
 * env:
 *   ENABLE_PRIORITY_SORT: "true"
 *   ENABLE_EXCLUSIVE_WEIGHT: "true"
 *   ENABLE_AUTO_THEME: "true"
 *   ENABLE_NOTIFY: "true"
 *   PINNED_HOLIDAY: "春节,国庆,中秋"
 *   EXCLUSIVE_NAME_1: "🥳"
 *   EXCLUSIVE_DATE_1: "农历12/3"
 *   EXCLUSIVE_NAME_2: "纪念日"
 *   EXCLUSIVE_DATE_2: "2028/10/15"
 * =======================================
 */

const RANDOM_NOTICES = [
  " 距离放假，还要摸鱼多少天？",
  " 坚持住，就快放假啦！",
  " 上班好累呀，下顿吃啥？",
  " 努力，我还能加班24小时！",
  " 躺平中，等放假",
  " 施主请回，此饼不吃",
  " 只有摸鱼才是赚老板的钱",
  " 小乌龟慢慢爬",
  " 加油，明天会更好！",
  " 生活本该如此轻松",
  " 好累，但还能坚持一会儿",
  " 快放假啦，期待放松的时光",
  " 给自己加个鸡腿！",
  " 佛系上班，一切随缘",
  " 我的理想是：不上班还有钱",
  " 放弃幻想，认清现状，低调搬砖",
  " 生活碎片，拼凑成诗",
  " 慢慢走，沿途的花都开了",
  " 没什么期待，也就没什么失望",
  " 所谓的成长，就是学会不抱希望",
  " 只要努力工作，老板的午餐就是我的",
  " 今天的任务是：不干活！",
  " 用力生活，用力摸鱼"
];

const C = {
  bgWorkday: [
    { light: "#FFFFFF", dark: "#1C1C1E" },
    { light: "#F2F2F7", dark: "#0C0C0E" }
  ],
  bgWeekend: [
    { light: "#F4F8FF", dark: "#111827" },
    { light: "#E6F2FF", dark: "#0B0F19" }
  ],
  main: { light: "#1C1C1E", dark: "#FFFFFF" },
  sub: { light: "#48484A", dark: "#D1D1D6" },
  muted: { light: "#8E8E93", dark: "#8E8E93" },
  gold: { light: "#B58A28", dark: "#D6A53A" },
  red: { light: "#CA3B32", dark: "#FF453A" },
  blue: { light: "#3A5F85", dark: "#5E8EB8" },
  blue2: { light: "#007AFF", dark: "#0A84FF" },
  teal: { light: "#628C7B", dark: "#73A491" },
  green: { light: "#34C759", dark: "#30D158" },
  purple: { light: "#D14FE2", dark: "#CA31E1" },
  transparent: "#00000000"
};

const BACKGROUND_GRADIENTS = {
  workday: {
    type: "linear",
    colors: C.bgWorkday,
    startPoint: { x: 0, y: 0 },
    endPoint: { x: 1, y: 1 }
  },
  weekend: {
    type: "linear",
    colors: C.bgWeekend,
    startPoint: { x: 0, y: 0 },
    endPoint: { x: 1, y: 1 }
  }
};

const getBackgroundGradient = themeKey =>
  BACKGROUND_GRADIENTS[themeKey] || BACKGROUND_GRADIENTS.workday;

const CATEGORY_CONFIG = [
  { key: "legal", label: "法定", icon: "building.columns.fill", color: C.red },
  { key: "folk", label: "民俗", icon: "moon.stars.fill", color: C.gold },
  { key: "intl", label: "国际", icon: "globe.americas.fill", color: C.blue },
  { key: "exclusive", label: "专属", icon: "gift.fill", color: C.teal }
];

const CATEGORY_KEYS = CATEGORY_CONFIG.map(cfg => cfg.key);

const basePriority = Object.assign(Object.create(null), {
  legal: 3,
  folk: 2,
  intl: 1,
  exclusive: 2
});

const specialPriority = Object.assign(Object.create(null), {
  春节: 10,
  国庆节: 9,
  元旦: 7,
  清明节: 7,
  端午节: 7,
  中秋节: 7,
  除夕: 6
});

const DAY_MS = 86400000;
const BJ_OFFSET_MS = 8 * 3600000;
const LUNAR_BASE_MS = Date.UTC(1900, 0, 31);
const HTTP_TIMEOUT_MS = 5000;
const WIDGET_OFFICIAL_HTTP_TIMEOUT_MS = 1500;
const CRON_OFFICIAL_HTTP_TIMEOUT_MS = 3500;

const OFFICIAL_REFRESH_INTERVAL_MS = 3 * DAY_MS;
const OFFICIAL_FAILED_RETRY_INTERVAL_MS = DAY_MS;
const OFFICIAL_MISSING_RETRY_INTERVAL_MS = 2 * 3600 * 1000;

const NOTIFY_FAILED_RETRY_INTERVAL_MS = 10 * 60 * 1000;
const NOTIFY_PANEL_START_HOUR = 8;
const NOTIFY_PANEL_CRON_GRACE_MINUTES = 2;
const NOTIFY_CRON_LEASE_MS = 20 * 1000;

const DISPLAY_MAX_WIDTH = 45;
const TOP_PINNED_DISPLAY_LIMIT = 2;
const CATEGORY_CACHE_LIMIT = 7;

const SHARED_STORAGE_SCOPE = "countdown";
const OFFICIAL_HOLIDAY_KEY =
  `${SHARED_STORAGE_SCOPE}:official_holidays:v3`;
const NOTIFY_KEY = `${SHARED_STORAGE_SCOPE}:notify:v1`;
const NOTIFY_CRON_LEASE_KEY =
  `${SHARED_STORAGE_SCOPE}:notify_cron_lease:v1`;

const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const EXCLUSIVE_NAME_KEY_RE = /^EXCLUSIVE_NAME_\d+$/;
const EXCLUSIVE_DATE_KEY_RE = /^EXCLUSIVE_DATE_\d+$/;
const TEXT_TOKEN_RE = /[\d\/a-zA-Z.\-]+天?|./gu;
const LINE_TRIM_RE = /^[，\s]+|[，\s]+$/g;
const NAME_LIST_SEPARATOR_RE = /[、，,/;；]+/;
const NAME_LIST_SEPARATOR_CHAR_RE = /^[、，,/;；]$/;
const ANNUAL_SLASH_DATE_RE = /^(\d{1,2})\/(\d{1,2})$/;
const ONCE_SLASH_DATE_RE = /^(\d{4})\/(\d{1,2})\/(\d{1,2})$/;
const LUNAR_PREFIX_RE = /^(?:[Ll]|农历)\s*/;
const TEMPLATE_PLACEHOLDER_RE = /^\{\{\{[A-Za-z0-9_]+\}\}\}$/;
const EMPTY_ARG_SENTINEL_RE = /^(?:-|无|none|null|\(null\))$/i;
const INVISIBLE_TEXT_CHARS_RE = /[\u200B\u200C\u2060\uFEFF\u00AD]/g;
const INVISIBLE_STRICT_CHARS_RE = /[\u200B-\u200D\u2060\uFEFF\u00AD]/g;

const HOLIDAY_ALIAS_MAP = Object.assign(Object.create(null), {
  国庆: "国庆节",
  中秋: "中秋节",
  端午: "端午节",
  清明: "清明节",
  五一: "劳动节",
  劳动: "劳动节",
  元宵: "元宵节",
  七夕: "七夕节",
  中元: "中元节",
  重阳: "重阳节",
  寒衣: "寒衣节",
  腊八: "腊八节",
  情人: "情人节",
  妇女: "妇女节",
  三八: "妇女节",
  母亲: "母亲节",
  儿童: "儿童节",
  六一: "儿童节",
  父亲: "父亲节",
  万圣: "万圣节",
  感恩: "感恩节",
  圣诞: "圣诞节"
});

const LAYOUT_CONFIG = {
  fz: 13.5,
  icz: 13.5,
  lw: 52,
  maxW: DISPLAY_MAX_WIDTH,
  rowGap: 4,
  titleFz: 15,
  titleIcz: 16,
  topFz: 12.5
};

const mkText = (text, size, weight, color, opts = {}) => ({
  type: "text",
  text: String(text ?? ""),
  font: { size, weight },
  textColor: color,
  ...opts
});

const mkRow = (children, gap = 4, opts = {}) => ({
  type: "stack",
  direction: "row",
  alignItems: "center",
  gap,
  children,
  ...opts
});

const mkIcon = (src, color, size = 13) => ({
  type: "image",
  src: `sf-symbol:${src}`,
  color,
  width: size,
  height: size
});

const mkSpacer = length =>
  length != null ? { type: "spacer", length } : { type: "spacer" };

const pad2 = n => String(n).padStart(2, "0");
const YMD = (y, m, d) => `${y}/${pad2(m)}/${pad2(d)}`;

function getBeijingDateContext(nowMs = Date.now()) {
  const bjDate = new Date(nowMs + BJ_OFFSET_MS);
  const year = bjDate.getUTCFullYear();
  const month = bjDate.getUTCMonth() + 1;
  const day = bjDate.getUTCDate();
  const hour = bjDate.getUTCHours();
  const minute = bjDate.getUTCMinutes();

  const todayMs = Date.UTC(year, month - 1, day);
  const todayIso = `${year}-${pad2(month)}-${pad2(day)}`;
  const todayStr = `${year}_${month}_${day}`;
  const nextRefreshMs =
    Date.UTC(year, month - 1, day + 1, 0, 1) - BJ_OFFSET_MS;

  return {
    year,
    month,
    day,
    hour,
    minute,
    nowMs,
    weekday: bjDate.getUTCDay(),
    todayMs,
    todayIso,
    todayStr,
    nextRefreshIso: new Date(nextRefreshMs).toISOString()
  };
}

const msToYMD = ms => {
  if (!Number.isFinite(ms)) return null;

  const date = new Date(ms);

  return YMD(
    date.getUTCFullYear(),
    date.getUTCMonth() + 1,
    date.getUTCDate()
  );
};

const DISPLAY_NAME_MAP = Object.assign(Object.create(null), {
  端午节: "🐲",
  七夕节: "💘",
  万圣节: "🎃"
});

const displayName = name => DISPLAY_NAME_MAP[name] ?? name;

function splitNameList(value) {
  return String(value ?? "")
    .split(NAME_LIST_SEPARATOR_RE)
    .map(s => s.trim())
    .filter(Boolean);
}

const EMPTY_HOLIDAY_NAME_PARTS = [];
const HOLIDAY_NAME_PARTS_CACHE = new Map();
const HOLIDAY_NAME_PARTS_CACHE_LIMIT = 256;

function splitHolidayNames(name) {
  const raw = String(name ?? "").trim();

  if (!raw) return EMPTY_HOLIDAY_NAME_PARTS;

  const cached = HOLIDAY_NAME_PARTS_CACHE.get(raw);
  if (cached) return cached;

  const parts = splitNameList(raw);

  if (HOLIDAY_NAME_PARTS_CACHE.size >= HOLIDAY_NAME_PARTS_CACHE_LIMIT) {
    HOLIDAY_NAME_PARTS_CACHE.clear();
  }

  HOLIDAY_NAME_PARTS_CACHE.set(raw, parts);

  return parts;
}

function partsIntersect(parts, partSet) {
  if (
    !Array.isArray(parts) ||
    parts.length === 0 ||
    !(partSet instanceof Set) ||
    partSet.size === 0
  ) {
    return false;
  }

  return parts.some(part => partSet.has(part));
}

function addHolidayNameTokens(targetSet, name) {
  if (!(targetSet instanceof Set)) return;

  for (const part of splitHolidayNames(name)) {
    targetSet.add(part);
  }
}

function holidayNameMatchesTokenSet(name, tokenSet) {
  if (!(tokenSet instanceof Set) || tokenSet.size === 0) return false;

  return splitHolidayNames(name).some(part => tokenSet.has(part));
}

function getSpecialHolidayPriority(name) {
  const names = splitHolidayNames(name);

  let maxPriority = Number.isFinite(specialPriority[name])
    ? specialPriority[name]
    : undefined;

  for (const n of names) {
    const p = specialPriority[n];

    if (Number.isFinite(p)) {
      maxPriority =
        maxPriority === undefined ? p : Math.max(maxPriority, p);
    }
  }

  return maxPriority;
}

function stripInvisibleChars(value, strict = false) {
  return String(value ?? "")
    .replace(strict ? INVISIBLE_STRICT_CHARS_RE : INVISIBLE_TEXT_CHARS_RE, "")
    .replace(/[\r\n]+/g, " ")
    .trim();
}

function normalizeHolidayMatchName(name) {
  return stripInvisibleChars(name, false);
}

function mergeItemCoverage(target, source) {
  if (!target || !source || target.diff !== source.diff) {
    return;
  }

  const sourceDuration = Math.max(1, Number(source.duration) || 1);

  if (sourceDuration > (Number(target.duration) || 1)) {
    target.duration = sourceDuration;
  }

  if (source.coversCustom) {
    target.coversCustom = true;

    if (source.coveredCustomNames && source.coveredCustomNames.size > 0) {
      if (!target.coveredCustomNames) {
        target.coveredCustomNames = new Set();
      }

      for (const customName of source.coveredCustomNames) {
        target.coveredCustomNames.add(customName);
      }
    }
  }

  if (source.coversBuiltin) {
    target.coversBuiltin = true;
  }
}

function dedupeHolidayItemsByToken(items) {
  if (!Array.isArray(items) || items.length === 0) {
    return [];
  }

  const usedCustomNameSet = new Set();
  const usedTokenMap = new Map();
  const usedExactDisplayMap = new Map();
  const output = [];

  for (const item of items) {
    if (!item) continue;

    const normName = normalizeHolidayMatchName(item.name);
    const exactDisplayKey = normName
      ? `${normName}\0${formatPeriodStr(normName, item.diff, item.duration)}`
      : "";

    if (exactDisplayKey && usedExactDisplayMap.has(exactDisplayKey)) {
      mergeItemCoverage(usedExactDisplayMap.get(exactDisplayKey), item);
      continue;
    }

    const isPureCustom = item.sourceKind === "custom" && !item.coversBuiltin;

    if (isPureCustom) {
      if (!normName || usedCustomNameSet.has(normName)) {
        continue;
      }

      usedCustomNameSet.add(normName);
      usedExactDisplayMap.set(exactDisplayKey, item);
      output.push(item);
      continue;
    }

    const parts = splitHolidayNames(item.name);
    let matchedOwner = null;

    for (const part of parts) {
      if (usedTokenMap.has(part)) {
        matchedOwner = usedTokenMap.get(part);
        break;
      }
    }

    if (matchedOwner) {
      mergeItemCoverage(matchedOwner, item);
      continue;
    }

    if (item.coversCustom) {
      if (item.coveredCustomNames && item.coveredCustomNames.size > 0) {
        for (const customName of item.coveredCustomNames) {
          usedCustomNameSet.add(customName);
        }
      } else if (normName) {
        usedCustomNameSet.add(normName);
      }
    }

    for (const part of parts) {
      usedTokenMap.set(part, item);
    }

    if (exactDisplayKey) {
      usedExactDisplayMap.set(exactDisplayKey, item);
    }

    output.push(item);
  }

  return output;
}

const formatPeriodStr = (label, diff, duration = 1) => {
  if (diff === 0) return `今日 ${label}`;

  const total = Math.max(1, Number(duration) || 1);

  if (diff < 0 && total > 1) {
    const dayIndex = Math.floor(Math.abs(diff)) + 1;

    return dayIndex >= total
      ? `${label}最后一天`
      : `${label}第${dayIndex}天`;
  }

  return `${label} ${diff}天`;
};

const formatDisplayItem = item =>
  formatPeriodStr(displayName(item.name), item.diff, item.duration);

const toPublicCountdownItem = item => {
  const out = {
    name: item.name,
    diff: item.diff,
    duration: Math.max(1, Number(item.duration) || 1)
  };

  if (item.sourceKind === "custom") {
    out.sourceKind = "custom";
  }

  return out;
};

const formatTodayFestGroup = items => {
  let todayPrefixUsed = false;

  const parts = items.slice(0, 2).map(item => {
    const name = displayName(item.name);

    if (item.diff === 0) {
      if (!todayPrefixUsed) {
        todayPrefixUsed = true;
        return `今日 ${name}`;
      }

      return name;
    }

    return formatPeriodStr(name, item.diff, item.duration);
  });

  return `${parts.join("、")}${items.length > 2 ? "…" : ""}`;
};

const splitTextToLines = (str, maxW) => {
  const lines = [];
  let line = "";
  let w = 0;

  const tokens = String(str ?? "").match(TEXT_TOKEN_RE) || [];

  for (const token of tokens) {
    let tw;

    if (token.length > 1) {
      tw = token.endsWith("天")
        ? (token.length - 1) * 1.1 + 2
        : token.length * 1.1;
    } else {
      tw = token.charCodeAt(0) > 255 ? 2 : 1.1;
    }

    if (w + tw > maxW && line) {
      const cleaned = line.replace(LINE_TRIM_RE, "");
      if (cleaned) lines.push(cleaned);
      line = token;
      w = tw;
    } else {
      line += token;
      w += tw;
    }
  }

  if (line) {
    const cleaned = line.replace(LINE_TRIM_RE, "");
    if (cleaned) lines.push(cleaned);
  }

  return lines;
};

function buildDisplayCache(result, maxW = DISPLAY_MAX_WIDTH) {
  const limit = 3;
  const cache = {};

  for (const cfg of CATEGORY_CONFIG) {
    const text = (result?.[cfg.key] || [])
      .slice(0, limit)
      .map(formatDisplayItem)
      .join("，");

    cache[cfg.key] = {
      text,
      lines: text ? splitTextToLines(text, maxW) : []
    };
  }

  return cache;
}

function buildGridRows(displayCache, layoutConfig) {
  return CATEGORY_CONFIG.flatMap(cfg => {
    const cached = displayCache?.[cfg.key];
    const rawText = cached?.text;

    if (!rawText) return [];

    const lines = cached.lines || [];

    return lines.map((lineStr, idx) => ({
      type: "stack",
      direction: "row",
      alignItems: "start",
      gap: layoutConfig.rowGap,
      children: [
        mkRow(
          [
            mkRow(
              [
                mkSpacer(),
                mkIcon(
                  idx === 0 ? cfg.icon : "circle.fill",
                  idx === 0 ? cfg.color : C.transparent,
                  layoutConfig.icz
                ),
                mkSpacer()
              ],
              0,
              { width: layoutConfig.titleIcz }
            ),

            mkText(
              idx === 0 ? cfg.label : " ",
              layoutConfig.fz,
              "heavy",
              idx === 0 ? cfg.color : C.transparent
            ),

            mkSpacer()
          ],
          2,
          { width: layoutConfig.lw }
        ),

        mkRow(
          [
            mkText(lineStr, layoutConfig.fz, "medium", C.sub, {
              maxLines: 1,
              minScale: 0.8
            }),
            mkSpacer()
          ],
          0,
          { flex: 1 }
        )
      ]
    }));
  });
}

function mkUnsupportedWidget(title, textOpts = {}) {
  return {
    type: "widget",
    padding: 12,
    backgroundGradient: getBackgroundGradient("workday"),
    children: [
      mkRow(
        [
          mkIcon("exclamationmark.triangle.fill", C.red, 16),
          mkText(title, 14, "heavy", C.main)
        ],
        6
      ),
      mkSpacer(8),
      mkText("请使用桌面 Medium 小组件", 12, "medium", C.sub, textOpts)
    ]
  };
}

const SOLAR_TERM_INFO = [
  0, 21208, 42467, 63836, 85337, 107014, 128867, 150921, 173149,
  195551, 218072, 240693, 263343, 285989, 308563, 331033, 353350,
  375494, 397447, 419210, 440795, 462224, 483532, 504758
];

const Lunar = {
  info: [
    0x04bd8, 0x04ae0, 0x0a570, 0x054d5, 0x0d260, 0x0d950, 0x16554,
    0x056a0, 0x09ad0, 0x055d2, 0x04ae0, 0x0a5b6, 0x0a4d0, 0x0d250,
    0x1d255, 0x0b540, 0x0d6a0, 0x0ada2, 0x095b0, 0x14977, 0x04970,
    0x0a4b0, 0x0b4b5, 0x06a50, 0x06d40, 0x1ab54, 0x02b60, 0x09570,
    0x052f2, 0x04970, 0x06566, 0x0d4a0, 0x0ea50, 0x06e95, 0x05ad0,
    0x02b60, 0x186e3, 0x092e0, 0x1c8d7, 0x0c950, 0x0d4a0, 0x1d8a6,
    0x0b550, 0x056a0, 0x1a5b4, 0x025d0, 0x092d0, 0x0d2b2, 0x0a950,
    0x0b557, 0x06ca0, 0x0b550, 0x15355, 0x04da0, 0x0a5b0, 0x14573,
    0x052b0, 0x0a9a8, 0x0e950, 0x06aa0, 0x0aea6, 0x0ab50, 0x04b60,
    0x0aae4, 0x0a570, 0x05260, 0x0f263, 0x0d950, 0x05b57, 0x056a0,
    0x096d0, 0x04dd5, 0x04ad0, 0x0a4d0, 0x0d4d4, 0x0d250, 0x0d558,
    0x0b540, 0x0b6a0, 0x195a6, 0x095b0, 0x049b0, 0x0a974, 0x0a4b0,
    0x0b27a, 0x06a50, 0x06d40, 0x0af46, 0x0ab60, 0x09570, 0x04af5,
    0x04970, 0x064b0, 0x074a3, 0x0ea50, 0x06b58, 0x05ac0, 0x0ab60,
    0x096d5, 0x092e0, 0x0c960, 0x0d954, 0x0d4a0, 0x0da50, 0x07552,
    0x056a0, 0x0abb7, 0x025d0, 0x092d0, 0x0cab5, 0x0a950, 0x0b4a0,
    0x0baa4, 0x0ad50, 0x055d9, 0x04ba0, 0x0a5b0, 0x15176, 0x052b0,
    0x0a930, 0x07954, 0x06aa0, 0x0ad50, 0x05b52, 0x04b60, 0x0a6e6,
    0x0a4e0, 0x0d260, 0x0ea65, 0x0d530, 0x05aa0, 0x076a3, 0x096d0,
    0x04afb, 0x04ad0, 0x0a4d0, 0x1d0b6, 0x0d250, 0x0d520, 0x0dd45,
    0x0b5a0, 0x056d0, 0x055b2, 0x049b0, 0x0a577, 0x0a4b0, 0x0aa50,
    0x1b255, 0x06d20, 0x0ada0, 0x14b63, 0x09370, 0x049f8, 0x04970,
    0x064b0, 0x168a6, 0x0ea50, 0x06b20, 0x1a6c4, 0x0aae0, 0x092e0,
    0x0d2e3, 0x0c960, 0x0d557, 0x0d4a0, 0x0da50, 0x05d55, 0x056a0,
    0x0a6d0, 0x055d4, 0x052d0, 0x0a9b8, 0x0a950, 0x0b4a0, 0x0b6a6,
    0x0ad50, 0x055a0, 0x0aba4, 0x0a5b0, 0x052b0, 0x0b273, 0x06930,
    0x07337, 0x06aa0, 0x0ad50, 0x14b55, 0x04b60, 0x0a570, 0x054e4,
    0x0d160, 0x0e968, 0x0d520, 0x0daa0, 0x16aa6, 0x056d0, 0x04ae0,
    0x0a9d4, 0x0a2d0, 0x0d150, 0x0f252, 0x0d520
  ],

  term(y, n) {
    return new Date(
      31556925974.7 * (y - 1900) +
        SOLAR_TERM_INFO[n - 1] * 60000 +
        Date.UTC(1900, 0, 6, 2, 5)
    );
  },

  lDays(y) {
    if (!isValidLunarYear(y)) return 0;

    let s = 348;
    const info = this.info[y - 1900];

    for (let i = 0x8000; i > 0x8; i >>= 1) {
      s += info & i ? 1 : 0;
    }

    return (
      s +
      ((info & 0xf) ? ((info & 0x10000) ? 30 : 29) : 0)
    );
  },

  mDays(y, m) {
    if (!isValidLunarYear(y) || m < 1 || m > 12) return 0;

    return this.info[y - 1900] & (0x10000 >> m) ? 30 : 29;
  }
};

const MIN_LUNAR_YEAR = 1900;
const MAX_LUNAR_YEAR = 1900 + Lunar.info.length - 1;

function isValidLunarYear(y) {
  return (
    Number.isInteger(y) &&
    y >= MIN_LUNAR_YEAR &&
    y <= MAX_LUNAR_YEAR
  );
}

let lunarCumulativeCache = {
  maxYear: MIN_LUNAR_YEAR - 1,
  nextOffset: 0,
  off: []
};

function ensureLunarCumulative(maxYear) {
  const safeMaxYear = Math.min(maxYear, MAX_LUNAR_YEAR);

  if (lunarCumulativeCache.maxYear >= safeMaxYear) {
    return;
  }

  for (
    let y = lunarCumulativeCache.maxYear + 1;
    y <= safeMaxYear;
    y++
  ) {
    lunarCumulativeCache.off[y - MIN_LUNAR_YEAR] =
      lunarCumulativeCache.nextOffset;
    lunarCumulativeCache.nextOffset += Lunar.lDays(y);
  }

  lunarCumulativeCache.maxYear = safeMaxYear;
}

const MAX_EXCLUSIVE_NAME_LENGTH = 20;
const MAX_EXCLUSIVE_DATE_LENGTH = 20;
const MAX_PINNED_HOLIDAY_TOTAL_LENGTH = 120;
const MAX_PINNED_HOLIDAY_ITEM_LENGTH = 20;
const MAX_PINNED_HOLIDAY_COUNT = 12;

function truncateByCodePoint(value, maxLength) {
  const s = String(value ?? "");
  const safeMaxLength = Math.max(0, Number(maxLength) || 0);

  if (safeMaxLength <= 0) return "";

  let out = "";
  let count = 0;

  for (const ch of s) {
    if (count >= safeMaxLength) break;

    out += ch;
    count += 1;
  }

  return out;
}

function normalizeExclusiveDateString(rawDate) {
  const cleaned = stripInvisibleChars(rawDate, true);

  if (!cleaned) {
    return "";
  }

  return cleaned.replace(/^([Ll]|农历)\s+/, "$1").replace(/\s+/g, " ");
}

function buildNormalizedCustomNameSet(customNames) {
  const set = new Set();

  if (!Array.isArray(customNames)) {
    return set;
  }

  for (const name of customNames) {
    const clean = truncateByCodePoint(
      stripInvisibleChars(name, false),
      MAX_EXCLUSIVE_NAME_LENGTH
    ).trim();

    if (clean) {
      set.add(clean);
    }
  }

  return set;
}

function normalizePinnedHolidayName(name, customNameSet = null) {
  const clean = stripInvisibleChars(name, false);

  if (customNameSet && customNameSet.has(clean)) {
    return clean;
  }

  return HOLIDAY_ALIAS_MAP[clean] ?? clean;
}

function splitPinnedHolidayList(value, customNames = []) {
  const text = String(value ?? "").trim();

  if (!text) {
    return [];
  }

  const preservedNames = Array.from(
    new Set(
      (Array.isArray(customNames) ? customNames : [])
        .map(name =>
          truncateByCodePoint(
            stripInvisibleChars(name, false),
            MAX_EXCLUSIVE_NAME_LENGTH
          ).trim()
        )
        .filter(name => name && NAME_LIST_SEPARATOR_RE.test(name))
    )
  ).sort((a, b) => b.length - a.length);

  if (preservedNames.length === 0) {
    return splitNameList(text);
  }

  const isLeftBoundary = idx => {
    let p = idx - 1;

    while (p >= 0 && /\s/.test(text[p])) {
      p -= 1;
    }

    return p < 0 || NAME_LIST_SEPARATOR_CHAR_RE.test(text[p]);
  };

  const isRightBoundary = idx => {
    let p = idx;

    while (p < text.length && /\s/.test(text[p])) {
      p += 1;
    }

    return p >= text.length || NAME_LIST_SEPARATOR_CHAR_RE.test(text[p]);
  };

  const items = [];
  let buffer = "";
  let i = 0;

  const flushBuffer = () => {
    if (!buffer) {
      return;
    }

    for (const part of splitNameList(buffer)) {
      items.push(part);
    }

    buffer = "";
  };

  while (i < text.length) {
    let matched = "";

    if (isLeftBoundary(i)) {
      for (const candidate of preservedNames) {
        if (
          text.startsWith(candidate, i) &&
          isRightBoundary(i + candidate.length)
        ) {
          matched = candidate;
          break;
        }
      }
    }

    if (matched) {
      flushBuffer();
      items.push(matched);
      i += matched.length;
    } else {
      buffer += text[i];
      i += 1;
    }
  }

  flushBuffer();
  return items;
}

function normalizePinnedHolidayList(rawValue, customNames = []) {
  const value = stripInvisibleChars(rawValue, false);

  if (
    !value ||
    TEMPLATE_PLACEHOLDER_RE.test(value) ||
    EMPTY_ARG_SENTINEL_RE.test(value)
  ) {
    return [];
  }

  const customNameSet = buildNormalizedCustomNameSet(customNames);
  const truncated = truncateByCodePoint(value, MAX_PINNED_HOLIDAY_TOTAL_LENGTH);
  const deduped = Array.from(
    new Set(
      splitPinnedHolidayList(truncated, customNames)
        .map(item => {
          const clipped = truncateByCodePoint(
            item,
            MAX_PINNED_HOLIDAY_ITEM_LENGTH
          );

          return normalizePinnedHolidayName(clipped, customNameSet);
        })
        .filter(Boolean)
    )
  );

  return deduped.slice(0, MAX_PINNED_HOLIDAY_COUNT);
}

function decodeNormalizedPinnedHolidays(rawValue, customNames = []) {
  const customNameSet = buildNormalizedCustomNameSet(customNames);

  if (Array.isArray(rawValue)) {
    return Array.from(
      new Set(
        rawValue
          .map(item =>
            normalizePinnedHolidayName(
              stripInvisibleChars(item, false),
              customNameSet
            )
          )
          .filter(Boolean)
      )
    );
  }

  const text = String(rawValue ?? "").trim();

  if (!text) {
    return [];
  }

  if (text.startsWith("[")) {
    try {
      const parsed = JSON.parse(text);

      if (
        Array.isArray(parsed) &&
        parsed.every(item => typeof item === "string")
      ) {
        return Array.from(
          new Set(
            parsed
              .map(item =>
                normalizePinnedHolidayName(
                  stripInvisibleChars(item, false),
                  customNameSet
                )
              )
              .filter(Boolean)
          )
        );
      }
    } catch (_) {}
  }

  return Array.from(
    new Set(
      splitPinnedHolidayList(text, customNames)
        .map(item => normalizePinnedHolidayName(item, customNameSet))
        .filter(Boolean)
    )
  );
}

function sanitizeEnvStringValue(key, rawValue, customNames = []) {
  const isDateField = EXCLUSIVE_DATE_KEY_RE.test(key);
  let value = stripInvisibleChars(rawValue, isDateField);

  if (
    TEMPLATE_PLACEHOLDER_RE.test(value) ||
    EMPTY_ARG_SENTINEL_RE.test(value)
  ) {
    value = "";
  }

  if (key === "PINNED_HOLIDAY") {
    return JSON.stringify(normalizePinnedHolidayList(value, customNames));
  }

  if (EXCLUSIVE_NAME_KEY_RE.test(key)) {
    return truncateByCodePoint(value, MAX_EXCLUSIVE_NAME_LENGTH).trim();
  }

  if (isDateField) {
    return truncateByCodePoint(
      normalizeExclusiveDateString(value),
      MAX_EXCLUSIVE_DATE_LENGTH
    );
  }

  return value;
}

const DATA_ENV_KEYS = [
  "ENABLE_PRIORITY_SORT",
  "ENABLE_EXCLUSIVE_WEIGHT",
  "PINNED_HOLIDAY",
  "EXCLUSIVE_NAME_1",
  "EXCLUSIVE_DATE_1",
  "EXCLUSIVE_NAME_2",
  "EXCLUSIVE_DATE_2",
  "EXCLUSIVE_NAME_3",
  "EXCLUSIVE_DATE_3",
  "EXCLUSIVE_NAME_4",
  "EXCLUSIVE_DATE_4",
  "EXCLUSIVE_NAME_5",
  "EXCLUSIVE_DATE_5",
  "EXCLUSIVE_NAME_6",
  "EXCLUSIVE_DATE_6"
];

const RENDER_ENV_KEYS = ["ENABLE_AUTO_THEME", "ENABLE_NOTIFY"];

const CACHE_ENV_KEYS = [...DATA_ENV_KEYS, ...RENDER_ENV_KEYS];

const CACHE_BOOL_ENV_KEYS = new Set([
  "ENABLE_PRIORITY_SORT",
  "ENABLE_EXCLUSIVE_WEIGHT",
  "ENABLE_AUTO_THEME",
  "ENABLE_NOTIFY"
]);

const BOOL_FALSE_VALUES = new Set([
  "false",
  "0",
  "no",
  "off",
  "disabled"
]);

const BOOL_TRUE_VALUES = new Set([
  "true",
  "1",
  "yes",
  "on",
  "enabled"
]);

function parseBoolValue(value, defaultVal = true) {
  if (value === undefined || value === null) {
    return defaultVal;
  }

  const s = stripInvisibleChars(value, true).toLowerCase();

  if (!s) {
    return defaultVal;
  }

  if (BOOL_FALSE_VALUES.has(s)) return false;
  if (BOOL_TRUE_VALUES.has(s)) return true;

  return defaultVal;
}

function getBoolFromNormalizedEnv(
  normalizedEnv,
  key,
  defaultVal = true
) {
  const value = normalizedEnv?.[key];

  if (value === undefined || value === "") {
    return defaultVal;
  }

  if (value === "1") return true;
  if (value === "0") return false;

  return parseBoolValue(value, defaultVal);
}

function isExpiredOnceExclusiveSpec(spec, todayMs, l2s) {
  if (!spec || spec.kind !== "once" || !Number.isFinite(todayMs)) {
    return false;
  }

  let dateMs = NaN;

  if (spec.calendar === "lunar") {
    const ymd = resolveLunarExclusiveYMD(
      l2s,
      spec.year,
      spec.month,
      spec.day
    );
    dateMs = ymd ? slashYMDToMs(ymd) : NaN;
  } else {
    dateMs = Date.UTC(spec.year, spec.month - 1, spec.day);
  }

  return Number.isFinite(dateMs) && dateMs < todayMs;
}

function buildNormalizedEnv(rawEnv, todayMs = NaN) {
  const src = rawEnv && typeof rawEnv === "object" ? rawEnv : {};
  const customNames = [];
  const l2s = Number.isFinite(todayMs)
    ? createLunarToSolarConverter()
    : null;

  for (let i = 1; i <= 6; i++) {
    const name = sanitizeEnvStringValue(
      `EXCLUSIVE_NAME_${i}`,
      src[`EXCLUSIVE_NAME_${i}`]
    );
    const dateStr = sanitizeEnvStringValue(
      `EXCLUSIVE_DATE_${i}`,
      src[`EXCLUSIVE_DATE_${i}`]
    );
    const spec = parseExclusiveDateSpec(dateStr);

    if (
      name &&
      spec &&
      (!l2s || !isExpiredOnceExclusiveSpec(spec, todayMs, l2s))
    ) {
      customNames.push(name);
    }
  }

  const normalized = {};

  for (const key of CACHE_ENV_KEYS) {
    if (CACHE_BOOL_ENV_KEYS.has(key)) {
      normalized[key] = parseBoolValue(src[key], true) ? "1" : "0";
    } else {
      normalized[key] = sanitizeEnvStringValue(key, src[key], customNames);
    }
  }

  return normalized;
}

function buildEnvFingerprintFromNormalized(normalizedEnv, keys) {
  return JSON.stringify(
    keys.map(key => [
      key,
      normalizedEnv?.[key] ?? ""
    ])
  );
}

function isValidPinnedItem(item) {
  return (
    item &&
    typeof item === "object" &&
    typeof item.name === "string" &&
    item.name.trim() &&
    typeof item.diff === "number" &&
    Number.isFinite(item.diff)
  );
}

function isValidCountdownItem(item) {
  if (
    !item ||
    typeof item !== "object" ||
    typeof item.name !== "string" ||
    !item.name.trim() ||
    typeof item.diff !== "number" ||
    !Number.isFinite(item.diff)
  ) {
    return false;
  }

  if (item.duration !== undefined) {
    const duration = Number(item.duration);

    if (!Number.isFinite(duration) || duration < 1) {
      return false;
    }
  }

  return true;
}

const OFFICIAL_HOLIDAY_STORAGE_VERSION = 3;

function parseISODateParts(date) {
  const match = String(date ?? "").trim().match(ISO_DATE_RE);

  if (!match) {
    return null;
  }

  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);

  const dt = new Date(Date.UTC(y, m - 1, d));

  if (
    dt.getUTCFullYear() !== y ||
    dt.getUTCMonth() + 1 !== m ||
    dt.getUTCDate() !== d
  ) {
    return null;
  }

  return { y, m, d };
}

const isValidISODate = date => parseISODateParts(date) !== null;

const isoToMs = iso => {
  const parts = parseISODateParts(iso);

  return parts ? Date.UTC(parts.y, parts.m - 1, parts.d) : NaN;
};

function parseSlashYMDParts(raw) {
  const match = String(raw ?? "")
    .trim()
    .match(ONCE_SLASH_DATE_RE);

  if (!match) {
    return null;
  }

  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);

  const dt = new Date(Date.UTC(y, m - 1, d));

  if (
    dt.getUTCFullYear() !== y ||
    dt.getUTCMonth() + 1 !== m ||
    dt.getUTCDate() !== d
  ) {
    return null;
  }

  return {
    y,
    m,
    d,
    ms: Date.UTC(y, m - 1, d)
  };
}

function hashString(str) {
  let h = 5381;

  for (let i = 0; i < str.length; i++) {
    h = ((h << 5) + h) ^ str.charCodeAt(i);
  }

  return (h >>> 0).toString(36);
}

const DAILY_CACHE_SCHEMA_VERSION = 27;
const DAILY_CACHE_VERSION_TEXT = `v${DAILY_CACHE_SCHEMA_VERSION}`;

const warnLog = (...args) => console.warn(...args);

function shallowObjectEqual(a = {}, b = {}) {
  const ak = Object.keys(a || {});
  const bk = Object.keys(b || {});

  if (ak.length !== bk.length) {
    return false;
  }

  return ak.every(key => a[key] === b[key]);
}

function sameSortedKeys(a = {}, b = {}) {
  const ak = Object.keys(a || {}).sort();
  const bk = Object.keys(b || {}).sort();

  if (ak.length !== bk.length) {
    return false;
  }

  for (let i = 0; i < ak.length; i++) {
    if (ak[i] !== bk[i]) {
      return false;
    }
  }

  return true;
}

function sameYearDataRefs(a = {}, b = {}) {
  if (!sameSortedKeys(a, b)) {
    return false;
  }

  return Object.keys(b).every(year => a[year] === b[year]);
}

function getOfficialFingerprintForCompare(cache) {
  if (!cache) return "none";

  return typeof cache.fingerprint === "string" && cache.fingerprint
    ? cache.fingerprint
    : buildOfficialFingerprint(cache.years || {});
}

function shouldSaveOfficialCache(oldCache, newCache) {
  if (!oldCache) return true;

  const oldFingerprint = getOfficialFingerprintForCompare(oldCache);
  const newFingerprint = getOfficialFingerprintForCompare(newCache);

  return (
    oldCache.version !== newCache.version ||
    oldFingerprint !== newFingerprint ||
    !shallowObjectEqual(
      oldCache.checkedDateByYear || {},
      newCache.checkedDateByYear || {}
    ) ||
    !sameSortedKeys(oldCache.years || {}, newCache.years || {}) ||
    !shallowObjectEqual(
      oldCache.retryAfterByYear || {},
      newCache.retryAfterByYear || {}
    )
  );
}

function uniqueFiniteNumbers(arr) {
  return [...new Set((arr || []).map(Number))].filter(
    Number.isFinite
  );
}

function normalizeOfficialDay(day) {
  if (
    !day ||
    typeof day !== "object" ||
    typeof day.name !== "string" ||
    typeof day.date !== "string" ||
    typeof day.isOffDay !== "boolean"
  ) {
    return null;
  }

  const name = day.name.trim();

  if (!name) {
    return null;
  }

  const date = day.date.trim();
  const parts = parseISODateParts(date);

  if (!parts) {
    return null;
  }

  return {
    name,
    date,
    isOffDay: day.isOffDay,
    ms: Date.UTC(parts.y, parts.m - 1, parts.d)
  };
}

function normalizeOfficialDays(days) {
  if (!Array.isArray(days) || days.length === 0) {
    return [];
  }

  const seen = new Set();
  const normalizedDays = [];

  for (const rawDay of days) {
    const day = normalizeOfficialDay(rawDay);

    if (!day) continue;

    const key =
      `${day.date}|${day.name}|${day.isOffDay ? 1 : 0}`;

    if (seen.has(key)) continue;

    seen.add(key);
    normalizedDays.push(day);
  }

  return normalizedDays.sort((a, b) => {
    if (a.ms !== b.ms) return a.ms - b.ms;

    const nameCompare = a.name.localeCompare(b.name);
    if (nameCompare !== 0) return nameCompare;

    return Number(b.isOffDay) - Number(a.isOffDay);
  });
}

function normalizeHolidayCnYearData(data, year) {
  if (!data || typeof data !== "object") {
    throw new Error(`invalid official holiday data: ${year}`);
  }

  if (Number(data.year) !== Number(year)) {
    throw new Error(
      `official holiday year mismatch: expected ${year}, got ${data.year}`
    );
  }

  if (!Array.isArray(data.days)) {
    throw new Error(`official holiday days missing: ${year}`);
  }

  const days = normalizeOfficialDays(data.days);

  if (days.length === 0) {
    throw new Error(
      `official holiday days invalid or empty: ${year}`
    );
  }

  return {
    days
  };
}

function isOfficialDayMsConsistent(day) {
  const dateMs = isoToMs(day?.date);
  const cachedMs = Number(day?.ms);

  return (
    Number.isFinite(dateMs) &&
    Number.isFinite(cachedMs) &&
    cachedMs === dateMs
  );
}

function isNormalizedOfficialDay(day) {
  return (
    day &&
    typeof day === "object" &&
    typeof day.name === "string" &&
    day.name.trim() &&
    typeof day.date === "string" &&
    ISO_DATE_RE.test(day.date) &&
    typeof day.isOffDay === "boolean" &&
    isOfficialDayMsConsistent(day)
  );
}

function isNormalizedOfficialYearData(yearData) {
  if (
    !yearData ||
    typeof yearData !== "object" ||
    !Array.isArray(yearData.days)
  ) {
    return false;
  }

  if (yearData.days.length === 0) {
    return false;
  }

  return yearData.days.every(isNormalizedOfficialDay);
}

function normalizeCachedOfficialYearData(yearData) {
  if (
    !yearData ||
    typeof yearData !== "object" ||
    !Array.isArray(yearData.days)
  ) {
    return null;
  }

  if (isNormalizedOfficialYearData(yearData)) {
    return yearData;
  }

  const days = normalizeOfficialDays(yearData.days);

  return days.length > 0 ? { days } : null;
}

function sanitizeOfficialYears(years) {
  const sanitized = {};

  if (!years || typeof years !== "object" || Array.isArray(years)) {
    return sanitized;
  }

  for (const [year, yearData] of Object.entries(years)) {
    if (!/^\d{4}$/.test(String(year))) {
      continue;
    }

    const normalized = normalizeCachedOfficialYearData(yearData);

    if (normalized) {
      sanitized[String(year)] = normalized;
    }
  }

  return sanitized;
}

function isTrustedOfficialCacheYears(years) {
  if (!years || typeof years !== "object" || Array.isArray(years)) {
    return false;
  }

  for (const [yearKey, yearData] of Object.entries(years)) {
    if (!/^\d{4}$/.test(yearKey)) {
      return false;
    }

    if (
      !yearData ||
      typeof yearData !== "object" ||
      !Array.isArray(yearData.days) ||
      yearData.days.length === 0
    ) {
      return false;
    }

    for (const day of yearData.days) {
      if (
        !day ||
        typeof day !== "object" ||
        typeof day.name !== "string" ||
        !day.name.trim() ||
        typeof day.date !== "string" ||
        !ISO_DATE_RE.test(day.date) ||
        !isValidISODate(day.date) ||
        typeof day.isOffDay !== "boolean"
      ) {
        return false;
      }

      if (!isOfficialDayMsConsistent(day)) {
        return false;
      }
    }
  }

  return true;
}

function getFingerprintDays(yearData, assumeNormalized) {
  if (
    !yearData ||
    typeof yearData !== "object" ||
    !Array.isArray(yearData.days)
  ) {
    return null;
  }

  if (!assumeNormalized) {
    return (
      normalizeCachedOfficialYearData(yearData)?.days || null
    );
  }

  return yearData.days.filter(
    day =>
      day &&
      typeof day.date === "string" &&
      typeof day.name === "string" &&
      day.name.trim() &&
      typeof day.isOffDay === "boolean"
  );
}

function buildOfficialFingerprint(
  yearsData,
  assumeNormalized = false
) {
  if (!yearsData || typeof yearsData !== "object") {
    return "none";
  }

  const parts = [];

  for (const year of Object.keys(yearsData).sort()) {
    const days = getFingerprintDays(
      yearsData[year],
      assumeNormalized
    );

    if (!days || days.length === 0) continue;

    parts.push(year);

    for (const day of days) {
      parts.push(
        `${day.date}:${day.name}:${day.isOffDay ? 1 : 0}`
      );
    }
  }

  if (parts.length === 0) {
    return "none";
  }

  return hashString(parts.join("|"));
}

function sanitizeOfficialCheckedDateByYear(checkedDateByYear) {
  const sanitized = {};

  if (
    !checkedDateByYear ||
    typeof checkedDateByYear !== "object" ||
    Array.isArray(checkedDateByYear)
  ) {
    return sanitized;
  }

  for (const [year, checkedDate] of Object.entries(
    checkedDateByYear
  )) {
    const numericYear = Number(year);

    if (
      !Number.isInteger(numericYear) ||
      !isValidISODate(checkedDate)
    ) {
      continue;
    }

    sanitized[String(numericYear)] = checkedDate;
  }

  return sanitized;
}

function getLegacyStorageScope(ctx) {
  const scriptName = String(ctx?.script?.name || "countdown");

  return `countdown:${hashString(scriptName)}`;
}

function normalizeOfficialCacheOnRead(cache) {
  if (
    !cache ||
    cache.version !== OFFICIAL_HOLIDAY_STORAGE_VERSION ||
    !cache.years ||
    typeof cache.years !== "object"
  ) {
    return null;
  }

  const checkedDateByYear = sanitizeOfficialCheckedDateByYear(
    cache.checkedDateByYear
  );
  const years = isTrustedOfficialCacheYears(cache.years)
    ? cache.years
    : sanitizeOfficialYears(cache.years);

  return {
    ...cache,
    checkedDateByYear,
    fingerprint: buildOfficialFingerprint(years, true),
    years
  };
}

function readOfficialHolidayCache(
  ctx,
  storageKey,
  legacyStorageKey = ""
) {
  if (!storageKey) {
    return null;
  }

  try {
    let cached = ctx.storage?.getJSON(storageKey);
    let migratedFromLegacy = false;

    if (
      !cached &&
      legacyStorageKey &&
      legacyStorageKey !== storageKey
    ) {
      const legacyCached = ctx.storage?.getJSON(legacyStorageKey);

      if (legacyCached) {
        cached = legacyCached;
        migratedFromLegacy = true;
      }
    }

    const normalized = normalizeOfficialCacheOnRead(cached);

    if (!normalized) {
      return null;
    }

    const needsSave =
      migratedFromLegacy ||
      !isTrustedOfficialCacheYears(cached?.years) ||
      normalized.fingerprint !== cached?.fingerprint;

    if (needsSave) {
      try {
        ctx.storage?.setJSON(storageKey, normalized);

        if (
          migratedFromLegacy &&
          typeof ctx.storage?.delete === "function"
        ) {
          try {
            ctx.storage.delete(legacyStorageKey);
          } catch (_) {}
        }
      } catch (e) {
        warnLog(
          "[Countdown] failed to save normalized official holiday cache:",
          e
        );
      }
    }

    return normalized;
  } catch (e) {
    warnLog(
      "[Countdown] failed to read official holiday cache:",
      e
    );
  }

  return null;
}

function officialRequiredYears(currentYear, todayIso) {
  const parts = parseISODateParts(todayIso);
  if (!parts) return [currentYear];

  if (parts.m === 1) {
    return [currentYear - 1, currentYear];
  }

  if (parts.m >= 11) {
    return [currentYear, currentYear + 1];
  }

  return [currentYear];
}

function officialRequestYears(currentYear, todayIso) {
  return uniqueFiniteNumbers(
    officialRequiredYears(currentYear, todayIso)
  );
}

function pruneOfficialYears(
  years,
  currentYear,
  todayIso,
  alreadyValidated = false
) {
  const keep = new Set(
    officialRequestYears(currentYear, todayIso).map(String)
  );

  const pruned = {};

  for (const [year, data] of Object.entries(years || {})) {
    if (!keep.has(String(year))) {
      continue;
    }

    const normalized = alreadyValidated
      ? data
      : normalizeCachedOfficialYearData(data);

    if (normalized) {
      pruned[String(year)] = normalized;
    }
  }

  return pruned;
}

function hasOfficialYearData(yearsData, year) {
  const days = yearsData?.[String(year)]?.days;

  return Array.isArray(days) && days.length > 0;
}

function pruneCheckedDateByYear(
  checkedDateByYear,
  currentYear,
  todayIso,
  yearsData
) {
  const keep = new Set(
    officialRequestYears(currentYear, todayIso).map(String)
  );

  const pruned = {};

  for (const [year, checkedDate] of Object.entries(
    checkedDateByYear || {}
  )) {
    if (
      keep.has(String(year)) &&
      isValidISODate(checkedDate) &&
      hasOfficialYearData(yearsData, year)
    ) {
      pruned[String(year)] = checkedDate;
    }
  }

  return pruned;
}

function pruneRetryAfterByYear(
  retryAfterByYear,
  currentYear,
  todayIso,
  now = Date.now()
) {
  const keep = new Set(
    officialRequestYears(currentYear, todayIso).map(String)
  );

  const pruned = {};
  const maxRetryAt = now + OFFICIAL_FAILED_RETRY_INTERVAL_MS;

  for (const [year, value] of Object.entries(
    retryAfterByYear || {}
  )) {
    const time = Number(value);

    if (
      keep.has(year) &&
      Number.isFinite(time) &&
      time > now &&
      time <= maxRetryAt
    ) {
      pruned[year] = time;
    }
  }

  return pruned;
}

function getMissingOfficialYears(yearsData, requestYears) {
  return requestYears
    .map(String)
    .filter(year => !hasOfficialYearData(yearsData, year));
}

function getOfficialFingerprintText(cache) {
  return `official=${getOfficialFingerprintForCompare(cache)}`;
}

function getOfficialEnvFingerprint(
  dataEnvFingerprint,
  officialCache
) {
  return `${dataEnvFingerprint}|${getOfficialFingerprintText(
    officialCache
  )}`;
}

function isOfficialRequiredReady(
  yearsData,
  currentYear,
  todayIso
) {
  return (
    getMissingOfficialYears(
      yearsData,
      officialRequiredYears(currentYear, todayIso)
    ).length === 0
  );
}

function isOfficialYearCacheFresh(cache, todayIso, year) {
  if (
    !cache ||
    !isValidISODate(todayIso) ||
    !hasOfficialYearData(cache.years, year)
  ) {
    return false;
  }

  const checkedDate =
    cache.checkedDateByYear?.[String(year)];

  if (!isValidISODate(checkedDate)) {
    return false;
  }

  const age = isoToMs(todayIso) - isoToMs(checkedDate);

  return age >= 0 && age < OFFICIAL_REFRESH_INTERVAL_MS;
}

function isOfficialCacheFresh(
  cache,
  todayIso,
  currentYear
) {
  if (
    !cache ||
    !isValidISODate(todayIso) ||
    !isOfficialRequiredReady(
      cache.years,
      currentYear,
      todayIso
    )
  ) {
    return false;
  }

  return officialRequiredYears(
    currentYear,
    todayIso
  ).every(year =>
    isOfficialYearCacheFresh(cache, todayIso, year)
  );
}

function isOfficialYearRetryBlocked(
  cache,
  year,
  now = Date.now()
) {
  const retryAt = Number(
    cache?.retryAfterByYear?.[String(year)]
  );

  return (
    Number.isFinite(retryAt) &&
    retryAt > now &&
    retryAt <= now + OFFICIAL_FAILED_RETRY_INTERVAL_MS
  );
}

function getOfficialFetchableYears(
  cache,
  years,
  now = Date.now()
) {
  return uniqueFiniteNumbers(years).filter(
    year => !isOfficialYearRetryBlocked(cache, year, now)
  );
}

function normalizeOfficialCachePayload(
  oldCache,
  years,
  currentYear,
  todayIso,
  retryAfterByYearOverride,
  checkedDateByYearOverride
) {
  return {
    version: OFFICIAL_HOLIDAY_STORAGE_VERSION,
    fingerprint: buildOfficialFingerprint(years, true),
    checkedDateByYear: pruneCheckedDateByYear(
      checkedDateByYearOverride ??
        oldCache?.checkedDateByYear,
      currentYear,
      todayIso,
      years
    ),
    retryAfterByYear: pruneRetryAfterByYear(
      retryAfterByYearOverride ??
        oldCache?.retryAfterByYear,
      currentYear,
      todayIso
    ),
    years
  };
}

function normalizeHttpTimeoutMs(
  value,
  fallback = HTTP_TIMEOUT_MS
) {
  const n = Number(value);

  if (!Number.isFinite(n)) {
    return fallback;
  }

  return Math.max(500, Math.min(n, HTTP_TIMEOUT_MS));
}

async function fetchOfficialHolidayYear(
  ctx,
  year,
  timeoutMs = HTTP_TIMEOUT_MS
) {
  if (!ctx.http || typeof ctx.http.get !== "function") {
    throw new Error("ctx.http unavailable");
  }

  const requestTimeoutMs = normalizeHttpTimeoutMs(timeoutMs);
  const url =
    `https://raw.githubusercontent.com/` +
    `NateScarlet/holiday-cn/master/${year}.json`;

  const resp = await ctx.http.get(url, {
    timeout: requestTimeoutMs,
    credentials: "omit",
    redirect: "follow",
    headers: {
      Accept: "application/json"
    }
  });

  const status = resp?.status;

  if (typeof status === "number" && (status < 200 || status >= 300)) {
    try {
      const cancelRes = resp?.body?.cancel?.();
      if (cancelRes?.catch) cancelRes.catch(() => {});
    } catch (_) {}
    throw new Error(`HTTP ${status}`);
  }

  if (!resp || typeof resp.json !== "function") {
    throw new Error(
      "invalid Egern http response: response.json unavailable"
    );
  }

  const data = await resp.json();

  return normalizeHolidayCnYearData(data, year);
}

async function loadOfficialHolidayDaily(
  ctx,
  currentYear,
  todayIso,
  storageKey,
  options = {}
) {
  if (!storageKey) {
    throw new Error("official holiday storageKey required");
  }

  const {
    httpTimeoutMs = HTTP_TIMEOUT_MS,
    forceYearsToFetch = [],
    bypassMissingRetryBackoff = false
  } = options || {};

  const hasProvidedOldCache =
    Object.prototype.hasOwnProperty.call(
      options || {},
      "oldCache"
    );

  const oldCache = hasProvidedOldCache
    ? options.oldCache
    : readOfficialHolidayCache(ctx, storageKey);

  const requestTimeoutMs =
    normalizeHttpTimeoutMs(httpTimeoutMs);

  if (!ctx.http || !ctx.storage) {
    return oldCache;
  }

  const mergedYears = pruneOfficialYears(
    oldCache?.years || {},
    currentYear,
    todayIso,
    true
  );

  const checkedDateByYear = pruneCheckedDateByYear(
    oldCache?.checkedDateByYear,
    currentYear,
    todayIso,
    mergedYears
  );

  const retryAfterByYear = pruneRetryAfterByYear(
    oldCache?.retryAfterByYear,
    currentYear,
    todayIso
  );

  const now = Date.now();
  const requestedYears =
    uniqueFiniteNumbers(forceYearsToFetch);

  const yearsToFetch = requestedYears.filter(
    year =>
      !isOfficialYearRetryBlocked({ retryAfterByYear }, year, now) ||
      (bypassMissingRetryBackoff && !hasOfficialYearData(mergedYears, year))
  );

  if (yearsToFetch.length === 0) {
    const normalizedCache =
      normalizeOfficialCachePayload(
        oldCache,
        mergedYears,
        currentYear,
        todayIso,
        retryAfterByYear,
        checkedDateByYear
      );

    try {
      if (
        shouldSaveOfficialCache(
          oldCache,
          normalizedCache
        )
      ) {
        ctx.storage.setJSON(
          storageKey,
          normalizedCache
        );
      }
    } catch (e) {
      warnLog(
        "[Countdown] failed to save normalized official holiday cache:",
        e
      );
    }

    return normalizedCache;
  }

  const results = await Promise.allSettled(
    yearsToFetch.map(year =>
      fetchOfficialHolidayYear(
        ctx,
        year,
        requestTimeoutMs
      )
    )
  );

  const latestCache =
    readOfficialHolidayCache(ctx, storageKey) || oldCache;

  const finalYears = pruneOfficialYears(
    latestCache?.years || {},
    currentYear,
    todayIso,
    true
  );

  const finalCheckedDateByYear = pruneCheckedDateByYear(
    latestCache?.checkedDateByYear,
    currentYear,
    todayIso,
    finalYears
  );

  const finalRetryAfterByYear = pruneRetryAfterByYear(
    latestCache?.retryAfterByYear,
    currentYear,
    todayIso
  );

  const settledNow = Date.now();

  for (let i = 0; i < results.length; i++) {
    const result = results[i];
    const year = yearsToFetch[i];
    const key = String(year);

    if (result.status === "fulfilled") {
      finalYears[key] = result.value;
      finalCheckedDateByYear[key] = todayIso;
      delete finalRetryAfterByYear[key];
    } else {
      const hasLatestData = hasOfficialYearData(finalYears, key);
      const isFutureYear = Number(year) > currentYear;
      const retryIntervalMs =
        hasLatestData || isFutureYear
          ? OFFICIAL_FAILED_RETRY_INTERVAL_MS
          : OFFICIAL_MISSING_RETRY_INTERVAL_MS;
      if (
        !hasLatestData ||
        !isOfficialYearCacheFresh(
          { years: finalYears, checkedDateByYear: finalCheckedDateByYear },
          todayIso,
          year
        )
      ) {
        finalRetryAfterByYear[key] = settledNow + retryIntervalMs;
      }

      warnLog(
        "[Countdown] failed to fetch official holiday:",
        key,
        result.reason
      );
    }
  }

  const newCache =
    normalizeOfficialCachePayload(
      latestCache,
      finalYears,
      currentYear,
      todayIso,
      finalRetryAfterByYear,
      finalCheckedDateByYear
    );

  try {
    if (shouldSaveOfficialCache(latestCache, newCache)) {
      ctx.storage.setJSON(storageKey, newCache);
    }
  } catch (e) {
    warnLog(
      "[Countdown] failed to save official holiday cache:",
      e
    );
  }

  return newCache;
}

async function safeLoadOfficialHolidayDaily(
  ctx,
  currentYear,
  todayIso,
  storageKey,
  options = {}
) {
  if (!storageKey) {
    return null;
  }

  try {
    return await loadOfficialHolidayDaily(
      ctx,
      currentYear,
      todayIso,
      storageKey,
      options
    );
  } catch (e) {
    warnLog(
      "[Countdown] official holiday load failed, fallback to local/cache:",
      e
    );

    return readOfficialHolidayCache(ctx, storageKey);
  }
}

function resolveOfficialRefreshPlan({
  officialHolidayCache,
  currentYear,
  todayIso,
  hasCachedBaseData = false,
  isCron = false
}) {
  const requiredYears = uniqueFiniteNumbers(
    officialRequiredYears(currentYear, todayIso)
  );

  if (
    isOfficialCacheFresh(
      officialHolidayCache,
      todayIso,
      currentYear
    )
  ) {
    return {
      blockingYearsToFetch: [],
      shouldBlockRenderForOfficialRefresh: false
    };
  }

  const missingRequiredYears = uniqueFiniteNumbers(
    getMissingOfficialYears(
      officialHolidayCache?.years,
      requiredYears
    )
  );

  const missingYearSet = new Set(missingRequiredYears);

  const staleRequiredYears = requiredYears.filter(
    year =>
      !missingYearSet.has(year) &&
      !isOfficialYearCacheFresh(
        officialHolidayCache,
        todayIso,
        year
      )
  );

  const now = Date.now();

  const fetchableMissingYears = isCron
    ? missingRequiredYears
    : getOfficialFetchableYears(
        officialHolidayCache,
        missingRequiredYears,
        now
      );

  const fetchableStaleYears = getOfficialFetchableYears(
    officialHolidayCache,
    staleRequiredYears,
    now
  );

  const blockingYearsToFetch = uniqueFiniteNumbers([
    ...fetchableMissingYears,
    ...fetchableStaleYears
  ]);

  const hasFetchableMissingYear = fetchableMissingYears.length > 0;

  return {
    blockingYearsToFetch,
    shouldBlockRenderForOfficialRefresh: isCron
      ? blockingYearsToFetch.length > 0
      : hasFetchableMissingYear ||
        (blockingYearsToFetch.length > 0 &&
          !hasCachedBaseData)
  };
}

function shouldRefreshOfficialBeforeRender(
  canRefreshOfficialHoliday,
  plan
) {
  if (!canRefreshOfficialHoliday || !plan) {
    return false;
  }

  const blockingYearsToFetch = Array.isArray(
    plan.blockingYearsToFetch
  )
    ? plan.blockingYearsToFetch
    : [];

  if (blockingYearsToFetch.length === 0) {
    return false;
  }

  return (
    plan.shouldBlockRenderForOfficialRefresh === true
  );
}

async function refreshOfficialCache({
  ctx,
  officialHolidayStorageKey,
  currentYear,
  todayIso,
  officialHolidayCache,
  forceYearsToFetch,
  isCron = false
}) {
  const now = Date.now();
  const yearsToFetch = uniqueFiniteNumbers(forceYearsToFetch).filter(
    year =>
      !isOfficialYearRetryBlocked(officialHolidayCache, year, now) ||
      (isCron && !hasOfficialYearData(officialHolidayCache?.years, year))
  );

  if (yearsToFetch.length === 0) {
    return officialHolidayCache;
  }

  const refreshedCache =
    await safeLoadOfficialHolidayDaily(
      ctx,
      currentYear,
      todayIso,
      officialHolidayStorageKey,
      {
        oldCache: officialHolidayCache,
        httpTimeoutMs: isCron
          ? CRON_OFFICIAL_HTTP_TIMEOUT_MS
          : WIDGET_OFFICIAL_HTTP_TIMEOUT_MS,
        forceYearsToFetch: yearsToFetch,
        bypassMissingRetryBackoff: isCron
      }
    );

  return refreshedCache || officialHolidayCache;
}

async function prepareOfficialHolidayCacheForWidget({
  ctx,
  currentYear,
  todayIso,
  dataEnvFingerprint,
  officialHolidayStorageKey,
  readBaseDailyCache,
  isCron = false
}) {
  const legacyOfficialHolidayKey =
    `${getLegacyStorageScope(ctx)}:official_holidays:` +
    `v${OFFICIAL_HOLIDAY_STORAGE_VERSION}`;

  let officialHolidayCache =
    readOfficialHolidayCache(
      ctx,
      officialHolidayStorageKey,
      legacyOfficialHolidayKey
    );

  if (officialHolidayCache) {
    const prunedYears = pruneOfficialYears(
      officialHolidayCache.years,
      currentYear,
      todayIso,
      true
    );

    const prunedCheckedDateByYear =
      pruneCheckedDateByYear(
        officialHolidayCache.checkedDateByYear,
        currentYear,
        todayIso,
        prunedYears
      );

    const prunedRetryAfterByYear =
      pruneRetryAfterByYear(
        officialHolidayCache.retryAfterByYear,
        currentYear,
        todayIso
      );

    const yearsUnchanged = sameYearDataRefs(
      officialHolidayCache.years || {},
      prunedYears
    );

    const checkedDateUnchanged =
      shallowObjectEqual(
        officialHolidayCache.checkedDateByYear || {},
        prunedCheckedDateByYear
      );

    const retryUnchanged = shallowObjectEqual(
      officialHolidayCache.retryAfterByYear || {},
      prunedRetryAfterByYear
    );

    if (
      yearsUnchanged &&
      checkedDateUnchanged &&
      retryUnchanged
    ) {
      officialHolidayCache = {
        ...officialHolidayCache,
        checkedDateByYear:
          prunedCheckedDateByYear,
        retryAfterByYear:
          prunedRetryAfterByYear,
        years: prunedYears
      };
    } else {
      const prunedOfficialHolidayCache = {
        ...officialHolidayCache,
        fingerprint: buildOfficialFingerprint(
          prunedYears,
          true
        ),
        checkedDateByYear:
          prunedCheckedDateByYear,
        retryAfterByYear:
          prunedRetryAfterByYear,
        years: prunedYears
      };

      try {
        if (
          ctx.storage &&
          shouldSaveOfficialCache(
            officialHolidayCache,
            prunedOfficialHolidayCache
          )
        ) {
          ctx.storage.setJSON(
            officialHolidayStorageKey,
            prunedOfficialHolidayCache
          );
        }
      } catch (e) {
        warnLog(
          "[Countdown] failed to prune official holiday cache:",
          e
        );
      }

      officialHolidayCache =
        prunedOfficialHolidayCache;
    }
  }

  const readBaseByCurrentOfficialState = () => {
    const envFingerprint =
      getOfficialEnvFingerprint(
        dataEnvFingerprint,
        officialHolidayCache
      );

    return {
      envFingerprint,
      cachedBaseData:
        readBaseDailyCache(envFingerprint)
    };
  };

  let {
    envFingerprint,
    cachedBaseData
  } = readBaseByCurrentOfficialState();

  const canRefreshOfficialHoliday = Boolean(
    ctx.http && ctx.storage
  );

  const plan = resolveOfficialRefreshPlan({
    officialHolidayCache,
    currentYear,
    todayIso,
    hasCachedBaseData: Boolean(cachedBaseData),
    isCron
  });

  if (
    shouldRefreshOfficialBeforeRender(
      canRefreshOfficialHoliday,
      plan
    )
  ) {
    const fallbackEnvFingerprint = envFingerprint;
    const fallbackCachedBaseData = cachedBaseData;
    const oldOfficialFingerprint =
      getOfficialFingerprintText(
        officialHolidayCache
      );

    officialHolidayCache =
      await refreshOfficialCache({
        ctx,
        officialHolidayStorageKey,
        currentYear,
        todayIso,
        officialHolidayCache,
        forceYearsToFetch:
          plan.blockingYearsToFetch,
        isCron
      });

    ({
      envFingerprint,
      cachedBaseData
    } = readBaseByCurrentOfficialState());

    if (
      !cachedBaseData &&
      fallbackCachedBaseData &&
      getOfficialFingerprintText(
        officialHolidayCache
      ) === oldOfficialFingerprint
    ) {
      return {
        officialHolidayCache,
        envFingerprint:
          fallbackEnvFingerprint,
        cachedBaseData:
          fallbackCachedBaseData
      };
    }

    return {
      officialHolidayCache,
      envFingerprint,
      cachedBaseData
    };
  }

  return {
    officialHolidayCache,
    envFingerprint,
    cachedBaseData
  };
}

function isValidOfficialRange(range) {
  if (!range || typeof range !== "object") return false;
  if (
    typeof range.name !== "string" ||
    !range.name.trim()
  ) {
    return false;
  }

  if (!isValidISODate(range.start)) return false;

  const duration = Number(range.duration);

  if (
    !Number.isInteger(duration) ||
    duration < 1 ||
    duration > 30
  ) {
    return false;
  }

  if (
    range.end !== undefined &&
    !isValidISODate(range.end)
  ) {
    return false;
  }

  if (
    range.startMs !== undefined &&
    !Number.isFinite(Number(range.startMs))
  ) {
    return false;
  }

  if (
    range.endMs !== undefined &&
    !Number.isFinite(Number(range.endMs))
  ) {
    return false;
  }

  if (
    range.startMs !== undefined &&
    range.endMs !== undefined &&
    Number(range.endMs) < Number(range.startMs)
  ) {
    return false;
  }

  return true;
}

function slashYMDToMs(dateStr) {
  const parts = parseSlashYMDParts(dateStr);

  return parts ? parts.ms : NaN;
}

function officialRangeOverlapsYear(range, year) {
  const duration = Number(range.duration);

  const startMs = Number.isFinite(
    Number(range.startMs)
  )
    ? Number(range.startMs)
    : isoToMs(range.start);

  if (
    !Number.isFinite(startMs) ||
    !Number.isInteger(duration) ||
    duration < 1
  ) {
    return false;
  }

  const endMs = Number.isFinite(
    Number(range.endMs)
  )
    ? Number(range.endMs)
    : startMs + (duration - 1) * DAY_MS;

  const yearStartMs = Date.UTC(year, 0, 1);
  const yearEndMs = Date.UTC(year, 11, 31);

  return (
    startMs <= yearEndMs &&
    endMs >= yearStartMs
  );
}

function getOfficialDayMs(day) {
  return isoToMs(day?.date);
}

function mergeSplitContiguousOfficialGroups(groups) {
  if (!Array.isArray(groups) || groups.length <= 1) {
    return Array.isArray(groups) ? groups : [];
  }

  const merged = [];
  let blockStart = 0;

  while (blockStart < groups.length) {
    let blockEnd = blockStart;

    while (
      blockEnd + 1 < groups.length &&
      groups[blockEnd + 1].startMs - groups[blockEnd].endMs === DAY_MS
    ) {
      blockEnd += 1;
    }

    if (blockEnd === blockStart) {
      merged.push(groups[blockStart]);
      blockStart = blockEnd + 1;
      continue;
    }

    const block = groups.slice(blockStart, blockEnd + 1);
    const tokenSpans = new Map();

    for (let i = 0; i < block.length; i++) {
      for (const part of splitHolidayNames(block[i].name)) {
        const span = tokenSpans.get(part);

        if (!span) {
          tokenSpans.set(part, [i, i]);
        } else {
          span[1] = i;
        }
      }
    }

    const rawRanges = [];

    for (const span of tokenSpans.values()) {
      if (span[1] > span[0]) {
        rawRanges.push(span);
      }
    }

    if (rawRanges.length === 0) {
      for (const g of block) {
        merged.push(g);
      }

      blockStart = blockEnd + 1;
      continue;
    }

    rawRanges.sort((a, b) => a[0] - b[0] || a[1] - b[1]);

    const collapsed = [];

    for (const [l, r] of rawRanges) {
      const last = collapsed[collapsed.length - 1];

      if (last && l <= last[1]) {
        if (r > last[1]) {
          last[1] = r;
        }
      } else {
        collapsed.push([l, r]);
      }
    }

    let cursor = 0;

    for (const [l, r] of collapsed) {
      while (cursor < l) {
        merged.push(block[cursor]);
        cursor += 1;
      }

      const combinedParts = [];
      const seenParts = new Set();

      for (let i = l; i <= r; i++) {
        for (const part of splitHolidayNames(block[i].name)) {
          if (!seenParts.has(part)) {
            seenParts.add(part);
            combinedParts.push(part);
          }
        }
      }

      const firstGroup = block[l];
      const lastGroup = block[r];

      merged.push({
        name: combinedParts.length > 0 ? combinedParts.join("、") : firstGroup.name,
        start: firstGroup.start,
        end: lastGroup.end,
        startMs: firstGroup.startMs,
        endMs: lastGroup.endMs,
        duration: Math.round((lastGroup.endMs - firstGroup.startMs) / DAY_MS) + 1
      });

      cursor = r + 1;
    }

    while (cursor < block.length) {
      merged.push(block[cursor]);
      cursor += 1;
    }

    blockStart = blockEnd + 1;
  }

  return merged;
}

function buildOfficialHolidayRangesFromNormalizedDays(
  days
) {
  if (!Array.isArray(days) || days.length === 0) {
    return [];
  }

  const offDays = [];

  for (const day of days) {
    if (
      !day ||
      day.isOffDay !== true ||
      typeof day.name !== "string" ||
      !day.name.trim() ||
      typeof day.date !== "string"
    ) {
      continue;
    }

    const ms = getOfficialDayMs(day);

    if (!Number.isFinite(ms)) {
      continue;
    }

    offDays.push({
      name: day.name.trim(),
      date: day.date,
      isOffDay: true,
      ms
    });
  }

  offDays.sort((a, b) => a.ms - b.ms || a.name.localeCompare(b.name));

  // 先按日期聚合同日异名放假记录，避免同日双条记录打断连续区间合并。
  const mergedOffDays = [];

  for (const day of offDays) {
    const prev = mergedOffDays[mergedOffDays.length - 1];

    if (prev && prev.ms === day.ms) {
      const parts = [...splitHolidayNames(prev.name)];
      const seen = new Set(parts);

      for (const p of splitHolidayNames(day.name)) {
        if (!seen.has(p)) {
          seen.add(p);
          parts.push(p);
        }
      }

      prev.name = parts.join("、");
    } else {
      mergedOffDays.push({ ...day });
    }
  }

  const groups = [];

  for (const day of mergedOffDays) {
    const last = groups[groups.length - 1];

    if (
      last &&
      last.name === day.name &&
      day.ms - last.endMs === DAY_MS
    ) {
      last.end = day.date;
      last.endMs = day.ms;
      last.duration += 1;
    } else if (
      !last ||
      last.name !== day.name ||
      last.endMs !== day.ms
    ) {
      groups.push({
        name: day.name,
        start: day.date,
        end: day.date,
        startMs: day.ms,
        endMs: day.ms,
        duration: 1
      });
    }
  }

  const normalizedGroups = mergeSplitContiguousOfficialGroups(groups);

  return normalizedGroups.map(group => ({
    name: group.name,
    start: group.start,
    end: group.end,
    startMs: group.startMs,
    endMs: group.endMs,
    startYMD: msToYMD(group.startMs),
    duration: group.duration
  }));
}

function buildOfficialHolidayRangeCache(
  officialHolidayCache
) {
  const years = officialHolidayCache?.years;

  if (!years || typeof years !== "object") {
    return [];
  }

  const allDays = [];

  for (const yearData of Object.values(years)) {
    if (
      !yearData ||
      !Array.isArray(yearData.days)
    ) {
      continue;
    }

    for (const day of yearData.days) {
      allDays.push(day);
    }
  }

  return buildOfficialHolidayRangesFromNormalizedDays(
    allDays
  );
}

function getOfficialLegalHolidaysFromRanges(
  officialRanges,
  year
) {
  if (
    !Array.isArray(officialRanges) ||
    officialRanges.length === 0
  ) {
    return null;
  }

  const rows = officialRanges
    .filter(
      range =>
        isValidOfficialRange(range) &&
        officialRangeOverlapsYear(range, year)
    )
    .map(range => {
      const startMs = Number.isFinite(
        Number(range.startMs)
      )
        ? Number(range.startMs)
        : isoToMs(range.start);

      const ymd =
        range.startYMD || msToYMD(startMs);

      return [
        range.name.trim(),
        ymd,
        Number(range.duration),
        "official",
        startMs
      ];
    })
    .filter(row => row[1]);

  return rows.length > 0 ? rows : null;
}

function officialRowDistanceToFallback(
  row,
  fallbackMs
) {
  const startMs = Number.isFinite(
    Number(row?.[4])
  )
    ? Number(row[4])
    : slashYMDToMs(row?.[1]);

  const duration = Number(row?.[2]) || 1;

  if (!Number.isFinite(startMs)) {
    return Infinity;
  }

  if (!Number.isFinite(fallbackMs)) {
    return 0;
  }

  const endMs =
    startMs +
    (Math.max(1, duration) - 1) * DAY_MS;

  if (
    fallbackMs >= startMs &&
    fallbackMs <= endMs
  ) {
    return 0;
  }

  return Math.min(
    Math.abs(fallbackMs - startMs),
    Math.abs(fallbackMs - endMs)
  );
}

function officialRowGapMs(rowA, rowB) {
  const startA = Number.isFinite(Number(rowA?.[4]))
    ? Number(rowA[4])
    : slashYMDToMs(rowA?.[1]);
  const startB = Number.isFinite(Number(rowB?.[4]))
    ? Number(rowB[4])
    : slashYMDToMs(rowB?.[1]);

  if (!Number.isFinite(startA) || !Number.isFinite(startB)) {
    return 0;
  }

  const endA = startA + (Math.max(1, Number(rowA?.[2]) || 1) - 1) * DAY_MS;
  const endB = startB + (Math.max(1, Number(rowB?.[2]) || 1) - 1) * DAY_MS;

  if (startA <= endB && startB <= endA) {
    return 0;
  }

  return Math.max(startA - endB, startB - endA);
}

function toHolidayRowMeta(row) {
  if (
    !Array.isArray(row) ||
    typeof row[0] !== "string" ||
    !row[0].trim() ||
    typeof row[1] !== "string"
  ) {
    return null;
  }

  const name = row[0].trim();
  const parts = splitHolidayNames(name);
  const startMsFromRow = Number(row[4]);

  return {
    row,
    name,
    parts,
    partSet: new Set(parts),
    startMs: Number.isFinite(startMsFromRow)
      ? startMsFromRow
      : slashYMDToMs(row[1])
  };
}

function buildHolidayRowMetas(
  rows,
  keepInvalid = false
) {
  if (!Array.isArray(rows)) {
    return [];
  }

  const metas = [];

  for (const row of rows) {
    const meta = toHolidayRowMeta(row);

    if (meta) {
      metas.push(meta);
    } else if (keepInvalid) {
      metas.push({
        row,
        name: "",
        parts: EMPTY_HOLIDAY_NAME_PARTS,
        partSet: null,
        startMs: NaN
      });
    }
  }

  return metas;
}

function findBestOfficialMatchIndex(
  officialRows,
  usedOfficialIndexes,
  fallback
) {
  let bestIndex = -1;
  let bestDistance = Infinity;

  for (let i = 0; i < officialRows.length; i++) {
    if (usedOfficialIndexes.has(i)) continue;

    const official = officialRows[i];

    if (
      !partsIntersect(
        official.parts,
        fallback.partSet
      )
    ) {
      continue;
    }

    const distance =
      officialRowDistanceToFallback(
        official.row,
        fallback.startMs
      );

    if (distance < bestDistance) {
      bestDistance = distance;
      bestIndex = i;
    }
  }

  return bestIndex;
}

function mergeLegalHolidays(
  fallbackLegal,
  officialLegal
) {
  if (!Array.isArray(fallbackLegal)) {
    return Array.isArray(officialLegal)
      ? [...officialLegal]
      : [];
  }

  if (
    !Array.isArray(officialLegal) ||
    officialLegal.length === 0
  ) {
    return [...fallbackLegal];
  }

  const officialRows =
    buildHolidayRowMetas(officialLegal);

  if (officialRows.length === 0) {
    return [...fallbackLegal];
  }

  const fallbackRows = buildHolidayRowMetas(
    fallbackLegal,
    true
  );

  const merged = [];
  const usedOfficialIndexes = new Set();
  const coveredFallbackTokens = new Set();
  const fallbackTokenSet = new Set();

  for (const fallback of fallbackRows) {
    for (const part of fallback.parts) {
      fallbackTokenSet.add(part);
    }
  }

  for (const fallback of fallbackRows) {
    if (!fallback.name) {
      merged.push(fallback.row);
      continue;
    }

    if (
      holidayNameMatchesTokenSet(
        fallback.name,
        coveredFallbackTokens
      )
    ) {
      continue;
    }

    const bestIndex = findBestOfficialMatchIndex(
      officialRows,
      usedOfficialIndexes,
      fallback
    );

    if (bestIndex >= 0) {
      const official = officialRows[bestIndex];

      usedOfficialIndexes.add(bestIndex);

      for (const part of official.parts) {
        coveredFallbackTokens.add(part);
      }

      merged.push(official.row);
    } else {
      merged.push(fallback.row);
    }
  }

  for (let i = 0; i < officialRows.length; i++) {
    if (usedOfficialIndexes.has(i)) continue;

    const official = officialRows[i];

    if (!partsIntersect(official.parts, fallbackTokenSet)) {
      usedOfficialIndexes.add(i);
      merged.push(official.row);
      continue;
    }

    let overlapsSameName = false;

    for (const usedIdx of usedOfficialIndexes) {
      const used = officialRows[usedIdx];

      if (!partsIntersect(official.parts, used.partSet)) {
        continue;
      }

      if (officialRowGapMs(official.row, used.row) === 0) {
        overlapsSameName = true;
        break;
      }
    }

    if (!overlapsSameName) {
      usedOfficialIndexes.add(i);
      merged.push(official.row);
    }
  }

  return merged;
}

function getOfficialDayInfo(
  officialHolidayCache,
  todayIso
) {
  const years = officialHolidayCache?.years;

  if (!years || typeof years !== "object" || !todayIso) {
    return null;
  }

  const yearKey = todayIso.slice(0, 4);
  const candidates = [];

  if (Array.isArray(years[yearKey]?.days)) {
    candidates.push(years[yearKey].days);
  }

  for (const [k, v] of Object.entries(years)) {
    if (k !== yearKey && Array.isArray(v?.days)) {
      candidates.push(v.days);
    }
  }

  let matchedWorkday = null;

  for (const days of candidates) {
    for (const day of days) {
      if (day?.date !== todayIso) {
        continue;
      }

      if (day.isOffDay === true) {
        return day;
      }

      if (!matchedWorkday && day.isOffDay === false) {
        matchedWorkday = day;
      }
    }
  }

  return matchedWorkday;
}

function isValidMonthDay(y, m, d) {
  if (
    !Number.isInteger(m) ||
    !Number.isInteger(d)
  ) {
    return false;
  }

  if (m < 1 || m > 12) return false;

  const maxDay = new Date(
    Date.UTC(y, m, 0)
  ).getUTCDate();

  return d >= 1 && d <= maxDay;
}

function parseExclusiveDateSpec(rawDate) {
  let raw = stripInvisibleChars(rawDate, true);

  if (!raw) {
    return null;
  }

  let calendar = "solar";

  if (LUNAR_PREFIX_RE.test(raw)) {
    calendar = "lunar";
    raw = raw.replace(LUNAR_PREFIX_RE, "").trim();
  }

  raw = raw.replace(/[-／]/g, "/");

  const annualMatch = ANNUAL_SLASH_DATE_RE.exec(raw);

  if (annualMatch) {
    const month = Number(annualMatch[1]);
    const day = Number(annualMatch[2]);

    if (calendar === "lunar") {
      if (month < 1 || month > 12 || day < 1 || day > 30) {
        return null;
      }

      return { calendar: "lunar", kind: "annual", month, day };
    }

    if (!isValidMonthDay(2000, month, day)) {
      return null;
    }

    return { calendar: "solar", kind: "annual", month, day };
  }

  const onceMatch = ONCE_SLASH_DATE_RE.exec(raw);

  if (onceMatch) {
    const year = Number(onceMatch[1]);
    const month = Number(onceMatch[2]);
    const day = Number(onceMatch[3]);

    if (calendar === "lunar") {
      if (
        !isValidLunarYear(year) ||
        month < 1 ||
        month > 12 ||
        day < 1 ||
        day > Lunar.mDays(year, month)
      ) {
        return null;
      }

      return { calendar: "lunar", kind: "once", year, month, day };
    }

    if (year < 1900 || year > 9999 || !isValidMonthDay(year, month, day)) {
      return null;
    }

    return { calendar: "solar", kind: "once", year, month, day };
  }

  return null;
}

function parseCountdownUserConfig(normalizedEnv) {
  const enablePrioritySort = getBoolFromNormalizedEnv(
    normalizedEnv,
    "ENABLE_PRIORITY_SORT",
    true
  );
  const enableExclusiveWeight = getBoolFromNormalizedEnv(
    normalizedEnv,
    "ENABLE_EXCLUSIVE_WEIGHT",
    true
  );

  const customDays = [];

  for (let i = 1; i <= 6; i++) {
    const name = String(normalizedEnv[`EXCLUSIVE_NAME_${i}`] ?? "").trim();
    const dateStr = String(normalizedEnv[`EXCLUSIVE_DATE_${i}`] ?? "").trim();
    const spec = parseExclusiveDateSpec(dateStr);

    if (name && spec) {
      customDays.push({ name, spec });
    }
  }

  const customNames = customDays.map(item => item.name);
  const pinnedHolidays = decodeNormalizedPinnedHolidays(
    normalizedEnv.PINNED_HOLIDAY || "",
    customNames
  );

  return {
    enablePrioritySort,
    enableExclusiveWeight,
    pinnedHolidays,
    customDays
  };
}

function createLunarToSolarConverter() {
  return (y, m, d) => {
    if (!isValidLunarYear(y) || !Number.isInteger(m) || m < 1 || m > 12) {
      return null;
    }

    const maxDay = Lunar.mDays(y, m);

    if (!Number.isInteger(d) || d < 1 || d > maxDay) {
      return null;
    }

    ensureLunarCumulative(y);

    let off = lunarCumulativeCache.off[y - MIN_LUNAR_YEAR] ?? 0;
    const info = Lunar.info[y - MIN_LUNAR_YEAR];
    const lp = info & 0xf;

    for (let i = 1; i < m; i++) {
      off += Lunar.mDays(y, i);

      if (lp > 0 && i === lp) {
        off += info & 0x10000 ? 30 : 29;
      }
    }

    return msToYMD(LUNAR_BASE_MS + (off + d - 1) * DAY_MS);
  };
}

function getSolarTermYMD(y, n) {
  if (!Number.isInteger(y) || y < 1900 || y > 2100) {
    return null;
  }

  // Lunar.term 基准 Date.UTC(1900, 0, 6, 2, 5) 已内置东八区偏移，直接取 UTC 年月日即北京时间日期
  const termDate = Lunar.term(y, n);

  return YMD(
    termDate.getUTCFullYear(),
    termDate.getUTCMonth() + 1,
    termDate.getUTCDate()
  );
}

function wDay(y, m, nth, weekday) {
  const firstWeekday = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
  const offset = (weekday - firstWeekday + 7) % 7;
  const day = 1 + offset + (nth - 1) * 7;

  return isValidMonthDay(y, m, day) ? YMD(y, m, day) : null;
}

function resolveLunarExclusiveYMD(
  l2s,
  year,
  month,
  day,
  allowShortMonthFallback = false
) {
  if (!isValidLunarYear(year)) {
    return null;
  }

  const maxDay = Lunar.mDays(year, month);

  if (!maxDay) {
    return null;
  }

  const actualDay =
    allowShortMonthFallback && day === 30 && maxDay === 29 ? 29 : day;

  if (actualDay > maxDay) {
    return null;
  }

  return l2s(year, month, actualDay);
}

function buildYearFestivals({
  year: y,
  customDays,
  l2s,
  officialRanges
}) {
  const springFestivalYMD = l2s(y, 1, 1);
  const springFestivalMs = springFestivalYMD
    ? slashYMDToMs(springFestivalYMD)
    : NaN;
  const isPost2025Legal = y >= 2025;
  const fallbackSpringStartYMD =
    isPost2025Legal && Number.isFinite(springFestivalMs)
      ? msToYMD(springFestivalMs - DAY_MS)
      : springFestivalYMD;

  const fallbackLegal = [
    ["元旦", YMD(y, 1, 1), 1],
    ["春节", fallbackSpringStartYMD, isPost2025Legal ? 4 : 3],
    ["清明节", getSolarTermYMD(y, 7), 1],
    ["劳动节", YMD(y, 5, 1), isPost2025Legal ? 2 : 1],
    ["端午节", l2s(y, 5, 5), 1],
    ["中秋节", l2s(y, 8, 15), 1],
    ["国庆节", YMD(y, 10, 1), 3]
  ];

  const officialLegal = getOfficialLegalHolidaysFromRanges(
    officialRanges,
    y
  );
  const legal = mergeLegalHolidays(fallbackLegal, officialLegal);

  const chuxiYMD = isValidLunarYear(y)
    ? l2s(y, 12, Lunar.mDays(y, 12))
    : null;

  const folk = [
    ["元宵节", l2s(y, 1, 15), 1],
    ["龙抬头", l2s(y, 2, 2), 1],
    ["七夕节", l2s(y, 7, 7), 1],
    ["中元节", l2s(y, 7, 15), 1],
    ["重阳节", l2s(y, 9, 9), 1],
    ["寒衣节", l2s(y, 10, 1), 1],
    ["腊八节", l2s(y, 12, 8), 1],
    ["小年", l2s(y, 12, 23), 1],
    ["除夕", chuxiYMD, 1]
  ];

  const intl = [
    ["情人节", YMD(y, 2, 14), 1],
    ["妇女节", YMD(y, 3, 8), 1],
    ["母亲节", wDay(y, 5, 2, 0), 1],
    ["儿童节", YMD(y, 6, 1), 1],
    ["父亲节", wDay(y, 6, 3, 0), 1],
    ["万圣节", YMD(y, 10, 31), 1],
    ["感恩节", wDay(y, 11, 4, 4), 1],
    ["平安夜", YMD(y, 12, 24), 1],
    ["圣诞节", YMD(y, 12, 25), 1]
  ];

  const exclusive = [];

  for (const item of customDays) {
    if (item.spec.kind !== "annual") {
      continue;
    }

    let ymd = null;

    if (item.spec.calendar === "lunar") {
      ymd = resolveLunarExclusiveYMD(
        l2s,
        y,
        item.spec.month,
        item.spec.day,
        true
      );
    } else if (isValidMonthDay(y, item.spec.month, item.spec.day)) {
      ymd = YMD(y, item.spec.month, item.spec.day);
    }

    if (ymd) {
      exclusive.push([item.name, ymd, 1, "custom"]);
    }
  }

  return { legal, folk, intl, exclusive };
}

function compareTodayItems(a, b) {
  const partsCountA =
    a.sourceKind === "custom" ? 1 : splitHolidayNames(a.name).length;
  const partsCountB =
    b.sourceKind === "custom" ? 1 : splitHolidayNames(b.name).length;

  return (
    (b.priority ?? 0) - (a.priority ?? 0) ||
    b.diff - a.diff ||
    partsCountB - partsCountA ||
    (Number(b.duration) || 1) - (Number(a.duration) || 1) ||
    String(a.name).localeCompare(String(b.name))
  );
}

function createPriorityResolver(
  enablePrioritySort,
  enableExclusiveWeight
) {
  return (cat, name, sourceKind) => {
    if (!enablePrioritySort) return 1;

    if (sourceKind === "custom") {
      return enableExclusiveWeight
        ? 9
        : basePriority[cat] ?? 2;
    }

    const special = getSpecialHolidayPriority(name);

    return special ?? basePriority[cat] ?? 1;
  };
}

function addTodayCountdownItem(
  state,
  name,
  diff,
  priority,
  duration = 1,
  sourceKind = "builtin",
  cat = ""
) {
  if (cat === "legal") {
    state.hasLegalToday = true;
  }

  const key = `${sourceKind === "custom" ? "custom" : "std"}:${name}`;
  const nextItem = {
    name,
    diff,
    duration: Math.max(1, Number(duration) || 1),
    priority: priority + 100,
    sourceKind
  };
  const prev = state.todayItemMap.get(key);

  if (
    !prev ||
    nextItem.priority > prev.priority ||
    (nextItem.priority === prev.priority && nextItem.diff > prev.diff) ||
    (nextItem.priority === prev.priority &&
      nextItem.diff === prev.diff &&
      nextItem.duration > prev.duration)
  ) {
    state.todayItemMap.set(key, nextItem);
  }
}

function addCategoryCountdownItem(
  state,
  cat,
  name,
  diff,
  priority,
  duration = 1,
  sourceKind = "builtin"
) {
  const bucket = state.rawResult[cat];

  if (!bucket) {
    return;
  }

  const key = String(name);
  const nextItem = {
    name,
    diff,
    duration: Math.max(1, Number(duration) || 1),
    priority,
    sourceKind
  };
  const prev = bucket.get(key);

  if (
    !prev ||
    nextItem.diff < prev.diff ||
    (nextItem.diff === prev.diff && nextItem.priority > prev.priority)
  ) {
    bucket.set(key, nextItem);
  }
}

function updatePinnedCountdown(
  state,
  name,
  diff,
  duration,
  sourceKind = "builtin"
) {
  if (diff <= 0 || state.pinnedHolidayPartsMap.size === 0) {
    return;
  }

  const isCustom = sourceKind === "custom";
  const normalizedName = normalizeHolidayMatchName(name);

  if (!normalizedName) {
    return;
  }

  const nameParts = isCustom ? [normalizedName] : splitHolidayNames(name);

  if (nameParts.length === 0) {
    return;
  }

  const namePartSet = isCustom ? null : new Set(nameParts);

  for (const [pinnedName, pinnedParts] of state.pinnedHolidayPartsMap.entries()) {
    const matched = isCustom
      ? pinnedName === normalizedName
      : partsIntersect(pinnedParts, namePartSet);

    if (!matched) {
      continue;
    }

    const prev = state.pinnedMap.get(pinnedName);

    if (!prev || diff < prev.diff) {
      const displayLabel = isCustom
        ? normalizedName
        : nameParts.length > 1
          ? name
          : pinnedName;
      const coveredCustomNames = new Set();

      if (isCustom) {
        coveredCustomNames.add(normalizedName);
      }

      state.pinnedMap.set(pinnedName, {
        name: displayLabel,
        diff,
        duration: Math.max(1, Number(duration) || 1),
        sourceKind,
        coversCustom: isCustom,
        coversBuiltin: !isCustom,
        coveredCustomNames,
        order: state.pinnedOrderMap.get(pinnedName) ?? Number.MAX_SAFE_INTEGER
      });
    } else if (diff === prev.diff) {
      if (isCustom) {
        prev.coversCustom = true;

        if (!prev.coveredCustomNames) {
          prev.coveredCustomNames = new Set();
        }

        prev.coveredCustomNames.add(normalizedName);
      } else {
        const safeDuration = Math.max(1, Number(duration) || 1);

        if (safeDuration > prev.duration) {
          prev.duration = safeDuration;
        }

        const prevWasPureCustom =
          prev.sourceKind === "custom" && !prev.coversBuiltin;

        prev.coversBuiltin = true;

        if (prevWasPureCustom) {
          prev.sourceKind = "builtin";
        }

        const prevPartsCount = splitHolidayNames(prev.name).length;

        if (nameParts.length > 1 && nameParts.length > prevPartsCount) {
          prev.name = name;
        }
      }
    }
  }
}

function isHiddenByMatchSets(item, nonCustomTokenSet, customNameSet) {
  if (item.coversCustom || item.coversBuiltin) {
    let customHidden = false;

    if (item.coversCustom) {
      if (item.coveredCustomNames && item.coveredCustomNames.size > 0) {
        for (const customName of item.coveredCustomNames) {
          if (customNameSet.has(customName)) {
            customHidden = true;
            break;
          }
        }
      } else {
        customHidden = customNameSet.has(normalizeHolidayMatchName(item.name));
      }
    }

    const builtinHidden =
      Boolean(item.coversBuiltin) &&
      holidayNameMatchesTokenSet(item.name, nonCustomTokenSet);

    return customHidden || builtinHidden;
  }

  if (item.sourceKind === "custom") {
    return customNameSet.has(normalizeHolidayMatchName(item.name));
  }

  return holidayNameMatchesTokenSet(item.name, nonCustomTokenSet);
}

function finalizeCountdownResult(state, enablePrioritySort) {
  const sortedToday = Array.from(state.todayItemMap.values()).sort(
    compareTodayItems
  );
  const dedupedToday = dedupeHolidayItemsByToken(sortedToday);
  const todayItems = sortedToday.map(toPublicCountdownItem);
  const todayNoticeText =
    dedupedToday.length > 0 ? formatTodayFestGroup(dedupedToday) : "";

  const todayNonCustomTokenSet = new Set();
  const todayCustomNameSet = new Set();

  for (const item of sortedToday) {
    if (item.sourceKind === "custom") {
      const normName = normalizeHolidayMatchName(item.name);

      if (normName) {
        todayCustomNameSet.add(normName);
      }
    } else {
      addHolidayNameTokens(todayNonCustomTokenSet, item.name);
    }
  }

  const sortedPinned = Array.from(state.pinnedMap.values())
    .filter(
      item =>
        !isHiddenByMatchSets(item, todayNonCustomTokenSet, todayCustomNameSet)
    )
    .sort((a, b) => {
      const diffCmp = a.diff - b.diff;

      if (diffCmp !== 0) {
        return diffCmp;
      }

      const orderA =
        a.order ?? state.pinnedOrderMap.get(a.name) ?? Number.MAX_SAFE_INTEGER;
      const orderB =
        b.order ?? state.pinnedOrderMap.get(b.name) ?? Number.MAX_SAFE_INTEGER;

      return orderA - orderB || String(a.name).localeCompare(String(b.name));
    });

  const dedupedPinned = dedupeHolidayItemsByToken(sortedPinned);
  const pinnedData = dedupedPinned.map(toPublicCountdownItem);

  const activePinnedNonCustomTokenSet = new Set();
  const activePinnedCustomNameSet = new Set();

  for (const item of dedupedPinned.slice(0, TOP_PINNED_DISPLAY_LIMIT)) {
    if (item.coversCustom || item.sourceKind === "custom") {
      if (item.coveredCustomNames && item.coveredCustomNames.size > 0) {
        for (const customName of item.coveredCustomNames) {
          activePinnedCustomNameSet.add(customName);
        }
      } else {
        const normName = normalizeHolidayMatchName(item.name);

        if (normName) {
          activePinnedCustomNameSet.add(normName);
        }
      }
    }

    if (item.coversBuiltin || item.sourceKind !== "custom") {
      addHolidayNameTokens(activePinnedNonCustomTokenSet, item.name);
    }
  }

  const result = {};

  for (const cat of CATEGORY_KEYS) {
    result[cat] = Array.from(state.rawResult[cat].values())
      .filter(
        item =>
          !isHiddenByMatchSets(
            item,
            todayNonCustomTokenSet,
            todayCustomNameSet
          ) &&
          !isHiddenByMatchSets(
            item,
            activePinnedNonCustomTokenSet,
            activePinnedCustomNameSet
          )
      )
      .sort((a, b) => {
        const diffCmp = a.diff - b.diff;

        if (diffCmp !== 0) {
          return diffCmp;
        }

        if (enablePrioritySort) {
          const prioCmp = b.priority - a.priority;

          if (prioCmp !== 0) {
            return prioCmp;
          }
        }

        return String(a.name).localeCompare(String(b.name));
      })
      .slice(0, CATEGORY_CACHE_LIMIT)
      .map(toPublicCountdownItem);
  }

  return {
    result,
    todayNoticeText,
    pinnedData,
    todayItems,
    hasLegalToday: Boolean(state.hasLegalToday)
  };
}

function buildCountdownData({
  normalizedEnv,
  officialHolidayCache,
  year: Y,
  todayMs
}) {
  const userConfig = parseCountdownUserConfig(normalizedEnv);
  const resolvePriority = createPriorityResolver(
    userConfig.enablePrioritySort,
    userConfig.enableExclusiveWeight
  );
  const officialRanges = buildOfficialHolidayRangeCache(officialHolidayCache);
  const l2s = createLunarToSolarConverter();

  const customNameSet = new Set(
    userConfig.customDays
      .map(item => normalizeHolidayMatchName(item.name))
      .filter(Boolean)
  );
  const pinnedHolidayPartsMap = new Map();
  const pinnedOrderMap = new Map();

  userConfig.pinnedHolidays.forEach((pinned, idx) => {
    const parts = customNameSet.has(pinned)
      ? [pinned]
      : splitHolidayNames(pinned);

    if (parts.length > 0) {
      pinnedHolidayPartsMap.set(pinned, parts);
      pinnedOrderMap.set(pinned, idx);
    }
  });

  const state = {
    rawResult: {
      legal: new Map(),
      folk: new Map(),
      intl: new Map(),
      exclusive: new Map()
    },
    todayItemMap: new Map(),
    hasLegalToday: false,
    pinnedMap: new Map(),
    pinnedOrderMap,
    pinnedHolidayPartsMap
  };

  const slashCache = new Map();

  const parseYMD = dateStr => {
    if (!dateStr) {
      return null;
    }

    if (slashCache.has(dateStr)) {
      return slashCache.get(dateStr);
    }

    const parsed = parseSlashYMDParts(dateStr);

    slashCache.set(dateStr, parsed);
    return parsed;
  };

  const addCountdownFestival = (cat, row) => {
    if (!Array.isArray(row)) {
      return;
    }

    const name = typeof row[0] === "string" ? row[0].trim() : "";
    const dateStr = typeof row[1] === "string" ? row[1].trim() : "";

    if (!name || !dateStr) {
      return;
    }

    const safeDuration = Math.max(1, Number(row[2]) || 1);
    const sourceKind = row[3] || "builtin";
    const msFromRow = Number(row[4]);
    let dateMs = Number.isFinite(msFromRow) ? msFromRow : NaN;

    if (!Number.isFinite(dateMs)) {
      const parsed = parseYMD(dateStr);

      if (!parsed) {
        return;
      }

      dateMs = parsed.ms;
    }

    const diff = Math.round((dateMs - todayMs) / DAY_MS);

    if (diff <= -safeDuration) {
      return;
    }

    const priority = resolvePriority(cat, name, sourceKind);

    if (diff <= 0) {
      addTodayCountdownItem(
        state,
        name,
        diff,
        priority,
        safeDuration,
        sourceKind,
        cat
      );
    } else {
      addCategoryCountdownItem(
        state,
        cat,
        name,
        diff,
        priority,
        safeDuration,
        sourceKind
      );
      updatePinnedCountdown(state, name, diff, safeDuration, sourceKind);
    }
  };

  const yearsToScan = [Y - 1, Y, Y + 1];

  for (const y of yearsToScan) {
    const festivals = buildYearFestivals({
      year: y,
      customDays: userConfig.customDays,
      l2s,
      officialRanges
    });

    for (const cat of CATEGORY_KEYS) {
      for (const row of festivals[cat]) {
        addCountdownFestival(cat, row);
      }
    }
  }

  // 公历每年 2/29 无法被 [Y-1, Y, Y+1] 窗口覆盖（闰年间隔 4 年，跨世纪平年可达 8 年）
  for (const item of userConfig.customDays) {
    if (
      item.spec.kind !== "annual" ||
      item.spec.calendar !== "solar" ||
      item.spec.month !== 2 ||
      item.spec.day !== 29
    ) {
      continue;
    }

    for (let offset = 2; offset <= 8; offset++) {
      const candidateYear = Y + offset;

      if (isValidMonthDay(candidateYear, 2, 29)) {
        addCountdownFestival("exclusive", [
          item.name,
          YMD(candidateYear, 2, 29),
          1,
          "custom"
        ]);
        break;
      }
    }
  }

  for (const item of userConfig.customDays) {
    if (item.spec.kind !== "once") {
      continue;
    }

    let ymd = null;

    if (item.spec.calendar === "lunar") {
      ymd = resolveLunarExclusiveYMD(
        l2s,
        item.spec.year,
        item.spec.month,
        item.spec.day
      );
    } else {
      ymd = YMD(item.spec.year, item.spec.month, item.spec.day);
    }

    if (ymd) {
      addCountdownFestival("exclusive", [item.name, ymd, 1, "custom"]);
    }
  }

  return finalizeCountdownResult(state, userConfig.enablePrioritySort);
}

function isValidCountdownResult(result) {
  return (
    result &&
    typeof result === "object" &&
    CATEGORY_KEYS.every(
      key =>
        Array.isArray(result[key]) &&
        result[key].every(isValidCountdownItem)
    )
  );
}

function isValidBaseDailyPayload(payload) {
  return (
    payload &&
    typeof payload === "object" &&
    isValidCountdownResult(payload.result) &&
    typeof payload.todayNoticeText === "string" &&
    Array.isArray(payload.pinnedData) &&
    payload.pinnedData.every(isValidCountdownItem) &&
    Array.isArray(payload.todayItems) &&
    payload.todayItems.every(isValidCountdownItem)
  );
}

function readStorageJSONDetailed(ctx, key) {
  if (!ctx?.storage || !key) {
    return { ok: false, value: null };
  }

  try {
    return { ok: true, value: ctx.storage.getJSON(key) };
  } catch (e) {
    warnLog(`[Countdown] failed to read storage (${key}):`, e);
    return { ok: false, value: null };
  }
}

function readStorageJSON(ctx, key) {
  return readStorageJSONDetailed(ctx, key).value;
}

function writeStorageJSON(ctx, key, value) {
  if (!ctx?.storage || !key) {
    return false;
  }

  try {
    ctx.storage.setJSON(key, value);
    return true;
  } catch (e) {
    warnLog(`[Countdown] failed to write storage (${key}):`, e);
    return false;
  }
}

function acquireNotifyCronLease(ctx, nowMs) {
  const owner = `${nowMs}:${Math.random().toString(36).slice(2, 8)}`;

  if (
    writeStorageJSON(ctx, NOTIFY_CRON_LEASE_KEY, {
      until: nowMs + NOTIFY_CRON_LEASE_MS,
      owner
    })
  ) {
    return owner;
  }

  return null;
}

function releaseNotifyCronLease(ctx, owner = "") {
  if (owner) {
    const current = readStorageJSON(ctx, NOTIFY_CRON_LEASE_KEY);

    if (current?.owner && current.owner !== owner) {
      return;
    }
  }

  writeStorageJSON(ctx, NOTIFY_CRON_LEASE_KEY, { until: 0, owner: "" });
}

function getActiveNotifyCronLeaseUntil(ctx, nowMs) {
  const lease = readStorageJSON(ctx, NOTIFY_CRON_LEASE_KEY);
  const until = Number(lease?.until);

  if (
    Number.isFinite(until) &&
    until > nowMs &&
    until <= nowMs + NOTIFY_CRON_LEASE_MS
  ) {
    return until;
  }

  return 0;
}

function notifyTodayIfNeeded(
  ctx,
  enableNotify,
  dateCtx,
  todayItems,
  isCron
) {
  if (!enableNotify) {
    return { sent: false, reason: "disabled" };
  }

  if (typeof ctx.notify !== "function" || !ctx.storage) {
    return { sent: false, reason: "unavailable" };
  }

  const nowMs = Date.now();
  const bjNow = new Date(nowMs + BJ_OFFSET_MS);
  const bjHour = bjNow.getUTCHours();
  const bjMinute = bjNow.getUTCMinutes();
  const todayMorningRefreshMs =
    Date.UTC(
      dateCtx.year,
      dateCtx.month - 1,
      dateCtx.day,
      NOTIFY_PANEL_START_HOUR,
      NOTIFY_PANEL_CRON_GRACE_MINUTES
    ) - BJ_OFFSET_MS;

  if (!isCron && bjHour < NOTIFY_PANEL_START_HOUR) {
    return {
      sent: false,
      reason: "before_morning_window",
      retryAt: todayMorningRefreshMs
    };
  }

  if (!isCron) {
    if (
      bjHour === NOTIFY_PANEL_START_HOUR &&
      bjMinute < NOTIFY_PANEL_CRON_GRACE_MINUTES
    ) {
      return {
        sent: false,
        reason: "cron_grace_window",
        retryAt: todayMorningRefreshMs
      };
    }

    const leaseUntil = getActiveNotifyCronLeaseUntil(ctx, nowMs);

    if (leaseUntil > 0) {
      const retryAt = Math.max(
        leaseUntil + 1000,
        nowMs < todayMorningRefreshMs ? todayMorningRefreshMs : 0
      );

      return { sent: false, reason: "cron_in_flight", retryAt };
    }
  }

  if (!Array.isArray(todayItems) || todayItems.length === 0) {
    return { sent: false, reason: "no_today_items" };
  }

  const todayIso = dateCtx.todayIso;
  const todayStartItems = dedupeHolidayItemsByToken(
    todayItems.filter(
      item =>
        item &&
        Number(item.diff) === 0 &&
        typeof item.name === "string" &&
        item.name.trim()
    )
  );
  const todayStartNames = Array.from(
    new Set(todayStartItems.map(item => item.name.trim()))
  );

  if (todayStartNames.length === 0) {
    return { sent: false, reason: "no_first_day_items" };
  }

  const stateRead = readStorageJSONDetailed(ctx, NOTIFY_KEY);

  if (!stateRead.ok) {
    return {
      sent: false,
      reason: "storage_error",
      retryAt: nowMs + NOTIFY_FAILED_RETRY_INTERVAL_MS
    };
  }

  let prevState = stateRead.value;

  if (!prevState) {
    const legacyNotifyKey = `${getLegacyStorageScope(ctx)}:notify:v1`;

    if (legacyNotifyKey !== NOTIFY_KEY) {
      const legacyRead = readStorageJSONDetailed(ctx, legacyNotifyKey);

      if (!legacyRead.ok) {
        return {
          sent: false,
          reason: "storage_error",
          retryAt: nowMs + NOTIFY_FAILED_RETRY_INTERVAL_MS
        };
      }

      if (legacyRead.value && legacyRead.value.date === todayIso) {
        prevState = legacyRead.value;

        if (
          writeStorageJSON(ctx, NOTIFY_KEY, prevState) &&
          typeof ctx.storage?.delete === "function"
        ) {
          try {
            ctx.storage.delete(legacyNotifyKey);
          } catch (_) {}
        }
      }
    }
  }

  const sameDay = Boolean(prevState && prevState.date === todayIso);
  let prevNotified = [];

  if (sameDay) {
    if (Array.isArray(prevState.notifiedNames)) {
      prevNotified = prevState.notifiedNames;
    } else if (prevState.failed !== true && Array.isArray(prevState.names)) {
      prevNotified = prevState.names;
    }
  }

  const notifyRetryAt = Number(prevState?.retryAfter);

  if (
    sameDay &&
    prevState.failed === true &&
    Number.isFinite(notifyRetryAt) &&
    notifyRetryAt > nowMs &&
    notifyRetryAt <= nowMs + NOTIFY_FAILED_RETRY_INTERVAL_MS
  ) {
    return { sent: false, reason: "retry_backoff", retryAt: notifyRetryAt };
  }

  const todayCustomNameSet = new Set(
    todayStartItems
      .filter(item => item.sourceKind === "custom")
      .map(item => normalizeHolidayMatchName(item.name))
      .filter(Boolean)
  );
  const notifiedSet = new Set(prevNotified);
  const notifiedTokenSet = new Set();

  for (const name of prevNotified) {
    if (!todayCustomNameSet.has(normalizeHolidayMatchName(name))) {
      addHolidayNameTokens(notifiedTokenSet, name);
    }
  }

  const pendingNames = [];
  const pendingSet = new Set();

  for (const item of todayStartItems) {
    const name = item.name.trim();

    if (!name || pendingSet.has(name) || notifiedSet.has(name)) {
      continue;
    }

    let notifyName = name;

    if (item.sourceKind !== "custom") {
      const parts = splitHolidayNames(name);
      const unnotifiedParts = parts.filter(
        part => !notifiedTokenSet.has(part)
      );

      if (unnotifiedParts.length === 0) {
        continue;
      }

      notifyName = unnotifiedParts.join("、");

      if (pendingSet.has(notifyName) || notifiedSet.has(notifyName)) {
        continue;
      }
    }

    pendingSet.add(notifyName);
    pendingNames.push(notifyName);
  }

  if (pendingNames.length === 0) {
    return { sent: false, reason: "already_notified" };
  }

  const mergedNotified = Array.from(new Set([...prevNotified, ...pendingNames]));
  const claimed = writeStorageJSON(ctx, NOTIFY_KEY, {
    date: todayIso,
    names: todayStartNames,
    notifiedNames: mergedNotified,
    time: nowMs,
    failed: false
  });

  if (!claimed) {
    warnLog("[Countdown] failed to persist notify claim before post");
    return {
      sent: false,
      reason: "storage_error",
      retryAt: nowMs + NOTIFY_FAILED_RETRY_INTERVAL_MS
    };
  }

  try {
    ctx.notify({
      title: "✨ 今日提醒",
      body: pendingNames.join("、"),
      sound: true
    });
    return { sent: true, names: pendingNames };
  } catch (e) {
    const retryAt = nowMs + NOTIFY_FAILED_RETRY_INTERVAL_MS;

    writeStorageJSON(ctx, NOTIFY_KEY, {
      date: todayIso,
      names: todayStartNames,
      notifiedNames: prevNotified,
      time: nowMs,
      failed: true,
      retryAfter: retryAt,
      error: truncateByCodePoint(e?.message || String(e), 120)
    });
    warnLog("[Countdown] notify failed:", e);
    return { sent: false, reason: "error", retryAt };
  }
}

function buildPinnedStickyText(
  pinnedData,
  limit = TOP_PINNED_DISPLAY_LIMIT
) {
  if (
    !Array.isArray(pinnedData) ||
    pinnedData.length === 0
  ) {
    return "";
  }

  const safeLimit = Math.max(
    1,
    Number(limit) ||
      TOP_PINNED_DISPLAY_LIMIT
  );

  const validPinnedData =
    pinnedData.filter(isValidPinnedItem);

  if (validPinnedData.length === 0) {
    return "";
  }

  const parts = validPinnedData
    .slice(0, safeLimit)
    .map(p => formatPeriodStr(displayName(p.name), p.diff, p.duration));

  if (validPinnedData.length > safeLimit) {
    parts.push("…");
  }

  return parts.join("·");
}

function getSupportedFamilyResult(
  ctx,
  withRefresh
) {
  const family = String(
    ctx.widgetFamily || "systemMedium"
  ).toLowerCase();

  if (family.startsWith("accessory")) {
    return withRefresh(
      mkUnsupportedWidget(
        "不支持锁屏组件"
      )
    );
  }

  if (
    family === "systemsmall" ||
    family === "systemlarge"
  ) {
    return withRefresh(
      mkUnsupportedWidget(
        "仅支持 Medium 组件",
        { maxLines: 2 }
      )
    );
  }

  if (
    family === "systemextralarge"
  ) {
    return withRefresh(
      mkUnsupportedWidget(
        "暂不支持 Extra Large",
        { maxLines: 2 }
      )
    );
  }

  if (family !== "systemmedium") {
    return withRefresh(
      mkUnsupportedWidget(
        "仅支持 Medium 组件",
        { maxLines: 2 }
      )
    );
  }

  return null;
}

async function runCountdown(ctx = {}) {
  const isCron =
    typeof ctx.cron === "string" && ctx.cron.trim().length > 0;
  const dateCtx = getBeijingDateContext();

  const withRefresh = (widget, refreshIso = dateCtx.nextRefreshIso) => ({
    ...widget,
    refreshAfter: refreshIso
  });

  if (!isCron) {
    const unsupportedWidget = getSupportedFamilyResult(ctx, withRefresh);

    if (unsupportedWidget) {
      return unsupportedWidget;
    }
  }

  const env = ctx.env ?? {};
  let activeDateCtx = dateCtx;
  let normalizedEnv = buildNormalizedEnv(env, activeDateCtx.todayMs);
  const officialHolidayStorageKey = OFFICIAL_HOLIDAY_KEY;

  let dataEnvStorageFingerprint = buildEnvFingerprintFromNormalized(
    normalizedEnv,
    DATA_ENV_KEYS
  );

  const enableAutoTheme = getBoolFromNormalizedEnv(
    normalizedEnv,
    "ENABLE_AUTO_THEME",
    true
  );

  const enableNotify = getBoolFromNormalizedEnv(
    normalizedEnv,
    "ENABLE_NOTIFY",
    true
  );

  let {
    year: Y,
    weekday: currentDay,
    nowMs,
    todayMs,
    todayIso,
    todayStr
  } = activeDateCtx;

  const BASE_CACHE_KEY =
    `${SHARED_STORAGE_SCOPE}:daily:${DAILY_CACHE_VERSION_TEXT}`;

  let baseDailyCacheRecordLoaded = false;
  let baseDailyCacheRecord = null;

  const readBaseDailyCacheRecord = () => {
    if (baseDailyCacheRecordLoaded) {
      return baseDailyCacheRecord;
    }

    baseDailyCacheRecordLoaded = true;
    baseDailyCacheRecord = readStorageJSON(ctx, BASE_CACHE_KEY);
    return baseDailyCacheRecord;
  };

  const readBaseDailyCache = currentEnvFingerprint => {
    const stored = readBaseDailyCacheRecord();
    const payload = stored?.payload;

    if (
      stored &&
      stored.version === DAILY_CACHE_VERSION_TEXT &&
      stored.date === todayStr &&
      stored.envFingerprint === currentEnvFingerprint &&
      isValidBaseDailyPayload(payload)
    ) {
      return payload;
    }

    return null;
  };

  const writeBaseDailyCache = (envFingerprint, payload) => {
    if (!ctx.storage || !isValidBaseDailyPayload(payload)) {
      return;
    }

    const nextRecord = {
      version: DAILY_CACHE_VERSION_TEXT,
      date: todayStr,
      envFingerprint,
      payload
    };

    if (writeStorageJSON(ctx, BASE_CACHE_KEY, nextRecord)) {
      baseDailyCacheRecordLoaded = true;
      baseDailyCacheRecord = nextRecord;
    }
  };

  const cronLeaseOwner =
    isCron && enableNotify ? acquireNotifyCronLease(ctx, nowMs) : null;

  let officialHolidayCache;
  let baseData;
  let notifyRes;

  try {
    let envFingerprint;
    let cachedBaseData;

    ({
      officialHolidayCache,
      envFingerprint,
      cachedBaseData
    } = await prepareOfficialHolidayCacheForWidget({
      ctx,
      currentYear: Y,
      todayIso,
      dataEnvFingerprint: dataEnvStorageFingerprint,
      officialHolidayStorageKey,
      readBaseDailyCache,
      isCron
    }));

    // 异步拉取期间若恰巧跨过北京时间零点，切换至新日期重新计算。
    const postFetchDateCtx = getBeijingDateContext();

    if (postFetchDateCtx.todayIso !== todayIso) {
      activeDateCtx = postFetchDateCtx;
      ({
        year: Y,
        weekday: currentDay,
        nowMs,
        todayMs,
        todayIso,
        todayStr
      } = activeDateCtx);
      normalizedEnv = buildNormalizedEnv(env, todayMs);
      dataEnvStorageFingerprint = buildEnvFingerprintFromNormalized(
        normalizedEnv,
        DATA_ENV_KEYS
      );
      envFingerprint = getOfficialEnvFingerprint(
        dataEnvStorageFingerprint,
        officialHolidayCache
      );
      cachedBaseData = readBaseDailyCache(envFingerprint);
    }

    baseData = cachedBaseData;

    if (!baseData) {
      baseData = buildCountdownData({
        normalizedEnv,
        officialHolidayCache,
        year: Y,
        todayMs
      });

      writeBaseDailyCache(envFingerprint, baseData);
    }

    notifyRes = notifyTodayIfNeeded(
      ctx,
      enableNotify,
      activeDateCtx,
      baseData.todayItems,
      isCron
    );
  } finally {
    if (cronLeaseOwner) {
      releaseNotifyCronLease(ctx, cronLeaseOwner);
    }
  }

  if (isCron) {
    const todayCount = Array.isArray(baseData.todayItems)
      ? baseData.todayItems.length
      : 0;
    const notifyLog = notifyRes.sent
      ? `sent(${notifyRes.names.length})`
      : notifyRes.reason;

    console.log(
      `[Countdown] cron done (${todayIso}), todayCount=${todayCount}, notify=${notifyLog}`
    );
    return;
  }

  const {
    result,
    todayNoticeText,
    pinnedData,
    todayItems
  } = baseData;

  const hasTodayFirstDay =
    Array.isArray(todayItems) &&
    todayItems.some(
      item =>
        item &&
        Number(item.diff) === 0 &&
        typeof item.name === "string" &&
        item.name.trim()
    );

  const nowForRefresh = Date.now();
  const nextDayRefreshMs = Date.parse(activeDateCtx.nextRefreshIso);
  let targetRefreshMs = nextDayRefreshMs;
  const notifyRetryMs = Number(notifyRes?.retryAt);

  if (
    enableNotify &&
    hasTodayFirstDay &&
    Number.isFinite(notifyRetryMs) &&
    notifyRetryMs > nowForRefresh &&
    notifyRetryMs < targetRefreshMs
  ) {
    targetRefreshMs = notifyRetryMs;
  }

  if (!hasOfficialYearData(officialHolidayCache?.years, Y)) {
    const currentYearRetryMs = Number(
      officialHolidayCache?.retryAfterByYear?.[String(Y)]
    );

    if (
      Number.isFinite(currentYearRetryMs) &&
      currentYearRetryMs > nowForRefresh &&
      currentYearRetryMs < targetRefreshMs
    ) {
      targetRefreshMs = currentYearRetryMs;
    }
  }

  const refreshIso = new Date(targetRefreshMs).toISOString();

  const layoutConfig = LAYOUT_CONFIG;
  const displayCache = buildDisplayCache(result, layoutConfig.maxW);
  const stickyText = buildPinnedStickyText(pinnedData);

  const officialTodayInfo = enableAutoTheme
    ? getOfficialDayInfo(officialHolidayCache, todayIso)
    : null;

  const isOfficialOffDay = officialTodayInfo?.isOffDay === true;
  const isOfficialAdjustedWorkday = officialTodayInfo?.isOffDay === false;
  const isFallbackLegalOffDay =
    !officialTodayInfo && Boolean(baseData.hasLegalToday);

  const themeKey =
    enableAutoTheme &&
    (isOfficialOffDay ||
      isFallbackLegalOffDay ||
      (!isOfficialAdjustedWorkday && (currentDay === 0 || currentDay === 6)))
      ? "weekend"
      : "workday";

  const backgroundGradient = getBackgroundGradient(themeKey);
  const gridRows = buildGridRows(displayCache, layoutConfig);
  const rightHeaderElements = [];
  const topTextOpts = {
    maxLines: 1,
    minScale: 0.75
  };

  if (todayNoticeText) {
    rightHeaderElements.push(
      mkIcon("sparkles", C.purple, layoutConfig.topFz),
      mkText(
        todayNoticeText,
        layoutConfig.topFz,
        "bold",
        C.purple,
        topTextOpts
      )
    );
  } else {
    rightHeaderElements.push(
      mkIcon("tortoise", C.blue2, Math.round(layoutConfig.topFz * 1.5)),
      mkText(
        RANDOM_NOTICES[Math.floor(Math.random() * RANDOM_NOTICES.length)],
        layoutConfig.topFz,
        "medium",
        C.green,
        topTextOpts
      )
    );
  }

  if (stickyText) {
    rightHeaderElements.push(
      mkText(" ｜ ", layoutConfig.topFz, "bold", C.red, { maxLines: 1 }),
      mkText(stickyText, layoutConfig.topFz, "bold", C.red, topTextOpts)
    );
  }

  return withRefresh(
    {
      type: "widget",
      padding: 12,
      backgroundGradient,
      children: [
        mkRow(
          [
            mkIcon(
              "hourglass.circle.fill",
              C.main,
              layoutConfig.titleIcz
            ),
            mkText(
              "时光倒数",
              layoutConfig.titleFz,
              "heavy",
              C.main,
              { maxLines: 1 }
            ),
            mkSpacer(),
            mkRow(rightHeaderElements, 4)
          ],
          6
        ),

        mkSpacer(gridRows.length <= 4 ? 12 : 10),

        ...(gridRows.length > 0
          ? [
              {
                type: "stack",
                direction: "column",
                alignItems: "start",
                gap: gridRows.length <= 4 ? 11 : 8,
                children: gridRows
              }
            ]
          : [
              mkText(
                "近期暂无倒计时",
                layoutConfig.fz,
                "medium",
                C.muted
              )
            ]),

        mkSpacer()
      ]
    },
    refreshIso
  );
}

export default async function (ctx = {}) {
  const safeCtx = ctx || {};
  const isCron =
    typeof safeCtx.cron === "string" && safeCtx.cron.trim().length > 0;

  try {
    return await runCountdown(safeCtx);
  } catch (e) {
    warnLog(
      isCron
        ? "[Countdown] cron failed:"
        : "[Countdown] widget render failed:",
      e
    );

    if (isCron) {
      return;
    }

    const dateCtx = getBeijingDateContext();

    return {
      type: "widget",
      padding: 12,
      refreshAfter: dateCtx.nextRefreshIso,
      backgroundGradient: getBackgroundGradient("workday"),
      children: [
        mkRow(
          [
            mkIcon("exclamationmark.triangle.fill", C.red, 16),
            mkText("时光倒数加载失败", 14, "heavy", C.main)
          ],
          6
        ),
        mkSpacer(8),
        mkText("请稍后刷新或检查脚本配置", 12, "medium", C.sub, {
          maxLines: 2
        })
      ]
    };
  }
}