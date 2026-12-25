import { beforeEach, describe, expect, it, vi } from 'vitest';
import { runNpmCommand } from './run-npm-command';
import { UnsupportedNpmVersionError, validateNpmVersion } from './validate-npm-version';

vi.mock('./run-npm-command', () => ({
  runNpmCommand: vi.fn(),
}));

describe('validateNpmVersion', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it.each(['11.21.3\n', '12.2.3\n'])('accepts supported npm version %p', async (stdout) => {
    vi.mocked(runNpmCommand).mockResolvedValueOnce({ stderr: '', stdout });

    await expect(validateNpmVersion()).resolves.toBe(stdout.trim());
    expect(runNpmCommand).toHaveBeenCalledWith(['--version']);
  });

  it.each(['10.9.0', '13.0.0'])('rejects unsupported npm version %s', async (npmVersion) => {
    vi.mocked(runNpmCommand).mockResolvedValueOnce({ stderr: '', stdout: `${npmVersion}\n` });

    await expect(validateNpmVersion()).rejects.toEqual(new UnsupportedNpmVersionError(npmVersion));
  });

  it.each(['', 'not-a-version'])('rejects invalid npm version output %p', async (stdout) => {
    vi.mocked(runNpmCommand).mockResolvedValueOnce({ stderr: '', stdout });

    await expect(validateNpmVersion()).rejects.toBeInstanceOf(UnsupportedNpmVersionError);
  });

  it('propagates an npm version command failure', async () => {
    const commandError = new Error('npm executable not found');
    vi.mocked(runNpmCommand).mockRejectedValueOnce(commandError);

    await expect(validateNpmVersion()).rejects.toBe(commandError);
  });
});
