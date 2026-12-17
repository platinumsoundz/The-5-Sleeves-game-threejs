// @ts-nocheck — typed port of the original Playfield qr-code.js (same author/ecosystem); see header below.
/*
 * qr-code.js — original, dependency-free QR encoder (2026-12-17).
 *
 * Written from the QR specification's public algorithm (byte mode,
 * error-correction level L, versions 1-10, Reed-Solomon over
 * GF(256) with primitive polynomial 0x11d) so Playfield can show a
 * pairing QR for the phone controller without shipping a third-party
 * library or calling a QR web service (which would leak the pairing
 * code to a server). No third-party code was copied.
 *
 * Capacity: 271 bytes at version 10-L — enough for a controller URL
 * and for the compact WebRTC session codes in phone-controller.js.
 * Anything longer returns null (fail-closed) and callers must show
 * the copyable text code instead.
 */

/* Per version (1-10), EC level L:
   [totalCodewords, ecCodewordsPerBlock, [[blocks, dataPerBlock], ...],
    alignmentCentres, remainderBits] */
const VERSIONS = [
  null,
  [26, 7, [[1, 19]], [], 0],
  [44, 10, [[1, 34]], [6, 18], 7],
  [70, 15, [[1, 55]], [6, 22], 7],
  [100, 20, [[1, 80]], [6, 26], 7],
  [134, 26, [[1, 108]], [6, 30], 7],
  [172, 18, [[2, 68]], [6, 34], 7],
  [196, 20, [[2, 78]], [6, 22, 38], 0],
  [242, 24, [[2, 97]], [6, 24, 42], 0],
  [292, 30, [[2, 116]], [6, 26, 46], 0],
  [346, 18, [[2, 68], [2, 69]], [6, 28, 50], 0]
];
export const QR_MAX_BYTES = 271;

/* GF(256) tables. */
const EXP = new Array(512);
const LOG = new Array(256);
{
  let x = 1;
  for (let i = 0; i < 255; i += 1) {
    EXP[i] = x;
    LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i += 1) EXP[i] = EXP[i - 255];
}
const gfMul = (a, b) => (a === 0 || b === 0 ? 0 : EXP[LOG[a] + LOG[b]]);

function rsGenerator(degree) {
  let poly = [1];
  for (let i = 0; i < degree; i += 1) {
    const next = new Array(poly.length + 1).fill(0);
    for (let j = 0; j < poly.length; j += 1) {
      next[j] ^= gfMul(poly[j], EXP[i]);
      next[j + 1] ^= poly[j];
    }
    poly = next;
  }
  return poly; /* coefficients, highest degree last */
}

function rsRemainder(data, ecLength) {
  const gen = rsGenerator(ecLength);
  const result = new Array(ecLength).fill(0);
  for (const byte of data) {
    const factor = byte ^ result.shift();
    result.push(0);
    if (factor !== 0) {
      for (let i = 0; i < ecLength; i += 1) {
        result[i] ^= gfMul(gen[ecLength - 1 - i], factor);
      }
    }
  }
  return result;
}

function dataCodewords(bytes, version) {
  const [, , groups] = VERSIONS[version];
  const capacity = groups.reduce((sum, [count, each]) => sum + count * each, 0);
  const bits = [];
  const push = (value, length) => {
    for (let i = length - 1; i >= 0; i -= 1) bits.push((value >> i) & 1);
  };
  push(0b0100, 4); /* byte mode */
  push(bytes.length, version >= 10 ? 16 : 8);
  for (const byte of bytes) push(byte, 8);
  const capacityBits = capacity * 8;
  push(0, Math.min(4, capacityBits - bits.length)); /* terminator */
  while (bits.length % 8 !== 0) bits.push(0);
  const pad = [0xec, 0x11];
  for (let i = 0; bits.length < capacityBits; i += 1) push(pad[i % 2], 8);
  const codewords = [];
  for (let i = 0; i < bits.length; i += 8) {
    codewords.push(bits.slice(i, i + 8).reduce((acc, bit) => (acc << 1) | bit, 0));
  }
  return codewords;
}

