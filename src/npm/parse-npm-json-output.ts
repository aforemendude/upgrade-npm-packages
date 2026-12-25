export const parseNpmJsonOutput = (output: string, fallback: unknown): unknown => {
  const trimmedOutput = output.trim();
  if (!trimmedOutput || trimmedOutput === 'undefined') {
    return fallback;
  }

  const parsedOutput = JSON.parse(trimmedOutput) as unknown;

  // npm 12 wraps single-value `npm view --json` results in a one-element array.
  if (Array.isArray(parsedOutput) && parsedOutput.length === 1) {
    return parsedOutput[0];
  }

  return parsedOutput;
};
