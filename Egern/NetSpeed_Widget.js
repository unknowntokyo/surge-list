/**
 * 📌 桌面小组件: NetSpeed 小组件
 * 小组件环境变量：
 * 1、名称 policy，值为策略组名称，默认 DIRECT；
 * 2、下行测速数据量 SPEED_TEST_PACKET，默认为 3MB
 */

const KB = 1024;
const MB = 1048576;
const DEFAULT_POLICY = 'DIRECT';
const DEFAULT_PACKET_MB = 3;
const MAX_PACKET_MB = 20;
const TIMEOUT = 8000;
const REFRESH_INTERVAL_MS = 60 * 60 * 1000;
const CACHE_MAX_AGE_MS = 24 * 60 * 60 * 1000;
const MAX_FUTURE_SKEW_MS = 5 * 60 * 1000;
const MIN_COMPLETE_DURATION_S = 0.005;
const MIN_PARTIAL_DURATION_S = 0.2;
const FAILED_TEXT = '⚠️ 测速失败';
const PACKET_RE = /^(\d+(?:\.\d+)?|\.\d+)\s*(kb|kib|mb|mib)?$/i;

const BAR_MIN_WIDTH = 30;
const BAR_MAX_WIDTH = 140;
const BAR_MAX_SPEED = 120;

const DEFAULT_SPEED_DATA = {
  mbps: 0,
  mBs: 0,
  duration: 0,
  timestamp: 0
};

function getPolicy(value) {
  const policy = typeof value === 'string' ? value.trim() : '';
  return policy || DEFAULT_POLICY;
}

function getPacketBytes(value) {
  const defaultBytes = DEFAULT_PACKET_MB * MB;
  if (value === null || value === undefined) {
    return defaultBytes;
  }

  const raw = String(value).trim();
  const match = PACKET_RE.exec(raw);
  if (!match) {
    return defaultBytes;
  }

  const amount = Number(match[1]);
  if (!Number.isFinite(amount) || amount <= 0) {
    return defaultBytes;
  }

  const unit = (match[2] || 'mb').toLowerCase();
  const unitBytes = unit === 'kb' || unit === 'kib' ? KB : MB;
  const maxBytes = MAX_PACKET_MB * MB;
  const bytes = Math.min(Math.floor(amount * unitBytes), maxBytes);

  return bytes > 0 ? bytes : defaultBytes;
}

function normalizeSpeedData(data) {
  if (!data || typeof data !== 'object') {
    return { ...DEFAULT_SPEED_DATA };
  }

  const mbps = Number(data.mbps);
  const mBs = Number(data.mBs);
  const duration = Number(data.duration);
  const timestamp = Number(data.timestamp);

  if (
    !Number.isFinite(mbps) || mbps <= 0 ||
    !Number.isFinite(mBs) || mBs <= 0 ||
    !Number.isFinite(duration) || duration <= 0 ||
    !Number.isFinite(timestamp) || timestamp <= 0
  ) {
    return { ...DEFAULT_SPEED_DATA };
  }

  return { mbps, mBs, duration, timestamp };
}

function formatTime(timestamp) {
  if (!timestamp) return '--:--';

  const date = new Date(timestamp);
  const dateTime = date.getTime();

  if (!Number.isFinite(dateTime)) {
    return '--:--';
  }

  const hour = String(date.getHours()).padStart(2, '0');
  const minute = String(date.getMinutes()).padStart(2, '0');

  return `${hour}:${minute}`;
}

function getSpeedStyle(mbps, failed) {
  if (failed) {
    return {
      icon: 'exclamationmark.triangle.fill',
      color: '#FF3B30'
    };
  }

  if (mbps >= 50) {
    return {
      icon: 'bolt.fill',
      color: '#34C759'
    };
  }

  if (mbps >= 10) {
    return {
      icon: 'hare.fill',
      color: '#007AFF'
    };
  }

  return {
    icon: 'tortoise',
    color: '#FF9500'
  };
}

function getBarWidth(mbps) {
  const width = BAR_MIN_WIDTH + (mbps / BAR_MAX_SPEED) * (BAR_MAX_WIDTH - BAR_MIN_WIDTH);
  return Math.min(Math.max(width, BAR_MIN_WIDTH), BAR_MAX_WIDTH);
}

