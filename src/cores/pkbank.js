// ===== Banco de Pokémon: lê e grava Pokémon nas caixas do PC dentro do save =====
// 3ª geração (Ruby, Sapphire, Emerald, FireRed, LeafGreen) e 4ª geração (Diamond, Pearl, Platinum, HeartGold, SoulSilver).
// Segurança: só mexe num save cujas assinaturas (checksums) conferem com o formato esperado; se não conferir, não altera nada.
const PKBank = (() => {
  const ORD = ['GAEM', 'GAME', 'GEAM', 'GEMA', 'GMAE', 'GMEA', 'AGEM', 'AGME', 'AEGM', 'AEMG', 'AMGE', 'AMEG', 'EGAM', 'EGMA', 'EAGM', 'EAMG', 'EMGA', 'EMAG', 'MGAE', 'MGEA', 'MAGE', 'MAEG', 'MEGA', 'MEAG'];
  const u16 = (d, o) => d[o] | (d[o + 1] << 8), u32 = (d, o) => (d[o] | (d[o + 1] << 8) | (d[o + 2] << 16) | (d[o + 3] << 24)) >>> 0;
  const w16 = (d, o, v) => { d[o] = v & 255; d[o + 1] = (v >>> 8) & 255; }, w32 = (d, o, v) => { d[o] = v & 255; d[o + 1] = (v >>> 8) & 255; d[o + 2] = (v >>> 16) & 255; d[o + 3] = (v >>> 24) & 255; };
  const empty = (d, o, n) => { for (let i = 0; i < n; i++) if (d[o + i]) return false; return true; };

  // ---------- 3ª geração ----------
  const G3_SIZES = [3884, 3968, 3968, 3968, 3848, 3968, 3968, 3968, 3968, 3968, 3968, 3968, 3968, 2000];
  const g3sum = (d, o, n) => { let s = 0; for (let i = 0; i < n; i += 4) s = (s + u32(d, o + i)) >>> 0; return ((s >>> 16) + (s & 0xFFFF)) & 0xFFFF; };
  function g3slot(sav) { // escolhe o bloco ativo (A ou B) e confere as 14 seções
    let best = null;
    for (const base of [0, 0xE000]) {
      const map = new Array(14).fill(-1); let idx = -1, ok = true;
      for (let s = 0; s < 14; s++) {
        const o = base + s * 0x1000;
        if (o + 0x1000 > sav.length || u32(sav, o + 0xFF8) !== 0x08012025) { ok = false; break; }
        const id = u16(sav, o + 0xFF4); if (id > 13 || map[id] >= 0) { ok = false; break; }
        if (u16(sav, o + 0xFF6) !== g3sum(sav, o, G3_SIZES[id])) { ok = false; break; }
        map[id] = o; idx = u32(sav, o + 0xFFC);
      }
      if (ok && (!best || idx > best.idx)) best = { base, map, idx };
    }
    return best;
  }
  function g3pc(sav, slot) { // junta as seções 5..13 (caixas do PC)
    const pc = new Uint8Array(33744); let p = 0;
    for (let id = 5; id <= 13; id++) { pc.set(sav.subarray(slot.map[id], slot.map[id] + G3_SIZES[id]), p); p += G3_SIZES[id]; }
    return pc;
  }
  function g3store(sav, slot, pc) { // devolve as caixas às seções e recalcula as assinaturas
    let p = 0;
    for (let id = 5; id <= 13; id++) { const o = slot.map[id]; sav.set(pc.subarray(p, p + G3_SIZES[id]), o); p += G3_SIZES[id]; w16(sav, o + 0xFF6, g3sum(sav, o, G3_SIZES[id])); }
  }
  function g3decode(raw) {
    const pid = u32(raw, 0), key = (pid ^ u32(raw, 4)) >>> 0, dec = new Uint8Array(48);
    for (let i = 0; i < 48; i += 4) w32(dec, i, u32(raw, 0x20 + i) ^ key);
    let sum = 0; for (let i = 0; i < 48; i += 2) sum = (sum + u16(dec, i)) & 0xFFFF;
    const ord = ORD[pid % 24], at = (c) => ord.indexOf(c) * 12;
    const species = u16(dec, at('G')), exp = u32(dec, at('G') + 4), ivw = u32(dec, at('M') + 4), egg = (ivw >>> 30) & 1;
    return { species, exp, egg, ok: sum === u16(raw, 0x1C), nick: g3text(raw, 8, 10), ot: g3text(raw, 0x14, 7), pid };
  }
  function g3text(d, o, n) {
    let s = '';
    for (let i = 0; i < n; i++) { const c = d[o + i]; if (c === 0xFF) break;
      s += c >= 0xBB && c <= 0xD4 ? String.fromCharCode(65 + c - 0xBB) : c >= 0xD5 && c <= 0xEE ? String.fromCharCode(97 + c - 0xD5) : c >= 0xA1 && c <= 0xAA ? String(c - 0xA1) : c === 0 ? ' ' : c === 0xAB ? '!' : c === 0xAC ? '?' : c === 0xAD ? '.' : c === 0xAE ? '-' : c === 0xB5 ? '♂' : c === 0xB6 ? '♀' : c === 0xB8 ? ',' : '·'; }
    return s.trim();
  }

  // ---------- 4ª geração ----------
  const G4 = [ // layouts (deslocamentos dentro de cada metade de 0x40000)
    { name: 'Diamond/Pearl', gen: 0, genSize: 0xC100, sto: 0xC100, stoSize: 0x121E0, box: 0xC104, stride: 0xFF0 },
    { name: 'Platinum', gen: 0, genSize: 0xCF2C, sto: 0xCF2C, stoSize: 0x121E4, box: 0xCF30, stride: 0xFF0 },
    { name: 'HeartGold/SoulSilver', gen: 0, genSize: 0xF628, sto: 0xF700, stoSize: 0x12310, box: 0xF700, stride: 0x1000 },
  ];
  const crc16ccitt = (d, o, n) => { let c = 0xFFFF; for (let i = 0; i < n; i++) { c ^= d[o + i] << 8; for (let j = 0; j < 8; j++) c = c & 0x8000 ? ((c << 1) ^ 0x1021) & 0xFFFF : (c << 1) & 0xFFFF; } return c; };
  const blockOk = (sav, o, size) => o + size <= sav.length && u16(sav, o + size - 2) === crc16ccitt(sav, o, size - 0x14);
  function g4find(sav) {
    for (const L of G4) {
      const parts = [0, 0x40000].filter((b) => blockOk(sav, b + L.sto, L.stoSize));
      if (!parts.length) continue;
      // metade mais nova: maior contador no rodapé do bloco de caixas
      let best = parts[0];
      for (const b of parts) { const f = b + L.sto + L.stoSize - 0x14, fb = best + L.sto + L.stoSize - 0x14; if (u32(sav, f) > u32(sav, fb) || (u32(sav, f) === u32(sav, fb) && u32(sav, f + 4) > u32(sav, fb + 4))) best = b; }
      return { L, base: best, parts };
    }
    return null;
  }
  const lcg = (s) => (Math.imul(s, 0x41C64E6D) + 0x6073) >>> 0;
  function g4crypt(raw) { // descriptografa (ou criptografa: é simétrico) os 128 bytes depois do cabeçalho, sem embaralhar
    const out = raw.slice(); let seed = u16(raw, 6);
    for (let i = 8; i < 136; i += 2) { seed = lcg(seed); w16(out, i, u16(raw, i) ^ (seed >>> 16)); }
    return out;
  }
  function g4decode(raw) {
    const pid = u32(raw, 0), dec = g4crypt(raw), sv = ((pid & 0x3E000) >>> 13) % 24, ord = ORD[sv].replace(/G/g, 'A0').replace(/A(?!0)/g, 'B').replace(/E/g, 'C').replace(/M/g, 'D').replace(/A0/g, 'A');
    let sum = 0; for (let i = 8; i < 136; i += 2) sum = (sum + u16(dec, i)) & 0xFFFF;
    const blk = (c) => 8 + ord.indexOf(c) * 32;
    const a = blk('A'), b = blk('B'), c = blk('C');
    const species = u16(dec, a), exp = u32(dec, a + 8), ivw = u32(dec, b + 0x10), egg = (ivw >>> 30) & 1;
    let nick = ''; for (let i = 0; i < 11; i++) { const ch = u16(dec, c + i * 2); if (ch === 0xFFFF) break; nick += g4char(ch); }
    return { species, exp, egg, ok: sum === u16(raw, 6), nick: nick.trim(), pid };
  }
  function g4char(ch) {
    if (ch >= 0x121 && ch <= 0x12A) return String(ch - 0x121);
    if (ch >= 0x12B && ch <= 0x144) return String.fromCharCode(65 + ch - 0x12B);
    if (ch >= 0x145 && ch <= 0x15E) return String.fromCharCode(97 + ch - 0x145);
    if (ch === 0x1DE) return ' '; if (ch === 0x1AB) return '!'; if (ch === 0x1AC) return '?'; if (ch === 0x1AE) return '.'; if (ch === 0x1BE) return '-'; if (ch === 0x1BB) return '♂'; if (ch === 0x1BC) return '♀';
    return '·';
  }

  // ---------- interface comum ----------
  function open(save) {
    if (!save) return null;
    const sav = save.slice();
    const s3 = sav.length >= 0x1C000 ? g3slot(sav) : null;
    if (s3) {
      const pc = g3pc(sav, s3), list = [];
      for (let i = 0; i < 420; i++) { const o = 4 + i * 80; if (empty(pc, o, 80)) continue; const raw = pc.slice(o, o + 80), d = g3decode(raw); list.push(Object.assign({ box: (i / 30 | 0) + 1, slot: i % 30 + 1, i, raw }, d)); }
      return { gen: 3, game: '3ª geração (GBA)', sav, list,
        take(i) { const o = 4 + i * 80, raw = pc.slice(o, o + 80); pc.fill(0, o, o + 80); g3store(sav, s3, pc); return raw; },
        put(raw) { for (let i = 0; i < 420; i++) { const o = 4 + i * 80; if (empty(pc, o, 80)) { pc.set(raw.subarray(0, 80), o); g3store(sav, s3, pc); return { box: (i / 30 | 0) + 1, slot: i % 30 + 1 }; } } return null; } };
    }
    const s4 = sav.length >= 0x80000 ? g4find(sav) : null;
    if (s4) {
      // grava nas duas metades válidas (a atual e a cópia de segurança), para a mudança valer qualquer que seja a que o jogo abrir
      const { L, base, parts } = s4, list = [], at = (b, i) => b + L.box + ((i / 30) | 0) * L.stride + (i % 30) * 136, boxAt = (i) => at(base, i);
      const fix = () => { for (const b of parts) { const o = b + L.sto; w16(sav, o + L.stoSize - 2, crc16ccitt(sav, o, L.stoSize - 0x14)); } };
      for (let i = 0; i < 540; i++) { const o = boxAt(i); if (empty(sav, o, 136)) continue; const raw = sav.slice(o, o + 136), d = g4decode(raw); list.push(Object.assign({ box: (i / 30 | 0) + 1, slot: i % 30 + 1, i, raw }, d)); }
      return { gen: 4, game: '4ª geração (DS) · ' + L.name, sav, list,
        take(i) { const o = boxAt(i), raw = sav.slice(o, o + 136); for (const b of parts) { const p = at(b, i); if (b === base || sav.subarray(p, p + 136).every((x, k) => x === raw[k])) sav.fill(0, p, p + 136); } fix(); return raw; },
        put(raw) { for (let i = 0; i < 540; i++) { if (parts.every((b) => empty(sav, at(b, i), 136))) { for (const b of parts) sav.set(raw.subarray(0, 136), at(b, i)); fix(); return { box: (i / 30 | 0) + 1, slot: i % 30 + 1 }; } } return null; } };
    }
    return null;
  }
  return { open, g3decode, g4decode, g4crypt, g3sum, crc16ccitt, G3_SIZES, G4, ORD };
})();
if (typeof module !== 'undefined') module.exports = PKBank;
