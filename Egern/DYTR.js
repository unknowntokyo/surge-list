const API_URL = 'https://dabenshi.cn/other/api/hot.php?type=douyinhot';

const REFRESH_MS = 15 * 60 * 1000;
const ERROR_REFRESH_MS = 5 * 60 * 1000;
const REQUEST_TIMEOUT_MS = 5000;
const MAX_ITEMS = 5;

const REQUEST_OPTIONS = {
  timeout: REQUEST_TIMEOUT_MS,
  insecureTls: true,
  credentials: 'omit'
};

const rankColors = ['#FF3B30', '#FF9500', '#FFCC00'];

const colors = {
  bg: {
    light: '#FFFFFF',
    dark: '#2C2C2E'
  },
  errorBg: {
    light: '#F2F2F7',
    dark: '#1C1C1E'
  },
  primary: {
    light: '#1C1C1E',
    dark: '#FFFFFF'
  },
  secondary: {
    light: '#8E8E93',
    dark: '#C7C7CC'
  }
};

const SPACE_RE = /\s+/g;
const NEWLINE_RE = /[\r\n]+/g;
const ZERO_HOT_RE = /^(?:0+(?:\.0+)?(?:万)?|-+|n\/a)$/i;

export default async function(ctx) {
  try {
    const data = await fetchHotData(ctx);
    const hotList = getHotList(data);
    const rows = buildHotRows(hotList);

    return makeWidget(rows);
  } catch (err) {
    return makeError(err);
  }
}

async function fetchHotData(ctx) {
  const resp = await ctx.http.get(API_URL, REQUEST_OPTIONS);

  if (resp.status < 200 || resp.status >= 300) {
    try {
      const r = resp.body?.cancel?.();
      if (r?.catch) r.catch(() => {});
    } catch {}
    throw new Error(`HTTP ${resp.status}`);
  }

  try {
    return await resp.json();
  } catch {
    throw new Error('JSON 解析失败');
  }
}

function getHotList(data) {
  if (data?.success === false) {
    throw new Error(data?.message || data?.msg || '接口返回失败');
  }

  if (!Array.isArray(data?.data)) {
    throw new Error('接口数据格式异常');
  }

  return data.data;
}

function buildHotRows(hotList) {
  const rows = [];

  for (let i = 0; i < hotList.length && rows.length < MAX_ITEMS; i++) {
    const item = hotList[i];

    if (!item || typeof item !== 'object') {
      continue;
    }

    const hot = toText(item.hot);

    if (!hot || isZeroHot(hot)) {
      continue;
    }

    const rank = rows.length + 1;
    const text = toText(item.title) || `热榜 ${rank}`;

    rows.push(makeHotItem(rank, text, hot));
  }

  return rows;
}

function toText(value) {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? String(value) : '';
  }

  if (typeof value !== 'string') {
    return '';
  }

  return value.replace(NEWLINE_RE, ' ').trim();
}

function makeWidget(rows) {
  return {
    type: 'widget',
    refreshAfter: after(REFRESH_MS),
    padding: 10,
    gap: 6,
    backgroundColor: colors.bg,
    children: [
      makeHeader(`↻ ${currentTime()}`),
      ...(rows.length ? rows : [makeEmpty()])
    ]
  };
}

function makeHeader(statusText) {
  return {
    type: 'stack',
    direction: 'row',
    alignItems: 'center',
    gap: 6,
    children: [
      {
        type: 'image',
        src: 'sf-symbol:flame',
        color: '#FF3B30',
        width: 16,
        height: 16
      },
      {
        type: 'stack',
        direction: 'row',
        alignItems: 'center',
        flex: 1,
        children: [
          {
            type: 'text',
            text: '抖音热榜',
            font: {
              size: 'subheadline',
              weight: 'bold'
            },
            textColor: colors.primary,
            maxLines: 1
          },
          { type: 'spacer' }
        ]
      },
      {
        type: 'text',
        text: statusText,
        font: {
          size: 'caption1'
        },
        textColor: colors.secondary
      }
    ]
  };
}

function makeHotItem(rank, text, hot) {
  return {
    type: 'stack',
    direction: 'row',
    alignItems: 'center',
    gap: 6,
    children: [
      {
        type: 'text',
        text: `#${rank}`,
        font: {
          size: 'subheadline',
          weight: 'bold'
        },
        textColor: rankColors[rank - 1] || '#8E8E93',
        textAlign: 'center'
      },
      {
        type: 'stack',
        direction: 'row',
        alignItems: 'center',
        flex: 1,
        children: [
          {
            type: 'text',
            text,
            font: {
              size: 'subheadline'
            },
            textColor: colors.primary,
            maxLines: 1
          },
          { type: 'spacer' }
        ]
      },
      {
        type: 'text',
        text: hot,
        font: {
          size: 'caption1'
        },
        textColor: colors.secondary,
        maxLines: 1,
        minScale: 0.7
      }
    ]
  };
}

function makeEmpty() {
  return {
    type: 'text',
    text: '暂无数据',
    font: {
      size: 'subheadline'
    },
    textColor: colors.secondary
  };
}

function makeError(err) {
  return {
    type: 'widget',
    refreshAfter: after(ERROR_REFRESH_MS),
    padding: 14,
    backgroundColor: colors.errorBg,
    children: [
      {
        type: 'text',
        text: `⚠️ 加载失败：${err?.message || '未知错误'}`,
        font: {
          size: 'body'
        },
        textColor: colors.primary,
        maxLines: 3,
        minScale: 0.7
      }
    ]
  };
}

function isZeroHot(text) {
  return ZERO_HOT_RE.test(text.replace(SPACE_RE, ''));
}

function currentTime() {
  const date = new Date(Date.now() + 8 * 60 * 60 * 1000);
  return `${pad2(date.getUTCHours())}:${pad2(date.getUTCMinutes())}`;
}

function pad2(value) {
  return value < 10 ? `0${value}` : String(value);
}

function after(ms) {
  return new Date(Date.now() + ms).toISOString();
}