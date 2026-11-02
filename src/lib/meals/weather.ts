import { startOfDay } from '../time';

/**
 * The week's weather from Open-Meteo (free, no key, works from the browser), so
 * rainy days get sabaw, hot days skip the oven and a coming storm gets a stock-up
 * list and dishes that don't need the market or the fridge.
 *
 * Open-Meteo has no PAGASA storm signals, so "storm" means the forecast itself
 * looks like one: strong gusts or a very wet day. People can also switch
 * bagyo mode on themselves.
 */

export type DayWeather = {
  /** Start of the day, local time. */
  date: number;
  tmax: number;
  rainMm: number;
  gustKmh: number;
  code: number;
  rain: boolean;
  hot: boolean;
  storm: boolean;
};

const API = 'https://api.open-meteo.com/v1/forecast';

export const HOT_C = 33;
export const RAIN_MM = 5;
export const STORM_GUST = 70;
export const STORM_RAIN_MM = 60;

/** Rain or showers or thunder in WMO weather codes. */
const RAINY_CODES = (c: number) => (c >= 51 && c <= 67) || (c >= 80 && c <= 82) || c >= 95;

export function classify(date: number, tmax: number, rainMm: number, gustKmh: number, code: number): DayWeather {
  const storm = gustKmh >= STORM_GUST || rainMm >= STORM_RAIN_MM;
  return { date: startOfDay(date), tmax, rainMm, gustKmh, code, rain: rainMm >= RAIN_MM || (RAINY_CODES(code) && rainMm >= 1), hot: tmax >= HOT_C, storm };
}

type Daily = { time: string[]; weather_code: number[]; temperature_2m_max: number[]; precipitation_sum: number[]; wind_gusts_10m_max: number[] };

export function parseForecast(json: { daily?: Daily } | null): DayWeather[] {
  const d = json?.daily;
  if (!d?.time) return [];
  return d.time.map((t, i) => {
    const [y, m, day] = t.split('-').map(Number);
    return classify(new Date(y, m - 1, day).getTime(), d.temperature_2m_max[i] ?? 0, d.precipitation_sum[i] ?? 0, d.wind_gusts_10m_max[i] ?? 0, d.weather_code[i] ?? 0);
  });
}

/** One hour of the forecast, for "rain around 3 PM, bring the laundry in". */
export type RainHour = { at: number; prob: number; mm: number };

type Hourly = { time: string[]; precipitation_probability: (number | null)[]; precipitation: (number | null)[] };

export function parseRainHours(json: { hourly?: Hourly } | null): RainHour[] {
  const h = json?.hourly;
  if (!h?.time) return [];
  return h.time.map((t, i) => {
    // "2026-11-02T15:00" in Manila time, which is the phone's time for Gawain's people.
    const [date, clock] = t.split('T');
    const [y, m, d] = date.split('-').map(Number);
    const [hh, mm] = (clock ?? '0:0').split(':').map(Number);
    return { at: new Date(y, m - 1, d, hh, mm).getTime(), prob: h.precipitation_probability[i] ?? 0, mm: h.precipitation[i] ?? 0 };
  });
}

export async function loadForecast(lat: number, lng: number, get: typeof fetch = fetch): Promise<{ days: DayWeather[]; rain: RainHour[] }> {
  const q = new URLSearchParams({
    latitude: lat.toFixed(3),
    longitude: lng.toFixed(3),
    daily: 'weather_code,temperature_2m_max,precipitation_sum,wind_gusts_10m_max',
    hourly: 'precipitation_probability,precipitation',
    timezone: 'Asia/Manila',
    forecast_days: '8',
  });
  try {
    const r = await get(`${API}?${q}`);
    if (!r.ok) return { days: [], rain: [] };
    const json = await r.json();
    // Only today and tomorrow's hours matter.
    return { days: parseForecast(json), rain: parseRainHours(json).slice(0, 48) };
  } catch {
    return { days: [], rain: [] };
  }
}

export async function loadWeather(lat: number, lng: number, get: typeof fetch = fetch): Promise<DayWeather[]> {
  return (await loadForecast(lat, lng, get)).days;
}

/** Weekday → that day's weather, for the planner. */
export function byWeekday(days: DayWeather[], from: number): Record<number, DayWeather> {
  const start = startOfDay(from);
  const out: Record<number, DayWeather> = {};
  for (const w of days) if (w.date >= start && w.date < start + 7 * 86_400_000) out[new Date(w.date).getDay()] = w;
  return out;
}

/** Days in the forecast that look like a storm. */
export const stormDays = (days: DayWeather[]) => days.filter((w) => w.storm);

/** What to have at home before a storm, beyond the plan's own shopping. Names match Gawain's grocery items. */
export const STORM_KIT = ['Rice', 'Canned sardines', 'Corned beef', 'Canned tuna', 'Instant noodles', 'Eggs', 'Bottled water', 'Batteries', 'Candles', 'Crackers'];
