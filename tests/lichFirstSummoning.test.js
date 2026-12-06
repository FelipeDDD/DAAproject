import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { FIRST_SUMMONING, firstSummoningPoint, firstSummoningState } from '../src/swamp/LichFirstSummoning.js';
import { LICH_HOME } from '../src/swamp/lichCombat.js';
import { readFootObstacles } from '../src/maps/footCollision.js';
import { createMobTerrain } from '../src/swamp/mobMovement.js';

test('the first summon charges, releases, waits for the reaction, then completes the reply hop', () => {
  const { circleAt, abyssAt, convergeAt, releaseAt, slimeAt, waitAt, waitEnd, reactionAt, replyAt, endAt } = FIRST_SUMMONING;
  assert.equal(convergeAt - abyssAt, 3890);
  assert.equal(releaseAt, 9100);
  assert.match(firstSummoningState(0).line, /MY NEW STAFF!/);
  assert.match(firstSummoningState(circleAt).line, /FABRIC OF REALITY/);
  assert.match(firstSummoningState(abyssAt).line, /DEVOURER OF WORLDS!/);
  assert.equal(firstSummoningState(releaseAt).line, '');
  assert.equal(firstSummoningState(slimeAt - 1).slimeVisible, false);
  const idle = firstSummoningState(waitAt - 1);
  assert.equal(idle.line, '');
  assert.equal(idle.slimeVisible, true);
  assert.equal(waitAt - slimeAt, 2000);
  assert.equal(firstSummoningState(waitAt).line, 'WAIT A SECOND...');
  assert.equal(waitEnd - waitAt, 1150);
  assert.equal(firstSummoningState(waitEnd - 1).line, 'WAIT A SECOND...');
  assert.equal(firstSummoningState(waitEnd).line, '');
  assert.equal(reactionAt - waitEnd, 320);
  assert.equal(firstSummoningState(reactionAt).line, 'WHAT THE FUCK IS THAT?!');
  for (const hopAt of [slimeAt, replyAt]) {
    assert.notEqual(firstSummoningState(hopAt + 230).slimeFrame, idle.slimeFrame);
    assert.equal(firstSummoningState(hopAt + 530).slimeFrame, idle.slimeFrame);
  }
  assert.equal(firstSummoningState(endAt - 1).done, false);
  assert.equal(firstSummoningState(endAt).done, true);
});

test('the tiny slime has a walkable, visible spot in the real arena and skips obstructed candidates', () => {
  const map = JSON.parse(readFileSync(new URL('../public/assets/maps/swamp-v3-large.tmj', import.meta.url)));
  const terrain = createMobTerrain(readFootObstacles(map), { left: 0, top: 0, right: 1920, bottom: 1920 }, 8);
  const player = { x: 920, y: 970 };
  const view = { left: 780, top: 765, right: 1170, bottom: 1035 };
  const first = firstSummoningPoint(LICH_HOME, player, terrain, view);
  assert.ok(first && terrain.clear(first) && terrain.sees(LICH_HOME, first));
  const fallback = firstSummoningPoint(LICH_HOME, player, {
    clear: point => point.x !== first.x && terrain.clear(point),
    sees: terrain.sees,
  }, view);
  assert.ok(fallback && fallback.x !== first.x);
  assert.equal(firstSummoningPoint(LICH_HOME, player, {...terrain, clear: () => false}, view), null);
});
