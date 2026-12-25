import { describe, expect, it } from 'vitest';
import { parseNpmJsonOutput } from './parse-npm-json-output';

describe('parseNpmJsonOutput', () => {
  it.each(['', '   \n', 'undefined', '  undefined\n'])('returns the fallback for %p', (output) => {
    const fallback = { versions: [] };

    expect(parseNpmJsonOutput(output, fallback)).toBe(fallback);
  });

  it('parses trimmed JSON output', () => {
    expect(parseNpmJsonOutput(' \n {"versions":["1.0.0"],"deprecated":false}\n', null)).toEqual({
      deprecated: false,
      versions: ['1.0.0'],
    });
  });

  it.each([
    ['[{"versions":["1.0.0"],"time":{}}]\n', { time: {}, versions: ['1.0.0'] }],
    ['["Use 2.x instead"]\n', 'Use 2.x instead'],
    ['[false]\n', false],
  ])('unwraps a one-element npm 12 result from %p', (output, expected) => {
    expect(parseNpmJsonOutput(output, null)).toEqual(expected);
  });

  it.each(['[]', '["one","two"]', '[{"version":"1.0.0"},{"version":"2.0.0"}]'])(
    'preserves arrays that do not contain exactly one npm 12 result from %p',
    (output) => {
      expect(parseNpmJsonOutput(output, null)).toEqual(JSON.parse(output));
    },
  );

  it('propagates a syntax error for malformed JSON', () => {
    expect(() => parseNpmJsonOutput('{invalid', null)).toThrow(SyntaxError);
  });
});