function loadCachedSpeedData(ctx, cacheKey, nowTime) {
  try {
    const cached = normalizeSpeedData(ctx.storage.getJSON(cacheKey));
    if (cached.timestamp <= 0) {
      return { ...DEFAULT_SPEED_DATA };
    }

    const age = nowTime - cached.timestamp;
    if (age > CACHE_MAX_AGE_MS || age < -MAX_FUTURE_SKEW_MS) {
      return { ...DEFAULT_SPEED_DATA };
    }

    return cached;
  } catch {
    return { ...DEFAULT_SPEED_DATA };
  }
}

function cancelStream(target) {
  if (!target?.cancel) return;

  try {
    const result = target.cancel();
    if (result?.catch) result.catch(() => {});
  } catch {}
}

async function measureSpeed(ctx, url, policy, packetBytes) {
  let body;
  let reader;
  let timeoutId = null;
  let timedOut = false;
  let streamEnded = false;
  let completed = false;
  let hasError = false;
  let downloadedBytes = 0;
  const startTime = Date.now();
  const deadline = startTime + TIMEOUT;

  try {
    const response = await ctx.http.get(url, {
      headers: { 'Cache-Control': 'no-cache' },
      timeout: TIMEOUT,
      policy,
      credentials: 'omit'
    });

    body = response?.body;

    if (!response || response.status < 200 || response.status >= 300) {
      return null;
    }

    reader = body?.getReader?.();
    if (!reader) {
      return null;
    }

    const remainingMs = deadline - Date.now();
    if (remainingMs <= 0) {
      timedOut = true;
      return null;
    }

    const timeoutPromise = new Promise((_, reject) => {
      timeoutId = setTimeout(() => {
        timedOut = true;
        cancelStream(reader);
        reject(new Error('Timeout'));
      }, Math.max(1, remainingMs));
    });

    while (true) {
      const { done, value } = await Promise.race([
        reader.read(),
        timeoutPromise
      ]);

      if (timedOut) {
        break;
      }

      if (done) {
        streamEnded = true;
        completed = downloadedBytes >= packetBytes;
        break;
      }

      downloadedBytes += value?.byteLength || value?.length || 0;

      if (downloadedBytes >= packetBytes) {
        completed = true;
        break;
      }
    }
  } catch {
    if (!timedOut) {
      hasError = true;
    }
  } finally {
    if (timeoutId) clearTimeout(timeoutId);

    if (reader && !streamEnded) {
      cancelStream(reader);
    } else if (!reader && body) {
      cancelStream(body);
    }

    if (reader?.releaseLock) {
      try {
        reader.releaseLock();
      } catch {}
    }
  }

  if (hasError || downloadedBytes <= 0 || (streamEnded && !completed)) {
    return null;
  }

  const duration = (Date.now() - startTime) / 1000;
  const minDuration = completed ? MIN_COMPLETE_DURATION_S : MIN_PARTIAL_DURATION_S;

  if (duration < minDuration) {
    return null;
  }

  const speedMBs = downloadedBytes / MB / duration;
  const mbps = (downloadedBytes * 8) / 1e6 / duration;
  const roundedMbps = Number(mbps.toFixed(1));
  const roundedMBs = Number(speedMBs.toFixed(2));

  if (roundedMbps <= 0 || roundedMBs <= 0) {
    return null;
  }

  return {
    mbps: roundedMbps,
    mBs: roundedMBs,
    duration: Number(duration.toFixed(2)),
    timestamp: Date.now()
  };
}

