import { convertTemp, getWeatherMeta } from './weatherUtils.js';

/**
 * ForecastStrip Component
 * -----------------------
 * Renders the 5-day forecast with a proportional low-to-high temperature bar.
 * React concepts practiced:
 * - Props (daily forecast array + active unit)
 * - Derived values (global min/max range computed from the 5-day array)
 * - List rendering with .map() and stable keys
 */
export default function ForecastStrip({ daily, unit }) {
  if (!daily || daily.length === 0) return null;

  const minOverall = Math.min(...daily.map((day) => day.lowTemp));
  const maxOverall = Math.max(...daily.map((day) => day.highTemp));
  const span = Math.max(maxOverall - minOverall, 1);

  return (
    <section className="forecast-card" aria-label="5-day forecast">
      <div className="forecast-header">
        <h3 className="panel-title">5-day forecast</h3>
        <span className="forecast-subtitle">
          Range {convertTemp(minOverall, unit)}° – {convertTemp(maxOverall, unit)}°{unit}
        </span>
      </div>

      <div className="forecast-grid">
        {daily.map((day) => {
          const meta = getWeatherMeta(day.code, true);
          const DayIcon = meta.Icon;
          const leftPercent = ((day.lowTemp - minOverall) / span) * 100;
          const widthPercent = Math.max(((day.highTemp - day.lowTemp) / span) * 100, 12);

          return (
            <div className="forecast-day" key={day.date}>
              <div className="forecast-day-top">
                <span className="forecast-day-label">{day.label}</span>
                <DayIcon
                  size={20}
                  strokeWidth={1.7}
                  className="forecast-icon"
                  aria-label={meta.label}
                />
              </div>

              <p className="forecast-condition">{meta.label}</p>

              <div className="forecast-range-row">
                <span className="forecast-temp-low">
                  {convertTemp(day.lowTemp, unit)}°
                </span>
                <div className="forecast-bar-track" aria-hidden="true">
                  <div
                    className="forecast-bar-fill"
                    style={{
                      left: `${Math.min(leftPercent, 88)}%`,
                      width: `${Math.min(widthPercent, 100 - leftPercent)}%`,
                    }}
                  />
                </div>
                <span className="forecast-temp-high">
                  {convertTemp(day.highTemp, unit)}°
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
