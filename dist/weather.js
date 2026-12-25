// Real-time campus weather telemetry (LPU Phagwara) & 3D environment mapping.

export const CAMPUS_LOCATION = {
  name: "LPU · Phagwara",
  latitude: 31.2554,
  longitude: 75.7050,
  timezoneOffsetMinutes: 330 // IST (UTC+5:30) fallback offset
};

const WEATHER_CACHE_KEY = "lpu-refill-weather-v2";
const CACHE_TTL_MS = 2 * 60 * 1000;

function parseClockHour(isoStr) {
  if (typeof isoStr !== "string") return null;
  const match = isoStr.match(/T(\d{2}):(\d{2})/);
  if (!match) return null;
  return Number(match[1]) + Number(match[2]) / 60;
}

export function describeWeatherCode(code, isDay) {
  if (code === 0) return { label: isDay ? "Clear sky" : "Clear night", icon: isDay ? "☀️" : "🌙", rain: 0, haze: 0.04, clouds: 0.05 };
  if (code === 1 || code === 2) return { label: "Partly cloudy", icon: isDay ? "⛅" : "☁️", rain: 0, haze: 0.08, clouds: 0.35 };
  if (code === 3) return { label: "Overcast", icon: "☁️", rain: 0, haze: 0.14, clouds: 0.85 };
  if (code === 45 || code === 48) return { label: "Misty", icon: "🌫️", rain: 0, haze: 0.42, clouds: 0.65 };
  if (code >= 51 && code <= 57) return { label: "Drizzle", icon: isDay ? "🌦️" : "🌧️", rain: 0.45, haze: 0.25, clouds: 0.85 };
  if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) return { label: "Rainy", icon: "🌧️", rain: code === 65 || code === 82 ? 1.0 : 0.72, haze: 0.30, clouds: 0.92 };
  if (code >= 71 && code <= 77) return { label: "Sleet", icon: "🌨️", rain: 0.35, haze: 0.35, clouds: 0.90 };
  if (code >= 95) return { label: "Thunderstorm", icon: "⛈️", rain: 1.0, haze: 0.36, clouds: 1.0 };
  return { label: isDay ? "Fair" : "Clear night", icon: isDay ? "🌤️" : "🌙", rain: 0, haze: 0.06, clouds: 0.20 };
}

function getCampusClockParts(date = new Date()) {
  try {
    const fmt = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Kolkata",
      hour: "2-digit",
      minute: "2-digit",
      month: "numeric",
      hour12: false
    });
    const parts = Object.fromEntries(fmt.formatToParts(date).map(p => [p.type, Number(p.value)]));
    return {
      hour: parts.hour + parts.minute / 60,
      month: parts.month || (date.getMonth() + 1)
    };
  } catch {
    const utcMinutes = date.getUTCHours() * 60 + date.getUTCMinutes() + CAMPUS_LOCATION.timezoneOffsetMinutes;
    const dayMinutes = ((utcMinutes % 1440) + 1440) % 1440;
    return { hour: dayMinutes / 60, month: date.getMonth() + 1 };
  }
}

// Seasonal Phagwara fallback when network / API is unreachable.
export function buildLocalFallbackWeather(now = new Date()) {
  const { hour, month } = getCampusClockParts(now);
  // Monthly typical Phagwara min/max temperature (°C) & mid-day humidity
  const seasonal = [
    [6, 19, 68], [9, 23, 60], [14, 29, 48], [20, 36, 32],
    [25, 40, 30], [27, 39, 46], [26, 35, 74], [25, 34, 78],
    [23, 34, 68], [17, 32, 54], [11, 26, 58], [7, 20, 66]
  ];
  const [tMin, tMax, hBase] = seasonal[(month - 1) % 12];
  const diurnal = 0.5 - 0.5 * Math.cos(((hour - 4.5) / 24) * Math.PI * 2);
  const temperature = Math.round(tMin + (tMax - tMin) * Math.max(0, Math.min(1, diurnal)));
  const humidity = Math.round(Math.max(22, Math.min(92, hBase + (1 - diurnal) * 20)));
  const isDay = hour >= 6.4 && hour <= 17.8 ? 1 : 0;
  const weatherCode = (!isDay && humidity > 75) ? 45 : 0;
  return {
    temperature,
    humidity,
    windSpeed: 6,
    cloudCover: weatherCode === 45 ? 40 : 12,
    precipitation: 0,
    weatherCode,
    isDay,
    hour,
    source: "local",
    updatedAt: now.getTime()
  };
}

