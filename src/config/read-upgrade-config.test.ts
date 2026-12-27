import * as fs from 'fs/promises';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { InvalidUpgradeConfigError, readUpgradeConfig, UPGRADE_CONFIG_FILE_NAME } from './read-upgrade-config';

vi.mock('fs/promises', async () => {
  const actual = await vi.importActual<typeof import('fs/promises')>('fs/promises');
  return {
    ...actual,
    readFile: vi.fn(),
  };
});

const configPath = `/repo/${UPGRADE_CONFIG_FILE_NAME}`;

describe('readUpgradeConfig', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns an empty map when the config file does not exist', async () => {
    vi.mocked(fs.readFile).mockRejectedValueOnce(Object.assign(new Error('not found'), { code: 'ENOENT' }));

    await expect(readUpgradeConfig('/repo')).resolves.toEqual(new Map());
    expect(fs.readFile).toHaveBeenCalledWith(configPath, 'utf-8');
  });

  it('reads npm SemVer ranges keyed by package name', async () => {
    vi.mocked(fs.readFile).mockResolvedValueOnce(
      JSON.stringify({
        '@types/node': '^22.0.0',
        typescript: '>=5 <6 || 7.x',
        wildcard: '*',
      }) as never,
    );

    await expect(readUpgradeConfig('/repo')).resolves.toEqual(
      new Map([
        ['@types/node', '^22.0.0'],
        ['typescript', '>=5 <6 || 7.x'],
        ['wildcard', '*'],
      ]),
    );
  });

  it('rejects config files that cannot be read for reasons other than absence', async () => {
    vi.mocked(fs.readFile).mockRejectedValueOnce(new Error('permission denied'));

    await expect(readUpgradeConfig('/repo')).rejects.toEqual(
      expect.objectContaining({
        name: InvalidUpgradeConfigError.name,
        message: `Unable to read ${configPath}: permission denied`,
      }),
    );
  });

  it('rejects invalid JSON', async () => {
    vi.mocked(fs.readFile).mockResolvedValue('{' as never);

    await expect(readUpgradeConfig('/repo')).rejects.toBeInstanceOf(InvalidUpgradeConfigError);
    await expect(readUpgradeConfig('/repo')).rejects.toThrow(`Unable to parse ${configPath}`);
  });

  it.each(['[]', 'null', '"range"'])('rejects non-object config content %p', async (content) => {
    vi.mocked(fs.readFile).mockResolvedValue(content as never);

    await expect(readUpgradeConfig('/repo')).rejects.toThrow(
      `${configPath} must contain a JSON object mapping package names to SemVer ranges.`,
    );
  });

  it('rejects non-string package ranges', async () => {
    vi.mocked(fs.readFile).mockResolvedValueOnce(JSON.stringify({ typescript: 5 }) as never);

    await expect(readUpgradeConfig('/repo')).rejects.toThrow(
      `The SemVer range for typescript in ${configPath} must be a string.`,
    );
  });

  it.each(['latest', 'not a SemVer range', '^'])('rejects the unsupported range %p', async (versionRange) => {
    vi.mocked(fs.readFile).mockResolvedValueOnce(JSON.stringify({ typescript: versionRange }) as never);

    await expect(readUpgradeConfig('/repo')).rejects.toThrow(
      `Invalid npm SemVer range for typescript in ${configPath}: ${JSON.stringify(versionRange)}.`,
    );
  });
});
