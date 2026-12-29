import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const PLACEHOLDER_KEY = 'MY_OPENWEATHERMAP_API_KEY';

interface HourlyPoint {
  time: string;
  label: string;
  temp: number;
  code: number;
  isDay: boolean;
}

interface DailyPoint {
  date: string;
  label: string;
  code: number;
  highTemp: number;
  lowTemp: number;
}

interface NormalizedWeather {
  city: string;
  country: string;
  latitude: number;
  longitude: number;
  localTime: string;
  temperature: number;
  feelsLike: number;
  humidity: number;
  windSpeed: number;
  cloudCover: number;
  weatherCode: number;
  isDay: boolean;
  highTemp: number;
  lowTemp: number;
  sunrise: string;
  sunset: string;
  daylightProgress: number; // 0 to 100
  uvIndex: number | null;
  hourly: HourlyPoint[];
  daily: DailyPoint[];
  source: 'openweathermap' | 'open-meteo';
}

interface CitySuggestion {
  id: string;
  name: string;
  region: string;
  country: string;
  latitude: number;
  longitude: number;
}

function getConfiguredApiKey(): string | null {
  const key = process.env.OPENWEATHERMAP_API_KEY?.trim();
  if (!key || key === PLACEHOLDER_KEY) {
    return null;
  }
  return key;
}

function mapOpenWeatherIdToCode(id: number): number {
  if (id >= 200 && id < 300) return 95; // Thunderstorm
  if (id >= 300 && id < 400) return 51; // Drizzle
  if (id >= 500 && id <= 501) return 61; // Light/moderate rain
  if (id >= 502 && id < 600) return 65; // Heavy/shower rain
  if (id >= 600 && id < 700) return 71; // Snow
  if (id >= 700 && id < 800) return 45; // Mist/Fog/Haze
  if (id === 800) return 0; // Clear
  if (id === 801 || id === 802) return 2; // Partly cloudy
  return 3; // Overcast
}

function formatHourFromOffset(unixSeconds: number, offsetSeconds: number): string {
  const date = new Date((unixSeconds + offsetSeconds) * 1000);
  const hour = date.getUTCHours();
  if (hour === 0) return '12 AM';
  if (hour === 12) return '12 PM';
  return hour > 12 ? `${hour - 12} PM` : `${hour} AM`;
}

function formatClockFromOffset(unixSeconds: number, offsetSeconds: number): string {
  const date = new Date((unixSeconds + offsetSeconds) * 1000);
  const rawHour = date.getUTCHours();
  const minutes = String(date.getUTCMinutes()).padStart(2, '0');
  const period = rawHour >= 12 ? 'PM' : 'AM';
  const hour12 = rawHour % 12 === 0 ? 12 : rawHour % 12;
  return `${hour12}:${minutes} ${period}`;
}

function formatLocalTimeFromOffset(offsetSeconds: number): string {
  const weekdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const date = new Date(Date.now() + offsetSeconds * 1000);
  const weekday = weekdays[date.getUTCDay()];
  const rawHour = date.getUTCHours();
  const minutes = String(date.getUTCMinutes()).padStart(2, '0');
  const period = rawHour >= 12 ? 'PM' : 'AM';
  const hour12 = rawHour % 12 === 0 ? 12 : rawHour % 12;
  return `${weekday}, ${hour12}:${minutes} ${period}`;
}

function formatDayFromOffset(unixSeconds: number, offsetSeconds: number): string {
  const weekdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const date = new Date((unixSeconds + offsetSeconds) * 1000);
  return weekdays[date.getUTCDay()];
}

function formatLocalTimeFromTimezone(timezone: string): string {
  try {
    return new Intl.DateTimeFormat('en-US', {
      weekday: 'short',
      hour: 'numeric',
      minute: '2-digit',
      timeZone: timezone,
    }).format(new Date());
  } catch {
    return 'Local time';
  }
}

function formatHourFromIso(isoString: string): string {
  const hourPart = Number(isoString.slice(11, 13));
  if (Number.isNaN(hourPart)) return isoString.slice(11, 16);
  if (hourPart === 0) return '12 AM';
  if (hourPart === 12) return '12 PM';
  return hourPart > 12 ? `${hourPart - 12} PM` : `${hourPart} AM`;
}

