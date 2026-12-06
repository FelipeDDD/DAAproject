import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { resolveRectangleContact } from '../src/maps/collision.js';
import { objectsIn } from '../src/maps/tiledObjects.js';

function rectangle(x, y, width, height) {
  return {
    x, y, width, height, left: x, right: x + width, top: y, bottom: y + height,
    checkCollision: { left: true, right: true, up: true, down: true },
  };
}

function contact(prev, end, wall, neighbors = []) {
  const body = { ...rectangle(end.x, end.y, 23, 13.8), prev };
  const calls = [];
  body.world = {
    separate(player, obstacle) {
      assert.equal(player, body);
      assert.equal(obstacle, wall);
      calls.push({ ...obstacle.checkCollision });
    },
  };
  const originalSides = { ...wall.checkCollision };
  const useDefault = resolveRectangleContact({ body }, { body: wall }, neighbors.map(body => ({ body })));
  assert.deepEqual(wall.checkCollision, originalSides);
  return { useDefault, calls };
}

test('the Office 3 partition seam only resolves X for diagonal movement along its left face', () => {
  const source = JSON.parse(readFileSync(new URL('../public/assets/maps/office3.tmj', import.meta.url), 'utf8'));
  const walls = objectsIn(source, 'Collision');
  const upper = walls.find(wall => wall.id === 49);
  const lower = walls.find(wall => wall.id === 48);
  assert.equal(upper.x, lower.x, 'feet flush with either wall must clear the other wall going up or down');
  assert.ok(Math.abs(upper.y + upper.height - lower.y) < 1e-7, 'the two faces meet without a gap');
  const start = { x: upper.x - 23 - 0.1, y: lower.y - 13.8 + 0.21 };
  const end = { x: start.x + 1.5, y: start.y + 1.5 };
  for (const wall of [upper, lower]) {
    assert.deepEqual(contact(start, end, rectangle(wall.x, wall.y, wall.width, wall.height)), {
      useDefault: false,
      calls: [{ left: true, right: true, up: false, down: false }],
    });
  }
  // The next rectangle can be checked before the one already beside the feet.
  const beforeSeam = { x: lower.x - 23, y: lower.y - 13.8 - 0.1 };
  const afterSeam = { x: beforeSeam.x + 1.5, y: beforeSeam.y + 1.5 };
  const next = rectangle(lower.x, lower.y, lower.width, lower.height);
  const alongside = rectangle(upper.x, upper.y, upper.width, upper.height);
  assert.deepEqual(contact(beforeSeam, afterSeam, next, [alongside]), {
    useDefault: false,
    calls: [{ left: true, right: true, up: false, down: false }],
  });
  assert.deepEqual(contact(beforeSeam, afterSeam, next), {
    useDefault: false,
    calls: [{ left: false, right: false, up: true, down: true }],
  });
});

test('a corner resolves the face entered last, including Y when approaching from below', () => {
  const wall = rectangle(100, 100, 40, 20);
  assert.deepEqual(contact({ x: 76.8, y: 121.2 }, { x: 78.3, y: 119.7 }, wall), {
    useDefault: false,
    calls: [{ left: false, right: false, up: true, down: true }],
  });
  assert.deepEqual(contact({ x: 75.8, y: 120.2 }, { x: 77.3, y: 118.7 }, wall), {
    useDefault: false,
    calls: [{ left: true, right: true, up: false, down: false }],
  });
});

test('rounding contact is ignored and existing overlaps keep Arcade separation', () => {
  const wall = rectangle(100, 100, 40, 20);
  assert.deepEqual(contact({ x: 77, y: 100 }, { x: 77 + 1e-10, y: 101 }, wall), {
    useDefault: false, calls: [],
  });
  assert.deepEqual(contact({ x: 80, y: 105 }, { x: 81, y: 106 }, wall), {
    useDefault: true, calls: [],
  });
});
