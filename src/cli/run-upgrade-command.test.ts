import { beforeEach, describe, expect, it, vi } from 'vitest';
import { readUpgradeConfig } from '../config/read-upgrade-config';
import { GitWorktreeSafetyError, requireCleanGitWorktree } from '../git/require-clean-git-worktree';
import { UnsupportedNpmVersionError, validateNpmVersion } from '../npm/validate-npm-version';
import { findPackageJsonFiles } from '../package-json/find-package-json-files';
import { upgradePackageJson } from '../package-json/upgrade-package-json';
import { forceReinstallDependencies } from '../reinstall/force-reinstall-dependencies';
import { logger } from '../utils/logger';
import { getHelpMessage } from './get-help-message';
import { NoPackageJsonFilesError, runUpgradeCommand } from './run-upgrade-command';

vi.mock('../config/read-upgrade-config', () => ({
  readUpgradeConfig: vi.fn().mockResolvedValue(new Map()),
}));

vi.mock('../package-json/find-package-json-files', () => ({
  findPackageJsonFiles: vi.fn(),
}));

vi.mock('../git/require-clean-git-worktree', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../git/require-clean-git-worktree')>()),
  requireCleanGitWorktree: vi.fn().mockResolvedValue(undefined),
}));

vi.mock('../npm/validate-npm-version', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../npm/validate-npm-version')>()),
  validateNpmVersion: vi.fn().mockResolvedValue('12.2.3'),
}));

vi.mock('../package-json/upgrade-package-json', () => ({
  upgradePackageJson: vi.fn().mockResolvedValue(undefined),
}));

vi.mock('../reinstall/force-reinstall-dependencies', () => ({
  forceReinstallDependencies: vi.fn().mockResolvedValue(undefined),
}));

vi.mock('../utils/logger', () => ({
  logger: {
    setColorEnabled: vi.fn(),
    info: vi.fn(),
    success: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
  },
}));

