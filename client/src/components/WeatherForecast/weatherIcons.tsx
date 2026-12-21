// client/src/components/WeatherForecast/weatherIcons.tsx
// One conditions icon for the current weather and the forecast cards.
import React from 'react';
import { WiCloudy, WiDaySunny, WiFog, WiRain, WiSnow, WiStars, WiThunderstorm } from 'react-icons/wi';

const ICONS: Record<string, React.ComponentType<{ className?: string; 'aria-hidden'?: boolean }>> = {
  Clear: WiDaySunny,
  Clouds: WiCloudy,
  Rain: WiRain,
  Drizzle: WiRain,
  Thunderstorm: WiThunderstorm,
  Snow: WiSnow,
  Mist: WiFog,
  Smoke: WiFog,
  Haze: WiFog,
  Dust: WiFog,
  Fog: WiFog,
  Sand: WiFog,
  Ash: WiFog,
  Squall: WiCloudy,
  Tornado: WiThunderstorm,
};

interface WeatherIconProps {
  main: string;
  night?: boolean;
  className?: string;
}

export const WeatherIcon: React.FC<WeatherIconProps> = ({ main, night = false, className = 'weather-icon' }) => {
  const Icon = night && main === 'Clear' ? WiStars : ICONS[main] ?? WiCloudy;
  return <Icon className={className} aria-hidden />;
};
