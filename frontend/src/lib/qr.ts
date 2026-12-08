/**
 * Zero-dependency ISO/IEC 18004 QR Code (Byte mode, ECC Level M, Versions 1-10)
 * SVG matrix generator for client-side TOTP provisioning.
 */

const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);

(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) {
      x ^= 0x11d;
    }
  }
  for (let i = 255; i < 512; i++) {
    GF_EXP[i] = GF_EXP[i - 255];
  }
})();

function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function rsGeneratorPoly(ecCount: number): Uint8Array {
  let poly = new Uint8Array([1]);
  for (let i = 0; i < ecCount; i++) {
    const next = new Uint8Array(poly.length + 1);
    const factor = GF_EXP[i];
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], factor);
    }
    poly = next;
  }
  return poly;
}

function rsEncode(data: Uint8Array, ecCount: number): Uint8Array {
  const gen = rsGeneratorPoly(ecCount);
  const res = new Uint8Array(data.length + ecCount);
  res.set(data);
  for (let i = 0; i < data.length; i++) {
    const coef = res[i];
    if (coef !== 0) {
      for (let j = 0; j < gen.length; j++) {
        res[i + j] ^= gfMul(gen[j], coef);
      }
    }
  }
  return res.slice(data.length);
}

interface VersionSpec {
  version: number;
  ecPerBlock: number;
  groups: [number, number][]; // [blockCount, dataCodewordsPerBlock]
  alignment: number[];
}

// ECC Level M specifications for Versions 1..10
const VERSION_SPECS: VersionSpec[] = [
  { version: 1, ecPerBlock: 10, groups: [[1, 16]], alignment: [] },
  { version: 2, ecPerBlock: 16, groups: [[1, 28]], alignment: [6, 18] },
  { version: 3, ecPerBlock: 26, groups: [[1, 44]], alignment: [6, 22] },
  { version: 4, ecPerBlock: 18, groups: [[2, 32]], alignment: [6, 26] },
  { version: 5, ecPerBlock: 24, groups: [[2, 43]], alignment: [6, 30] },
  { version: 6, ecPerBlock: 16, groups: [[4, 27]], alignment: [6, 34] },
  { version: 7, ecPerBlock: 18, groups: [[4, 31]], alignment: [6, 22, 38] },
  {
    version: 8,
    ecPerBlock: 22,
    groups: [
      [2, 38],
      [2, 39],
    ],
    alignment: [6, 24, 42],
  },
  {
    version: 9,
    ecPerBlock: 22,
    groups: [
      [3, 36],
      [2, 37],
    ],
    alignment: [6, 26, 46],
  },
  {
    version: 10,
    ecPerBlock: 26,
    groups: [
      [4, 43],
      [1, 44],
    ],
    alignment: [6, 28, 50],
  },
];

function selectVersion(byteLength: number): VersionSpec {
  for (const spec of VERSION_SPECS) {
    const totalDataCodewords = spec.groups.reduce(
      (sum, [count, size]) => sum + count * size,
      0
    );
    const headerBits = spec.version >= 10 ? 4 + 16 : 4 + 8;
    const capacityBytes = Math.floor((totalDataCodewords * 8 - headerBits) / 8);
    if (byteLength <= capacityBytes) {
      return spec;
    }
  }
  throw new Error("QR payload exceeds supported length (max 213 bytes).");
}

function buildCodewords(bytes: Uint8Array, spec: VersionSpec): Uint8Array {
  const totalData = spec.groups.reduce((s, [c, n]) => s + c * n, 0);
  const bits: number[] = [];
  const pushBits = (val: number, len: number) => {
    for (let i = len - 1; i >= 0; i--) {
      bits.push((val >> i) & 1);
    }
  };

  pushBits(0b0100, 4); // Byte mode
  pushBits(bytes.length, spec.version >= 10 ? 16 : 8);
  for (const b of bytes) {
    pushBits(b, 8);
  }

  const maxBits = totalData * 8;
  const termLen = Math.min(4, maxBits - bits.length);
  pushBits(0, termLen);
  while (bits.length % 8 !== 0) {
    bits.push(0);
  }

  const data = new Uint8Array(totalData);
  for (let i = 0; i < bits.length / 8; i++) {
    let byte = 0;
    for (let b = 0; b < 8; b++) {
      byte = (byte << 1) | bits[i * 8 + b];
    }
    data[i] = byte;
  }

  const padBytes = [0xec, 0x11];
  let padIdx = 0;
  for (let i = bits.length / 8; i < totalData; i++) {
    data[i] = padBytes[padIdx % 2];
    padIdx++;
  }

  const dataBlocks: Uint8Array[] = [];
  const ecBlocks: Uint8Array[] = [];
  let offset = 0;
  for (const [count, size] of spec.groups) {
    for (let i = 0; i < count; i++) {
      const block = data.slice(offset, offset + size);
      dataBlocks.push(block);
      ecBlocks.push(rsEncode(block, spec.ecPerBlock));
      offset += size;
    }
  }

  const maxDataLen = Math.max(...dataBlocks.map((b) => b.length));
  const result: number[] = [];
  for (let i = 0; i < maxDataLen; i++) {
    for (const block of dataBlocks) {
      if (i < block.length) result.push(block[i]);
    }
  }
  for (let i = 0; i < spec.ecPerBlock; i++) {
    for (const block of ecBlocks) {
      result.push(block[i]);
    }
  }
  return new Uint8Array(result);
}