function formatClockFromIso(isoString: string): string {
  const hourPart = Number(isoString.slice(11, 13));
  const minutePart = isoString.slice(14, 16);
  if (Number.isNaN(hourPart) || !minutePart) return isoString.slice(11, 16);
  const period = hourPart >= 12 ? 'PM' : 'AM';
  const hour12 = hourPart % 12 === 0 ? 12 : hourPart % 12;
  return `${hour12}:${minutePart} ${period}`;
}

function formatDayFromIsoDate(dateStr: string, index: number): string {
  if (index === 0) return 'Today';
  const parts = dateStr.split('-').map(Number);
  if (parts.length !== 3) return dateStr;
  const date = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
  const weekdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  return weekdays[date.getUTCDay()];
}

function computeProgressFromIso(currentIso: string, sunriseIso: string, sunsetIso: string): number {
  const toMinutes = (iso: string) => Number(iso.slice(11, 13)) * 60 + Number(iso.slice(14, 16));
  const nowMin = toMinutes(currentIso);
  const riseMin = toMinutes(sunriseIso);
  const setMin = toMinutes(sunsetIso);
  if (!Number.isFinite(nowMin) || !Number.isFinite(riseMin) || !Number.isFinite(setMin)) return 50;
  if (setMin <= riseMin) return 50;
  if (nowMin <= riseMin) return 0;
  if (nowMin >= setMin) return 100;
  return Math.round(((nowMin - riseMin) / (setMin - riseMin)) * 100);
}

function computeProgressFromUnix(nowUnix: number, sunriseUnix: number, sunsetUnix: number): number {
  if (!sunriseUnix || !sunsetUnix || sunsetUnix <= sunriseUnix) return 50;
  if (nowUnix <= sunriseUnix) return 0;
  if (nowUnix >= sunsetUnix) return 100;
  return Math.round(((nowUnix - sunriseUnix) / (sunsetUnix - sunriseUnix)) * 100);
}

async function fetchUvIndex(latitude: number, longitude: number): Promise<number | null> {
  try {
    const uvUrl = `https://api.open-meteo.com/v1/forecast?latitude=${latitude}&longitude=${longitude}&current=uv_index&timezone=auto`;
    const res = await fetch(uvUrl);
    if (!res.ok) return null;
    const data = await res.json();
    const val = data?.current?.uv_index;
    return typeof val === 'number' && Number.isFinite(val) ? Math.round(val * 10) / 10 : null;
  } catch {
    return null;
  }
}

async function reverseGeocode(latitude: number, longitude: number): Promise<{ name: string; country: string }> {
  try {
    const url = `https://nominatim.openstreetmap.org/reverse?format=json&lat=${latitude}&lon=${longitude}&zoom=10&accept-language=en`;
    const res = await fetch(url, {
      headers: { 'User-Agent': 'SkylineWeatherLearningApp/1.0' },
    });
    if (!res.ok) return { name: 'Current location', country: `${latitude.toFixed(2)}, ${longitude.toFixed(2)}` };
    const data = await res.json();
    const addr = data?.address || {};
    const name =
      addr.city || addr.town || addr.village || addr.municipality || addr.county || 'Current location';
    const country = addr.country || addr.state || 'Local coordinates';
    return { name: String(name), country: String(country) };
  } catch {
    return { name: 'Current location', country: `${latitude.toFixed(2)}, ${longitude.toFixed(2)}` };
  }
}

