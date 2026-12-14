import React, { useCallback, useEffect, useState } from 'react';
import { CloudSun, Droplets, MapPin, Search, WifiOff, Wind } from 'lucide-react';
import { useOSStore } from '../../stores/useOSStore';

interface WeatherState {
  city: string;
  country: string;
  temp: number;
  wind: number;
  humidity: number;
  code: number;
  daily: { date: string; max: number; min: number }[];
}

function describeWeather(code: number): string {
  if (code === 0) return 'Clear Sky';
  if (code <= 3) return 'Partly Cloudy';
  if (code <= 48) return 'Foggy';
  if (code <= 67) return 'Rain';
  if (code <= 77) return 'Snow';
  if (code <= 82) return 'Rain Showers';
  return 'Thunderstorm';
}

export default function WeatherApp() {
  const isOnline = useOSStore((s) => s.isOnline);
  const openApp = useOSStore((s) => s.openApp);

  const [query, setQuery] = useState('San Francisco');
  const [weather, setWeather] = useState<WeatherState | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchByCoords = useCallback(
    async (lat: number, lon: number, city: string, country: string) => {
      if (!isOnline) {
        setError('Wi-Fi is turned off.');
        return;
      }
      setLoading(true);
      setError(null);
      try {
        const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,relative_humidity_2m,wind_speed_10m,weather_code&daily=temperature_2m_max,temperature_2m_min&timezone=auto`;
        const res = await fetch(url);
        if (!res.ok) throw new Error('Weather service unavailable');
        const data = await res.json();
        setWeather({
          city,
          country,
          temp: Math.round(data.current.temperature_2m),
          wind: Math.round(data.current.wind_speed_10m),
          humidity: Math.round(data.current.relative_humidity_2m),
          code: data.current.weather_code,
          daily: (data.daily.time as string[]).slice(0, 5).map((d, i) => ({
            date: d,
            max: Math.round(data.daily.temperature_2m_max[i]),
            min: Math.round(data.daily.temperature_2m_min[i]),
          })),
        });
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load live weather.');
      } finally {
        setLoading(false);
      }
    },
    [isOnline]
  );

  const searchCity = useCallback(
    async (cityName: string) => {
      if (!cityName.trim()) return;
      if (!isOnline) {
        setError('Wi-Fi is turned off.');
        return;
      }
      setLoading(true);
      setError(null);
      try {
        const res = await fetch(
          `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(cityName)}&count=1`
        );
        if (!res.ok) throw new Error('Geocoding service unavailable');
        const data = await res.json();
        const hit = data.results?.[0];
        if (!hit) {
          setError(`City "${cityName}" not found.`);
          setLoading(false);
          return;
        }
        await fetchByCoords(hit.latitude, hit.longitude, hit.name, hit.country || '');
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to reach Open-Meteo.');
        setLoading(false);
      }
    },
    [fetchByCoords, isOnline]
  );

  useEffect(() => {
    if (isOnline) {
      void searchCity('San Francisco');
    }
  }, [isOnline, searchCity]);

  const handleUseLocation = () => {
    if (!navigator.geolocation) {
      setError('Geolocation is not supported in this browser.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        void fetchByCoords(pos.coords.latitude, pos.coords.longitude, 'Current Location', '');
      },
      () => {
        setError('Location permission denied.');
      }
    );
  };

  return (
    <div className="h-full flex flex-col bg-gradient-to-br from-slate-900 via-slate-950 to-blue-950 text-slate-100 p-5 overflow-y-auto">
      <form
        onSubmit={(e: React.FormEvent) => {
          e.preventDefault();
          void searchCity(query);
        }}
        className="flex items-center gap-2 mb-6"
      >
        <div className="relative flex-1">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search city..."
            aria-label="Search city weather"
            className="w-full pl-8 pr-3 py-2 rounded-xl text-xs bg-white/10 border border-white/15 text-white placeholder:text-slate-400"
          />
        </div>
        <button
          type="submit"
          className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-xs font-semibold"
        >
          Search
        </button>
        <button
          type="button"
          aria-label="Use my location"
          onClick={handleUseLocation}
          className="p-2 rounded-xl bg-white/10 hover:bg-white/20"
          title="Use current location"
        >
          <MapPin className="w-4 h-4" />
        </button>
      </form>

      {!isOnline ? (
        <div className="m-auto text-center space-y-3">
          <WifiOff className="w-10 h-10 text-amber-400 mx-auto" />
          <p className="text-sm font-semibold">Wi-Fi is turned off</p>
          <p className="text-xs text-slate-400">
            Enable Wi-Fi to fetch live weather forecasts.
          </p>
          <button
            type="button"
            onClick={() => openApp('settings', { section: 'network' })}
            className="px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-medium"
          >
            Wi-Fi Settings
          </button>
        </div>
      ) : loading ? (
        <div className="m-auto text-xs text-slate-400">Loading live forecast...</div>
      ) : error ? (
        <div className="m-auto text-center space-y-2">
          <p className="text-xs text-rose-400">{error}</p>
          <p className="text-[11px] text-slate-400">
            Weather requires network access to Open-Meteo API.
          </p>
        </div>
      ) : weather ? (
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-xl font-semibold">
                {weather.city}
                {weather.country ? `, ${weather.country}` : ''}
              </h2>
              <p className="text-xs text-slate-300 mt-0.5">{describeWeather(weather.code)}</p>
            </div>
            <div className="flex items-center gap-3">
              <CloudSun className="w-10 h-10 text-sky-400" />
              <div className="text-4xl font-mono font-semibold tabular-nums">
                {weather.temp}°C
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="p-3 rounded-xl bg-white/5 border border-white/10 flex items-center gap-2.5">
              <Wind className="w-4 h-4 text-sky-400" />
              <div>
                <div className="text-slate-400">Wind</div>
                <div className="font-semibold tabular-nums">{weather.wind} km/h</div>
              </div>
            </div>
            <div className="p-3 rounded-xl bg-white/5 border border-white/10 flex items-center gap-2.5">
              <Droplets className="w-4 h-4 text-cyan-400" />
              <div>
                <div className="text-slate-400">Humidity</div>
                <div className="font-semibold tabular-nums">{weather.humidity}%</div>
              </div>
            </div>
          </div>

          <div className="space-y-2">
            <div className="text-xs font-semibold text-slate-300">5-Day Outlook</div>
            <div className="grid grid-cols-5 gap-2">
              {weather.daily.map((d) => (
                <div
                  key={d.date}
                  className="p-2.5 rounded-xl bg-white/5 border border-white/10 text-center text-xs"
                >
                  <div className="text-[10px] text-slate-400">
                    {new Date(d.date).toLocaleDateString([], { weekday: 'short' })}
                  </div>
                  <div className="font-mono font-semibold tabular-nums mt-1">{d.max}°</div>
                  <div className="font-mono text-slate-400 tabular-nums text-[11px]">{d.min}°</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
