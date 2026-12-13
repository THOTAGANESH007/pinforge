// LPC1768 "lucky pass" audit: takes each LPC1768 example, deletes ONE register statement at a time (a power bit, a pin select, clearing a
// flag, waiting for a status bit...), builds it and runs it in the page with the example's circuit and the same scripted inputs. A version
// whose output is still the same as the correct program's is a SURVIVOR: either the line really is not needed on the chip either (a reset
// default), or the simulator is too kind. Survivors are listed for checking against UM10360.
// usage: node tools/lpc-audit/audit.js [example-filter] [--workers N]      (needs arm-none-eabi-gcc; ~20-40 min for all examples)
// Verdicts: DIFF (output differs: the mistake shows)  WARN (same output, but a ⚠ line names the mistake)  NOTE (same output, only a hidden
// note)  SAME (same output, nothing said)  NOBUILD (does not compile: skipped).
const fs = require('fs'), path = require('path'), cp = require('child_process'), os = require('os');
const ROOT = path.join(__dirname, '../..'), TC = path.join(ROOT, 'toolchain'), WORK = path.join(os.tmpdir(), 'lpc-audit');
const EXJ = require(path.join(ROOT, 'examples-src/examples.json'));
const END = { lpc_pll100: 1.03, lpc_wdt: 2.63, lpc_rtc: 11.03 };       // simulated seconds per run (default 2.03; lpc_rtc reaches its midnight alarm at 10 s. Not on a round time, so a few cycles
                                                                      // of shift cannot move an event across the end)
const REG = /LPC_|NVIC|SysTick|SCB->/;

