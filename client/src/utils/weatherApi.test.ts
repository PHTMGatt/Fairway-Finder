import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchWeather, weatherErrorMessage } from './weatherApi';

const reply = (ok: boolean, body: unknown, status = ok ? 200 : 500) => {
  const fetchMock = vi.fn().mockResolvedValue({ ok, status, json: async () => body });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
};

afterEach(() => vi.unstubAllGlobals());

describe('fetchWeather', () => {
  it('requests /api/weather with the encoded params and returns the body', async () => {
    const body = { name: 'Austin', main: { temp: 70, humidity: 40 } };
    const fetchMock = reply(true, body);

    await expect(fetchWeather({ city: 'Austin, TX', date: '2026-12-01' })).resolves.toEqual(body);
    expect(fetchMock).toHaveBeenCalledWith('/api/weather?city=Austin%2C+TX&date=2026-12-01');
  });

  it('rejects with a plain message when the city is not found', async () => {
    reply(false, { error: 'City not found' }, 404);
    await expect(fetchWeather({ city: 'Nowhere' })).rejects.toThrow("We couldn't find that place");
  });

  it('rejects with a try-again message when the service fails', async () => {
    reply(false, {}, 502);
    await expect(fetchWeather({ city: 'Austin' })).rejects.toThrow("The weather service didn't answer");
  });

  it('maps each status to words a golfer understands', () => {
    expect(weatherErrorMessage(400)).toMatch(/Type a city/);
    expect(weatherErrorMessage(429)).toMatch(/Try again in a minute/);
    expect(weatherErrorMessage()).toMatch(/Try again in a moment/);
    for (const s of [400, 404, 429, 500]) expect(weatherErrorMessage(s)).not.toMatch(/fetch|error|HTTP/i);
  });
});
