import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { readFootObstacles, createFootCollision } from '../src/maps/footCollision.js';
import { swampCatPose, swampMiniSlimePose } from '../src/swamp/SwampCritterPreview.js';

const legMs = 128 / 30 * 1000;

test('cat visits the four corners without drift and uses all 16 frames', () => {
  const frames = new Set();
  for (let ms = 0; ms < 4 * legMs; ms += 16) frames.add(swampCatPose(ms).frame);
  assert.deepEqual([...frames].sort((a, b) => a - b), Array.from({ length: 16 }, (_, i) => i));
  assert.deepEqual(swampCatPose(0), { x: 888, y: 906, frame: 8 });
  assert.deepEqual(swampCatPose(legMs), { x: 1016, y: 906, frame: 0 });
  assert.deepEqual(swampCatPose(legMs * 2), { x: 1016, y: 1034, frame: 12 });
  assert.deepEqual(swampCatPose(legMs * 3), { x: 888, y: 1034, frame: 4 });
  const afterSixtyLaps = swampCatPose(legMs * 4 * 60);
  assert.ok(Math.hypot(afterSixtyLaps.x - 888, afterSixtyLaps.y - 906) < 1e-8);
  assert.equal(afterSixtyLaps.frame, 8);
});

test('cat has room to walk each side of the square in the authored Swamp V3', () => {
  const map = JSON.parse(readFileSync(new URL('../public/assets/maps/swamp-v3-large.tmj', import.meta.url)));
  const bounds = { left: 0, top: 0, right: map.width * map.tilewidth, bottom: map.height * map.tileheight };
  const move = createFootCollision(readFootObstacles(map), bounds, 18);
  for (let leg = 0; leg < 4; leg++) {
    const from = swampCatPose(leg * legMs);
    const { x, y } = swampCatPose((leg + 1) * legMs);
    assert.deepEqual(move(from, { x, y }, false), { x, y });
  }
});

test('mini slime holds for takeoff and landing, traverses the interior, and loops without drift', () => {
  assert.deepEqual(swampMiniSlimePose(0), { x: 948, y: 954, frame: 10 });
  assert.equal(swampMiniSlimePose(300).x, 948);
  assert.ok(swampMiniSlimePose(600).x > 948 && swampMiniSlimePose(600).x < 968);
  assert.equal(swampMiniSlimePose(1000).x, 968);
  assert.equal(swampMiniSlimePose(1800).x, 968);
  assert.ok(swampMiniSlimePose(1800).y > 954 && swampMiniSlimePose(1800).y < 974);
  assert.deepEqual(swampMiniSlimePose(4800 * 60), swampMiniSlimePose(0));
});