async function fetchFromOpenWeatherMap(
  params: { city?: string; lat?: number; lon?: number },
  apiKey: string
): Promise<NormalizedWeather> {
  const encodedKey = encodeURIComponent(apiKey);
  const query =
    typeof params.lat === 'number' && typeof params.lon === 'number'
      ? `lat=${params.lat}&lon=${params.lon}`
      : `q=${encodeURIComponent(params.city || '')}`;

  const currentUrl = `https://api.openweathermap.org/data/2.5/weather?${query}&units=metric&appid=${encodedKey}`;
  const currentRes = await fetch(currentUrl);

  if (currentRes.status === 404) {
    const notFoundErr = new Error(
      `We could not find "${params.city || 'that location'}". Check the spelling and try again.`
    );
    (notFoundErr as Error & { statusCode?: number }).statusCode = 404;
    throw notFoundErr;
  }

  if (currentRes.status === 401) {
    const authErr = new Error(
      'The configured OpenWeatherMap API key was rejected. Verify OPENWEATHERMAP_API_KEY in Secrets.'
    );
    (authErr as Error & { statusCode?: number }).statusCode = 502;
    throw authErr;
  }

  if (!currentRes.ok) {
    throw new Error('Unable to load weather data right now. Please try again.');
  }

  const currentData = await currentRes.json();
  const lat = Number(currentData.coord?.lat ?? 0);
  const lon = Number(currentData.coord?.lon ?? 0);
  const offsetSeconds = Number(currentData.timezone) || 0;
  const nowUnix = Number(currentData.dt) || Math.floor(Date.now() / 1000);
  const sunriseUnix = Number(currentData.sys?.sunrise) || 0;
  const sunsetUnix = Number(currentData.sys?.sunset) || 0;
  const isDay = sunriseUnix && sunsetUnix ? nowUnix >= sunriseUnix && nowUnix < sunsetUnix : true;

  const forecastUrl = `https://api.openweathermap.org/data/2.5/forecast?lat=${lat}&lon=${lon}&units=metric&appid=${encodedKey}`;
  const [forecastRes, uvIndex] = await Promise.all([
    fetch(forecastUrl).catch(() => null),
    fetchUvIndex(lat, lon),
  ]);

  let hourly: HourlyPoint[] = [];
  const dailyMap = new Map<string, { temps: number[]; codes: number[]; firstDt: number }>();

  if (forecastRes && forecastRes.ok) {
    const forecastData = await forecastRes.json();
    if (Array.isArray(forecastData.list)) {
      hourly = forecastData.list.slice(0, 6).map((item: any) => ({
        time: String(item.dt),
        label: formatHourFromOffset(Number(item.dt), offsetSeconds),
        temp: Number(item.main?.temp ?? currentData.main.temp),
        code: mapOpenWeatherIdToCode(Number(item.weather?.[0]?.id ?? 800)),
        isDay: item.sys?.pod !== 'n',
      }));

      for (const item of forecastData.list) {
        const dt = Number(item.dt);
        const shiftedDate = new Date((dt + offsetSeconds) * 1000);
        const key = shiftedDate.toISOString().slice(0, 10);
        const entry = dailyMap.get(key) || { temps: [], codes: [], firstDt: dt };
        entry.temps.push(Number(item.main?.temp ?? currentData.main.temp));
        entry.codes.push(mapOpenWeatherIdToCode(Number(item.weather?.[0]?.id ?? 800)));
        dailyMap.set(key, entry);
      }
    }
  }

  const daily: DailyPoint[] = Array.from(dailyMap.entries())
    .slice(0, 5)
    .map(([dateKey, entry], idx) => ({
      date: dateKey,
      label: idx === 0 ? 'Today' : formatDayFromOffset(entry.firstDt, offsetSeconds),
      code: entry.codes[Math.floor(entry.codes.length / 2)] ?? 0,
      highTemp: Math.max(...entry.temps),
      lowTemp: Math.min(...entry.temps),
    }));

  const currentHigh = daily[0]
    ? Math.max(daily[0].highTemp, Number(currentData.main?.temp_max ?? currentData.main.temp))
    : Number(currentData.main?.temp_max ?? currentData.main.temp);
  const currentLow = daily[0]
    ? Math.min(daily[0].lowTemp, Number(currentData.main?.temp_min ?? currentData.main.temp))
    : Number(currentData.main?.temp_min ?? currentData.main.temp);

  const windKmh = Number(currentData.wind?.speed ?? 0) * 3.6;

  return {
    city: String(currentData.name || params.city || 'Current location'),
    country: String(currentData.sys?.country || 'Unknown region'),
    latitude: lat,
    longitude: lon,
    localTime: formatLocalTimeFromOffset(offsetSeconds),
    temperature: Number(currentData.main?.temp ?? 0),
    feelsLike: Number(currentData.main?.feels_like ?? currentData.main?.temp ?? 0),
    humidity: Number(currentData.main?.humidity ?? 0),
    windSpeed: windKmh,
    cloudCover: Number(currentData.clouds?.all ?? 0),
    weatherCode: mapOpenWeatherIdToCode(Number(currentData.weather?.[0]?.id ?? 800)),
    isDay,
    highTemp: currentHigh,
    lowTemp: currentLow,
    sunrise: sunriseUnix ? formatClockFromOffset(sunriseUnix, offsetSeconds) : '—',
    sunset: sunsetUnix ? formatClockFromOffset(sunsetUnix, offsetSeconds) : '—',
    daylightProgress: computeProgressFromUnix(nowUnix, sunriseUnix, sunsetUnix),
    uvIndex,
    hourly,
    daily,
    source: 'openweathermap',
  };
}