function getFormatBits(mask: number): number {
  // ECC Level M = 00
  const data = (0b00 << 3) | mask;
  let rem = data << 10;
  const poly = 0b10100110111;
  for (let i = 14; i >= 10; i--) {
    if ((rem >> i) & 1) {
      rem ^= poly << (i - 10);
    }
  }
  return ((data << 10) | rem) ^ 0b101010000010010;
}

function getVersionBits(version: number): number {
  let rem = version << 12;
  const poly = 0b1111100100101;
  for (let i = 17; i >= 12; i--) {
    if ((rem >> i) & 1) {
      rem ^= poly << (i - 12);
    }
  }
  return (version << 12) | rem;
}

function createBaseMatrix(spec: VersionSpec): {
  size: number;
  modules: Int8Array; // -1 = unset, 0 = light, 1 = dark
  reserved: Uint8Array;
} {
  const size = spec.version * 4 + 17;
  const modules = new Int8Array(size * size).fill(-1);
  const reserved = new Uint8Array(size * size);

  const setFixed = (r: number, c: number, dark: boolean) => {
    if (r < 0 || r >= size || c < 0 || c >= size) return;
    const idx = r * size + c;
    modules[idx] = dark ? 1 : 0;
    reserved[idx] = 1;
  };

  const placeFinder = (top: number, left: number) => {
    for (let dr = -1; dr <= 7; dr++) {
      for (let dc = -1; dc <= 7; dc++) {
        const r = top + dr;
        const c = left + dc;
        if (r < 0 || r >= size || c < 0 || c >= size) continue;
        const inBorder = dr === -1 || dr === 7 || dc === -1 || dc === 7;
        const isDark =
          !inBorder &&
          (dr === 0 ||
            dr === 6 ||
            dc === 0 ||
            dc === 6 ||
            (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4));
        setFixed(r, c, isDark);
      }
    }
  };

  placeFinder(0, 0);
  placeFinder(0, size - 7);
  placeFinder(size - 7, 0);

  // Alignment patterns
  const pos = spec.alignment;
  for (const r of pos) {
    for (const c of pos) {
      if (reserved[r * size + c]) continue;
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          const isDark =
            Math.max(Math.abs(dr), Math.abs(dc)) !== 1;
          setFixed(r + dr, c + dc, isDark);
        }
      }
    }
  }

  // Timing patterns
  for (let i = 8; i < size - 8; i++) {
    setFixed(6, i, i % 2 === 0);
    setFixed(i, 6, i % 2 === 0);
  }

  // Dark module
  setFixed(size - 8, 8, true);

  // Reserve format info areas
  for (let i = 0; i < 9; i++) {
    if (i !== 6) {
      reserved[8 * size + i] = 1;
      reserved[i * size + 8] = 1;
    }
  }
  for (let i = 0; i < 8; i++) {
    reserved[8 * size + (size - 1 - i)] = 1;
    if (i < 7) {
      reserved[(size - 1 - i) * size + 8] = 1;
    }
  }

  // Version info (V7+)
  if (spec.version >= 7) {
    const vBits = getVersionBits(spec.version);
    for (let i = 0; i < 18; i++) {
      const bit = ((vBits >> i) & 1) === 1;
      const a = Math.floor(i / 3);
      const b = i % 3;
      setFixed(a, size - 11 + b, bit);
      setFixed(size - 11 + b, a, bit);
    }
  }

  return { size, modules, reserved };
}

