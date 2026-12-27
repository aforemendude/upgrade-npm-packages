import * as fs from 'fs/promises';
import * as path from 'path';
import { validRange } from 'semver';

export const UPGRADE_CONFIG_FILE_NAME = '.upgrade-npm-packages.config.json';

export type PackageUpgradeRanges = ReadonlyMap<string, string>;

export class InvalidUpgradeConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InvalidUpgradeConfigError';
  }
}

const isFileNotFoundError = (error: unknown): boolean => {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === 'ENOENT';
};

const isJsonObject = (value: unknown): value is Record<string, unknown> => {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
};

export const readUpgradeConfig = async (workingDirectory: string): Promise<PackageUpgradeRanges> => {
  const configPath = path.join(workingDirectory, UPGRADE_CONFIG_FILE_NAME);
  let content: string;

  try {
    content = await fs.readFile(configPath, 'utf-8');
  } catch (error) {
    if (isFileNotFoundError(error)) {
      return new Map();
    }

    throw new InvalidUpgradeConfigError(
      `Unable to read ${configPath}: ${error instanceof Error ? error.message : String(error)}`,
    );
  }

  let parsedConfig: unknown;
  try {
    parsedConfig = JSON.parse(content);
  } catch (error) {
    throw new InvalidUpgradeConfigError(
      `Unable to parse ${configPath}: ${error instanceof Error ? error.message : String(error)}`,
    );
  }

  if (!isJsonObject(parsedConfig)) {
    throw new InvalidUpgradeConfigError(
      `${configPath} must contain a JSON object mapping package names to SemVer ranges.`,
    );
  }

  const upgradeRanges = new Map<string, string>();
  for (const [packageName, versionRange] of Object.entries(parsedConfig)) {
    if (typeof versionRange !== 'string') {
      throw new InvalidUpgradeConfigError(`The SemVer range for ${packageName} in ${configPath} must be a string.`);
    }

    if (validRange(versionRange) === null) {
      throw new InvalidUpgradeConfigError(
        `Invalid npm SemVer range for ${packageName} in ${configPath}: ${JSON.stringify(versionRange)}.`,
      );
    }

    upgradeRanges.set(packageName, versionRange);
  }

  return upgradeRanges;
};