export function syncWeatherClock(weather, now = new Date()) {
  if (!weather) return weather;
  const { hour } = getCampusClockParts(now);
  const sunrise = Number.isFinite(weather.sunriseHour) ? weather.sunriseHour : 6.4;
  const sunset = Number.isFinite(weather.sunsetHour) ? weather.sunsetHour : 17.8;
  const isDay = hour >= sunrise && hour <= sunset ? 1 : 0;
  return { ...weather, hour, isDay };
}

function readCachedWeather() {
  try {
    const raw = sessionStorage.getItem(WEATHER_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || Date.now() - parsed.updatedAt > CACHE_TTL_MS) return null;
    return syncWeatherClock(parsed);
  } catch {
    return null;
  }
}

function writeCachedWeather(weather) {
  try {
    sessionStorage.setItem(WEATHER_CACHE_KEY, JSON.stringify(weather));
  } catch {
    // Ignore storage quota errors
  }
}

export async function fetchCampusWeather(force = false) {
  if (!force) {
    const cached = readCachedWeather();
    if (cached) return cached;
  }

  const { hour } = getCampusClockParts();
  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${CAMPUS_LOCATION.latitude}` +
    `&longitude=${CAMPUS_LOCATION.longitude}` +
    `&current=temperature_2m,relative_humidity_2m,is_day,precipitation,weather_code,cloud_cover,wind_speed_10m` +
    `&daily=sunrise,sunset&forecast_days=1` +
    `&timezone=Asia%2FKolkata`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4500);
  try {
    const res = await fetch(url, { signal: controller.signal, cache: "no-store" });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const payload = await res.json();
    const cur = payload.current;
    if (!cur || !Number.isFinite(cur.temperature_2m) || !Number.isFinite(cur.relative_humidity_2m)) {
      throw new Error("Incomplete telemetry");
    }
    const sunriseHour = parseClockHour(payload.daily?.sunrise?.[0]);
    const sunsetHour = parseClockHour(payload.daily?.sunset?.[0]);
    const sunrise = sunriseHour ?? 6.4;
    const sunset = sunsetHour ?? 17.8;
    const liveIsDay = hour >= sunrise && hour <= sunset ? 1 : 0;
    const weather = {
      temperature: Math.round(cur.temperature_2m),
      humidity: Math.round(cur.relative_humidity_2m),
      windSpeed: Math.round(cur.wind_speed_10m ?? 0),
      cloudCover: Number(cur.cloud_cover ?? 0),
      precipitation: Number(cur.precipitation ?? 0),
      weatherCode: Number(cur.weather_code ?? 0),
      isDay: liveIsDay,
      sunriseHour: sunrise,
      sunsetHour: sunset,
      hour,
      source: "live",
      updatedAt: Date.now()
    };
    writeCachedWeather(weather);
    return weather;
  } catch {
    return buildLocalFallbackWeather();
  } finally {
    clearTimeout(timer);
  }
}

function mixVec(a, b, t) {
  const k = Math.max(0, Math.min(1, t));
  return a.map((v, i) => v + (b[i] - v) * k);
}

function normVec(v) {
  const len = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / len, v[1] / len, v[2] / len];
}

function toHex(rgb) {
  const c = (n) => Math.max(0, Math.min(255, Math.round(n * 255))).toString(16).padStart(2, "0");
  return `#${c(rgb[0])}${c(rgb[1])}${c(rgb[2])}`;
}

