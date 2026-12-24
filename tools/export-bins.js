// Writes the compiled examples of one board as .bin files, for programming a real board (the NUCLEO's ST-LINK takes a .bin
// copied onto its USB drive). Usage: node tools/export-bins.js [board] [folder]   (default: nucleo -> real-board/nucleo-f411re)
const fs = require('fs'), path = require('path');
const board = process.argv[2] || 'nucleo', out = path.resolve(process.argv[3] || path.join(__dirname, '../real-board/nucleo-f411re'));
const src = fs.readFileSync(path.join(__dirname, '../src/ui/examples-data.js'), 'utf8');
const EXS = new Function(src + ';return EXS')();
fs.mkdirSync(out, { recursive: true });
let n = 0;
for (const e of EXS) {
  if ((e.board || 'bluepill') !== board || !e.b64) continue;
  fs.writeFileSync(path.join(out, e.id + '.bin'), Buffer.from(e.b64, 'base64'));
  n++;
}
console.log(`${n} .bin files written to ${path.relative(process.cwd(), out) || out}`);