function interleavedBits(bytes, version) {
  const [, ecLength, groups, , remainderBits] = VERSIONS[version];
  const data = dataCodewords(bytes, version);
  const blocks = [];
  let offset = 0;
  for (const [count, each] of groups) {
    for (let i = 0; i < count; i += 1) {
      const block = data.slice(offset, offset + each);
      offset += each;
      blocks.push({ data: block, ec: rsRemainder(block, ecLength) });
    }
  }
  const out = [];
  const longest = Math.max(...blocks.map(block => block.data.length));
  for (let i = 0; i < longest; i += 1) {
    for (const block of blocks) if (i < block.data.length) out.push(block.data[i]);
  }
  for (let i = 0; i < ecLength; i += 1) {
    for (const block of blocks) out.push(block.ec[i]);
  }
  const bits = [];
  for (const byte of out) for (let i = 7; i >= 0; i -= 1) bits.push((byte >> i) & 1);
  for (let i = 0; i < remainderBits; i += 1) bits.push(0);
  return bits;
}

const MASKS = [
  (r, c) => (r + c) % 2 === 0,
  r => r % 2 === 0,
  (r, c) => c % 3 === 0,
  (r, c) => (r + c) % 3 === 0,
  (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0,
  (r, c) => ((r * c) % 2) + ((r * c) % 3) === 0,
  (r, c) => (((r * c) % 2) + ((r * c) % 3)) % 2 === 0,
  (r, c) => (((r + c) % 2) + ((r * c) % 3)) % 2 === 0
];

/* Format information: EC level L indicator bits are 01. */
function formatBits(mask) {
  const data = (0b01 << 3) | mask;
  let rem = data;
  for (let i = 0; i < 10; i += 1) rem = (rem << 1) ^ (((rem >> 9) & 1) * 0x537);
  return ((data << 10) | rem) ^ 0x5412;
}

/* Version information (versions >= 7), 18 bits each. */
const VERSION_BITS = {
  7: 0b000111110010010100,
  8: 0b001000010110111100,
  9: 0b001001101010011001,
  10: 0b001010010011010011
};

function buildMatrix(version, bits, mask) {
  const size = version * 4 + 17;
  const modules = Array.from({ length: size }, () => new Array(size).fill(null));
  const set = (r, c, value) => { modules[r][c] = value; };

  const finder = (top, left) => {
    for (let dr = -1; dr <= 7; dr += 1) {
      for (let dc = -1; dc <= 7; dc += 1) {
        const r = top + dr, c = left + dc;
        if (r < 0 || c < 0 || r >= size || c >= size) continue;
        const separator = dr === -1 || dr === 7 || dc === -1 || dc === 7;
        const ring = dr === 0 || dr === 6 || dc === 0 || dc === 6;
        const core = dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4;
        set(r, c, !separator && (ring || core) ? 1 : 0);
      }
    }
  };
  finder(0, 0);
  finder(0, size - 7);
  finder(size - 7, 0);

  for (let i = 8; i < size - 8; i += 1) {
    if (modules[6][i] === null) set(6, i, i % 2 === 0 ? 1 : 0);
    if (modules[i][6] === null) set(i, 6, i % 2 === 0 ? 1 : 0);
  }

  const centres = VERSIONS[version][3];
  for (const r of centres) {
    for (const c of centres) {
      /* Skip the three corners occupied by finder patterns. */
      if ((r === centres[0] && c === centres[0])
        || (r === centres[0] && c === centres[centres.length - 1])
        || (r === centres[centres.length - 1] && c === centres[0])) continue;
      for (let dr = -2; dr <= 2; dr += 1) {
        for (let dc = -2; dc <= 2; dc += 1) {
          set(r + dr, c + dc, Math.max(Math.abs(dr), Math.abs(dc)) === 1 ? 0 : 1);
        }
      }
    }
  }

  set(size - 8, 8, 1); /* dark module */

  /* Reserve format-information cells (filled after masking). */
  const reserveFormat = () => {
    for (let i = 0; i < 9; i += 1) {
      if (modules[8][i] === null) set(8, i, 0);
      if (modules[i][8] === null) set(i, 8, 0);
    }
    for (let i = 0; i < 8; i += 1) {
      if (modules[8][size - 1 - i] === null) set(8, size - 1 - i, 0);
      if (modules[size - 1 - i][8] === null) set(size - 1 - i, 8, 0);
    }
    set(size - 8, 8, 1);
  };
  reserveFormat();

  if (version >= 7) {
    const info = VERSION_BITS[version];
    for (let i = 0; i < 18; i += 1) {
      const bit = (info >> i) & 1;
      set(Math.floor(i / 3), size - 11 + (i % 3), bit);
      set(size - 11 + (i % 3), Math.floor(i / 3), bit);
    }
  }

  /* Place data bits in the standard two-column zigzag. */
  let index = 0;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let vertical = 0; vertical < size; vertical += 1) {
      for (let j = 0; j < 2; j += 1) {
        const c = right - j;
        const upward = ((right + 1) & 2) === 0;
        const r = upward ? size - 1 - vertical : vertical;
        if (modules[r][c] === null) {
          let bit = index < bits.length ? bits[index] : 0;
          index += 1;
          if (MASKS[mask](r, c)) bit ^= 1;
          set(r, c, bit);
        }
      }
    }
  }

  /* Format information, both copies. */
  const format = formatBits(mask);
  const bitAt = i => (format >> i) & 1;
  for (let i = 0; i <= 5; i += 1) set(i, 8, bitAt(i));
  set(7, 8, bitAt(6));
  set(8, 8, bitAt(7));
  set(8, 7, bitAt(8));
  for (let i = 9; i < 15; i += 1) set(8, 14 - i, bitAt(i));
  for (let i = 0; i < 8; i += 1) set(8, size - 1 - i, bitAt(i));
  for (let i = 8; i < 15; i += 1) set(size - 15 + i, 8, bitAt(i));
  set(size - 8, 8, 1);
  return modules;
}