// Converts live weather + local clock into 3D shader lighting & atmospheric settings.
export function buildLiveEnvironment(weather, presets) {
  const sunrise = Number.isFinite(weather.sunriseHour) ? weather.sunriseHour : 6.4;
  const sunset = Number.isFinite(weather.sunsetHour) ? weather.sunsetHour : 17.8;
  const h = Number.isFinite(weather.hour) ? weather.hour : getCampusClockParts().hour;
  const dawnStart = sunrise - 0.55;
  const dawnEnd = sunrise + 0.55;
  const duskStart = sunset - 0.55;
  const duskEnd = sunset + 0.55;
  const isEffectiveDay = (h >= dawnStart && h <= duskEnd) ? 1 : Number(weather.isDay ?? 0);
  const info = describeWeatherCode(weather.weatherCode, isEffectiveDay);

  // Determine continuous diurnal phase blend using real sunrise/sunset twilight windows
  let base;
  if (h >= dawnStart && h < dawnEnd) {
    const t = (h - dawnStart) / (dawnEnd - dawnStart);
    base = t < 0.5
      ? blendPresets(presets.night, presets.goldenHour, t * 2)
      : blendPresets(presets.goldenHour, presets.day, (t - 0.5) * 2);
  } else if (h >= duskStart && h < duskEnd) {
    const t = (h - duskStart) / (duskEnd - duskStart);
    base = t < 0.5
      ? blendPresets(presets.day, presets.goldenHour, t * 2)
      : blendPresets(presets.goldenHour, presets.night, (t - 0.5) * 2);
  } else if (h >= dawnEnd && h < duskStart) {
    base = { ...presets.day };
  } else if (weather.isDay && (h < dawnStart || h >= duskEnd)) {
    base = { ...presets.day };
  } else {
    base = presets.night;
  }

  // Dynamic sun arc across the sky during daylight hours (east to west)
  let sunDir = base.sunDir;
  if (h >= dawnStart && h <= duskEnd) {
    const progress = (h - dawnStart) / Math.max(1, duskEnd - dawnStart);
    const azimuth = (progress - 0.5) * 2.2;
    const elevation = 0.22 + Math.sin(progress * Math.PI) * 0.68;
    sunDir = normVec([-Math.sin(azimuth), elevation, -0.45]);
  }

  // Apply cloud cover, humidity haze, and rain modifiers
  const cloudFactor = Math.max(info.clouds, (weather.cloudCover || 0) / 100);
  const rainIntensity = weather.precipitation > 0
    ? Math.max(info.rain, Math.min(1, 0.35 + weather.precipitation * 0.25))
    : info.rain;
  const humidityHaze = weather.humidity > 78 ? ((weather.humidity - 78) / 22) * 0.16 : 0;
  const hazeAmount = Math.min(0.55, Math.max(info.haze, humidityHaze));

  // Mute direct sun & cool sky under clouds or rain
  const overcastMix = Math.min(1, cloudFactor * 0.72 + rainIntensity * 0.45);
  const overcastSky = weather.isDay ? [0.46, 0.53, 0.58] : [0.11, 0.14, 0.21];
  const overcastBg = weather.isDay ? [0.44, 0.53, 0.30, 1.0] : [0.07, 0.10, 0.16, 1.0];

  const sunColor = mixVec(base.sunColor, [0.58, 0.62, 0.68], overcastMix * 0.78);
  const skyLight = mixVec(base.skyLight, overcastSky, overcastMix * 0.65);
  const groundBounce = mixVec(base.groundBounce, [0.30, 0.33, 0.30], overcastMix * 0.55);
  const clearColor = mixVec(base.clearColor, overcastBg, overcastMix * 0.80);

  const lightingParams = [
    base.lightingParams[0] + overcastMix * 0.12,
    base.lightingParams[1] * (1 - overcastMix * 0.55),
    base.lightingParams[2] * (1 - overcastMix * 0.30),
    Math.min(1, base.lightingParams[3] + rainIntensity * 0.35)
  ];

  return {
    name: "Live",
    icon: info.icon,
    condition: info.label,
    sunDir,
    sunColor,
    skyLight,
    groundBounce,
    lightingParams,
    clearColor,
    viewportBg: toHex(clearColor),
    rainIntensity,
    hazeAmount,
    cloudFactor,
    windSpeed: Number(weather.windSpeed ?? 0)
  };
}

function blendPresets(a, b, t) {
  return {
    sunDir: normVec(mixVec(a.sunDir, b.sunDir, t)),
    sunColor: mixVec(a.sunColor, b.sunColor, t),
    skyLight: mixVec(a.skyLight, b.skyLight, t),
    groundBounce: mixVec(a.groundBounce, b.groundBounce, t),
    lightingParams: mixVec(a.lightingParams, b.lightingParams, t),
    clearColor: mixVec(a.clearColor, b.clearColor, t)
  };
}