function applyDataAndMask(
  size: number,
  baseModules: Int8Array,
  reserved: Uint8Array,
  codewords: Uint8Array,
  mask: number
): Int8Array {
  const modules = new Int8Array(baseModules);
  const maskFn = (r: number, c: number): boolean => {
    switch (mask) {
      case 0:
        return (r + c) % 2 === 0;
      case 1:
        return r % 2 === 0;
      case 2:
        return c % 3 === 0;
      case 3:
        return (r + c) % 3 === 0;
      case 4:
        return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
      case 5:
        return ((r * c) % 2) + ((r * c) % 3) === 0;
      case 6:
        return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
      default:
        return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
    }
  };

  let bitIdx = 0;
  const totalBits = codewords.length * 8;
  let upward = true;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let vert = 0; vert < size; vert++) {
      const r = upward ? size - 1 - vert : vert;
      for (let lr = 0; lr < 2; lr++) {
        const c = right - lr;
        const idx = r * size + c;
        if (reserved[idx]) continue;
        let bit = false;
        if (bitIdx < totalBits) {
          const byte = codewords[bitIdx >> 3];
          bit = ((byte >> (7 - (bitIdx & 7))) & 1) === 1;
          bitIdx++;
        }
        modules[idx] = (bit !== maskFn(r, c)) ? 1 : 0;
      }
    }
    upward = !upward;
  }

  // Write format info
  const fmt = getFormatBits(mask);
  for (let i = 0; i <= 5; i++) {
    const bit = ((fmt >> i) & 1) === 1 ? 1 : 0;
    modules[8 * size + i] = bit;
    modules[(size - 1 - i) * size + 8] = bit;
  }
  modules[8 * size + 7] = ((fmt >> 6) & 1) === 1 ? 1 : 0;
  modules[(size - 7) * size + 8] = ((fmt >> 6) & 1) === 1 ? 1 : 0;
  modules[8 * size + 8] = ((fmt >> 7) & 1) === 1 ? 1 : 0;
  modules[8 * size + (size - 8)] = ((fmt >> 7) & 1) === 1 ? 1 : 0;
  modules[7 * size + 8] = ((fmt >> 8) & 1) === 1 ? 1 : 0;
  modules[8 * size + (size - 7)] = ((fmt >> 8) & 1) === 1 ? 1 : 0;
  for (let i = 9; i < 15; i++) {
    const bit = ((fmt >> i) & 1) === 1 ? 1 : 0;
    modules[(14 - i) * size + 8] = bit;
    modules[8 * size + (size - 15 + i)] = bit;
  }

  return modules;
}

function scoreMatrix(size: number, modules: Int8Array): number {
  let penalty = 0;

  // Rule 1: consecutive same-color modules
  for (let r = 0; r < size; r++) {
    let runColor = -1;
    let runLen = 0;
    for (let c = 0; c < size; c++) {
      const color = modules[r * size + c];
      if (color === runColor) {
        runLen++;
      } else {
        if (runLen >= 5) penalty += 3 + (runLen - 5);
        runColor = color;
        runLen = 1;
      }
    }
    if (runLen >= 5) penalty += 3 + (runLen - 5);
  }
  for (let c = 0; c < size; c++) {
    let runColor = -1;
    let runLen = 0;
    for (let r = 0; r < size; r++) {
      const color = modules[r * size + c];
      if (color === runColor) {
        runLen++;
      } else {
        if (runLen >= 5) penalty += 3 + (runLen - 5);
        runColor = color;
        runLen = 1;
      }
    }
    if (runLen >= 5) penalty += 3 + (runLen - 5);
  }

  // Rule 2: 2x2 blocks
  for (let r = 0; r < size - 1; r++) {
    for (let c = 0; c < size - 1; c++) {
      const v = modules[r * size + c];
      if (
        v === modules[r * size + c + 1] &&
        v === modules[(r + 1) * size + c] &&
        v === modules[(r + 1) * size + c + 1]
      ) {
        penalty += 3;
      }
    }
  }

  // Rule 4: dark ratio
  let darkCount = 0;
  for (let i = 0; i < modules.length; i++) {
    if (modules[i] === 1) darkCount++;
  }
  const percent = (darkCount * 100) / (size * size);
  penalty += Math.floor(Math.abs(percent - 50) / 5) * 10;

  return penalty;
}

export interface QrMatrix {
  size: number;
  modules: boolean[][];
}

export function generateQrMatrix(text: string): QrMatrix {
  const bytes = new TextEncoder().encode(text);
  const spec = selectVersion(bytes.length);
  const codewords = buildCodewords(bytes, spec);
  const { size, modules: baseModules, reserved } = createBaseMatrix(spec);

  let bestMask = 0;
  let bestScore = Infinity;
  let bestModules = baseModules;

  for (let mask = 0; mask < 8; mask++) {
    const candidate = applyDataAndMask(
      size,
      baseModules,
      reserved,
      codewords,
      mask
    );
    const score = scoreMatrix(size, candidate);
    if (score < bestScore) {
      bestScore = score;
      bestMask = mask;
      bestModules = candidate;
    }
  }

  void bestMask;
  const rows: boolean[][] = [];
  for (let r = 0; r < size; r++) {
    const row: boolean[] = [];
    for (let c = 0; c < size; c++) {
      row.push(bestModules[r * size + c] === 1);
    }
    rows.push(row);
  }
  return { size, modules: rows };
}

export function generateQrSvgPath(text: string): {
  size: number;
  path: string;
} {
  const { size, modules } = generateQrMatrix(text);
  const parts: string[] = [];
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (modules[r][c]) {
        parts.push(`M${c},${r}h1v1h-1z`);
      }
    }
  }
  return { size, path: parts.join("") };
}