// ---------- statement-deletion mutants
function mutants(src) {
  // blank out comments and literals (same length) so the scan sees only code
  let code = src.replace(/\/\*[\s\S]*?\*\//g, m => m.replace(/[^\n]/g, ' ')).replace(/\/\/.*$/gm, m => ' '.repeat(m.length))
    .replace(/"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'/g, m => m[0] + ' '.repeat(m.length - 2) + m[0]);
  const out = []; let depth = 0, par = 0, start = 0;
  for (let i = 0; i < code.length; i++) {
    const c = code[i];
    if (c == '(') par++; else if (c == ')') par--;
    else if (par == 0 && (c == '{' || c == '}')) { depth += c == '{' ? 1 : -1; start = i + 1; }
    else if (par == 0 && c == ';') {
      const s = start; start = i + 1;
      if (depth < 1) continue;
      const txt = code.slice(s, i + 1), t = txt.trim();
      if (!REG.test(t) || /^(static|const|volatile|unsigned|signed|int|char|uint\w*|int\w*|float|double|long|short|return)\b/.test(t)) continue;
      const lead = s + txt.indexOf(t);
      // if / while / for / else: delete only the statement they control; a wait loop "while (cond);" is deleted whole
      const m = /^(if|while|for)\s*\(/.exec(t);
      let a = lead, b = i + 1;
      if (m) {
        let p = 0, j = lead + t.indexOf('(');
        for (; j < i; j++) { if (code[j] == '(') p++; else if (code[j] == ')' && --p == 0) break; }
        const rest = code.slice(j + 1, i + 1);
        if (rest.trim() == ';') { if (m[1] != 'while') continue; } else a = j + 1;
      } else if (/^else\b/.test(t)) a = lead + 4;
      const line = src.slice(0, lead).split('\n').length;
      out.push({ line, what: src.slice(a, b).trim().replace(/\s+/g, ' '), src: src.slice(0, a) + ' ;' + src.slice(b) });
    }
  }
  return out;
}

function build(src, file) {
  const c = file + '.c', elf = file + '.elf', bin = file + '.bin';
  fs.writeFileSync(c, src);
  try {
    cp.execFileSync('arm-none-eabi-gcc', ['-mcpu=cortex-m3', '-mthumb', '-Os', '-Wall', '-Wextra', '-nostdlib', '-ffreestanding', '-ffunction-sections', '-fdata-sections',
      '-I', TC, '-T', path.join(TC, 'lpc17xx.ld'), '-Wl,--gc-sections', path.join(TC, 'lpc17xx_startup.c'), c, '-o', elf, '-lgcc'], { stdio: 'pipe' });
    cp.execFileSync('arm-none-eabi-objcopy', ['-O', 'binary', elf, bin]);
  } catch (e) { return null; }
  return require(path.join(TC, 'lpc-checksum.js')).patch(fs.readFileSync(bin));
}

// ---------- worker: runs binaries in the page and returns traces
async function worker(jobs) {
  const { load } = require(path.join(ROOT, 'tests/harness'));
  const T = await load();
  T.ev('setBoard("lpc1768")');
  // the page's run loop also stops on wall-clock time; a frozen clock makes each fwTick exactly 10 ms of simulated time, so runs repeat exactly
  T.ev('Object.defineProperty(performance,"now",{value:()=>0,configurable:true})');
  T.ev('window.__dg=[];(()=>{const od=HOST.diag;HOST.diag=(m,n)=>{window.__dg.push((n?"note: ":"")+m);od(m,n)}})()');
  const res = [];
  for (const j of jobs) {
    const bin = j.bin ? Buffer.from(j.bin, 'base64') : build(j.src, path.join(WORK, j.key));
    if (!bin) { res.push({ key: j.key, nobuild: true }); continue; }
    T.ev(`stopSim();$('ex').value=EXS.findIndex(e=>e.id=="${j.ex}");$('ex').onchange()`);
    T.ev(`(()=>{const im=parseFw(b64("${bin.toString('base64')}"));setFw({name:"m.bin",bytes:im,src:null,dirty:false,used:${bin.length}})})()`);
    T.ev('window.__dg=[];if(part("pot1"))part("pot1").val=1000;doRun();clearInterval(fwTimer)');
    // scripted inputs: 8 typed characters, the button pressed twice (a program must handle more than one press), the pot turned up then down
    const B = d => 'if(part("btn1")){part("btn1").down=' + d + ';ver++}';
    const end = END[j.ex] || 2.03, ev = [[0.6, 'termSend("abcdefgh\\n")'], [0.8, B(true)], [1.1, B(false)], [1.2, 'if(part("pot1")){part("pot1").val=3000;ver++}'],
      [1.4, B(true)], [1.7, B(false)], [1.75, 'if(part("pot1")){part("pot1").val=500;ver++}'], [end, '']];
    let k = 0;
    for (const [t, js] of ev) { for (let i = 0; i < 200000 && T.ev('simT') < t && !T.ev('M.halted'); i++) T.ev('fwTick()'); if (js) T.ev(js); }
    T.ev('draw()');
    res.push({ key: j.key, con: T.ev('$("con").textContent'), dg: T.ev('JSON.stringify(window.__dg)'), halted: T.ev('M.halted||""'),
      la: T.ev('JSON.stringify(Object.fromEntries(Object.entries(LA).map(([n,a])=>[n,a.map(e=>[+e[0].toFixed(4),e[1]])])))'),
      cv: T.ev('cv.innerHTML.replace(/\\d+\\.\\d+/g,s=>(+s).toFixed(0))') });
    T.ev('stopSim()');
    k++;
  }
  return res;
}

// ---------- compare a mutant's trace with the reference
function verdict(ref, m) {
  if (m.nobuild) return 'NOBUILD';
  const warns = s => (s.match(/^⚠.*$/gm) || []).join('\n'), plain = s => s.replace(/^⚠.*\n?/gm, '');
  if (m.halted !== ref.halted || plain(m.con) !== plain(ref.con) || m.cv !== ref.cv) return 'DIFF';
  const A = JSON.parse(ref.la), B = JSON.parse(m.la);
  const ka = Object.keys(A).filter(n => A[n].length > 1).sort().join(), kb = Object.keys(B).filter(n => B[n].length > 1).sort().join();
  if (ka !== kb) return 'DIFF';
  for (const n in A) { const a = A[n], b = B[n] || []; if (a.length > 1 && (a.length !== b.length || a.some((e, i) => e[1] !== b[i][1] || Math.abs(e[0] - b[i][0]) > 0.002))) return 'DIFF'; }
  if (warns(m.con) !== warns(ref.con)) return 'WARN';
  if (m.dg !== ref.dg) return 'NOTE';
  return 'SAME';
}

if (process.argv[2] === '--child') {
  const jobs = JSON.parse(fs.readFileSync(process.argv[3], 'utf8'));
  worker(jobs).then(r => { fs.writeFileSync(process.argv[3] + '.out', JSON.stringify(r)); process.exit(0); }).catch(e => { console.error(e.stack); process.exit(1); });
} else {
  const args = process.argv.slice(2), wi = args.indexOf('--workers'), W = wi >= 0 ? +args.splice(wi, 2)[1] : 2, filt = args[0] || '';
  fs.mkdirSync(WORK, { recursive: true });
  const exs = EXJ.filter(e => e.id.startsWith('lpc') && e.id.includes(filt));
  const jobs = [], meta = {};
  for (const e of exs) {
    const src = fs.readFileSync(path.join(ROOT, 'examples-src', e.file), 'utf8');
    jobs.push({ key: e.id + '_ref', ex: e.id, src }, { key: e.id + '_ref2', ex: e.id, src });
    // a neutral change (one extra instruction at the start of main): must come out SAME, or the comparison is too strict
    jobs.push({ key: e.id + '_nop', ex: e.id, src: src.replace(/int main\s*\(void\)\s*\{/, m => m + ' __asm volatile("nop");') });
    mutants(src).forEach((m, i) => { const key = e.id + '_m' + i; meta[key] = { ex: e.id, line: m.line, what: m.what }; jobs.push({ key, ex: e.id, src: m.src }); });
  }
  console.log(exs.length + ' examples, ' + Object.keys(meta).length + ' mutants, ' + W + ' workers');
  const parts = Array.from({ length: W }, () => []);
  // keep each example's jobs together in one worker
  const byEx = {}; jobs.forEach(j => (byEx[j.ex] = byEx[j.ex] || []).push(j));
  Object.values(byEx).sort((a, b) => b.length - a.length).forEach(g => parts.reduce((x, y) => x.length <= y.length ? x : y).push(...g));
  const t0 = Date.now();
  Promise.all(parts.filter(p => p.length).map((p, i) => new Promise((ok, no) => {
    const f = path.join(WORK, 'jobs' + i + '.json'); fs.writeFileSync(f, JSON.stringify(p));
    const c = cp.spawn(process.execPath, [__filename, '--child', f], { stdio: 'inherit' });
    c.on('exit', code => code ? no(new Error('worker ' + i + ' failed')) : ok(JSON.parse(fs.readFileSync(f + '.out', 'utf8'))));
  }))).then(rs => {
    const R = {}; rs.flat().forEach(r => R[r.key] = r);
    const count = {}, lines = [];
    for (const e of exs) {
      const ref = R[e.id + '_ref'];
      if (verdict(ref, R[e.id + '_ref2']) !== 'SAME') lines.push('!! ' + e.id + ': two runs of the correct program differ (comparison not usable)');
      if (verdict(ref, R[e.id + '_nop']) !== 'SAME') lines.push('!! ' + e.id + ': a neutral extra nop changes the output (comparison too strict): ' + verdict(ref, R[e.id + '_nop']));
      for (const key in meta) {
        if (meta[key].ex !== e.id) continue;
        const v = verdict(ref, R[key]); count[v] = (count[v] || 0) + 1;
        if (process.env.ALL || (v !== 'DIFF' && v !== 'NOBUILD')) lines.push(v.padEnd(5) + ' ' + e.id + ':' + meta[key].line + '  ' + meta[key].what +
          (v === 'NOTE' ? '   [' + JSON.parse(R[key].dg).filter(d => !JSON.parse(ref.dg).includes(d)).join(' | ').slice(0, 160) + ']' : ''));
      }
    }
    const rep = lines.join('\n') + '\n\n' + Object.entries(count).map(([k, v]) => k + ' ' + v).join(', ') + '   (' + ((Date.now() - t0) / 60000).toFixed(1) + ' min)';
    fs.writeFileSync(path.join(WORK, 'report' + (filt ? '-' + filt : '') + '.txt'), rep); console.log(rep);
  }).catch(e => { console.error(e.message); process.exit(1); });
}