async function fetchFromOpenMeteo(params: {
  city?: string;
  lat?: number;
  lon?: number;
}): Promise<NormalizedWeather> {
  let latitude: number;
  let longitude: number;
  let name: string;
  let country: string;

  if (typeof params.lat === 'number' && typeof params.lon === 'number') {
    latitude = params.lat;
    longitude = params.lon;
    const place = await reverseGeocode(latitude, longitude);
    name = place.name;
    country = place.country;
  } else {
    const cityName = params.city || '';
    const geoUrl = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(
      cityName
    )}&count=1&language=en&format=json`;
    const geoRes = await fetch(geoUrl);

    if (!geoRes.ok) {
      throw new Error('Could not reach the location service. Please try again.');
    }

    const geoData = await geoRes.json();
    if (!geoData.results || geoData.results.length === 0) {
      const notFoundErr = new Error(
        `We could not find "${cityName}". Check the spelling and try again.`
      );
      (notFoundErr as Error & { statusCode?: number }).statusCode = 404;
      throw notFoundErr;
    }

    const location = geoData.results[0];
    latitude = Number(location.latitude);
    longitude = Number(location.longitude);
    name = String(location.name);
    country = String(location.country || location.admin1 || 'Unknown region');
  }

  const weatherUrl = `https://api.open-meteo.com/v1/forecast?latitude=${latitude}&longitude=${longitude}&current=temperature_2m,relative_humidity_2m,apparent_temperature,is_day,weather_code,cloud_cover,wind_speed_10m,uv_index&hourly=temperature_2m,weather_code,is_day&daily=weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset&timezone=auto&forecast_days=5`;
  const weatherRes = await fetch(weatherUrl);

  if (!weatherRes.ok) {
    throw new Error('Unable to load weather data right now. Please try again.');
  }

  const weatherData = await weatherRes.json();
  const current = weatherData.current;
  const dailyData = weatherData.daily;
  const timezone = weatherData.timezone || 'UTC';

  const currentHourPrefix = String(current.time).slice(0, 13);
  const startIndex = weatherData.hourly.time.findIndex(
    (timestamp: string) => timestamp.slice(0, 13) > currentHourPrefix
  );
  const safeStart = startIndex === -1 ? 0 : startIndex;

  const hourly: HourlyPoint[] = weatherData.hourly.time
    .slice(safeStart, safeStart + 6)
    .map((timestamp: string, index: number) => {
      const dataIndex = safeStart + index;
      return {
        time: timestamp,
        label: formatHourFromIso(timestamp),
        temp: Number(weatherData.hourly.temperature_2m[dataIndex]),
        code: Number(weatherData.hourly.weather_code[dataIndex]),
        isDay: weatherData.hourly.is_day[dataIndex] === 1,
      };
    });

  const daily: DailyPoint[] = Array.isArray(dailyData?.time)
    ? dailyData.time.slice(0, 5).map((dateStr: string, index: number) => ({
        date: dateStr,
        label: formatDayFromIsoDate(dateStr, index),
        code: Number(dailyData.weather_code[index]),
        highTemp: Number(dailyData.temperature_2m_max[index]),
        lowTemp: Number(dailyData.temperature_2m_min[index]),
      }))
    : [];

  const sunriseIso = String(dailyData?.sunrise?.[0] || '');
  const sunsetIso = String(dailyData?.sunset?.[0] || '');
  const uvRaw = current.uv_index;
  const uvIndex =
    typeof uvRaw === 'number' && Number.isFinite(uvRaw) ? Math.round(uvRaw * 10) / 10 : null;

  return {
    city: name,
    country,
    latitude,
    longitude,
    localTime: formatLocalTimeFromTimezone(timezone),
    temperature: Number(current.temperature_2m),
    feelsLike: Number(current.apparent_temperature),
    humidity: Number(current.relative_humidity_2m),
    windSpeed: Number(current.wind_speed_10m),
    cloudCover: Number(current.cloud_cover),
    weatherCode: Number(current.weather_code),
    isDay: current.is_day === 1,
    highTemp: Number(dailyData.temperature_2m_max[0]),
    lowTemp: Number(dailyData.temperature_2m_min[0]),
    sunrise: sunriseIso ? formatClockFromIso(sunriseIso) : '—',
    sunset: sunsetIso ? formatClockFromIso(sunsetIso) : '—',
    daylightProgress:
      sunriseIso && sunsetIso ? computeProgressFromIso(String(current.time), sunriseIso, sunsetIso) : 50,
    uvIndex,
    hourly,
    daily,
    source: 'open-meteo',
  };
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');

  // Autocomplete endpoint for debounced city search
  app.get('/api/cities', async (req: Request, res: Response) => {
    const rawQuery = req.query.q;
    if (typeof rawQuery !== 'string') {
      res.json({ results: [] });
      return;
    }

    const query = rawQuery.trim();
    if (query.length < 2 || query.length > 80) {
      res.json({ results: [] });
      return;
    }

    try {
      const geoUrl = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(
        query
      )}&count=5&language=en&format=json`;
      const geoRes = await fetch(geoUrl);
      if (!geoRes.ok) {
        res.json({ results: [] });
        return;
      }

      const geoData = await geoRes.json();
      const results: CitySuggestion[] = Array.isArray(geoData.results)
        ? geoData.results.map((item: any) => ({
            id: `${item.id ?? `${item.latitude},${item.longitude}`}`,
            name: String(item.name || ''),
            region: String(item.admin1 || ''),
            country: String(item.country || ''),
            latitude: Number(item.latitude),
            longitude: Number(item.longitude),
          }))
        : [];

      res.json({ results });
    } catch {
      res.json({ results: [] });
    }
  });

  // Server-side weather proxy route:
  // Supports ?city=London OR ?lat=51.5&lon=-0.12
  // Keeps OPENWEATHERMAP_API_KEY strictly on the server via process.env.
  app.get('/api/weather', async (req: Request, res: Response) => {
    const rawCity = req.query.city;
    const rawLat = req.query.lat;
    const rawLon = req.query.lon;

    let params: { city?: string; lat?: number; lon?: number };

    if (rawLat !== undefined && rawLon !== undefined) {
      const lat = Number(rawLat);
      const lon = Number(rawLon);
      if (
        !Number.isFinite(lat) ||
        !Number.isFinite(lon) ||
        lat < -90 ||
        lat > 90 ||
        lon < -180 ||
        lon > 180
      ) {
        res.status(400).json({ error: 'Invalid location coordinates.' });
        return;
      }
      params = { lat, lon };
    } else if (typeof rawCity === 'string') {
      const cityName = rawCity.trim();
      if (!cityName || cityName.length > 100) {
        res
          .status(400)
          .json({ error: 'Please enter a valid city name (1 to 100 characters).' });
        return;
      }
      params = { city: cityName };
    } else {
      res.status(400).json({ error: 'Please provide a city name or coordinates.' });
      return;
    }

    try {
      const apiKey = getConfiguredApiKey();
      let weather: NormalizedWeather;

      if (apiKey) {
        try {
          weather = await fetchFromOpenWeatherMap(params, apiKey);
        } catch (owmErr) {
          const code = (owmErr as Error & { statusCode?: number }).statusCode;
          // New OpenWeatherMap keys can return 401 until activated (up to ~2 hours).
          // Fall back to Open-Meteo so the app stays live while the key activates.
          if (code === 401 || code === 502) {
            weather = await fetchFromOpenMeteo(params);
          } else {
            throw owmErr;
          }
        }
      } else {
        weather = await fetchFromOpenMeteo(params);
      }

      res.json(weather);
    } catch (err) {
      const statusCode =
        err instanceof Error &&
        typeof (err as Error & { statusCode?: number }).statusCode === 'number'
          ? (err as Error & { statusCode: number }).statusCode
          : 502;

      const message =
        err instanceof Error
          ? err.message
          : 'Unable to fetch weather right now. Please try again.';

      res.status(statusCode).json({ error: message });
    }
  });

  const isProduction = process.env.NODE_ENV === 'production';
  const distDir = path.resolve(__dirname, 'dist');

  if (!isProduction) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    const providerLabel = getConfiguredApiKey()
      ? 'OpenWeatherMap (API key configured)'
      : 'Open-Meteo fallback (set OPENWEATHERMAP_API_KEY in Secrets to switch)';
    console.log(`Skyline Weather server listening on port ${PORT} — ${providerLabel}`);
  });
}

startServer();
