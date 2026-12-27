import { SAME_MAJOR_UPGRADE_PACKAGES } from '../config/dependency-upgrade-policy';
import type { PackageUpgradeRanges } from '../config/read-upgrade-config';
import { getLatestPackageVersion, getLatestPackageVersionOfMajor } from '../npm/get-latest-version';
import { createCachedNpmRegistry, type NpmRegistry } from '../npm/npm-registry';
import { logger } from '../utils/logger';
import {
  extractVersionFromReference,
  getMajorVersionFromReference,
  resolveDependencyUpgradeTarget,
} from './dependency-reference';

export type DependencySection = Record<string, string>;

export const upgradeDependencySection = async (
  section: DependencySection | undefined,
  npmRegistry: NpmRegistry = createCachedNpmRegistry(),
  upgradeRanges: PackageUpgradeRanges = new Map(),
): Promise<void> => {
  if (!section) {
    return;
  }

  for (const packageName of Object.keys(section)) {
    const currentReference = section[packageName];
    if (!currentReference) {
      continue;
    }

    const target = resolveDependencyUpgradeTarget(packageName, currentReference);
    if (!target) {
      logger.warn(`Skipping ${packageName} as it does not use a supported npm registry reference`);
      continue;
    }

    if (target.versionReference === '*') {
      logger.warn(`Skipping ${packageName} as it has '*' version`);
      continue;
    }

    const currentVersion = target.versionReference ? extractVersionFromReference(target.versionReference) : undefined;
    const configuredRange = upgradeRanges.get(target.packageName);
    const usesSameMajorPolicy = configuredRange === undefined && SAME_MAJOR_UPGRADE_PACKAGES.has(target.packageName);
    const currentMajor =
      usesSameMajorPolicy && target.versionReference ? getMajorVersionFromReference(target.versionReference) : null;
    const selectsSameMajor = usesSameMajorPolicy && currentMajor !== null;
    const selectionConstraint =
      usesSameMajorPolicy && !selectsSameMajor ? target.versionReference : (currentVersion ?? target.versionReference);
    let selectedVersion: string;
    if (selectsSameMajor) {
      selectedVersion = await getLatestPackageVersionOfMajor(
        target.packageName,
        currentMajor,
        selectionConstraint,
        npmRegistry,
      );
    } else if (configuredRange !== undefined) {
      selectedVersion = await getLatestPackageVersion(
        target.packageName,
        selectionConstraint,
        npmRegistry,
        configuredRange,
      );
    } else {
      selectedVersion = await getLatestPackageVersion(target.packageName, selectionConstraint, npmRegistry);
    }

    if (selectedVersion) {
      section[packageName] = target.formatVersion(selectedVersion);
    }
  }
};
