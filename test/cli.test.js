import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtempSync, readFileSync, writeFileSync, chmodSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join, resolve} from 'node:path';
import {analyze, limitReport, markdown} from '../src/engine.js';
import {clipboardCommands, copyToClipboard} from '../src/clipboard.js';

function cli(args, input, env = {}) {
  return spawnSync(process.execPath, [resolve('bin/devrescue.js'), ...args], {
    input, encoding: 'utf8', timeout: 5000,
    env: {...process.env, GITHUB_STEP_SUMMARY: '', DEVRESCUE_ACTION_PATH: '', ...env},
  });
}
const log = 'EADDRINUSE\nEADDRINUSE\nENOSPC\nOOMKilled\n';

test('--top keeps highest-occurrence groups and counts the hidden ones', () => {
  const limited = limitReport(analyze(log), 2);
  assert.deepEqual(limited.findings.map(f => f.id), ['port', 'disk']);
  assert.equal(limited.hiddenFindings, 1);
  assert.match(markdown(limited), /1 more grouped finding\(s\) hidden by --top/);
  assert.throws(() => limitReport(analyze(log), 0), /positive integer/);
});

test('CLI --top <N> and --top=<N> limit output; invalid values exit 2', () => {
  const run = cli(['analyze', '-', '--top', '1'], log);
  assert.equal(run.status, 0, run.stderr);
  assert.match(run.stdout, /Port is already occupied/);
  assert.doesNotMatch(run.stdout, /Disk space/);
  assert.match(run.stdout, /2 more grouped finding/);
  const json = cli(['analyze', '-', '--top=2', '--json'], log);
  assert.equal(JSON.parse(json.stdout).hiddenFindings, 1);
  for (const bad of [['--top', '0'], ['--top', '-1'], ['--top', 'two'], ['--top'], ['--top', '1', '--top', '2']]) {
    assert.equal(cli(['analyze', '-', ...bad], log).status, 2, bad.join(' '));
  }
});

test('clipboard commands are native per platform, wl-copy first on Wayland', () => {
  assert.deepEqual(clipboardCommands('darwin', {}), [['pbcopy', []]]);
  assert.deepEqual(clipboardCommands('win32', {}), [['clip', []]]);
  assert.equal(clipboardCommands('linux', {WAYLAND_DISPLAY: 'wayland-1'})[0][0], 'wl-copy');
  assert.equal(clipboardCommands('linux', {})[0][0], 'xclip');
});

test('copyToClipboard falls through to the next command and throws if none work', () => {
  const seen = [];
  const run = (command, args, opts) => {
    seen.push([command, opts.input]);
    return command === 'xclip' ? {error: new Error('missing')} : {status: 0};
  };
  assert.equal(copyToClipboard('summary', {platform: 'linux', env: {}, run}), 'xsel');
  assert.deepEqual(seen.map(s => s[0]), ['xclip', 'xsel']);
  assert.throws(
    () => copyToClipboard('x', {platform: 'linux', env: {}, run: () => ({status: 1})}),
    /No working clipboard command/,
  );
});

test('CLI --copy sends the formatted summary to the clipboard command', t => {
  const dir = mkdtempSync(join(tmpdir(), 'devrescue-copy-'));
  t.after(() => rmSync(dir, {recursive: true, force: true}));
  const sink = join(dir, 'copied.txt');
  const fake = join(dir, 'xclip');
  writeFileSync(fake, `#!/bin/sh\ncat > ${JSON.stringify(sink)}\n`);
  chmodSync(fake, 0o755);
  const run = cli(['analyze', '-', '--top', '1', '--copy'], log, {
    PATH: `${dir}:${process.env.PATH}`, WAYLAND_DISPLAY: '',
  });
  assert.equal(run.status, 0, run.stderr);
  const copied = readFileSync(sink, 'utf8');
  assert.match(copied, /# DevRescue report/);
  assert.match(copied, /Port is already occupied/);
  assert.match(copied, /2 more grouped finding/);
});
