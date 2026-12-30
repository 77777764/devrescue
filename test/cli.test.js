import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {existsSync, linkSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join, resolve} from 'node:path';
import {analyze, limitReport, markdown} from '../src/engine.js';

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

test('--no-color and NO_COLOR keep output free of ANSI escapes from the input log', () => {
  const colored = '\x1b[31mEADDRINUSE\x1b[0m\n\x1b]8;;https://example.com\x07link\x1b]8;;\x07 ENOSPC\n';
  for (const [args, env] of [
    [['analyze', '-', '--no-color'], {}],
    [['analyze', '-'], {NO_COLOR: '1'}],
    [['analyze', '-'], {}],
  ]) {
    const run = cli(args, colored, env);
    assert.equal(run.status, 0, run.stderr);
    assert.ok(!run.stdout.includes('\x1b'), JSON.stringify(args));
    assert.match(run.stdout, /Port is already occupied/);
  }
  assert.equal(cli(['analyze', '-', '--no-color', '--no-color'], log).status, 2);
  const compared = cli(['compare', '-', '-', '--no-color'], colored);
  assert.equal(compared.status, 2); // two stdin inputs stay invalid, flag or not
  assert.match(cli(['--help'], '').stdout, /--no-color/);
});

test('piped stdin works with no file, -, --stdin, and bare devrescue', () => {
  for (const args of [
    ['analyze'], ['analyze', '-'], ['analyze', '--stdin'], ['analyze', '-', '--stdin'],
    [], ['-'], ['--stdin'],
  ]) {
    const run = cli(args, log);
    assert.equal(run.status, 0, `${args.join(' ') || '(bare)'}: ${run.stderr}`);
    assert.match(run.stdout, /Port is already occupied/, args.join(' '));
  }
  const json = cli(['analyze', '--stdin', '--json'], log);
  assert.equal(json.status, 0, json.stderr);
  assert.equal(JSON.parse(json.stdout).findings[0].id, 'port');
});

test('--stdin rejects a log file and duplicate flags; help documents piping', () => {
  assert.equal(cli(['analyze', 'examples/build.log', '--stdin'], log).status, 2);
  assert.equal(cli(['analyze', '--stdin', '--stdin'], log).status, 2);
  const help = cli(['--help'], '');
  assert.equal(help.status, 0);
  assert.match(help.stdout, /analyze \[log\|-\] \[--stdin\]/);
  assert.match(help.stdout, /npm test 2>&1 \| devrescue/);
  assert.equal(cli([], '').stdout, help.stdout);
});

test('--output writes the report it would print, creating parent directories', t => {
  const dir = mkdtempSync(join(tmpdir(), 'devrescue-output-'));
  t.after(() => rmSync(dir, {recursive: true, force: true}));
  for (const format of [[], ['--json'], ['--format', 'sarif']]) {
    const file = join(dir, 'nested', format.join('') || 'markdown', 'report');
    const run = cli(['analyze', '-', ...format, '--output', file], log);
    assert.equal(run.status, 0, run.stderr);
    assert.equal(run.stdout, '');
    assert.equal(run.stderr, `DevRescue: report written to ${file}\n`);
    assert.equal(readFileSync(file, 'utf8'), cli(['analyze', '-', ...format], log).stdout);
  }
  const old = join(dir, 'old.md');
  writeFileSync(old, 'existing report');
  assert.equal(cli(['analyze', '-', '--output', old], log).status, 2);
  assert.equal(readFileSync(old, 'utf8'), 'existing report');

  const threshold = join(dir, 'threshold.md');
  const run = cli(['analyze', '-', '--output', threshold, '--fail-on-findings'], log);
  assert.equal(run.status, 1, run.stderr);
  assert.equal(readFileSync(threshold, 'utf8'), cli(['analyze', '-'], log).stdout);
});

test('--output refuses links, the input log and unsafe paths without writing', t => {
  const dir = mkdtempSync(join(tmpdir(), 'devrescue-output-'));
  t.after(() => rmSync(dir, {recursive: true, force: true}));
  const kept = join(dir, 'kept.md'), source = join(dir, 'build.log');
  writeFileSync(kept, 'kept\n');
  writeFileSync(source, log);
  linkSync(kept, join(dir, 'hard.md'));
  const bad = [
    [source, '--output', source], ['-', '--output', join(dir, 'hard.md')],
    ['-', '--output', `${dir}/new/`], ['-', '--output', `${dir}/new/../up.md`], ['-', '--output='],
    ['-', '--output'], ['-', '--output', join(dir, 'a.md'), '--output', join(dir, 'b.md')],
  ];
  if (process.platform !== 'win32') { // symlink privileges vary on Windows
    symlinkSync(kept, join(dir, 'link.md'));
    symlinkSync(dir, join(dir, 'link'));
    bad.push(['-', '--output', join(dir, 'link.md')], ['-', '--output', join(dir, 'link', 'new', 'report.md')]);
  }
  for (const args of bad) {
    const run = cli(['analyze', ...args], log);
    assert.equal(run.status, 2, args.join(' '));
    assert.equal(run.stdout, '', args.join(' '));
  }
  assert.equal(readFileSync(kept, 'utf8'), 'kept\n');
  assert.equal(readFileSync(source, 'utf8'), log);
  for (const name of ['new', 'up.md', 'a.md', 'b.md']) assert.ok(!existsSync(join(dir, name)), name);
});

test('the Action keeps --output inside GITHUB_WORKSPACE', t => {
  const dir = mkdtempSync(join(tmpdir(), 'devrescue-output-'));
  t.after(() => rmSync(dir, {recursive: true, force: true}));
  const workspace = join(dir, 'workspace');
  mkdirSync(workspace);
  writeFileSync(join(workspace, 'build.log'), log);
  const env = {DEVRESCUE_ACTION_PATH: process.cwd(), GITHUB_WORKSPACE: workspace};
  const run = cli(['analyze', 'build.log', '--output', 'reports/devrescue.md'], undefined, env);
  assert.equal(run.status, 0, run.stderr);
  assert.match(readFileSync(join(workspace, 'reports', 'devrescue.md'), 'utf8'), /Port is already occupied/);
  for (const output of ['../outside.md', join(dir, 'outside.md'), 'build.log'])
    assert.equal(cli(['analyze', 'build.log', '--output', output], undefined, env).status, 2, output);
  assert.ok(!existsSync(join(dir, 'outside.md')));
  assert.equal(readFileSync(join(workspace, 'build.log'), 'utf8'), log);
});
