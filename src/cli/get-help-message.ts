import { bin, name } from '../../package.json';
import {
  ALLOW_DIRTY_ARGUMENT,
  ALLOW_SYMLINKS_ARGUMENT,
  FORCE_REINSTALL_ARGUMENT,
  NO_COLOR_ARGUMENT,
} from './parse-cli-arguments';

const commandName = Object.keys(bin)[0] ?? name;

export const getHelpMessage = (): string => {
  return [
    `Usage: ${commandName} [options]`,
    '',
    'Options:',
    `  ${ALLOW_DIRTY_ARGUMENT}      Allow upgrades when the Git worktree has uncommitted changes`,
    `  ${ALLOW_SYMLINKS_ARGUMENT}   Allow symbolic-link manifests, including targets outside the scanned directory`,
    `  ${FORCE_REINSTALL_ARGUMENT}  Refresh package locks and node_modules after upgrading dependencies`,
    `  ${NO_COLOR_ARGUMENT}         Disable ANSI colors in output`,
    '  -h, --help         Show this help message',
  ].join('\n');
};
