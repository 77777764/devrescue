import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {resolve} from 'node:path';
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