/* Mask penalty scoring (the four standard rules). Any mask yields a
   valid symbol; the lowest-penalty one scans most reliably. */
function penalty(modules) {
  const size = modules.length;
  let score = 0;
  const lines = [];
  for (let r = 0; r < size; r += 1) lines.push(modules[r]);
  for (let c = 0; c < size; c += 1) lines.push(modules.map(row => row[c]));
  for (const line of lines) {
    let run = 1;
    for (let i = 1; i <= size; i += 1) {
      if (i < size && line[i] === line[i - 1]) run += 1;
      else {
        if (run >= 5) score += 3 + (run - 5);
        run = 1;
      }
    }
    const text = line.join('');
    for (const pattern of ['10111010000', '00001011101']) {
      let at = text.indexOf(pattern);
      while (at !== -1) { score += 40; at = text.indexOf(pattern, at + 1); }
    }
  }
  for (let r = 0; r < size - 1; r += 1) {
    for (let c = 0; c < size - 1; c += 1) {
      const value = modules[r][c];
      if (value === modules[r][c + 1] && value === modules[r + 1][c]
        && value === modules[r + 1][c + 1]) score += 3;
    }
  }
  const dark = modules.flat().reduce((sum, bit) => sum + bit, 0);
  const percent = (dark * 100) / (size * size);
  score += Math.floor(Math.abs(percent - 50) / 5) * 10;
  return score;
}

/**
 * Encode text as a QR module matrix (rows of 0/1, no quiet zone).
 * Returns { version, size, mask, modules } or null when the text is
 * empty or longer than QR_MAX_BYTES UTF-8 bytes.
 */
export function qrMatrix(text, { mask: forcedMask = null } = {}) {
  if (typeof text !== 'string' || text.length === 0) return null;
  const bytes = [...new TextEncoder().encode(text)];
  if (bytes.length > QR_MAX_BYTES) return null;
  let version = 1;
  while (version <= 10) {
    const capacity = VERSIONS[version][2]
      .reduce((sum, [count, each]) => sum + count * each, 0);
    const headerBytes = version >= 10 ? 3 : 2;
    if (bytes.length <= capacity - headerBytes) break;
    version += 1;
  }
  if (version > 10) return null;
  const bits = interleavedBits(bytes, version);
  let best = null;
  const masks = forcedMask == null ? [0, 1, 2, 3, 4, 5, 6, 7] : [forcedMask];
  for (const mask of masks) {
    const modules = buildMatrix(version, bits, mask);
    const score = penalty(modules);
    if (!best || score < best.score) best = { version, size: modules.length, mask, modules, score };
  }
  const { score, ...result } = best;
  return result;
}

/** Render as a compact inline SVG string with a 4-module quiet zone. */
export function qrSvg(text, { label = 'QR code', className = 'qr-code' } = {}) {
  const qr = qrMatrix(text);
  if (!qr) return '';
  const quiet = 4;
  const total = qr.size + quiet * 2;
  let path = '';
  qr.modules.forEach((row, r) => {
    row.forEach((bit, c) => {
      if (bit) path += `M${c + quiet} ${r + quiet}h1v1h-1z`;
    });
  });
  const esc = String(label).replace(/[&<>"']/g, ch => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[ch]));
  return `<svg class="${className}" viewBox="0 0 ${total} ${total}" role="img" aria-label="${esc}" shape-rendering="crispEdges"><rect width="${total}" height="${total}" fill="#fff"/><path d="${path}" fill="#111"/></svg>`;
}
