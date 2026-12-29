#!/usr/bin/env node
import {parseArgs} from 'node:util';
import {readText, appendSummary} from '../src/files.js';
import {analyze,compare,markdown,limitReport,MAX_BYTES} from '../src/engine.js';
import {copyToClipboard} from '../src/clipboard.js';
const args=process.argv.slice(2), command=args.shift();
process.stdout.on('error', error => {
  if (error.code !== 'EPIPE') process.exitCode = 2;
});
function options(flags, allowed) {
  if (flags.some(flag => !allowed.includes(flag)) || new Set(flags).size !== flags.length)
    throw new Error('Invalid options.');
}
async function input(file) {
  if (process.env.DEVRESCUE_ACTION_PATH) {
    if (!process.env.GITHUB_WORKSPACE || !file || file === '-') throw new Error('Expected workspace file.');
    return readText(file, MAX_BYTES, process.env.GITHUB_WORKSPACE);
  }
  if (file && file !== '-') return readText(file, MAX_BYTES);
  if (process.stdin.isTTY) throw new Error('Provide a log file or pipe input.');
  const chunks = [];
  let size = 0;
  for await (const chunk of process.stdin) {
    size += chunk.length;
    if (size > MAX_BYTES) throw new Error('Log exceeds 2 MiB.');
    chunks.push(chunk);
  }
  return new TextDecoder('utf-8', {fatal:true}).decode(Buffer.concat(chunks));
}
try {
  if(command==='--version') console.log('0.1.0');
  else if(!command||['--help','help','-h'].includes(command)) {
    console.log(`DevRescue 0.1.0 — local troubleshooting, no paid API\n\nUsage:\n  devrescue analyze <log|-> [--json|--markdown] [--fail-on-findings] [--top <N>] [--copy]\n  devrescue compare <before.log> <after.log>\n  devrescue doctor [directory] [--json] [--json-version 1|2]\n  devrescue fix [directory] [--json-version 1|2 | --apply ignore-env]\n\nUTF-8 text only. 2 MiB, 60,000 lines, 16,384 UTF-16 units per line, 200 findings. Exit 0 success, 1 threshold, 2 invalid input or operation.\nCompare reads original logs. Omitted paths are matched privately.\nDoctor and fix previews keep the original JSON by default. Use --json-version 2 for an append preview without the existing file contents.\nOnly fix --apply ignore-env writes the change after validating the current file. No log-derived commands are executed.\nRedaction is best effort. Review reports before sharing.`);
  } else if(command==='analyze') {
    const file=args[0] && !args[0].startsWith('--') ? args.shift() : null;
    let top;
    const flags=[];
    for (let i=0;i<args.length;i++) {
      const arg=args[i];
      if (arg==='--top' || arg.startsWith('--top=')) {
        if (top!==undefined) throw new Error('Duplicate --top.');
        const value=arg==='--top' ? args[++i] : arg.slice('--top='.length);
        if (!/^\d+$/.test(value ?? '') || Number(value)<1) throw new Error('--top expects a positive integer.');
        top=Number(value);
      } else flags.push(arg);
    }
    options(flags, ['--json','--markdown','--fail-on-findings','--copy']);
    if(flags.includes('--json') && flags.includes('--markdown')) throw new Error('Conflicting formats.');
    const full=analyze(await input(file));
    const report=top===undefined ? full : limitReport(full, top);
    const output=flags.includes('--json')?JSON.stringify(report,null,2):markdown(report);
    console.log(output);
    if (flags.includes('--copy')) {
      try { copyToClipboard(output+'\n'); }
      catch { console.error('DevRescue: could not copy to the clipboard (no pbcopy/clip/wl-copy/xclip/xsel available).'); process.exitCode=2; }
    }
    if(process.env.GITHUB_STEP_SUMMARY)await appendSummary(process.env.GITHUB_STEP_SUMMARY,markdown(report)+'\n');
    if(flags.includes('--fail-on-findings')&&full.findings.length&&process.exitCode!==2)process.exitCode=1;
  } else if(command==='compare') {
    if(args.length!==2 || args.some(x=>x.startsWith('--')) || args.every(x=>x==='-'))throw new Error('Provide two log paths.');
    console.log(JSON.stringify(compare(analyze(await input(args[0])),analyze(await input(args[1]))),null,2));
  } else if(command==='doctor'||command==='fix') {
    const dir=args[0]&&!args[0].startsWith('--')?args.shift():'.';
    const {values, tokens}=parseArgs({args,options: {
      'json-version':{type:'string'},
      ...(command==='doctor'?{json:{type:'boolean'}}:{apply:{type:'string'}}),
    },tokens:true});
    options(tokens.map(token=>token.name), ['json-version','json','apply']);
    const version=values['json-version'] ?? '1';
    if (!['1','2'].includes(version) || (values.apply!==undefined &&
      (values.apply!=='ignore-env' || values['json-version']!==undefined))) throw new Error('Unsupported fix or JSON version.');
    const {doctor,previewPatch,applyPatch}=await import('../src/doctor.js');
    const report=await doctor(dir);
    if (values.apply) {
      const patch=report.patches.find(p=>p.id===values.apply);
      if (!patch) throw new Error('No eligible patch.');
      console.log(JSON.stringify(await applyPatch(report.root,patch)));
    } else {
      const preview=command==='doctor'?report:{message:'Preview only. Review before applying.',patches:report.patches};
      const output=version==='2'?{schemaVersion:2,...preview,patches:preview.patches.map(previewPatch)}:preview;
      console.log(JSON.stringify(output,null,2));
    }
  } else throw new Error('Unknown command.');
} catch {
  console.error('DevRescue: invalid options, unavailable file or invalid input. See --help.');
  process.exitCode=2;
}