export default async function(ctx) {
  const rawPolicy =
    typeof ctx.env?.POLICY === 'string' && ctx.env.POLICY.trim()
      ? ctx.env.POLICY
      : ctx.env?.policy;
  const policy = getPolicy(rawPolicy);
  const packetBytes = getPacketBytes(ctx.env?.SPEED_TEST_PACKET);
  const speedTestUrl = `https://speed.cloudflare.com/__down?bytes=${packetBytes}`;
  const cacheKey = `netspeed_cache_${policy}`;

  const nowTime = Date.now();
  const cachedData = loadCachedSpeedData(ctx, cacheKey, nowTime);
  const cacheFresh =
    cachedData.timestamp > 0 &&
    nowTime - cachedData.timestamp >= 0 &&
    nowTime - cachedData.timestamp < REFRESH_INTERVAL_MS;

  let speedData;
  let isFallback = false;
  if (cacheFresh) {
    speedData = cachedData;
  } else {
    const measuredData = await measureSpeed(ctx, speedTestUrl, policy, packetBytes);

    if (measuredData) {
      speedData = measuredData;

      try {
        ctx.storage.setJSON(cacheKey, speedData);
      } catch {}
    } else {
      speedData = cachedData;
      isFallback = speedData.timestamp > 0 && speedData.duration > 0 && speedData.mbps > 0;
    }
  }

  const failed = speedData.timestamp <= 0 || speedData.duration <= 0 || speedData.mbps <= 0;

  const layout = ctx.widgetFamily === 'systemSmall'
    ? {
        padding: 12,
        gap: 8,
        iconSize: 14,
        titleFont: 'caption2',
        detailFont: 'caption2',
        speedMainFontSize: 32,
        failedMainFontSize: 22,
        speedUnitSeparator: '\n'
      }
    : {
        padding: 16,
        gap: 12,
        iconSize: 16,
        titleFont: 'caption1',
        detailFont: 'caption1',
        speedMainFontSize: 44,
        failedMainFontSize: 30,
        speedUnitSeparator: ' '
      };

  const { icon, color } = getSpeedStyle(speedData.mbps, failed);
  const barWidth = failed ? 80 : getBarWidth(speedData.mbps);
  const timeStr = failed ? '--:--' : formatTime(speedData.timestamp);
  const statusText = failed
    ? '↻ --:--'
    : isFallback
      ? `旧 ${timeStr}`
      : `↻ ${timeStr}`;

  const mainText = failed
    ? FAILED_TEXT
    : `${speedData.mbps}${layout.speedUnitSeparator}Mbps`;

  const mainFontSize = failed
    ? layout.failedMainFontSize
    : layout.speedMainFontSize;

  const mutedTextColor = { light: '#6B6B6B', dark: '#A1A1A6' };

  const children = [
    {
      type: 'stack',
      direction: 'row',
      alignItems: 'center',
      children: [
        {
          type: 'image',
          src: `sf-symbol:${icon}`,
          width: layout.iconSize,
          height: layout.iconSize,
          color
        },
        {
          type: 'text',
          text: ' NetSpeed',
          font: { size: layout.titleFont, weight: 'semibold' },
          textColor: color
        },
        { type: 'spacer' },
        {
          type: 'text',
          text: statusText,
          font: { size: 'caption2' },
          textColor: { light: '#8E8E93', dark: '#8E8E93' }
        }
      ]
    },
    {
      type: 'stack',
      direction: 'row',
      alignItems: 'center',
      children: [
        { type: 'spacer' },
        {
          type: 'text',
          text: mainText,
          textAlign: 'center',
          maxLines: 2,
          minScale: 0.7,
          font: {
            size: mainFontSize,
            weight: 'bold'
          },
          textColor: color
        },
        { type: 'spacer' }
      ]
    },
    {
      type: 'stack',
      direction: 'row',
      children: [
        { type: 'spacer' },
        {
          type: 'stack',
          width: barWidth,
          height: 4,
          backgroundColor: color,
          borderRadius: 2,
          children: [{ type: 'spacer' }]
        },
        { type: 'spacer' }
      ]
    }
  ];

  if (!failed) {
    children.push({
      type: 'stack',
      direction: 'row',
      children: [
        {
          type: 'text',
          text: `${speedData.mBs} MB/s`,
          font: { size: layout.detailFont },
          textColor: mutedTextColor
        },
        { type: 'spacer' },
        {
          type: 'text',
          text: `${speedData.duration}s`,
          font: { size: layout.detailFont },
          textColor: mutedTextColor
        }
      ]
    });
  }

  const nextRefreshMs = cacheFresh
    ? cachedData.timestamp + REFRESH_INTERVAL_MS
    : Date.now() + REFRESH_INTERVAL_MS;

  return {
    type: 'widget',
    refreshAfter: new Date(nextRefreshMs).toISOString(),
    padding: layout.padding,
    gap: layout.gap,

    backgroundColor: {
      light: '#FFFFFF',
      dark: '#2C2C2E'
    },

    children
  };
}