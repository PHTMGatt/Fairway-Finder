// client/src/components/WeatherForecast/forecastModel.ts
// The multi-day forecast as the Weather page shows it.
//
// Reused from my Weather App (https://github.com/PHTMGatt/09-Weather-App): its forecast cards
// (client/src/main.ts, renderForecastCard) show each day's date, conditions icon, temperature,
// wind and humidity. Fairway keeps those details, adds the day's high / low and chance of rain,
// and converts units with the same rules as the rest of the Weather page.

export interface ForecastDayData {
  date: string;
  label: string;
  weather: { main?: string; description: string; icon?: string }[];
  tempMax: number;
  tempMin: number;
  precipitation: number | null;
  precipChance: number | null;
  windSpeed: number | null;
  humidity: number | null;
}

export interface ForecastCard {
  date: string;
  weekday: string;
  monthDay: string;
  main: string;
  description: string;
  high: number;
  low: number;
  rainChance: string | null;
  wind: string | null;
  humidity: string | null;
}

/** How many days the Weather page asks for ("at least 7, more if available"). */
export const FORECAST_DAYS = 10;

const toC = (f: number) => Math.round(((f - 32) * 5) / 9);

const okNumber = (value: unknown, max = Number.MAX_VALUE): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= max;

/** One card per forecast day, in the chosen units. Days missing temperatures are left out. */
export const toForecastCards = (
  days: ForecastDayData[] | undefined,
  imperial: boolean
): ForecastCard[] =>
  (days ?? [])
    .filter((day) => Number.isFinite(day.tempMax) && Number.isFinite(day.tempMin))
    .map((day) => {
      const [weekday = '', monthDay = ''] = day.label.split(', ');
      const now = day.weather?.[0];
      return {
        date: day.date,
        weekday,
        monthDay,
        main: now?.main ?? '',
        description: now?.description ?? '',
        high: imperial ? Math.round(day.tempMax) : toC(day.tempMax),
        low: imperial ? Math.round(day.tempMin) : toC(day.tempMin),
        rainChance: okNumber(day.precipChance, 100) ? `${Math.round(day.precipChance)}%` : null,
        wind: okNumber(day.windSpeed)
          ? imperial
            ? `${Math.round(day.windSpeed)} mph`
            : `${Math.round(day.windSpeed * 1.609344)} km/h`
          : null,
        humidity: okNumber(day.humidity, 100) ? `${Math.round(day.humidity)}%` : null,
      };
    });
