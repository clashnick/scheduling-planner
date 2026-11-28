import { addDays, diffDays, durationDays, isISODate, rangeFraction } from './dates';

describe('dates', () => {
  it('adds days across month and year ends', () => {
    expect(addDays('2026-01-31', 1)).toBe('2026-02-01');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });
  it('handles leap years', () => {
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
    expect(diffDays('2028-03-01', '2028-02-28')).toBe(2);
  });
  it('is not shifted by daylight-saving changes', () => {
    // US DST starts 2026-03-08, EU 2026-03-29: still exactly 1 day apart
    expect(diffDays('2026-03-09', '2026-03-08')).toBe(1);
    expect(diffDays('2026-03-30', '2026-03-29')).toBe(1);
  });
  it('counts duration inclusively', () => {
    expect(durationDays('2026-03-01', '2026-03-03')).toBe(3);
    expect(durationDays('2026-03-01', '2026-03-01')).toBe(1);
  });
  it('validates ISO dates', () => {
    expect(isISODate('2026-02-28')).toBe(true);
    expect(isISODate('2026-02-30')).toBe(false);
    expect(isISODate('2026-2-3')).toBe(false);
    expect(isISODate('')).toBe(false);
  });
  it('maps a day to its place in a range', () => {
    expect(rangeFraction('2026-03-01', '2026-03-11', '2026-03-01')).toBe(0);
    expect(rangeFraction('2026-03-01', '2026-03-11', '2026-03-06')).toBe(0.5);
    expect(rangeFraction('2026-03-01', '2026-03-11', '2026-03-11')).toBe(1);
    expect(rangeFraction('2026-03-01', '2026-03-11', '2026-02-01')).toBe(0);
    expect(rangeFraction('2026-03-01', '2026-03-11', '2026-04-01')).toBe(1);
    expect(rangeFraction('2026-03-05', '2026-03-05', '2026-03-05')).toBe(0);
  });
});
