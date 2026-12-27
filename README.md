# Upgrade NPM Packages

A CLI that recursively finds `package.json` files below the current working directory, updates their `dependencies` and
`devDependencies`, and optionally performs a clean reinstall from the current working directory.

The command skips `node_modules` directories but otherwise walks all subdirectories from the directory where it is run.
Before scanning, it requires the surrounding Git worktree to have no tracked, untracked, or submodule changes so any
tracked manifest damaged by an interrupted write can be restored from Git. Passing `--allow-dirty` bypasses this check.
By default, finding a symbolic-link manifest stops the command before any files are changed. Passing `--allow-symlinks`
opts into processing symbolic-link targets even when they are outside the scanned directory. Canonical target paths are
deduplicated, so a file reached through multiple paths is processed only once.

## Requirements

- Node.js 22.22.2 or newer
- npm 11 or npm 12
- Git, unless the clean-worktree check is bypassed with `--allow-dirty`

Only npm major versions 11 and 12 are supported. The CLI checks the installed npm major version before scanning and
exits with an error for any other major version so incompatible `npm view --json` output cannot cause silent upgrade
failures.

## Installation

Install the published CLI globally from npm:

```bash
npm install --global @aforemendude/upgrade-npm-packages
```

## Usage

Run the command from the directory you want to scan:

```bash
upgrade-npm-packages
```

By default, the CLI only updates discovered `package.json` files. It does not delete lockfiles, delete `node_modules`,
or run `npm install`.

To allow upgrades outside a clean Git worktree:

```bash
upgrade-npm-packages --allow-dirty
```

This bypasses the recovery safety check and permits changes when the worktree is dirty, the current directory is not in
a Git worktree, or Git is unavailable.

To allow symbolic-link manifests:

```bash
upgrade-npm-packages --allow-symlinks
```

This option can modify a symlink target outside the current working directory. Omit it to reject symbolic-link manifests
and exit before changing any files.

To force a clean reinstall after all `package.json` files are updated:

```bash
upgrade-npm-packages --force-reinstall
```

To explicitly disable ANSI colors in output:

```bash
upgrade-npm-packages --no-color
```

The CLI also disables colors when the applicable output stream is not an interactive terminal, and honors the
conventional `NO_COLOR` environment variable when it is set to a non-empty value.

## Configuration

To limit which versions may be selected, create `.upgrade-npm-packages.config.json` in the directory where you run the
command. The file is a JSON object that maps npm package names to version ranges using npm's SemVer range syntax:

```json
{
  "@types/node": ">=22 <23",
  "eslint": "^9.0.0",
  "typescript": ">=5.0.0 <6.0.0"
}
```

Configured ranges limit version selection for both normal dependencies and npm aliases. The selected version must
satisfy the configured range and still pass the normal deprecation and minimum package age checks, including the
seven-day delay for packages outside the `@aforemendude` namespace. As with unconfigured dependencies, the selected
version is written as an exact pin.

The file is optional. Invalid JSON, non-string ranges, and ranges rejected by the npm SemVer parser cause the command to
exit with an error before any `package.json` files are changed.

For each `package.json` file it finds, the tool:

1. Reads `dependencies` and `devDependencies`.
2. Looks up package versions with `npm view <package> versions time --json`.
3. Checks eligible candidate versions with `npm view <package>@<version> deprecated --json` until it finds a
   non-deprecated version.
4. Replaces each eligible dependency reference with an exact version string.
5. Writes the `package.json` with two-space formatting and alphabetically sorted object keys, while preserving the
   matching order of conditional keys in `exports` and `imports`.

Package metadata and version deprecation lookups are cached in memory for the duration of the command, so repeated
dependencies across sections and manifests reuse the same registry results.

When `--force-reinstall` is present, the tool uses the presence of both a discovered `package-lock.json` file and
`node_modules` directory as a heuristic that their containing directory is an install root. It still deletes every
discovered lockfile and `node_modules` directory below the current working directory. If the heuristic identifies the
current working directory as an install root, the tool runs `npm install` there once, regardless of how many
`package.json` files were found. Otherwise, it skips `npm install`.

