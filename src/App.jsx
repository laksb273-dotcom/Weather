import { useEffect, useState } from 'react';
import { AlertCircle, CloudSun, RefreshCw, X } from 'lucide-react';
import SearchBar from './SearchBar.jsx';
import WeatherCard from './WeatherCard.jsx';
import ForecastStrip from './ForecastStrip.jsx';
import { convertTemp, getWeatherMeta } from './weatherUtils.js';
import './App.css';

const DEFAULT_CITY = 'London';
const POPULAR_CITIES = ['London', 'Tokyo', 'New York', 'Paris', 'Sydney'];
const RECENT_STORAGE_KEY = 'skyline-weather-recent-cities';
const FAVORITES_STORAGE_KEY = 'skyline-weather-favorites';
const UNIT_STORAGE_KEY = 'skyline-weather-unit';

function loadJsonArray(key, limit) {
  try {
    const saved = localStorage.getItem(key);
    if (!saved) return [];
    const parsed = JSON.parse(saved);
    return Array.isArray(parsed) ? parsed.slice(0, limit) : [];
  } catch {
    return [];
  }
}

function loadUnit() {
  try {
    return localStorage.getItem(UNIT_STORAGE_KEY) === 'F' ? 'F' : 'C';
  } catch {
    return 'C';
  }
}

/**
 * App Component (Root)
 * --------------------
 * Manages shared state for:
 * - Active city search & weather response from /api/weather
 * - Temperature unit (°C / °F) persisted in localStorage
 * - Geolocation lookup via navigator.geolocation
 * - Pinned favorite cities & recent search history in localStorage
 */