describe('runUpgradeCommand', () => {
  let upgradeRanges: Map<string, string>;

  beforeEach(() => {
    vi.clearAllMocks();
    upgradeRanges = new Map();
    vi.mocked(readUpgradeConfig).mockResolvedValue(upgradeRanges);
    vi.mocked(validateNpmVersion).mockResolvedValue('12.2.3');
    vi.mocked(requireCleanGitWorktree).mockResolvedValue(undefined);
    vi.mocked(findPackageJsonFiles).mockResolvedValue(['/repo/package.json', '/repo/packages/app/package.json']);
    vi.mocked(forceReinstallDependencies).mockResolvedValue(undefined);
    vi.mocked(upgradePackageJson).mockResolvedValue(undefined);
  });

  it('upgrades each package.json without reinstalling by default', async () => {
    await runUpgradeCommand({ args: [], workingDirectory: '/repo' });

    expect(logger.setColorEnabled).toHaveBeenCalledWith(true);
    expect(readUpgradeConfig).toHaveBeenCalledWith('/repo');
    expect(validateNpmVersion).toHaveBeenCalledTimes(1);
    expect(requireCleanGitWorktree).toHaveBeenCalledTimes(1);
    expect(requireCleanGitWorktree).toHaveBeenCalledWith('/repo');
    expect(findPackageJsonFiles).toHaveBeenCalledWith('/repo', { allowSymlinks: false });
    expect(upgradePackageJson).toHaveBeenCalledTimes(2);
    const npmRegistry = vi.mocked(upgradePackageJson).mock.calls[0]?.[1];
    expect(npmRegistry).toEqual({
      getPackageVersionMetadata: expect.any(Function),
      isPackageVersionDeprecated: expect.any(Function),
    });
    expect(upgradePackageJson).toHaveBeenNthCalledWith(1, '/repo/package.json', npmRegistry, upgradeRanges);
    expect(upgradePackageJson).toHaveBeenNthCalledWith(
      2,
      '/repo/packages/app/package.json',
      npmRegistry,
      upgradeRanges,
    );
    expect(forceReinstallDependencies).not.toHaveBeenCalled();
    expect(logger.info).toHaveBeenCalledWith(
      'Skipping reinstall. Pass --force-reinstall to refresh package locks and node_modules.',
    );
    expect(logger.success).toHaveBeenCalledTimes(1);
    expect(logger.success).toHaveBeenCalledWith('Finished processing all package.json files.');
  });

  it('validates the npm version before checking the Git worktree', async () => {
    const operationOrder: string[] = [];
    vi.mocked(validateNpmVersion).mockImplementation(async () => {
      operationOrder.push('npm');
      return '12.2.3';
    });
    vi.mocked(requireCleanGitWorktree).mockImplementation(async () => {
      operationOrder.push('git');
    });

    await runUpgradeCommand({ args: [], workingDirectory: '/repo' });

    expect(operationOrder).toEqual(['npm', 'git']);
  });

  it('passes configured package ranges to every package.json upgrade', async () => {
    const configuredRanges = new Map([['@types/node', '>=22 <23']]);
    vi.mocked(readUpgradeConfig).mockResolvedValueOnce(configuredRanges);

    await runUpgradeCommand({ args: [], workingDirectory: '/repo' });

    const npmRegistry = vi.mocked(upgradePackageJson).mock.calls[0]?.[1];
    expect(upgradePackageJson).toHaveBeenNthCalledWith(1, '/repo/package.json', npmRegistry, configuredRanges);
    expect(upgradePackageJson).toHaveBeenNthCalledWith(
      2,
      '/repo/packages/app/package.json',
      npmRegistry,
      configuredRanges,
    );
  });

  it('stops before checking Git or discovering files when the npm version is unsupported', async () => {
    const versionError = new UnsupportedNpmVersionError('13.0.0');
    vi.mocked(validateNpmVersion).mockRejectedValueOnce(versionError);

    await expect(runUpgradeCommand({ args: [], workingDirectory: '/repo' })).rejects.toBe(versionError);

    expect(requireCleanGitWorktree).not.toHaveBeenCalled();
    expect(findPackageJsonFiles).not.toHaveBeenCalled();
    expect(upgradePackageJson).not.toHaveBeenCalled();
    expect(forceReinstallDependencies).not.toHaveBeenCalled();
  });

  it('stops before discovering files when the Git worktree is dirty', async () => {
    const worktreeError = new GitWorktreeSafetyError('Git worktree has uncommitted changes.');
    vi.mocked(requireCleanGitWorktree).mockRejectedValueOnce(worktreeError);

    await expect(runUpgradeCommand({ args: [], workingDirectory: '/repo' })).rejects.toBe(worktreeError);

    expect(requireCleanGitWorktree).toHaveBeenCalledWith('/repo');
    expect(findPackageJsonFiles).not.toHaveBeenCalled();
    expect(upgradePackageJson).not.toHaveBeenCalled();
    expect(forceReinstallDependencies).not.toHaveBeenCalled();
    expect(logger.success).not.toHaveBeenCalled();
  });

  it('bypasses the clean Git worktree check when explicitly requested', async () => {
    await runUpgradeCommand({ args: ['--allow-dirty'], workingDirectory: '/repo' });

    expect(requireCleanGitWorktree).not.toHaveBeenCalled();
    expect(logger.warn).toHaveBeenCalledWith('Skipping the clean Git worktree check because --allow-dirty was passed.');
    expect(upgradePackageJson).toHaveBeenCalledTimes(2);
  });

  it('creates a fresh registry cache for each command invocation', async () => {
    await runUpgradeCommand({ args: [], workingDirectory: '/repo' });
    const firstRunRegistry = vi.mocked(upgradePackageJson).mock.calls[0]?.[1];
    vi.mocked(upgradePackageJson).mockClear();

    await runUpgradeCommand({ args: [], workingDirectory: '/repo' });
    const secondRunRegistry = vi.mocked(upgradePackageJson).mock.calls[0]?.[1];

    expect(firstRunRegistry).toBeDefined();
    expect(secondRunRegistry).toBeDefined();
    expect(secondRunRegistry).not.toBe(firstRunRegistry);
  });

  it('disables logger colors before logging when explicitly requested', async () => {
    await runUpgradeCommand({ args: ['--no-color'], workingDirectory: '/repo' });

    expect(logger.setColorEnabled).toHaveBeenCalledTimes(1);
    expect(logger.setColorEnabled).toHaveBeenCalledWith(false);
    expect(logger.info).toHaveBeenCalled();
  });

  it('disables logger colors before reporting another invalid argument', async () => {
    await expect(runUpgradeCommand({ args: ['--no-color', '--unknown'], workingDirectory: '/repo' })).rejects.toThrow(
      "Unknown option '--unknown'",
    );

    expect(logger.setColorEnabled).toHaveBeenCalledTimes(1);
    expect(logger.setColorEnabled).toHaveBeenCalledWith(false);
    expect(logger.info).toHaveBeenCalledTimes(1);
  });

  it('runs one force reinstall after upgrading every package.json', async () => {
    const operationOrder: string[] = [];
    vi.mocked(upgradePackageJson).mockImplementation(async (filePath) => {
      operationOrder.push(`upgrade:${filePath}`);
    });
    vi.mocked(forceReinstallDependencies).mockImplementation(async (workingDirectory) => {
      operationOrder.push(`reinstall:${workingDirectory}`);
    });

    await runUpgradeCommand({
      args: ['--force-reinstall'],
      workingDirectory: '/repo',
    });

    expect(forceReinstallDependencies).toHaveBeenCalledTimes(1);
    expect(forceReinstallDependencies).toHaveBeenCalledWith('/repo');
    expect(operationOrder).toEqual([
      'upgrade:/repo/package.json',
      'upgrade:/repo/packages/app/package.json',
      'reinstall:/repo',
    ]);
  });

  it('keeps every package.json upgrade when the force reinstall ends with a safety error', async () => {
    const reinstallSafetyError = new Error('other install roots require a manual npm install');
    vi.mocked(forceReinstallDependencies).mockRejectedValueOnce(reinstallSafetyError);

    await expect(
      runUpgradeCommand({
        args: ['--force-reinstall'],
        workingDirectory: '/repo',
      }),
    ).rejects.toBe(reinstallSafetyError);

    expect(upgradePackageJson).toHaveBeenCalledTimes(2);
    const npmRegistry = vi.mocked(upgradePackageJson).mock.calls[0]?.[1];
    expect(upgradePackageJson).toHaveBeenNthCalledWith(1, '/repo/package.json', npmRegistry, upgradeRanges);
    expect(upgradePackageJson).toHaveBeenNthCalledWith(
      2,
      '/repo/packages/app/package.json',
      npmRegistry,
      upgradeRanges,
    );
    expect(forceReinstallDependencies).toHaveBeenCalledTimes(1);
    expect(forceReinstallDependencies).toHaveBeenCalledWith('/repo');
    expect(logger.success).not.toHaveBeenCalled();
  });

  it('allows canonical symlink targets when explicitly requested', async () => {
    vi.mocked(findPackageJsonFiles).mockResolvedValue(['/outside/shared-manifest.json']);

    await runUpgradeCommand({
      args: ['--allow-symlinks'],
      workingDirectory: '/repo',
    });

    expect(findPackageJsonFiles).toHaveBeenCalledWith('/repo', { allowSymlinks: true });
    expect(upgradePackageJson).toHaveBeenCalledTimes(1);
    expect(upgradePackageJson).toHaveBeenCalledWith('/outside/shared-manifest.json', expect.any(Object), upgradeRanges);
  });

  it('stops before processing any files when a symlink is not explicitly allowed', async () => {
    const symlinkError = new Error('Symbolic-link package.json is not allowed');
    vi.mocked(findPackageJsonFiles).mockRejectedValueOnce(symlinkError);

    await expect(runUpgradeCommand({ args: [], workingDirectory: '/repo' })).rejects.toBe(symlinkError);

    expect(findPackageJsonFiles).toHaveBeenCalledWith('/repo', { allowSymlinks: false });
    expect(upgradePackageJson).not.toHaveBeenCalled();
    expect(forceReinstallDependencies).not.toHaveBeenCalled();
    expect(logger.success).not.toHaveBeenCalled();
  });

  it('prints help without discovering or processing files', async () => {
    await runUpgradeCommand({
      args: ['--help'],
      workingDirectory: '/repo',
    });

    expect(logger.info).toHaveBeenCalledWith(getHelpMessage());
    expect(validateNpmVersion).not.toHaveBeenCalled();
    expect(readUpgradeConfig).not.toHaveBeenCalled();
    expect(requireCleanGitWorktree).not.toHaveBeenCalled();
    expect(findPackageJsonFiles).not.toHaveBeenCalled();
    expect(upgradePackageJson).not.toHaveBeenCalled();
    expect(forceReinstallDependencies).not.toHaveBeenCalled();
  });

  it('rejects when no package.json files are found', async () => {
    vi.mocked(findPackageJsonFiles).mockResolvedValue([]);

    await expect(runUpgradeCommand({ args: [], workingDirectory: '/repo' })).rejects.toMatchObject({
      name: NoPackageJsonFilesError.name,
      message: 'No package.json files found.',
    });

    expect(upgradePackageJson).not.toHaveBeenCalled();
    expect(forceReinstallDependencies).not.toHaveBeenCalled();
    expect(logger.success).not.toHaveBeenCalled();
  });

  it('stops processing and does not reinstall when a package.json upgrade fails', async () => {
    const upgradeError = new Error('invalid package.json');
    vi.mocked(upgradePackageJson).mockRejectedValueOnce(upgradeError);

    await expect(runUpgradeCommand({ args: ['--force-reinstall'], workingDirectory: '/repo' })).rejects.toBe(
      upgradeError,
    );

    expect(upgradePackageJson).toHaveBeenCalledTimes(1);
    expect(upgradePackageJson).toHaveBeenCalledWith('/repo/package.json', expect.any(Object), upgradeRanges);
    expect(forceReinstallDependencies).not.toHaveBeenCalled();
    expect(logger.success).not.toHaveBeenCalled();
  });
});
