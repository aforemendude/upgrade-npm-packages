# Upgrade NPM Packages

A CLI that recursively upgrades `dependencies` and `devDependencies` in `package.json` files below the current
directory. It can also perform a clean reinstall.

## Requirements

- Node.js 22.22.2 or newer
- npm 11 or 12
- Git, unless `--allow-dirty` is used

The CLI validates the npm version before scanning and rejects unsupported major versions.

## Installation

```bash
npm install --global @aforemendude/upgrade-npm-packages
```

## Usage

Run from the directory you want to scan:

```bash
upgrade-npm-packages [options]
```

The CLI searches all subdirectories except `node_modules`. By default, it updates only discovered `package.json` files;
lockfiles, `node_modules`, and installed packages remain unchanged.

| Option              | Behavior                                                                                                                                        |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `--allow-dirty`     | Skip the clean Git worktree check. Allows a dirty worktree, a directory outside Git, or a missing Git installation.                             |
| `--allow-symlinks`  | Process symbolic-link manifests, including targets outside the scanned directory. Canonical target paths are deduplicated.                      |
| `--force-reinstall` | Delete discovered `package-lock.json` files and `node_modules` directories, then run `npm install` if the current directory is an install root. |
| `--no-color`        | Disable ANSI colors. Colors are also disabled for non-interactive output and when `NO_COLOR` is non-empty.                                      |
| `-h`, `--help`      | Show help.                                                                                                                                      |

Without `--allow-symlinks`, finding a symbolic-link manifest stops the command before any file is changed.

### Clean reinstall

The CLI treats any directory containing both a discovered `package-lock.json` and a `node_modules` directory as an
install root. With `--force-reinstall`, it deletes every discovered lockfile and `node_modules` directory, then runs
`npm install` once in the current directory only if that directory is an install root.

The command exits with an error if cleanup or `npm install` fails, if the current directory is not an install root, or
if other cleaned directories are install roots. When such directories exist, the error lists every install root where
`npm install` was not run.

## Configuration

Create `.upgrade-npm-packages.config.json` in the directory where you run the command. The file is optional and maps
package names to npm SemVer ranges:

```json
{
  "@types/node": ">=22 <23",
  "eslint": "^9.0.0",
  "typescript": ">=5.0.0 <6.0.0"
}
```

Configured ranges apply to regular dependencies and npm aliases, replacing the range inferred from the existing
reference. Candidates must still be non-deprecated, satisfy the range, and meet the minimum-age rule; selected versions
are written as exact pins. The file must contain a JSON object whose values are valid SemVer range strings; otherwise,
the command exits before changing manifests.

## Upgrade process

Before scanning, the CLI checks the npm version and, unless `--allow-dirty` is passed, requires a clean Git worktree
with no tracked, untracked, or submodule changes. This lets an interrupted manifest write be restored from Git.

The CLI then finds every `package.json` below the current directory, skips `node_modules`, and updates its
`dependencies` and `devDependencies`. For each dependency, it:

1. Fetches versions and publish times with `npm view <package> versions time --json`.
2. Applies the rules below, checking candidate versions for deprecation with
   `npm view <package>@<version> deprecated --json`.
3. Writes the selected version as an exact pin.

Manifests are saved with two-space indentation and alphabetically sorted keys, while conditional key order in `exports`
and `imports` is preserved. Registry metadata and deprecation results are cached for the duration of the run. Version
lookup failures skip only the affected dependency; other manifest-processing errors stop the command. If no manifests
are found, the command exits with an error.

## Version selection

- Deprecated versions are excluded. Packages in the `@aforemendude` namespace have no minimum age. Other candidates must
  be at least 7 days old, except for the unconfigured range fallback below.
- Prereleases are ignored unless the current reference contains a prerelease.
- Unless configured, `@types/node` upgrades within its current major version when one can be inferred from its
  reference.
- When a reference contains a SemVer version newer than every eligible candidate, that version is pinned instead of
  downgraded. Versions below it are not checked for deprecation.
- For an unconfigured dependency whose reference is a valid SemVer range without a complete version, upgrades must
  satisfy that range. If no satisfying non-deprecated version is at least 7 days old, the earliest satisfying
  non-deprecated version is pinned.
- References set to `*` are skipped. Other references that contain neither a SemVer version nor a valid range receive no
  downgrade or range protection.
- Version ranges are not preserved; selected versions are exact pins. For example, `^1.2.3` can become `2.0.0`.

## Project Structure

Production code is grouped by responsibility, and tests are colocated with the modules they cover:

```text
src/
├── cli/           argument parsing, help output, orchestration, and process lifecycle
├── config/        dependency-upgrade policy and configuration loading
├── git/           clean-worktree safety checks
├── npm/           npm command execution, registry access, and version selection
├── package-json/  manifest discovery, dependency-reference parsing, and manifest upgrades
├── reinstall/     reinstall-target discovery, cleanup, and installation
├── utils/         shared filesystem, JSON, and logging utilities
└── index.ts       executable entry point
```

## Development

```bash
npm run build             # Compile TypeScript
npm run format:check      # Check formatting with cache
npm run format            # Format code with cache
npm run format:nocache    # Format code without cache
npm run test              # Run unit tests
npm run test:watch        # Run tests in watch mode
npm run verify            # Check formatting without cache, build, and test
```
