import { useEffect, useState } from 'react';
import {
  Droplets,
  Gauge,
  Star,
  SunMedium,
  Sunrise,
  Sunset,
  Thermometer,
  Wind,
} from 'lucide-react';
import {
  convertTemp,
  formatWind,
  getUvGuidance,
  getWeatherMeta,
} from './weatherUtils.js';

/**
 * Reusable DetailItem Component
 * -----------------------------
 * Shows how a small, reusable component keeps JSX clean and avoids repeating markup.
 */
function DetailItem({ icon: Icon, label, value, unit, note }) {
  return (
    <div className="detail-item">
      <div className="detail-item-header">
        <Icon size={15} className="detail-icon" aria-hidden="true" />
        <span className="detail-label">{label}</span>
      </div>
      <div className="detail-value-row">
        <span className="detail-value">{value}</span>
        {unit && <span className="detail-unit">{unit}</span>}
      </div>
      <span className="detail-note">{note}</span>
    </div>
  );
}

/**
 * WeatherCard Component
 * ---------------------
 * Displays live city weather, atmospheric metrics, daylight progress,
 * UV index, pin/favorite button, and next-hours preview.
 */
export default function WeatherCard({ weather, unit, isPinned, onTogglePin }) {
  const [imageFailed, setImageFailed] = useState(false);

  const meta = getWeatherMeta(weather.weatherCode, weather.isDay);
  const WeatherIcon = meta.Icon;
  const wind = formatWind(weather.windSpeed, unit);

  // Reset fallback state whenever the backdrop changes
  useEffect(() => {
    setImageFailed(false);
  }, [meta.backdrop]);

  const windDescription =
    weather.windSpeed < 10
      ? 'Light breeze'
      : weather.windSpeed < 25
      ? 'Moderate breeze'
      : 'Strong wind';

  const humidityDescription =
    weather.humidity < 35
      ? 'Dry air'
      : weather.humidity <= 65
      ? 'Comfortable'
      : 'Humid';

  const coordText = `${Math.abs(weather.latitude).toFixed(2)}°${
    weather.latitude >= 0 ? 'N' : 'S'
  }, ${Math.abs(weather.longitude).toFixed(2)}°${
    weather.longitude >= 0 ? 'E' : 'W'
  }`;

  const progress = Math.max(0, Math.min(100, Number(weather.daylightProgress ?? 50)));
  const uvValue =
    typeof weather.uvIndex === 'number' ? weather.uvIndex.toFixed(1) : '—';

  return (
    <article className="weather-card" aria-label={`Weather in ${weather.city}`}>
      {/* Left column: Atmospheric hero backdrop with temperature & pin button */}
      <div className={`weather-hero ${meta.fallbackClass}`}>
        {!imageFailed && (
          <img
            src={meta.backdrop}
            alt={`${meta.label} sky over ${weather.city}`}
            className="weather-hero-img"
            referrerPolicy="no-referrer"
            onError={() => setImageFailed(true)}
          />
        )}
        <div className="weather-hero-scrim" aria-hidden="true" />

        <div className="weather-hero-content">
          <div className="hero-top-row">
            <div>
              <h2 className="city-name">{weather.city}</h2>
              <p className="city-meta">
                <span>{weather.country}</span>
                <span aria-hidden="true">·</span>
                <span>{weather.localTime}</span>
              </p>
            </div>

            <div className="hero-top-actions">
              <button
                type="button"
                className={`pin-button${isPinned ? ' pinned' : ''}`}
                onClick={onTogglePin}
                aria-label={
                  isPinned ? `Unpin ${weather.city}` : `Pin ${weather.city} to favorites`
                }
                aria-pressed={isPinned}
                title={isPinned ? 'Remove from pinned cities' : 'Pin city'}
              >
                <Star
                  size={18}
                  fill={isPinned ? 'currentColor' : 'none'}
                  strokeWidth={1.8}
                  aria-hidden="true"
                />
              </button>

              <div className="hero-icon-wrap" aria-hidden="true">
                <WeatherIcon size={38} strokeWidth={1.6} />
              </div>
            </div>
          </div>

          <div className="hero-bottom-row">
            <div className="temp-block">
              <span className="temp-value">
                {convertTemp(weather.temperature, unit)}°
              </span>
              <span className="temp-scale">{unit}</span>
            </div>

            <div className="condition-block">
              <p className="condition-text">{meta.label}</p>
              <p className="high-low-text">
                <span>High {convertTemp(weather.highTemp, unit)}°</span>
                <span aria-hidden="true">·</span>
                <span>Low {convertTemp(weather.lowTemp, unit)}°</span>
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Right column: Reusable atmospheric metrics, daylight/UV, and hourly strip */}
      <div className="weather-details-panel">
        <div className="panel-section">
          <div className="panel-heading-row">
            <h3 className="panel-title">Current conditions</h3>
            <span className="panel-coords">{coordText}</span>
          </div>

          <div className="details-grid">
            <DetailItem
              icon={Thermometer}
              label="Feels like"
              value={convertTemp(weather.feelsLike, unit)}
              unit={`°${unit}`}
              note={
                Math.round(weather.feelsLike) === Math.round(weather.temperature)
                  ? 'Matches air temp'
                  : weather.feelsLike > weather.temperature
                  ? 'Feels warmer'
                  : 'Feels cooler'
              }
            />
            <DetailItem
              icon={Droplets}
              label="Humidity"
              value={weather.humidity}
              unit="%"
              note={humidityDescription}
            />
            <DetailItem
              icon={Wind}
              label="Wind speed"
              value={wind.value}
              unit={wind.unit}
              note={windDescription}
            />
            <DetailItem
              icon={Gauge}
              label="Cloud cover"
              value={weather.cloudCover}
              unit="%"
              note={
                weather.cloudCover < 25
                  ? 'Mostly clear'
                  : weather.cloudCover < 75
                  ? 'Scattered clouds'
                  : 'Mostly cloudy'
              }
            />
          </div>
        </div>

        {/* Daylight progress (Sunrise / Sunset) and UV index */}
        <div className="panel-section sun-uv-section">
          <div className="sun-uv-grid">
            <div className="daylight-block">
              <div className="daylight-labels">
                <span className="sun-label">
                  <Sunrise size={14} aria-hidden="true" />
                  <span>{weather.sunrise}</span>
                </span>
                <span className="sun-label">
                  <span>{weather.sunset}</span>
                  <Sunset size={14} aria-hidden="true" />
                </span>
              </div>
              <div
                className="daylight-track"
                role="progressbar"
                aria-label="Daylight progress"
                aria-valuenow={progress}
                aria-valuemin={0}
                aria-valuemax={100}
              >
                <div
                  className="daylight-fill"
                  style={{ width: `${progress}%` }}
                />
                <div
                  className="daylight-marker"
                  style={{ left: `${progress}%` }}
                  aria-hidden="true"
                />
              </div>
              <span className="detail-note">Daylight progress ({progress}%)</span>
            </div>

            <div className="uv-block">
              <div className="detail-item-header">
                <SunMedium size={15} className="detail-icon" aria-hidden="true" />
                <span className="detail-label">UV index</span>
              </div>
              <div className="detail-value-row">
                <span className="detail-value">{uvValue}</span>
              </div>
              <span className="detail-note">{getUvGuidance(weather.uvIndex)}</span>
            </div>
          </div>
        </div>

        {/* Next hours forecast strip */}
        {weather.hourly && weather.hourly.length > 0 && (
          <div className="panel-section hourly-section">
            <h3 className="panel-title">Next hours</h3>
            <div className="hourly-list">
              {weather.hourly.map((hour) => {
                const hourMeta = getWeatherMeta(hour.code, hour.isDay);
                const HourIcon = hourMeta.Icon;

                return (
                  <div className="hourly-item" key={hour.time}>
                    <span className="hourly-time">{hour.label}</span>
                    <HourIcon
                      size={18}
                      strokeWidth={1.7}
                      className="hourly-icon"
                      aria-label={hourMeta.label}
                    />
                    <span className="hourly-temp">
                      {convertTemp(hour.temp, unit)}°
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </article>
  );
}
