import assert from 'node:assert/strict';
import test from 'node:test';
import * as shapes from '../src/lib/shapes.js';

const COUNT = 60000;
const up = [true, true, true, true, true];
const without = (...down) => up.map((_, i) => !down.includes(i));

test('rows spread evenly across nodes', () => {
  const { owners } = shapes.assign(COUNT, up);
  const sizes = up.map((_, n) => owners.filter((o) => o === n).length);
  for (const size of sizes) assert.ok(Math.abs(size - COUNT / 5) < COUNT * 0.01, String(sizes));
});

test('only the stopped node’s rows move', () => {
  const before = shapes.assign(COUNT, up);
  const after = shapes.assign(COUNT, without(2));
  for (let i = 0; i < COUNT; i++) {
    if (before.owners[i] === 2) assert.notEqual(after.owners[i], 2);
    else {
      assert.equal(after.owners[i], before.owners[i]);
      assert.equal(after.slots[i], before.slots[i]);
    }
  }
});

test('no two rows share a slot, even with one node left', () => {
  for (const alive of [up, without(0, 3), without(0, 1, 2, 3)]) {
    const { owners, slots } = shapes.assign(COUNT, alive);
    const seen = new Set();
    for (let i = 0; i < COUNT; i++) {
      assert.ok(alive[owners[i]]);
      seen.add(owners[i] * 1e6 + slots[i]);
    }
    assert.equal(seen.size, COUNT);
  }
});

test('restarting a node restores the original layout', () => {
  assert.deepEqual(shapes.towers(COUNT, up), shapes.towers(COUNT, [...without(1).map(() => true)]));
});

test('every layout is finite and the right size', () => {
  const ranks = shapes.shuffledRanks(COUNT);
  const all = [
    shapes.towers(COUNT, up),
    shapes.tee(COUNT),
    shapes.sheets(COUNT),
    shapes.tangle(COUNT),
    shapes.block(COUNT),
    shapes.disc(COUNT, ranks),
  ];
  for (const points of all) {
    assert.equal(points.length, COUNT * 3);
    assert.ok(points.every(Number.isFinite));
  }
});

test('towers keep their height when drawn with fewer points', () => {
  const height = (count) => shapes.towers(count, up).reduce((top, v, i) => (i % 3 === 1 && v > top ? v : top), 0);
  for (const count of [120000, 60000]) assert.ok(Math.abs(height(count) / height(240000) - 1) < 0.06, String(count));
});