export default function App() {
  const [city, setCity] = useState(DEFAULT_CITY);
  const [weather, setWeather] = useState(null);
  const [loading, setLoading] = useState(false);
  const [geoLoading, setGeoLoading] = useState(false);
  const [error, setError] = useState('');
  const [unit, setUnit] = useState(loadUnit);
  const [recentCities, setRecentCities] = useState(() =>
    loadJsonArray(RECENT_STORAGE_KEY, 5)
  );
  const [favorites, setFavorites] = useState(() =>
    loadJsonArray(FAVORITES_STORAGE_KEY, 6)
  );

  // Persist unit preference
  function handleUnitChange(nextUnit) {
    setUnit(nextUnit);
    try {
      localStorage.setItem(UNIT_STORAGE_KEY, nextUnit);
    } catch {
      // Ignore storage errors
    }
  }

  function saveRecentCity(cityName) {
    setRecentCities((prev) => {
      const updated = [
        cityName,
        ...prev.filter((item) => item.toLowerCase() !== cityName.toLowerCase()),
      ].slice(0, 5);

      try {
        localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify(updated));
      } catch {
        // Ignore storage errors
      }
      return updated;
    });
  }

  // Keep pinned city snapshot fresh whenever that city is loaded
  function syncFavoriteSnapshot(weatherData) {
    setFavorites((prev) => {
      const exists = prev.some(
        (fav) => fav.city.toLowerCase() === weatherData.city.toLowerCase()
      );
      if (!exists) return prev;

      const updated = prev.map((fav) =>
        fav.city.toLowerCase() === weatherData.city.toLowerCase()
          ? {
              city: weatherData.city,
              country: weatherData.country,
              temperature: weatherData.temperature,
              weatherCode: weatherData.weatherCode,
              isDay: weatherData.isDay,
            }
          : fav
      );

      try {
        localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify(updated));
      } catch {
        // Ignore storage errors
      }
      return updated;
    });
  }

  // Toggle pin/unpin for the currently displayed city
  function handleTogglePin() {
    if (!weather) return;

    setFavorites((prev) => {
      const exists = prev.some(
        (fav) => fav.city.toLowerCase() === weather.city.toLowerCase()
      );

      const updated = exists
        ? prev.filter(
            (fav) => fav.city.toLowerCase() !== weather.city.toLowerCase()
          )
        : [
            {
              city: weather.city,
              country: weather.country,
              temperature: weather.temperature,
              weatherCode: weather.weatherCode,
              isDay: weather.isDay,
            },
            ...prev,
          ].slice(0, 6);

      try {
        localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify(updated));
      } catch {
        // Ignore storage errors
      }
      return updated;
    });
  }

  function handleRemoveFavorite(cityName) {
    setFavorites((prev) => {
      const updated = prev.filter(
        (fav) => fav.city.toLowerCase() !== cityName.toLowerCase()
      );
      try {
        localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify(updated));
      } catch {
        // Ignore storage errors
      }
      return updated;
    });
  }

  // Fetch live weather by city name OR coordinates via our backend /api/weather route
  async function fetchWeather(rawCityName, coords = null) {
    let url = '';

    if (coords && typeof coords.lat === 'number' && typeof coords.lon === 'number') {
      url = `/api/weather?lat=${encodeURIComponent(coords.lat)}&lon=${encodeURIComponent(
        coords.lon
      )}`;
    } else {
      const trimmedCity = String(rawCityName || '').trim();
      if (!trimmedCity) {
        setError('Please enter a city name before searching.');
        return;
      }
      url = `/api/weather?city=${encodeURIComponent(trimmedCity)}`;
    }

    setLoading(true);
    setError('');

    try {
      const response = await fetch(url);
      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data?.error || 'Unable to load weather data right now. Please try again.'
        );
      }

      setWeather(data);
      setCity(data.city);
      saveRecentCity(data.city);
      syncFavoriteSnapshot(data);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Something went wrong while fetching the weather.'
      );
    } finally {
      setLoading(false);
    }
  }

  // Detect browser location with Geolocation API
  function handleLocate() {
    if (!navigator.geolocation) {
      setError('Location access is not supported by your browser.');
      return;
    }

    setGeoLoading(true);
    setError('');

    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const { latitude, longitude } = position.coords;
        await fetchWeather('', { lat: latitude, lon: longitude });
        setGeoLoading(false);
      },
      (geoError) => {
        setGeoLoading(false);
        if (geoError.code === geoError.PERMISSION_DENIED) {
          setError(
            'Location permission was denied. Please allow location access or search by city name.'
          );
        } else {
          setError('Unable to detect your location right now. Please search by city name.');
        }
      },
      { timeout: 10000, maximumAge: 300000 }
    );
  }

  // Load default city once on first render
  useEffect(() => {
    fetchWeather(DEFAULT_CITY);
  }, []);

  function handleSelectCity(selectedCity, coords = null) {
    setCity(selectedCity);
    fetchWeather(selectedCity, coords);
  }

  const isCurrentPinned = weather
    ? favorites.some((fav) => fav.city.toLowerCase() === weather.city.toLowerCase())
    : false;

  return (
    <div className="app-shell">
      <div className="app-container">
        {/* Clean, single-row header */}
        <header className="app-header">
          <div className="brand">
            <CloudSun size={22} className="brand-icon" aria-hidden="true" />
            <h1 className="brand-title">Skyline Weather</h1>
          </div>

          <button
            type="button"
            className="refresh-button"
            onClick={() => fetchWeather(weather ? weather.city : city)}
            disabled={loading}
            aria-label="Refresh current weather"
          >
            <RefreshCw
              size={15}
              className={loading ? 'spin-icon' : ''}
              aria-hidden="true"
            />
            <span>Refresh</span>
          </button>
        </header>

        {/* Search input with autocomplete, Locate button, quick cities & °C/°F toggle */}
        <SearchBar
          city={city}
          onCityChange={setCity}
          onSearch={(name) => fetchWeather(name)}
          onLocate={handleLocate}
          loading={loading}
          geoLoading={geoLoading}
          unit={unit}
          onUnitChange={handleUnitChange}
          quickCities={POPULAR_CITIES}
          recentCities={recentCities}
          activeCity={weather ? weather.city : ''}
          onSelectCity={handleSelectCity}
        />

        {/* Pinned / Favorite Cities comparison row */}
        {favorites.length > 0 && (
          <section className="favorites-section" aria-label="Pinned cities">
            <span className="favorites-label">Pinned</span>
            <div className="favorites-grid">
              {favorites.map((fav) => {
                const favMeta = getWeatherMeta(fav.weatherCode, fav.isDay);
                const FavIcon = favMeta.Icon;
                const isActive =
                  weather && weather.city.toLowerCase() === fav.city.toLowerCase();

                return (
                  <div
                    key={fav.city}
                    className={`favorite-card${isActive ? ' active' : ''}`}
                  >
                    <button
                      type="button"
                      className="favorite-main-btn"
                      onClick={() => handleSelectCity(fav.city)}
                      disabled={loading}
                    >
                      <span className="favorite-city">{fav.city}</span>
                      <span className="favorite-reading">
                        <FavIcon size={15} className="favorite-icon" aria-hidden="true" />
                        <span className="favorite-temp">
                          {convertTemp(fav.temperature, unit)}°
                        </span>
                      </span>
                    </button>
                    <button
                      type="button"
                      className="favorite-remove-btn"
                      onClick={() => handleRemoveFavorite(fav.city)}
                      aria-label={`Remove ${fav.city} from pinned cities`}
                    >
                      <X size={13} aria-hidden="true" />
                    </button>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* Main weather stage with conditional rendering */}
        <main className="main-content" aria-live="polite">
          {loading && !weather && (
            <div className="state-panel" role="status">
              <div className="spinner" aria-hidden="true" />
              <p className="state-title">Fetching live weather…</p>
              <p className="state-subtitle">
                Looking up current temperature, forecast, daylight, and UV data.
              </p>
            </div>
          )}

          {error && (
            <div className="state-panel error-panel" role="alert">
              <AlertCircle size={24} className="error-icon" aria-hidden="true" />
              <p className="state-title">Unable to load weather</p>
              <p className="state-subtitle">{error}</p>
              <div className="error-actions">
                <button
                  type="button"
                  className="retry-button"
                  onClick={() => fetchWeather(weather ? weather.city : DEFAULT_CITY)}
                >
                  {weather ? `Back to ${weather.city}` : 'Try London'}
                </button>
              </div>
            </div>
          )}

          {!error && weather && (
            <div className={`weather-stage${loading ? ' is-refreshing' : ''}`}>
              <WeatherCard
                weather={weather}
                unit={unit}
                isPinned={isCurrentPinned}
                onTogglePin={handleTogglePin}
              />
              <ForecastStrip daily={weather.daily} unit={unit} />
            </div>
          )}
        </main>

        {/* Minimal footer with data attribution */}
        <footer className="app-footer">
          <span>
            Live forecast data by{' '}
            {weather?.source === 'openweathermap' ? 'OpenWeatherMap' : 'Open-Meteo'}
          </span>
          <span aria-hidden="true">·</span>
          <span>Temperatures displayed in {unit === 'F' ? 'Fahrenheit (°F)' : 'Celsius (°C)'}</span>
        </footer>
      </div>
    </div>
  );
}
