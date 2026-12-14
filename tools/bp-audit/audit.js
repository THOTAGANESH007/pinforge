// Blue Pill (STM32F103) "lucky pass" audit, the same method as tools/lpc-audit: takes each Blue Pill example, deletes ONE register
// statement at a time (a clock enable, a pin mode, clearing a flag, waiting for a status bit...), builds it and runs it in the page with the
// example's circuit and the same scripted inputs. A version whose output is still the same as the correct program's is a SURVIVOR: either
// the line really is not needed on the chip either (a reset default), or the simulator is too kind. Survivors are listed for checking
// against RM0008.
// usage: node tools/bp-audit/audit.js [example-filter] [--workers N]      (needs arm-none-eabi-gcc)
// Examples: the ones built from examples-src (one run per source file) and the older ones that only exist in src/ui/examples-data.js
// (their source text is built here the same way).
// Verdicts: DIFF (output differs: the mistake shows)  WARN (same output, but a ⚠ line names the mistake)  NOTE (same output, only a hidden
// note)  SAME (same output, nothing said)  NOTRUN (same output, but the statement never ran in the correct program's run, seen from a
// copy with a marker before every mutated statement: proves nothing; listed with NOTRUN=1)  NOBUILD (does not compile: skipped).
const fs = require('fs'), path = require('path'), cp = require('child_process'), os = require('os');
const ROOT = path.join(__dirname, '../..'), TC = path.join(ROOT, 'toolchain'), WORK = path.join(os.tmpdir(), 'bp-audit');
const END = { pir_motion: 8.03, ds3231_lcd_clock: 3.03, lcd_clock: 3.03 };   // simulated seconds per run (default 2.03)
// a statement that touches a peripheral or core register (struct access, the examples' own address macros, or the header's helpers)
const REG = /\b(RCC|GPIO[A-E]|AFIO|EXTI|USART[1-3]|I2C[12]|SPI[12]|TIM[1-4]|ADC[12]|DMA1|FLASH|PWR|BKP|RTC|IWDG|WWDG|CRC|NVIC|SysTick|SCB|DBGMCU)(->|_[A-Z0-9]+\b)|\bgpio_cfg\s*\(|\bNVIC_\w+\s*\(|\*\s*\(\s*volatile/;

function examples() {
  global.window = global; const txt = fs.readFileSync(path.join(ROOT, 'src/ui/examples-data.js'), 'utf8');
  const EXS = JSON.parse(txt.match(/^const EXS=(\[.*\]);$/m)[1]);
  const meta = require(path.join(ROOT, 'examples-src/examples.json')), seen = new Set(), out = [];
  for (const e of EXS) {
    if (e.board) continue;
    const m = meta.find(x => x.id === e.id);
    if (m) { if (seen.has(m.file)) continue; seen.add(m.file); out.push({ id: e.id, src: fs.readFileSync(path.join(ROOT, 'examples-src', m.file), 'utf8'), file: m.file }); }
    else out.push({ id: e.id, src: e.src, file: '(examples-data.js)' });
  }
  return out;
}

// ---------- statement-deletion mutants (same scanner as tools/lpc-audit)
function mutants(src) {
  // the example's own register macros: #define NAME (*(volatile ... *)0x4...)
  const own = [...src.matchAll(/^\s*#define\s+(\w+)\s+\(?\s*\*\s*\(\s*volatile[^)]*\)\s*\(?\s*0x[0-9a-fA-F]+/gm)].map(m => m[1]);
  const REGX = own.length ? new RegExp(REG.source + '|\\b(' + own.join('|') + ')\\b') : REG;
  let code = src.replace(/\/\*[\s\S]*?\*\//g, m => m.replace(/[^\n]/g, ' ')).replace(/\/\/.*$/gm, m => ' '.repeat(m.length))
    .replace(/"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'/g, m => m[0] + ' '.repeat(m.length - 2) + m[0]);
  // preprocessor lines are not statements
  code = code.replace(/^\s*#.*(\\\n.*)*$/gm, m => m.replace(/[^\n]/g, ' '));
  const out = []; let depth = 0, par = 0, start = 0;
  for (let i = 0; i < code.length; i++) {
    const c = code[i];
    if (c == '(') par++; else if (c == ')') par--;
    else if (par == 0 && (c == '{' || c == '}')) { depth += c == '{' ? 1 : -1; start = i + 1; }
    else if (par == 0 && c == ';') {
      const s = start; start = i + 1;
      if (depth < 1) continue;
      const txt = code.slice(s, i + 1), t = txt.trim();
      if (!REGX.test(t) || /^(static|const|volatile|unsigned|signed|int|char|uint\w*|int\w*|float|double|long|short|return)\b/.test(t)) continue;
      const lead = s + txt.indexOf(t);
      const m = /^(if|while|for)\s*\(/.exec(t);
      let a = lead, b = i + 1;
      if (m) {
        let p = 0, j = lead + t.indexOf('(');
        for (; j < i; j++) { if (code[j] == '(') p++; else if (code[j] == ')' && --p == 0) break; }
        const rest = code.slice(j + 1, i + 1);
        // a wait loop "while (cond);" / "for (...; cond; ...);" is deleted whole; otherwise only the statement the if / while / for controls
        if (rest.trim() == ';') { if (m[1] == 'if') continue; } else { a = j + 1; if (!REGX.test(code.slice(a, b))) continue; }
      } else if (/^else\b/.test(t)) a = lead + 4;
      const line = src.slice(0, lead).split('\n').length, end = src.slice(0, b).split('\n').length;
      out.push({ line, end, a, b, what: src.slice(a, b).trim().replace(/\s+/g, ' '), src: src.slice(0, a) + ' ;' + src.slice(b) });
    }
  }
  return out;
}

// the correct program with a marker in front of every mutated statement: run once, it tells which statements really ran (a line-level
// trace cannot: a line holds the condition of an "if" whose body never runs, and -Os shares code between lines)
function probe(src, ms) {
  let out = src, last = Infinity;
  const idx = ms.map((m, i) => i).sort((x, y) => ms[y].a - ms[x].a);
  for (const i of idx) { const m = ms[i]; if (m.b > last) return null; last = m.a; out = out.slice(0, m.a) + '{ __pf_cov[' + i + '] = 1; ' + out.slice(m.a, m.b) + ' }' + out.slice(m.b); }
  return 'volatile unsigned char __pf_cov[' + Math.max(1, ms.length) + '];\n' + out;
}

function build(src, file) {
  const c = file + '.c', elf = file + '.elf', bin = file + '.bin';
  fs.writeFileSync(c, src);
  try {   // the compile server's flags for target stm32f103
    cp.execFileSync('arm-none-eabi-gcc', ['-mcpu=cortex-m3', '-mthumb', '-Os', '-Wall', '-Wextra', '-nostdlib', '-ffreestanding', '-ffunction-sections', '-fdata-sections',
      '-I', TC, '-T', path.join(TC, 'link.ld'), '-Wl,--gc-sections', path.join(TC, 'startup.c'), c, '-o', elf, '-lgcc'], { stdio: 'pipe' });
    cp.execFileSync('arm-none-eabi-objcopy', ['-O', 'binary', elf, bin]);
  } catch (e) { return null; }
  return fs.readFileSync(bin);
}

// ---------- scripted inputs: every input part of the circuit is used, twice where it can be
// sensor values change at 1.0 s (and back at 1.6 s), so a program that never really reads the sensor again shows it
const CHG = { distance: '37', temperature: '31', humidity: '70', lux: '50', temp: '31', hum: '70', pres: '990', ax: '0.5', gz: '90' };
function script(end) {
  const B = d => 'if(part("btn1")){part("btn1").down=' + d + ';ver++}';
  const SW = 'parts.filter(p=>p.type=="sw").forEach(p=>{p.pos=p.pos?0:1});ver++';
  const KP = k => 'parts.filter(p=>p.type=="kp").forEach(p=>{p.kdown=' + JSON.stringify(k) + '});ver++';
  const SET = back => 'parts.forEach(p=>{if(!p.attrs||p.type=="dso"||p.type=="cro")return;p.__o=p.__o||{};for(const[k,v]of Object.entries(' + JSON.stringify(CHG) +
    '))if(k in p.attrs){if(!(k in p.__o))p.__o[k]=p.attrs[k];p.attrs[k]=' + (back ? 'p.__o[k]' : 'v') + '}});ver++';
  const PIR = 'parts.filter(p=>p.type=="pir").forEach(p=>I2CD.pir.act(p,devOf(p),"motion"))';
  return [[0.6, 'termSend("abcdefgh\\n")'], [0.8, B(true)], [0.9, SW + ';' + KP([5])], [1.0, SET(false) + ';' + KP([])], [1.1, B(false)],
    [1.2, 'if(part("pot1")){part("pot1").val=3000;ver++}'], [1.4, B(true)], [1.5, SW + ';' + KP([10])], [1.6, SET(true) + ';' + KP([])], [1.7, B(false)],
    [1.75, 'if(part("pot1")){part("pot1").val=500;ver++}'], ...(end > 6 ? [[6.2, PIR]] : []), [end, '']];
}

// ---------- worker: runs binaries in the page and returns traces
async function worker(jobs) {
  const { load } = require(path.join(ROOT, 'tests/harness'));
  const T = await load();
  T.ev('setBoard("bluepill")');
  // the page's run loop also stops on wall-clock time; a frozen clock makes each fwTick exactly 10 ms of simulated time, so runs repeat exactly
  T.ev('Object.defineProperty(performance,"now",{value:()=>0,configurable:true})');
  T.ev('window.__dg=[];(()=>{const od=HOST.diag;HOST.diag=(m,n)=>{window.__dg.push((n?"note: ":"")+m);od(m,n)}})()');
  T.ev('Date.now=()=>Date.UTC(2026,0,1,12,0,0)');   // parts that start from the wall clock (DS3231) start from the same time in every run
  const res = [];
  for (const j of jobs) {
    const bin = build(j.src, path.join(WORK, j.key));
    if (!bin) { res.push({ key: j.key, nobuild: true }); continue; }
    T.ev(`stopSim();loadExample(EXS.findIndex(e=>e.id=="${j.ex}"))`);
    T.ev(`(()=>{const im=parseFw(b64("${bin.toString('base64')}"));setFw({name:"m.bin",bytes:im,src:null,dirty:false,used:${bin.length}})})()`);
    T.ev('window.__dg=[];if(part("pot1"))part("pot1").val=1000;doRun();clearInterval(fwTimer)');
    // the correct program: which instructions ran (a statement that never ran cannot show anything)
    const end = END[j.ex] || 2.03;
    for (const [t, js] of script(end)) { for (let i = 0; i < 200000 && T.ev('simT') < t && !T.ev('M.halted'); i++) T.ev('fwTick()'); if (js) T.ev(js); }
    T.ev('draw()');
    res.push({ key: j.key, con: T.ev('$("con").textContent'), dg: T.ev('JSON.stringify(window.__dg.concat(I2CDGL.map(x=>"i2c: "+x.msg)))'), halted: T.ev('M.halted||""'),
      cov: j.n ? (() => { const a = parseInt(cp.execFileSync('arm-none-eabi-nm', [path.join(WORK, j.key + '.elf')]).toString().match(/^([0-9a-f]+) \w __pf_cov$/m)[1], 16) - 0x20000000;
        return JSON.parse(T.ev(`JSON.stringify(Array.from(M.ram.slice(${a},${a + j.n})))`)) })() : null,
      la: T.ev('JSON.stringify(Object.fromEntries(Object.entries(LA).map(([n,a])=>[n,a.map(e=>[+e[0].toFixed(4),e[1]])])))'),
      // the PWM duty the parts see at the end (the edges themselves are in LA)
      pwm: T.ev('JSON.stringify(Object.keys(S).filter(n=>S[n].pw!=null).sort().map(n=>[n,+(+S[n].pw).toFixed(3)]))'),
      cv: T.ev('cv.innerHTML.replace(/\\d+\\.\\d+/g,s=>(+s).toFixed(0))'),
      // memories of the parts (TFT frame buffer, flash / SD contents ...): the drawn picture of a TFT is a canvas, which jsdom does not paint
      mem: T.ev('JSON.stringify(parts.map(p=>{const st=devOf(p)||{},o={};for(const k in st){const v=st[k];if(ArrayBuffer.isView(v)){let h=2166136261;for(let i=0;i<v.length;i++)h=Math.imul(h^v[i],16777619);o[k]=h>>>0}}return[p.id,o]}))') });
    T.ev('stopSim()');
  }
  return res;
}

// ---------- compare a mutant's trace with the reference
function verdict(ref, m) {
  if (m.nobuild) return 'NOBUILD';
  const warns = s => (s.match(/^⚠.*$/gm) || []).join('\n'), plain = s => s.replace(/^⚠.*\n?/gm, '');
  if (m.halted !== ref.halted || plain(m.con) !== plain(ref.con) || m.cv !== ref.cv || m.pwm !== ref.pwm || m.mem !== ref.mem) return 'DIFF';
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
  const exs = examples().filter(e => e.id.includes(filt));
  const jobs = [], meta = {};
  for (const e of exs) {
    const src = e.src;
    jobs.push({ key: e.id + '_ref', ex: e.id, src }, { key: e.id + '_ref2', ex: e.id, src });
    const ms = mutants(src), ps = probe(src, ms);
    if (ps) jobs.push({ key: e.id + '_probe', ex: e.id, src: ps, n: ms.length });
    // a neutral change (one extra instruction at the start of main): must come out SAME, or the comparison is too strict
    jobs.push({ key: e.id + '_nop', ex: e.id, src: src.replace(/int main\s*\(void\)\s*\{/, m => m + ' __asm volatile("nop");') });
    ms.forEach((m, i) => { const key = e.id + '_m' + i; meta[key] = { ex: e.id, i, line: m.line, what: m.what }; jobs.push({ key, ex: e.id, src: m.src }); });
  }
  console.log(exs.length + ' examples, ' + Object.keys(meta).length + ' mutants, ' + W + ' workers');
  if (process.env.LIST) { for (const k in meta) console.log(meta[k].ex + ':' + meta[k].line + '  ' + meta[k].what); process.exit(0); }
  const parts = Array.from({ length: W }, () => []);
  const byEx = {}; jobs.forEach(j => (byEx[j.ex] = byEx[j.ex] || []).push(j));
  Object.values(byEx).sort((a, b) => b.length - a.length).forEach(g => parts.reduce((x, y) => x.length <= y.length ? x : y).push(...g));
  const t0 = Date.now();
  Promise.all(parts.filter(p => p.length).map((p, i) => new Promise((ok, no) => {
    const f = path.join(WORK, 'jobs' + i + '.json'); fs.writeFileSync(f, JSON.stringify(p));
    const c = cp.spawn(process.execPath, [__filename, '--child', f], { stdio: 'inherit' });
    c.on('exit', code => code ? no(new Error('worker ' + i + ' failed')) : ok(JSON.parse(fs.readFileSync(f + '.out', 'utf8'))));
  }))).then(rs => {
    const R = {}; rs.flat().forEach(r => R[r.key] = r);
    fs.writeFileSync(path.join(WORK, 'traces' + (filt ? '-' + filt : '') + '.json'), JSON.stringify(R));
    const count = {}, lines = [];
    for (const e of exs) {
      const ref = R[e.id + '_ref'];
      if (ref.nobuild) { lines.push('!! ' + e.id + ': the correct program does not build'); continue; }
      // warnings caused by the audit's own typing into the Serial Monitor of a program that does not read it are not the program's fault
      const rw = (ref.con.match(/^⚠.*$/gm) || []).filter(w => !/received a character but its receiver is off|not set up to receive/.test(w));
      const pr = R[e.id + '_probe'], ran = pr && !pr.nobuild ? pr.cov : null;
      if (!ran) lines.push('!! ' + e.id + ': no coverage run (the probe version did not build): NOTRUN is not used');
      if (rw.length || ref.halted) lines.push('!! ' + e.id + ': the correct program itself ' + (ref.halted ? 'stops: ' + ref.halted : 'gets warnings: ' + rw.join(' | ').slice(0, 300)));
      if (verdict(ref, R[e.id + '_ref2']) !== 'SAME') lines.push('!! ' + e.id + ': two runs of the correct program differ (comparison not usable)');
      if (verdict(ref, R[e.id + '_nop']) !== 'SAME') lines.push('!! ' + e.id + ': a neutral extra nop changes the output (comparison too strict): ' + verdict(ref, R[e.id + '_nop']));
      for (const key in meta) {
        if (meta[key].ex !== e.id) continue;
        let v = verdict(ref, R[key]);
        // a survivor whose statement never ran in the correct program (its marker in the probe run stayed 0) proves nothing: NOTRUN
        if (v !== 'DIFF' && v !== 'NOBUILD' && ran && !ran[meta[key].i]) v = 'NOTRUN';
        count[v] = (count[v] || 0) + 1;
        if (process.env.ALL || (v !== 'DIFF' && v !== 'NOBUILD' && (v !== 'NOTRUN' || process.env.NOTRUN))) lines.push(v.padEnd(5) + ' ' + e.id + ':' + meta[key].line + '  ' + meta[key].what +
          (v === 'NOTE' || v === 'WARN' ? '   [' + JSON.parse(R[key].dg).filter(d => !JSON.parse(ref.dg).includes(d)).join(' | ').slice(0, 160) + ']' : ''));
      }
    }
    const rep = lines.join('\n') + '\n\n' + Object.entries(count).map(([k, v]) => k + ' ' + v).join(', ') + '   (' + ((Date.now() - t0) / 60000).toFixed(1) + ' min)';
    fs.writeFileSync(path.join(WORK, 'report' + (filt ? '-' + filt : '') + '.txt'), rep); console.log(rep);
  }).catch(e => { console.error(e.message); process.exit(1); });
}
