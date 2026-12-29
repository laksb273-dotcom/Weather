import { useEffect, useRef, useState } from 'react';
import { MapPin, Search, X } from 'lucide-react';

/**
 * SearchBar Component
 * -------------------
 * React concepts practiced here:
 * - Controlled input (`value` + `onChange`)
 * - Debouncing with `useEffect` + `setTimeout` + cleanup (`clearTimeout`)
 * - Cancelling stale requests with `AbortController`
 * - Outside-click detection with `useRef`
 * - Segmented unit toggle (°C / °F) and Geolocation trigger
 */
export default function SearchBar({
  city,
  onCityChange,
  onSearch,
  onLocate,
  loading,
  geoLoading,
  unit,
  onUnitChange,
  quickCities,
  recentCities,
  activeCity,
  onSelectCity,
}) {
  const [suggestions, setSuggestions] = useState([]);
  const [open, setOpen] = useState(false);
  const [searchingSuggestions, setSearchingSuggestions] = useState(false);

  // Ref tracks whether the user actually typed (prevents reopening on click/select)
  const shouldFetchRef = useRef(false);
  const wrapperRef = useRef(null);

  // Debounced autocomplete fetch: waits 300ms after the user stops typing
  useEffect(() => {
    const query = city.trim();

    if (!shouldFetchRef.current || query.length < 2) {
      setSuggestions([]);
      setOpen(false);
      setSearchingSuggestions(false);
      return;
    }

    const controller = new AbortController();
    const timerId = setTimeout(async () => {
      setSearchingSuggestions(true);
      try {
        const res = await fetch(`/api/cities?q=${encodeURIComponent(query)}`, {
          signal: controller.signal,
        });
        if (!res.ok) return;
        const data = await res.json();
        const results = Array.isArray(data.results) ? data.results : [];
        setSuggestions(results);
        setOpen(results.length > 0);
      } catch (err) {
        if (err?.name !== 'AbortError') {
          setSuggestions([]);
          setOpen(false);
        }
      } finally {
        setSearchingSuggestions(false);
      }
    }, 300);

    // Cleanup cancels the previous timer/request whenever `city` changes again
    return () => {
      clearTimeout(timerId);
      controller.abort();
    };
  }, [city]);

  // Close suggestions dropdown when clicking outside the search area
  useEffect(() => {
    function handleOutsideClick(event) {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target)) {
        setOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  function handleInputChange(event) {
    shouldFetchRef.current = true;
    onCityChange(event.target.value);
  }

  function handleClear() {
    shouldFetchRef.current = false;
    setSuggestions([]);
    setOpen(false);
    onCityChange('');
  }

  function handleSubmit(event) {
    event.preventDefault();
    shouldFetchRef.current = false;
    setOpen(false);
    onSearch(city);
  }

  function handlePickSuggestion(suggestion) {
    shouldFetchRef.current = false;
    setOpen(false);
    setSuggestions([]);
    onSelectCity(suggestion.name, {
      lat: suggestion.latitude,
      lon: suggestion.longitude,
    });
  }

  function handleKeyDown(event) {
    if (event.key === 'Escape') {
      setOpen(false);
    }
  }

  const suggestedCities = recentCities.length > 0 ? recentCities : quickCities;
  const suggestionLabel = recentCities.length > 0 ? 'Recent' : 'Popular';

  return (
    <section className="search-section" aria-label="Search city weather">
      <form className="search-form" onSubmit={handleSubmit}>
        <div className="search-input-wrap" ref={wrapperRef}>
          <Search className="search-icon" size={18} aria-hidden="true" />
          <label htmlFor="city-search-input" className="sr-only">
            City name
          </label>
          <input
            id="city-search-input"
            type="text"
            className="search-input"
            placeholder="Search any city (e.g., Tokyo, Paris, New York)"
            value={city}
            onChange={handleInputChange}
            onKeyDown={handleKeyDown}
            onFocus={() => {
              if (suggestions.length > 0 && shouldFetchRef.current) {
                setOpen(true);
              }
            }}
            autoComplete="off"
            aria-autocomplete="list"
            aria-expanded={open}
            aria-controls="city-suggestions-list"
          />

          {city.trim().length > 0 && (
            <button
              type="button"
              className="clear-button"
              onClick={handleClear}
              aria-label="Clear search input"
            >
              <X size={16} aria-hidden="true" />
            </button>
          )}

          {/* Debounced autocomplete dropdown */}
          {open && (
            <ul
              id="city-suggestions-list"
              className="suggestions-dropdown"
              role="listbox"
              aria-label="City suggestions"
            >
              {suggestions.map((item) => (
                <li key={item.id} role="option" aria-selected="false">
                  <button
                    type="button"
                    className="suggestion-item"
                    onClick={() => handlePickSuggestion(item)}
                  >
                    <span className="suggestion-name">{item.name}</span>
                    <span className="suggestion-meta">
                      {[item.region, item.country].filter(Boolean).join(', ')}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}

          {searchingSuggestions && !open && city.trim().length >= 2 && (
            <span className="sr-only" role="status">
              Searching cities…
            </span>
          )}
        </div>

        <div className="search-actions">
          <button type="submit" className="search-button" disabled={loading}>
            {loading && !geoLoading ? 'Searching…' : 'Search'}
          </button>

          <button
            type="button"
            className="locate-button"
            onClick={onLocate}
            disabled={loading || geoLoading}
            aria-label="Use my current location"
          >
            <MapPin size={16} aria-hidden="true" />
            <span>{geoLoading ? 'Locating…' : 'Locate'}</span>
          </button>
        </div>
      </form>

      {/* Toolbar row: quick city buttons on the left + °C / °F toggle on the right */}
      <div className="toolbar-row">
        <div className="quick-cities-row">
          <span className="quick-cities-label">{suggestionLabel}</span>
          <div className="quick-cities-list">
            {suggestedCities.map((cityName) => {
              const isActive =
                activeCity && activeCity.toLowerCase() === cityName.toLowerCase();

              return (
                <button
                  key={cityName}
                  type="button"
                  className={`quick-city-btn${isActive ? ' active' : ''}`}
                  onClick={() => {
                    shouldFetchRef.current = false;
                    setOpen(false);
                    onSelectCity(cityName);
                  }}
                  disabled={loading}
                >
                  {cityName}
                </button>
              );
            })}
          </div>
        </div>

        <div className="unit-toggle" role="group" aria-label="Temperature unit">
          <button
            type="button"
            className={`unit-btn${unit === 'C' ? ' active' : ''}`}
            onClick={() => onUnitChange('C')}
            aria-pressed={unit === 'C'}
          >
            °C
          </button>
          <button
            type="button"
            className={`unit-btn${unit === 'F' ? ' active' : ''}`}
            onClick={() => onUnitChange('F')}
            aria-pressed={unit === 'F'}
          >
            °F
          </button>
        </div>
      </div>
    </section>
  );
}
