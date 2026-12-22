import { describe, expect, it } from 'vitest';
import { courseLocality } from './courseLocality';

describe('courseLocality', () => {
  it.each([
    ['120 Fairway Dr, Springfield, IL 62704, USA', 'Springfield, IL'],
    [
      '4500 North Meadowlark Boulevard Extension, Suite 12, Springfield Township, IL 62704-1234, USA',
      'Springfield Township, IL',
    ],
    ['Arcadia, MI', 'Arcadia, MI'],
    ['120 Fairway Dr, Springfield, IL', 'Springfield, IL'],
    ['9 Ridge Rd, Springfield, IL 62704, United States', 'Springfield, IL'],
    ['Pilmour Links, St Andrews KY16 9SF, UK', 'Pilmour Links, St Andrews'],
    ['West Sands Rd, St Andrews KY16 9XL, United Kingdom', 'West Sands Rd, St Andrews'],
    ['123 Lakeshore Rd, Toronto, ON M5V 2T6, Canada', 'Toronto, ON'],
    ['Ballybunion, Co. Kerry, Ireland', 'Ballybunion, Co. Kerry'],
    ['1-2-3 Chuo, Chiba 260-0000, Japan', 'Chiba'],
    ['Somewhere Golf Park', 'Somewhere Golf Park'],
    ['  ', ''],
  ])('%s -> %s', (address, expected) => {
    expect(courseLocality(address)).toBe(expected);
  });
});

describe('courseLocality on hostile input', () => {
  it('handles a very long address with many digit words quickly', () => {
    const long = `Course, Town, ${'A1 '.repeat(5000)}x`;
    const started = performance.now();
    courseLocality(long);
    expect(performance.now() - started).toBeLessThan(200);
  });
});