After cleanup and the possible install, the command exits with an error if the heuristic did not identify the current
working directory as an install root or if it identified other directories that were also cleaned. The error states
where the tool ran `npm install` and identifies every possible install root where it did not run the command.

## Version Selection

- Deprecated candidate versions are excluded from selection. Candidates are checked newest first after age, range,
  prerelease, and same-major filters have been applied.
- Packages in the `@aforemendude` namespace have no minimum required package age. Other packages prefer the newest
  version that was published at least 7 days ago.
- If `.upgrade-npm-packages.config.json` sets a range for a package, the selected version must satisfy that range. The
  configured range replaces the range inferred from the current dependency reference, while the seven-day minimum age
  still applies.
- Normal dependencies ignore prerelease versions. If the current dependency reference contains a prerelease version,
  prerelease versions are also eligible.
- If the current dependency reference contains a SemVer version newer than the latest eligible candidate, that current
  SemVer version is pinned instead of being downgraded. Versions below the current SemVer version are not checked for
  deprecation.
- If the current dependency reference does not contain a complete SemVer version but is a valid SemVer range and the
  package is not configured, the selected version must satisfy that range. If no satisfying non-deprecated version is at
  least 7 days old, the earliest satisfying non-deprecated version is pinned.
- Dependency references set to `*` are skipped.
- Other dependency references are parsed by looking for a SemVer version inside the string. References that do not
  contain a SemVer version and are not valid SemVer ranges do not get downgrade or range protection.
- Version ranges are not preserved; selected versions are written as exact pins. For example, `^1.2.3` can become
  `2.0.0`.

Unless `.upgrade-npm-packages.config.json` sets a range for it, `@types/node` is only upgraded within its current major
version when the current reference contains or can be interpreted as a SemVer major version. Setting `@types/node` in
the configuration file replaces that same-major behavior with the configured range.

Because npm SemVer ranges cannot express "the same major version as the currently installed version," there is no
configuration value equivalent to the default `@types/node` same-major rule. Omitting `@types/node` from the file keeps
that default behavior.

## Failure Behavior

- If the npm version cannot be determined or its major version is not 11 or 12, the command exits before scanning or
  processing any manifests.
- If Git is unavailable, the current directory is not inside a Git worktree, or that worktree has uncommitted changes,
  the command exits before discovering or processing manifests unless `--allow-dirty` is passed.
- If a symbolic-link `package.json` is found without `--allow-symlinks`, the command reports its path and exits before
  processing any manifests.
- If `.upgrade-npm-packages.config.json` cannot be read or parsed, or contains an invalid package range, the command
  exits before processing any manifests.
- If no `package.json` files are found, the command logs an error and exits without changing files.
- If version lookup fails for a dependency, that dependency is skipped.
- If processing a `package.json` fails, the command stops and exits with an error.
- When `--force-reinstall` is present, cleanup or `npm install` failure stops the command and exits with an error.
- After force-reinstall cleanup, the command exits with an actionable error if the current working directory did not
  appear to be an install root or if `npm install` was not run in another cleaned directory that appeared to be one.

## Project Structure

Production code is grouped by responsibility, and tests are colocated with the modules they cover:

```text
src/
├── cli/           argument parsing, help output, command orchestration, and process lifecycle
├── config/        dependency-upgrade policy and configuration loading
├── git/           clean-worktree safety checks
├── npm/           npm command execution, registry access, and version selection
├── package-json/  manifest discovery, dependency-reference parsing, and manifest upgrades
├── reinstall/     reinstall-target discovery, cleanup, and installation
├── utils/         shared filesystem, JSON, and logging utilities
└── index.ts       executable entry point
```

The recursive filesystem search is shared by package discovery and reinstall cleanup. npm output parsing and command
execution are likewise centralized so registry and installation modules do not duplicate subprocess handling.

## Development

Development and the published CLI require Node.js 22.22.2 or newer.

```bash
# Compile TypeScript
npm run build

# Check formatting, reusing cached results
npm run format:check

# Format code with Prettier, reusing cached results
npm run format

# Format code with Prettier and clear cached results
npm run format:nocache

# Run unit tests
npm run test

# Run tests in watch mode
npm run test:watch

# Run an uncached formatting check, build, and tests
npm run verify
```
