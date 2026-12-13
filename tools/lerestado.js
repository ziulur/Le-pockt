// Abre um .lepstate(.gz) enviado pelo botão "Enviar estado do jogo para análise" e desenha as duas telas do DS em PNG.
// uso: node tools/lerestado.js estado.lepstate.gz saida.png
const fs = require('fs'), zlib = require('zlib'), path = require('path');
const { NDS } = require(path.join(__dirname, '../src/cores/nds.js'));
function unpack(txt) {
  return JSON.parse(txt, (k, v) => {
    if (v && typeof v === 'object' && v.__t) { const b = Buffer.from(v.d, 'base64'), u = new Uint8Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); const C = globalThis[v.__t]; return new C(u.buffer); }
    if (v && typeof v === 'object' && v.__n) return Number(v.__n);
    return v;
  });
}
function load(file) {
  let raw = fs.readFileSync(file); if (raw[0] === 0x1F && raw[1] === 0x8B) raw = zlib.gunzipSync(raw);
  let txt = raw.toString('utf8'); if (txt.startsWith('{"lepstate"')) { const w = JSON.parse(txt); txt = zlib.gunzipSync(Buffer.from(w.gz, 'base64')).toString('utf8'); }
  return unpack(txt);
}
function render(st, romFile) {
  const g = new NDS(new Uint8Array(fs.readFileSync(romFile))); g.loadState(st);
  for (let line = 0; line < 192; line++) { const swap = g.io[0][0x304 >> 2] & 0x8000; g.drawEngine(0, line, (swap ? line : line + 192) * 256); g.drawEngine(1, line, (swap ? line + 192 : line) * 256); }
  return { g, px: g.fb };
}
module.exports = { unpack, load, render };
if (require.main === module) {
  const st = load(process.argv[2]); console.log(st.diag || '(sem diagnóstico)');
  const { px } = render(st, path.join(__dirname, '../tests/fixtures/nds-test.nds'));
  const W = 256, H = 384, png = require(path.join(__dirname, 'png.js'));
  fs.writeFileSync(process.argv[3] || 'estado.png', png(W, H, px));
}
