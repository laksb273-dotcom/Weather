import {
  Cloud,
  CloudDrizzle,
  CloudFog,
  CloudLightning,
  CloudRain,
  CloudSnow,
  CloudSun,
  Moon,
  Sun,
} from 'lucide-react';

// Generated atmospheric sky backdrops mapped to live weather conditions
export const BACKDROPS = {
  clearDay: '/src/assets/images/weather_clear_day_1798553861240.jpg',
  clearNight: '/src/assets/images/weather_night_clear_1798553861513.jpg',
  cloudy: '/src/assets/images/weather_cloudy_overcast_1798553858977.jpg',
  rain: '/src/assets/images/weather_rain_mist_1798553859442.jpg',
};

/**
 * Converts a Celsius value to the active unit ('C' or 'F') and rounds it.
 * Used across WeatherCard, ForecastStrip, and pinned city cards so toggling
 * units updates the whole app immediately with zero extra API requests.
 */
export function convertTemp(celsius, unit) {
  if (typeof celsius !== 'number' || Number.isNaN(celsius)) return '—';
  const value = unit === 'F' ? (celsius * 9) / 5 + 32 : celsius;
  return Math.round(value);
}

/**
 * Converts wind speed (km/h from the server) to mph when Fahrenheit is selected.
 */
export function formatWind(kmh, unit) {
  if (typeof kmh !== 'number' || Number.isNaN(kmh)) {
    return { value: '—', unit: unit === 'F' ? 'mph' : 'km/h' };
  }
  if (unit === 'F') {
    return { value: (kmh * 0.621371).toFixed(1), unit: 'mph' };
  }
  return { value: kmh.toFixed(1), unit: 'km/h' };
}

/**
 * Turns a numeric UV index into a clear, readable guidance label.
 */
export function getUvGuidance(uv) {
  if (typeof uv !== 'number' || Number.isNaN(uv)) return 'Unavailable';
  if (uv < 3) return 'Low risk';
  if (uv < 6) return 'Moderate';
  if (uv < 8) return 'High';
  if (uv < 11) return 'Very high';
  return 'Extreme';
}

/**
 * Converts a WMO weather code into a readable condition label, icon component,
 * and matching atmospheric sky backdrop.
 */
export function getWeatherMeta(code, isDay = true) {
  if (code === 0) {
    return {
      label: isDay ? 'Clear sky' : 'Clear night',
      Icon: isDay ? Sun : Moon,
      backdrop: isDay ? BACKDROPS.clearDay : BACKDROPS.clearNight,
      fallbackClass: isDay ? 'fallback-clear-day' : 'fallback-night',
    };
  }
  if (code === 1 || code === 2) {
    return {
      label: 'Partly cloudy',
      Icon: isDay ? CloudSun : Cloud,
      backdrop: isDay ? BACKDROPS.clearDay : BACKDROPS.clearNight,
      fallbackClass: isDay ? 'fallback-clear-day' : 'fallback-night',
    };
  }
  if (code === 3) {
    return {
      label: 'Overcast',
      Icon: Cloud,
      backdrop: isDay ? BACKDROPS.cloudy : BACKDROPS.clearNight,
      fallbackClass: isDay ? 'fallback-cloudy' : 'fallback-night',
    };
  }
  if (code === 45 || code === 48) {
    return {
      label: 'Foggy',
      Icon: CloudFog,
      backdrop: BACKDROPS.cloudy,
      fallbackClass: 'fallback-cloudy',
    };
  }
  if (code >= 51 && code <= 57) {
    return {
      label: 'Light drizzle',
      Icon: CloudDrizzle,
      backdrop: BACKDROPS.rain,
      fallbackClass: 'fallback-rain',
    };
  }
  if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) {
    return {
      label: code >= 65 || code === 82 ? 'Heavy rain' : 'Rain',
      Icon: CloudRain,
      backdrop: BACKDROPS.rain,
      fallbackClass: 'fallback-rain',
    };
  }
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) {
    return {
      label: 'Snow',
      Icon: CloudSnow,
      backdrop: BACKDROPS.cloudy,
      fallbackClass: 'fallback-cloudy',
    };
  }
  if (code >= 95) {
    return {
      label: 'Thunderstorm',
      Icon: CloudLightning,
      backdrop: BACKDROPS.rain,
      fallbackClass: 'fallback-rain',
    };
  }

  return {
    label: 'Cloudy',
    Icon: Cloud,
    backdrop: BACKDROPS.cloudy,
    fallbackClass: 'fallback-cloudy',
  };
}
