import {spawnSync} from 'node:child_process';

// Native clipboard commands only; no shell, so report text is never executed.
export function clipboardCommands(platform = process.platform, env = process.env) {
  if (platform === 'darwin') return [['pbcopy', []]];
  if (platform === 'win32') return [['clip', []]];
  const linux = env.WAYLAND_DISPLAY
    ? [['wl-copy', []], ['xclip', ['-selection', 'clipboard']], ['xsel', ['--clipboard', '--input']]]
    : [['xclip', ['-selection', 'clipboard']], ['xsel', ['--clipboard', '--input']], ['wl-copy', []]];
  return linux;
}

export function copyToClipboard(text, {platform = process.platform, env = process.env, run = spawnSync} = {}) {
  for (const [command, args] of clipboardCommands(platform, env)) {
    const result = run(command, args, {input: text, encoding: 'utf8'});
    if (!result.error && result.status === 0) return command;
  }
  throw new Error('No working clipboard command found (tried pbcopy, clip, wl-copy, xclip, xsel).');
}
