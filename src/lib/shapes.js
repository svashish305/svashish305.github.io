// Point layouts for the scroll story. Pure functions, so they can be tested without a GPU.

export const NODES = 5;
export const NODE_RADIUS = 2.05;
export const NODE_WIDTH = 0.96;
export const YEARS = 10;
export const SHEET_GAP = 0.32;

export const mulberry = (seed) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

export const nodeCenter = (node) => {
  const angle = (node / NODES) * Math.PI * 2 + Math.PI / 2;
  return [Math.cos(angle) * NODE_RADIUS, Math.sin(angle) * NODE_RADIUS];
};

const weight = (row, node) => {
  let h = Math.imul(row + 1, 0x9e3779b1) ^ Math.imul(node + 1, 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return (h ^ (h >>> 15)) >>> 0;
};

// Rendezvous hashing: each row belongs to the live node that scores highest for it.
export function owner(row, alive) {
  let best = -1;
  let top = -1;
  for (let n = 0; n < alive.length; n++) {
    if (!alive[n]) continue;
    const w = weight(row, n);
    if (w > top) {
      top = w;
      best = n;
    }
  }
  return best;
}

export function assign(count, alive) {
  const everyone = alive.map(() => true);
  const owners = new Uint8Array(count);
  const slots = new Uint32Array(count);
  const next = alive.map(() => 0);
  // A node's own rows take the low slots first, so they stay put when guests arrive or leave.
  for (const guests of [false, true]) {
    for (let row = 0; row < count; row++) {
      const home = owner(row, everyone);
      const now = alive[home] ? home : owner(row, alive);
      if ((now !== home) !== guests) continue;
      owners[row] = now;
      slots[row] = next[now]++;
    }
  }
  return { owners, slots };
}

export function towers(count, alive) {
  const { owners, slots } = assign(count, alive);
  const side = Math.max(8, Math.round(32 * Math.cbrt(count / 240000)));
  const cell = NODE_WIDTH / side;
  const layer = side * side;
  const out = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const [cx, cz] = nodeCenter(owners[i]);
    const level = Math.floor(slots[i] / layer);
    // A coprime stride scatters each layer, so a part-filled top layer looks even.
    const spot = (slots[i] * 7919) % layer;
    out[i * 3] = cx + ((spot % side) - (side - 1) / 2) * cell;
    out[i * 3 + 1] = level * cell + Math.floor((level * cell) / 0.26) * 0.07;
    out[i * 3 + 2] = cz + (Math.floor(spot / side) - (side - 1) / 2) * cell;
  }
  return out;
}

const fill = (count, seed, place) => {
  const random = mulberry(seed);
  const out = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) out.set(place(random, i), i * 3);
  return out;
};

const snap = (v, step) => Math.round(v / step) * step;
const gauss = (random) => (random() + random() + random() + random() - 2) * 0.9;

// A point on the surface of a box, snapped to a grid so faces read as crisp rows.
const shell = (random, [w, h, d], step) => {
  const areas = [w * h, h * d, w * d];
  let pick = random() * (areas[0] + areas[1] + areas[2]);
  const side = random() < 0.5 ? -0.5 : 0.5;
  const at = (size) => (Math.floor(random() * Math.round(size / step)) + 0.5) * step - size / 2;
  if ((pick -= areas[0]) < 0) return [at(w), at(h), side * d];
  if ((pick -= areas[1]) < 0) return [side * w, at(h), at(d)];
  return [at(w), side * h, at(d)];
};

// The bar has five parts, one per area. The stem is the backend depth.
export const tee = (count) =>
  fill(count, 11, (random) => {
    if (random() < 0.48) {
      const part = Math.floor(random() * 5);
      const [x, y, z] = shell(random, [1.14, 0.66, 0.9], 0.034);
      return [(part - 2) * 1.28 + x, 3.45 + y, z];
    }
    const [x, y, z] = shell(random, [1.14, 3.54, 0.9], 0.034);
    return [x, 1.23 + y, z];
  });

export const sheets = (count) =>
  fill(count, 23, (random, i) => [
    snap((random() - 0.5) * 5.4, 0.032),
    ((i % YEARS) - (YEARS - 1) / 2) * SHEET_GAP + 1.4,
    snap((random() - 0.5) * 3.4, 0.032),
  ]);

export const tangle = (count) =>
  fill(count, 37, (random) => {
    const t = random() * Math.PI * 2;
    const r = 1.35 + 0.62 * Math.cos(5 * t);
    const spread = 0.13 + 0.3 * random() ** 6;
    return [
      r * Math.cos(3 * t) * 1.35 + gauss(random) * spread,
      1.4 + r * Math.sin(3 * t) * 0.95 + gauss(random) * spread,
      0.95 * Math.sin(5 * t) + gauss(random) * spread,
    ];
  });

export const block = (count) =>
  fill(count, 41, (random) => {
    const [px, py] = [Math.floor(random() * 4), Math.floor(random() * 3)];
    const [x, y, z] = shell(random, [0.99, 0.84, 1.5], 0.034);
    return [(px - 1.5) * 1.2 + x, 0.35 + py * 1.05 + y, z];
  });

export const disc = (count, ranks) => {
  const golden = Math.PI * (3 - Math.sqrt(5));
  return fill(count, 53, (_, i) => {
    const k = ranks[i] * count;
    const r = 3.1 * Math.sqrt(ranks[i]);
    return [r * Math.cos(k * golden), 1.4 + r * Math.sin(k * golden), 0.55 * Math.cos(r * 2.2)];
  });
};

export function shuffledRanks(count) {
  const random = mulberry(5);
  const order = Uint32Array.from({ length: count }, (_, i) => i);
  for (let i = count - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return Float32Array.from(order, (k) => (k + 0.5) / count);
}
