import { parse } from 'semver';
import { runNpmCommand } from './run-npm-command';

export const SUPPORTED_NPM_MAJOR_VERSIONS = [11, 12] as const;

const supportedMajorVersionsMessage = SUPPORTED_NPM_MAJOR_VERSIONS.join(' or ');

export class UnsupportedNpmVersionError extends Error {
  constructor(npmVersion: string) {
    super(
      npmVersion
        ? `Unsupported npm version ${npmVersion}. Supported npm major versions are ${supportedMajorVersionsMessage}.`
        : `Could not determine the npm version. Supported npm major versions are ${supportedMajorVersionsMessage}.`,
    );
    this.name = 'UnsupportedNpmVersionError';
  }
}

export const validateNpmVersion = async (): Promise<string> => {
  const { stdout } = await runNpmCommand(['--version']);
  const npmVersion = stdout.trim();
  const parsedVersion = parse(npmVersion);

  if (!parsedVersion || !SUPPORTED_NPM_MAJOR_VERSIONS.some((major) => major === parsedVersion.major)) {
    throw new UnsupportedNpmVersionError(npmVersion);
  }

  return npmVersion;
};
