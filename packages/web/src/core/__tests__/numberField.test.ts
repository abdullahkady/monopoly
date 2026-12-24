import { describe, expect, it } from 'vitest';
import { clampNumber, numberInputText, parseNumberInput, PERCENT_FORMAT, stepNumber } from '../numberField';

const range = { min: 0, max: 100 };

describe('number field helpers', () => {
  it('clamps to the range', () => {
    expect(clampNumber(-5, range)).toBe(0);
    expect(clampNumber(150, range)).toBe(100);
    expect(clampNumber(42, range)).toBe(42);
  });

  it('parses typed text, rejecting blanks and non-numbers', () => {
    expect(parseNumberInput('42', range)).toBe(42);
    expect(parseNumberInput(' 7 ', range)).toBe(7);
    expect(parseNumberInput('500', range)).toBe(100);
    expect(parseNumberInput('', range)).toBeNull();
    expect(parseNumberInput('  ', range)).toBeNull();
    expect(parseNumberInput('abc', range)).toBeNull();
  });

  it('applies a display format both ways', () => {
    expect(numberInputText(0.1, PERCENT_FORMAT)).toBe('10');
    expect(parseNumberInput('25', { min: 0, max: 1 }, PERCENT_FORMAT)).toBe(0.25);
    expect(parseNumberInput('250', { min: 0, max: 1 }, PERCENT_FORMAT)).toBe(1);
    expect(numberInputText(12)).toBe('12');
  });

  it('steps without floating point drift and stays in range', () => {
    expect(stepNumber(0.1, 1, 0.2, { min: 0, max: 1 })).toBe(0.3);
    expect(stepNumber(98, 1, 5, range)).toBe(100);
    expect(stepNumber(3, -1, 5, range)).toBe(0);
  });
});
