import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import { CombatBout } from '../src/vfx/lab/CombatBout.js';
import { LichPhaseFive, LICH_PHASE_FIVE, phaseFiveIntroLine } from '../src/swamp/LichPhaseFive.js';
import { ruinsColumnCenters, SPIDER_INTERCEPT_COOLDOWN_MS } from '../src/swamp/SpiderColumnIntercept.js';
import { createCombatSpace, createMobTerrain } from '../src/swamp/mobMovement.js';
import { createFootCollision, readFootObstacles, rectangleFootObstacle } from '../src/maps/footCollision.js';
import { createLichCombat, LICH_HOME, LICH_COMBAT, SKULL_FORMATION, SKULL_FORMATION_V2, lichFrame } from '../src/swamp/lichCombat.js';
import { SWAMP_PLAYER_COMBAT_GEOMETRY, SWAMP_PLAYER_FOOT_RADIUS } from '../src/swamp/mobConfig.js';
import { createLichMiniSlime, LICH_MINI_SLIME } from '../src/swamp/lichMiniSlime.js';
import { LICH_CUT_INS, phaseCutInFrame } from '../src/swamp/LichPhaseCutIn.js';
import { supportsLichDevTools } from '../src/swamp/LichDevTools.js';
import { CAT_SUMMONING, catSummoningState } from '../src/swamp/LichCatSummoning.js';
import { LichArenaCat } from '../src/swamp/LichArenaCat.js';
import { createStephenCombat, STEPHEN, traceStephen } from '../src/swamp/lichStephen.js';
import { STEPHEN_FAREWELL } from '../src/swamp/LichStephenScenes.js';
import { stephenDrivePose } from '../src/swamp/StephenDriveEffects.js';
import { playerFeetBox, toward } from '../src/vfx/lab/combatGeometry.js';
import { PLAYER_SPEED } from '../src/game/settings.js';
import { LICH_PHASE_FOUR } from '../src/swamp/lichPhaseFour.js';
import { phaseFourCombatLine, phaseFourSpeech } from '../src/swamp/LichPhaseFourView.js';
import { GiantSpiderPreview, spiderWalkFrame, spiderWalkModes, spiderWalkSettings } from '../src/swamp/GiantSpiderPreview.js';
import { GiantSpiderAttacks, SPIDER_ATTACKS, spiderJumpTerrain, spiderLanding } from '../src/swamp/GiantSpiderAttacks.js';
import { GiantSpiderAI, SPIDER_AI } from '../src/swamp/GiantSpiderAI.js';
import { SPIDER_DEATH_FROM_ABOVE, startDeathFromAbove } from '../src/swamp/SpiderDeathFromAbove.js';

test('spider preview compares four anchors with the full loop at the same stride rate', () => {
  assert.deepEqual(Array.from({length: 8}, (_, step) => spiderWalkFrame(step / 8, 8)), [0, 1, 2, 3, 4, 5, 6, 7]);
  assert.deepEqual(Array.from({length: 8}, (_, step) => spiderWalkFrame(step / 8, 4)), [0, 0, 2, 2, 4, 4, 6, 6]);

  const sprite = {
    setOrigin() { return this; }, setScale() { return this; }, setDepth() { return this; },
    setX(x) { this.x = x; return this; }, setFrame(frame) { this.frame = frame; return this; },
    destroy() { this.destroyed = true; },
  };
  const preview = new GiantSpiderPreview({ add: { sprite: x => sprite.setX(x) } });
  const start = sprite.x;
  preview.update(8000 / spiderWalkSettings.fps);
  assert.equal(sprite.frame, 0);
  assert.ok(sprite.x < start);
  preview.update(5000);
  assert.ok(sprite.x < start && sprite.x >= 900);
  preview.destroy();
  assert.equal(sprite.destroyed, true);
});

test('Felipe stops at the spider on the ground and can pass underneath during flight', () => {
  const preview = Object.assign(Object.create(GiantSpiderPreview.prototype), {
    sprite: { x: 1000, y: 980 },
  });
  const bounds = { left: 0, top: 0, right: 1920, bottom: 1920 };
  const start = { x: 960, y: 980 }, end = { x: 1040, y: 980 };
  const stopped = preview.resolvePlayerStep(start, end, bounds, 8);
  assert.ok(Math.abs(stopped.x - 975) < .01);
  const rear = preview.resolvePlayerStep(end, start, bounds, 8);
  assert.ok(Math.abs(rear.x - 1039) < .01);
  const diagonal = preview.resolvePlayerStep(start, { x: 1015, y: 1008 }, bounds, 8);
  assert.ok(diagonal.y > start.y && Math.hypot(diagonal.x - 1007, diagonal.y - 980) >= 32);
  preview.attacks = { attack: { phase: 'flight' } };
  assert.equal(preview.resolvePlayerStep(start, end, bounds, 8), end);
});

test('switching to the refined spider walk preserves travel, cycle phase, and frame rate', () => {
  const sprite = {
    setOrigin() { return this; }, setScale() { return this; }, setDepth() { return this; },
    setX(x) { this.x = x; }, setFrame(frame) { this.frame = frame; },
    setTexture(texture, frame) { this.texture = texture; this.setFrame(frame); },
  };
  const settings = { ...spiderWalkSettings };
  try {
    Object.assign(spiderWalkSettings, { mode: '8', fps: 10, speed: 52 });
    const preview = new GiantSpiderPreview({ add: { sprite: () => sprite } });
    preview.update(320);
    const position = sprite.x;
    const cycle = preview.cycle;
    assert.equal(sprite.frame, 3);

    spiderWalkSettings.mode = 'refined';
    preview.update(0);
    assert.equal(sprite.texture, spiderWalkModes.refined.texture);
    assert.equal(sprite.frame, 3);
    assert.equal(sprite.x, position);
    assert.equal(preview.cycle, cycle);
    preview.update(100);
    assert.equal(sprite.frame, 4);
    assert.ok(sprite.x < position);
  } finally {
    Object.assign(spiderWalkSettings, settings);
  }
});

test('spider bite rejects an overhead target and locks a left or right corridor during windup', () => {
  const { bout, player } = encounter();
  const spider = new GiantSpiderAttacks(bout, { x: 1040, y: 982 });
  const cfg = SPIDER_ATTACKS.bite;
  Object.assign(player, { x: 900, y: 982 });
  assert.equal(spider.begin('bite', player), false);
  Object.assign(player, { x: 1040, y: 929 });
  assert.equal(spider.begin('bite', player), false);
  Object.assign(player, { x: 1040, y: 1035 });
  assert.equal(spider.begin('bite', player), false);
  Object.assign(player, { x: 987, y: 982 });
  assert.ok(spider.begin('bite', player));
  assert.equal(spider.facing, -1);
  assert.equal(spider.attack.direction, -1);
  assert.equal(spider.frame, 0);
  assert.equal(spider.begin('jump', player), false);
  spider.update(cfg.windup - 1, player);
  assert.equal(bout.playerHp, 100);
  spider.update(1, player);
  assert.equal(spider.frame, 1);
  spider.update(cfg.active, player);
  assert.equal(bout.playerHp, 100 - cfg.damage);
  assert.equal(spider.frame, 2);
  spider.update(cfg.recovery, player);
  Object.assign(player, { x: 1093, y: 982 });
  assert.ok(spider.begin('bite', player));
  assert.equal(spider.facing, 1);
  assert.equal(spider.attack.direction, 1);
  player.x = 987;
  spider.update(cfg.windup, player);
  spider.update(cfg.active, player);
  assert.equal(spider.facing, 1);
  assert.equal(bout.playerHp, 100 - cfg.damage);
  spider.update(cfg.recovery, player);
  player.x = 1093;
  assert.ok(spider.begin('bite', player));
  spider.update(cfg.windup + cfg.active, player);
  assert.equal(bout.playerHp, 100 - 2 * cfg.damage);
});

test('spider bite stays on the near side of a wall raised during windup', () => {
  const { bout, player } = encounter();
  const spider = new GiantSpiderAttacks(bout, { x: 1040, y: 982 });
  Object.assign(player, { x: 1093, y: 982 });
  assert.ok(spider.begin('bite', player));
  bout.raisedObstacle = { rect: { x: 1068, y: 959, width: 10, height: 45 } };
  spider.update(SPIDER_ATTACKS.bite.windup + SPIDER_ATTACKS.bite.active, player);
  assert.equal(bout.playerHp, 100);
  spider.update(SPIDER_ATTACKS.bite.recovery, player);
  assert.equal(spider.begin('bite', player), false);
});

test('spider jump warns at a fixed landing, allows a sidestep and keeps its feet inside the arena', () => {
  const cfg = SPIDER_ATTACKS.jump;
  const point = { x: 1040, y: 982 };
  for (const dodge of [false, true]) {
    const { bout, player } = encounter();
    const spider = new GiantSpiderAttacks(bout, point);
    Object.assign(player, { x: 920, y: 982 });
    assert.ok(spider.begin('jump', player));
    player.x = 960;
    spider.update(cfg.windup, player);
    const warned = { ...spider.warning };
    assert.equal(warned.x, 960);
    if (dodge) player.y += 60;
    spider.update(cfg.flight / 2, player);
    assert.deepEqual(spider.warning, warned);
    assert.equal(spider.lift, cfg.height);
    spider.update(cfg.flight / 2, player);
    assert.equal(spider.lift, 0);
    assert.equal(spider.warning, null);
    assert.deepEqual(spider.impact, warned);
    assert.equal(bout.playerHp, dodge ? 100 : 100 - cfg.damage);
  }
  const wall = rectangleFootObstacle({ x: 972, y: 924, width: 14, height: 116 });
  const { bout } = encounter([wall]);
  const blocked = spiderLanding(bout, point, { x: 914, y: 982 });
  assert.ok(blocked.x >= 986 + SPIDER_ATTACKS.footRadius);
  assert.equal(bout.space.trace(point, blocked, SPIDER_ATTACKS.footRadius).blocked, false);
  const edge = spiderLanding(bout, { x: 710, y: 520 }, { x: 400, y: 300 });
  assert.ok(edge.x >= 680 + SPIDER_ATTACKS.footRadius && edge.y >= 485 + SPIDER_ATTACKS.footRadius);
});

test('spider clears the low Ruins wall but cancels a point-blank hop into the pillar', () => {
  const map = JSON.parse(readFileSync(new URL('../public/assets/maps/swamp-v3-large.tmj', import.meta.url)));
  const terrain = spiderJumpTerrain(map, { left: 0, top: 0, right: 1920, bottom: 1920 });
  const { bout: wallBout } = encounter(readFootObstacles(map));
  const nearWall = { x: 1015, y: 680 };
  assert.equal(wallBout.space.trace(nearWall, nearWall, 19).blocked, true);
  const beyond = spiderLanding(wallBout, { x: 1015, y: 761 }, nearWall, SPIDER_ATTACKS, terrain);
  assert.ok(beyond && beyond.y < nearWall.y);
  assert.equal(wallBout.space.trace(beyond, beyond, 19).blocked, false);
  for (const [kind, from, target] of [
    ['jump', { x: 1015, y: 761 }, { x: 1015, y: 647 }],
    ['web-jump', { x: 1015, y: 761 }, { x: 1015, y: 647 }],
    ['web-jump', { x: 894, y: 893 }, { x: 754, y: 894 }],
    ['jump', { x: 977, y: 893 }, { x: 754, y: 894 }],
  ]) {
    const { bout, player } = encounter(readFootObstacles(map));
    bout.enemies = [];
    Object.assign(player, target);
    const spider = new GiantSpiderAttacks(bout, from, SPIDER_ATTACKS, terrain);
    assert.ok(spider.begin(kind, player));
    let crossedAtHeight = false, peak = 0;
    for (let ms = 0; ms < 5500 && spider.busy; ms += 10) {
      bout.update(10, player);
      spider.update(10, player);
      peak = Math.max(peak, spider.lift);
      if (terrain.low.trace(spider.point, spider.point, SPIDER_ATTACKS.footRadius).blocked) {
        assert.ok(spider.lift >= SPIDER_ATTACKS.jump.height * .5);
        crossedAtHeight = true;
      }
    }
    assert.equal(spider.busy, false);
    assert.equal(spider.lift, 0);
    assert.equal(bout.space.trace(spider.point, spider.point, SPIDER_ATTACKS.footRadius).blocked, false);
    if (target.x === 1015) {
      assert.equal(crossedAtHeight, true);
      assert.equal(spider.point.y, target.y - 3);
      assert.equal(bout.playerHp, 100 - SPIDER_ATTACKS.jump.damage);
    } else {
      assert.equal(bout.playerHp, 100);
      assert.ok(spider.point.x >= 889);
      if (from.x === 894) {
        assert.equal(peak, 0);
        assert.equal(spider.impact, undefined);
        assert.deepEqual(spider.point, from);
      }
    }
  }
});

test('spider returns to its takeoff point when a temporary wall blocks its landing in flight', () => {
  const { bout, player } = encounter();
  const from = { x: 1040, y: 980 };
  const spider = new GiantSpiderAttacks(bout, from);
  Object.assign(player, { x: 1170, y: 983 });
  assert.ok(spider.begin('jump', player));
  spider.update(SPIDER_ATTACKS.jump.windup + 200, player);
  bout.icePillar = { rect: { x: 1158, y: 945, width: 24, height: 75 } };
  for (let ms = 0; ms < 2000 && spider.busy; ms += 10) spider.update(10, player);
  assert.equal(spider.busy, false);
  assert.equal(spider.warning, null);
  assert.equal(spider.lift, 0);
  assert.deepEqual(spider.point, from);
  assert.equal(bout.playerHp, 100);
});

test('spider web traps spawn on hit, wall and range, slow feet on the same side and expire', () => {
  const wall = rectangleFootObstacle({ x: 972, y: 924, width: 14, height: 116 });
  const cfg = SPIDER_ATTACKS.web;
  for (const scenario of ['hit', 'wall', 'dodge']) {
    const { bout, player } = encounter(scenario === 'wall' ? [wall] : []);
    bout.enemies = [];
    const spider = new GiantSpiderAttacks(bout, { x: 1040, y: 982 });
    Object.assign(player, { x: 910, y: 982 });
    assert.ok(spider.begin('web', player));
    if (scenario === 'dodge') player.y += 75;
    spider.update(cfg.windup, player);
    assert.ok(spider.projectile);
    for (let i = 0; i < 80 && spider.busy; i++) spider.update(25, player);
    assert.equal(spider.projectile, null);
    assert.equal(spider.webbed, scenario === 'hit');
    assert.equal(bout.speedFactor, scenario === 'hit' ? 0.4 : 1);
    assert.equal(bout.playerHp, 100);
    assert.equal(spider.traps.length, 1, scenario);
    const [trap] = spider.traps;
    assert.equal(trap.lifetime, 10000);
    if (scenario === 'wall') {
      assert.ok(Math.abs(trap.x - (986 + cfg.radius)) < 0.1);
      Object.assign(player, { x: 967, y: trap.y });
      bout.update(trap.warningMs, player);
      assert.equal(bout.speedFactor, 1);
    } else if (scenario === 'dodge') {
      assert.ok(Math.abs(Math.hypot(trap.x - 1014, trap.y - 962) - cfg.range) < 0.1);
    }
    Object.assign(player, { x: trap.x, y: trap.y });
    if (scenario !== 'wall') {
      bout.update(trap.warningMs - 1, player);
      assert.equal(bout.speedFactor, scenario === 'hit' ? 0.4 : 1);
      bout.update(1, player);
    } else bout.update(1, player);
    assert.equal(bout.speedFactor, 0.28);
    bout.update(2000, player);
    player.y += 80;
    bout.update(16, player);
    assert.equal(bout.speedFactor, 1);
    Object.assign(player, { x: trap.x, y: trap.y });
    bout.update(trap.lifetime - trap.age - 1, player);
    assert.equal(bout.speedFactor, 0.28);
    bout.update(1, player);
    assert.equal(bout.speedFactor, 1);
    assert.equal(spider.traps.length, 0);
  }
});

test('spider combo gives a direct web hit a narrow walking escape', () => {
  for (const [reactionDelay, expectHit] of [[0, false], [180, true], [Infinity, true]]) {
    const { bout, player } = encounter();
    bout.enemies = [];
    Object.assign(player, { x: 980, y: 982 });
    const spider = new GiantSpiderAttacks(bout, { x: 1100, y: 982 });
    assert.ok(spider.begin('web-jump', player));
    let impactAt, warning;
    for (let ms = 10; ms <= 4000 && !spider.impact; ms += 10) {
      if (impactAt != null && ms - impactAt > reactionDelay) player.x -= PLAYER_SPEED * bout.speedFactor / 100;
      bout.update(10, player);
      spider.update(10, player);
      if (impactAt == null && spider.traps.length) {
        impactAt = ms;
        assert.equal(spider.traps[0].x, player.x);
        assert.equal(bout.speedFactor, SPIDER_ATTACKS.web.slowSpeed);
      }
      if (!warning && spider.warning) {
        assert.equal(ms - impactAt, SPIDER_ATTACKS.combo.interval);
        assert.equal(spider.attack.phase, 'windup');
        assert.equal(spider.warning.x, player.x);
        warning = { ...spider.warning };
      }
      if (spider.warning) assert.deepEqual(spider.warning, warning);
    }
    assert.ok(impactAt && warning && spider.impact);
    assert.equal(bout.playerHp, expectHit ? 100 - SPIDER_ATTACKS.jump.damage : 100);
    if (!expectHit) {
      const feet = playerFeetBox(player);
      const margin = spider.impact.x - (feet.x + feet.width) - SPIDER_ATTACKS.jump.radius;
      assert.ok(margin > 0 && margin < 5, `escape margin ${margin}`);
    }
  }
});

test('spider combo follows a missed web or wall impact and clears a queued attack on exit', () => {
  for (const scenario of ['dodge', 'wall', 'exit']) {
    const wall = rectangleFootObstacle({ x: 972, y: 924, width: 14, height: 116 });
    const { bout, player } = encounter(scenario === 'wall' ? [wall] : []);
    bout.enemies = [];
    const spider = new GiantSpiderAttacks(bout, { x: 1040, y: 982 });
    Object.assign(player, { x: 910, y: 982 });
    assert.ok(spider.begin('web-jump', player));
    if (scenario === 'dodge') player.y += 75;
    for (let ms = 0; ms < 3000 && spider.traps.length === 0; ms += 10) spider.update(10, player);
    assert.equal(spider.traps.length, 1, scenario);
    assert.equal(spider.webbed, scenario === 'exit');
    assert.ok(spider.busy && !spider.warning);
    if (scenario === 'exit') {
      spider.destroy();
      spider.update(2000, player);
      assert.equal(spider.traps.length, 0);
      assert.equal(spider.busy, false);
      continue;
    }
    for (let ms = 0; ms < 2000 && !spider.impact; ms += 10) spider.update(10, player);
    assert.ok(spider.impact, scenario);
    if (scenario === 'wall') {
      assert.equal(bout.playerHp, 100);
      assert.ok(spider.point.x >= 986 + SPIDER_ATTACKS.footRadius);
    }
  }
});

test('spider barrage locks four shots at a time, reacts to a reversal and never stacks slow', () => {
  const wall = rectangleFootObstacle({ x: 970, y: 920, width: 14, height: 125 });
  for (const [scenario, target] of [
    ['moving', { x: 905, y: 990 }],
    ['wall', { x: 905, y: 990 }],
    ['edge', { x: 1340, y: 1120 }],
  ]) {
    const { bout, player } = encounter(scenario === 'wall' ? [wall] : []);
    bout.enemies = [];
    Object.assign(player, target);
    if (scenario === 'moving') player.body = { velocity: { x: 0, y: 128 } };
    const spider = new GiantSpiderAttacks(bout, { x: 1060, y: 990 });
    const { barrage } = SPIDER_ATTACKS;
    assert.ok(spider.begin('barrage', player));
    spider.update(barrage.windup - 1, player);
    assert.equal(spider.projectiles.length, 0);
    spider.update(1, player);
    assert.equal(spider.projectiles.length, 1);
    const locked = structuredClone(spider.attack.targets);
    assert.equal(locked.length, 4);
    const firstShot = spider.projectile;
    const firstEnd = { ...firstShot.end };
    if (scenario === 'moving') {
      assert.deepEqual(locked[0].impact, target);
      assert.ok(locked[1].impact.y > player.y + 110);
      player.body.velocity.y = -128;
    }
    spider.update(barrage.interval * 4 + barrage.wavePause - 1, player);
    assert.deepEqual(spider.attack.targets, locked);
    assert.deepEqual(firstShot.end, firstEnd);
    spider.update(1, player);
    const second = spider.attack.targets.slice(4);
    assert.equal(second.length, 4);
    assert.deepEqual(spider.attack.targets.slice(0, 4), locked);
    if (scenario === 'moving') assert.ok(second[0].impact.y < player.y - 100);
    const impacts = spider.attack.targets.map(shot => shot.impact);
    if (scenario !== 'wall') {
      assert.equal(new Set(impacts.map(({ x, y }) => x + ',' + y)).size, 8);
      assert.ok(impacts.every((p, i) => impacts.slice(i + 1).every(q => Math.hypot(q.x-p.x,q.y-p.y) > 24)));
    }
    for (let ms = 0; ms < 3000 && spider.busy; ms += 16) spider.update(16, player);
    assert.equal(spider.busy, false);
    assert.equal(spider.traps.length, 8);
    assert.equal(spider.impact, undefined);
    for (const trap of spider.traps) {
      assert.equal(trap.radius, barrage.radius);
      assert.equal(trap.lifetime, barrage.lifetime);
      if (scenario === 'wall') assert.ok(!bout.space.trace(trap, trap).blocked && trap.x >= 984);
    }
    if (scenario !== 'wall') {
      assert.deepEqual(spider.traps.map(({x,y})=>x+','+y).sort(), impacts.map(({x,y})=>x+','+y).sort());
    }
    const first = spider.traps[0];
    bout.addArea('spider-web', spider.webSource, first);
    Object.assign(player, first);
    bout.update(first.warningMs, player);
    assert.equal(bout.speedFactor, .28);
    assert.equal(bout.playerHp, 100);
    spider.destroy();
    assert.equal(spider.traps.length, 0);
    assert.equal(bout.speedFactor, 1);
  }
});

test('spider AI uses real health and routes around the left Ruins column before attacking', () => {
  const map = JSON.parse(readFileSync(new URL('../public/assets/maps/swamp-v3-large.tmj', import.meta.url)));
  const { bout, player } = encounter(readFootObstacles(map));
  Object.assign(player, { x: 748, y: 890 });
  const spider = new GiantSpiderAttacks(bout, { x: 933, y: 886 });
  const fighter = new GiantSpiderAI(spider);
  bout.enemies = [fighter];
  assert.equal(fighter.enemy.hp, SPIDER_AI.hp);
  for (let ms = 0; ms < 6000 && !spider.attack; ms += 16) {
    const previous = { ...spider.point };
    bout.update(16, player);
    assert.equal(bout.space.trace(previous, spider.point, SPIDER_ATTACKS.footRadius).blocked, false);
  }
  assert.ok(spider.attack);
  assert.ok(Math.hypot(spider.point.x-player.x,spider.point.y-player.y)<185);
  assert.equal(bout.hitEnemy({ damage: 6 }, fighter, spider.point, player), 6);
  assert.equal(fighter.enemy.hp, SPIDER_AI.hp - 6);
  bout.hitEnemy({ damage: SPIDER_AI.hp }, fighter, spider.point, player);
  assert.equal(fighter.finished, true);
  assert.equal(spider.busy, false);
  assert.equal(spider.traps.length, 0);
});

test('spider AI intercepts a steady runner and the fixed jump warning allows a dodge', () => {
  for (const dodge of [false, true]) {
    const { bout, player } = encounter();
    Object.assign(player, { x: 875, y: 1035, body: { velocity: { x: 128, y: 0 } } });
    const spider = new GiantSpiderAttacks(bout, { x: 790, y: 980 });
    bout.enemies = [new GiantSpiderAI(spider)];
    for (let ms = 0; ms < 2300 && !spider.impact; ms += 16) {
      if (dodge && spider.warning) Object.assign(player.body.velocity, { x: 0, y: -128 });
      player.x += player.body.velocity.x * .016;
      player.y += player.body.velocity.y * .016;
      bout.update(16, player);
    }
    assert.ok(spider.impact);
    assert.equal(bout.playerHp, dodge ? 100 : 82);
  }
});

test('spider AI leads a moving player with a fixed horizontal bite lane, which a reversal can escape', () => {
  for (const dodge of [false, true]) {
    const { bout, player } = encounter();
    Object.assign(player, { x: 1010, y: 990, body: { velocity: { x: 0, y: 128 } } });
    const spider = new GiantSpiderAttacks(bout, { x: 1052, y: 990 });
    const fighter = new GiantSpiderAI(spider);
    bout.enemies = [fighter];
    const plan = fighter.planBite(player);
    assert.ok(plan);
    assert.ok(fighter.start('bite', player, plan));
    const attack = spider.attack;
    for (let ms = 0; ms < 850 && spider.attack === attack; ms += 16) {
      if (dodge && ms >= 145) player.body.velocity.y = -128;
      player.y += player.body.velocity.y * .016;
      bout.update(16, player);
      if (attack.phase === 'strike') {
        assert.equal(spider.point.y, plan.align.y);
        assert.equal(spider.facing, -1);
      }
    }
    assert.equal(bout.playerHp, dodge ? 100 : 88);
  }
});

test('spider AI circles stationary targets above and below it, including near the edge', () => {
  for (const [x, y, dy] of [[1017, 1000, 57], [1017, 1000, -57], [1332, 1030, -57]]) {
    const { bout, player } = encounter();
    Object.assign(player, { x, y });
    const spider = new GiantSpiderAttacks(bout, { x, y: y + dy });
    bout.enemies = [new GiantSpiderAI(spider)];
    for (let ms = 0; ms < 2500 && bout.playerHp === 100; ms += 16) bout.update(16, player);
    assert.equal(bout.playerHp, 88);
    assert.ok(Math.abs(spider.point.x - player.x) >= 35);
    assert.equal(spider.facing, Math.sign(player.x - spider.point.x));
  }
});

test('spider chase filters alternating horizontal steps but turns on a committed reversal', () => {
  const { bout } = encounter();
  const spider = new GiantSpiderAttacks(bout, { x: 1040, y: 982 });
  const fighter = new GiantSpiderAI(spider);
  for (let frame = 0; frame < 60; frame++) {
    fighter.clock += 16;
    fighter.faceMovement(frame % 2 ? 2 : -2);
    assert.equal(spider.facing, -1);
  }
  for (let frame = 0; frame < 7; frame++) {
    fighter.clock += 16;
    fighter.faceMovement(2);
  }
  assert.equal(spider.facing, 1);
  for (let frame = 0; frame < 7; frame++) {
    fighter.clock += 16;
    fighter.faceMovement(-2);
  }
  assert.equal(spider.facing, 1);
  fighter.clock += SPIDER_AI.turnCooldownMs;
  fighter.faceMovement(-2);
  assert.equal(spider.facing, -1);
});

test('spider AI switches to Jump or Web when both lateral attack positions are blocked', () => {
  const obstacles = [975, 1065].map(x =>
    rectangleFootObstacle({ x, y: 1002, width: 40, height: 64 }));
  for (const kind of ['jump', 'web']) {
    const { bout, player } = encounter(obstacles);
    Object.assign(player, { x: 1040, y: 1032 });
    const spider = new GiantSpiderAttacks(bout, { x: 1040, y: 976 });
    const fighter = new GiantSpiderAI(spider);
    bout.enemies = [fighter];
    bout.aiRandom = () => 0;
    if (kind === 'web') fighter.cooldowns.jump = Infinity;
    for (let ms = 0; ms < 1500 && !spider.attack; ms += 16) bout.update(16, player);
    assert.equal(spider.attack?.kind, kind);
  }
});

test('spider AI chains only when the target remains in reach and ends the combo after Bite', () => {
  for (const [opening, expected, flee] of [
    ['barrage', ['barrage', 'jump', 'bite'], false],
    ['jump', ['jump', 'bite'], false],
    ['web-jump', ['web', 'jump', 'bite'], false],
    ['web-jump', ['web'], true],
  ]) {
    const { bout, player } = encounter();
    Object.assign(player, { x: 980, y: 990 });
    const spider = new GiantSpiderAttacks(bout, { x: 1120, y: 1040 });
    const fighter = new GiantSpiderAI(spider);
    bout.enemies = [fighter];
    bout.aiRandom = () => 0;
    if (opening === 'jump') bout.addArea('spider-web', spider.webSource, player);
    assert.ok(fighter.start(opening, player));
    if (opening === 'jump') {
      assert.deepEqual(spider.warning, spider.attack.landing);
      assert.ok(spider.jumpConfig.flight > spider.config.jump.flight);
    }
    const seen = [];
    for (let ms = 0; ms < 9000; ms += 16) {
      if (flee && spider.traps.length) Object.assign(player, { x: 730, y: 900 });
      const current = spider.attack?.kind;
      if (current && seen.at(-1) !== current) seen.push(current);
      if (!current && !spider.busy && !fighter.followUp) break;
      bout.update(16, player);
    }
    assert.deepEqual(seen, expected, opening);
    assert.equal(bout.playerHp, flee ? 100 : 70, opening);
    assert.equal(spider.busy, false);
  }
});

function encounter(obstacles=[]) {
  const bounds={left:0,top:0,right:1920,bottom:1920};
  const bout=new CombatBout(undefined,Math.random,Math.random,{space:createCombatSpace(obstacles,bounds),continuous:true});
  bout.reset([]);
  bout.started=true;
  const actor=createLichCombat(bout,createMobTerrain(obstacles,bounds,12));
  bout.enemies.push(actor);
  const player={x:LICH_HOME.x+38,y:LICH_HOME.y,combatGeometry:SWAMP_PLAYER_COMBAT_GEOMETRY};
  return {actor,bout,player};
}

test('phase four dialogue types each line and holds it for two seconds', () => {
  const lines=[
    "THAT'S IT! I'M DONE WITH THESE RIDICULOUS SUMMONS!",
    'BACK TO THE ONLY SPELL THAT ACTUALLY WORKS...',
    'SKULLS! MORE SKULLS! ALL THE SKULLS!',
  ];
  assert.equal(phaseFourSpeech(459).text,'');
  let age=460;
  for(const line of lines){
    assert.equal(phaseFourSpeech(age).text,line[0]);
    assert.equal(phaseFourSpeech(age+line.length*24).text,line);
    assert.equal(phaseFourSpeech(age+line.length*24+1999).text,line);
    age+=line.length*24+2280;
  }
  assert.equal(phaseFourSpeech(age).done,true);
  assert.equal(phaseFourSpeech(460,true).text,lines[0]);
});

test('phase four protects the Lich and lets launched skulls finish before the outro', () => {
  for(const attacked of [false,true]){
    const {actor,bout,player}=encounter();
    actor.enemy.hp=128;
    actor.beginPhaseFour();
    const phase=actor.phaseFour, view={left:700,right:1380};
    bout.suspended=true;
    phase.update(5000,player,view);
    assert.equal(phase.elapsed,0);
    bout.suspended=false;
    let wardFlashes=0;
    actor.onWardBlock=()=>wardFlashes++;
    if(attacked){
      assert.equal(actor.takeHit(500,player),false);
      assert.equal(bout.hitEnemy({damage:4},actor,actor.enemy,player,false,{periodic:true}),0);
      assert.equal(wardFlashes,1);
    }
    phase.update(5999,player,view);
    assert.equal(phaseFourCombatLine(phase),'');
    phase.update(1,player,view);
    assert.equal(phaseFourCombatLine(phase),"OH, AND A FEW BATS WOULDN'T HURT!");
    assert.equal(bout.suspended,false);
    phase.update(16999,player,view);
    assert.equal(phase.state,'combat');
    assert.equal(phaseFourCombatLine(phase),'');
    assert.ok(actor.formation);
    assert.ok(phase.bats.length);
    bout.update(670,player);
    assert.ok(actor.shots.length&&actor.skullWarnings.length);
    phase.update(1,player,view);
    assert.equal(phase.state,'draining');
    assert.equal(phase.elapsed,23000);
    assert.equal(phaseFourCombatLine(phase),'');
    assert.equal(actor.enemy.hp,128);
    assert.deepEqual(bout.enemies,[actor]);
    assert.equal(actor.formation,null);
    assert.deepEqual(actor.skullWarnings,[]);
    assert.ok(actor.shots.length);
    phase.update(10,player,view);
    assert.equal(phase.state,'draining');
    for(let i=0;i<100&&actor.shots.length;i++)bout.update(50,player);
    assert.deepEqual(actor.shots,[]);
    phase.update(50,player,view);
    assert.equal(phase.state,'outro');
    assert.equal(phaseFourCombatLine(phase),"WAIT... I'M OUT OF SKULLS?! HOW IS THAT EVEN POSSIBLE?!");
    phase.update(LICH_PHASE_FOUR.outroDuration-1,player,view);
    assert.equal(phase.state,'outro');
    phase.update(1,player,view);
    assert.equal(phase.state,'complete');
    assert.equal(phaseFourCombatLine(phase),'');
    phase.update(5000,player,view);
    assert.equal(actor.formation,null);
    assert.deepEqual(phase.bats,[]);
  }
});

test('phase five introduces Safe Mode in sequence, then keeps the Lich protected with spectral attacks only', () => {
  assert.deepEqual([0,1500,3300,5900,7500,10400].map(phaseFiveIntroLine),[
    'WAIT A MINUTE...', "YOU'VE GOT TO BE KIDDING ME.",
    'THIS ENTIRE TIME... MY STAFF WAS IN SAFE MODE?!', 'HA! THERE WE GO!',
    'NOW... LET ME SHOW YOU WHAT REAL SUMMONING LOOKS LIKE!', '',
  ]);
  const { actor, bout, player }=encounter();
  const phase=Object.create(LichPhaseFive.prototype);
  Object.assign(phase,{config:LICH_PHASE_FIVE,lich:actor,state:'combat',spectralDelay:0});
  const spider=new GiantSpiderAttacks(bout,{x:1100,y:982});
  const fighter=new GiantSpiderAI(spider);
  phase.spider={attacks:spider,fighter};
  actor.phaseFive=phase;
  actor.cooldown=0;
  spider.attack={kind:'barrage'};
  actor.update(16,player);
  assert.equal(actor.attack,null);
  spider.attack=null;
  assert.equal(actor.takeHit(40,player),false);
  actor.update(16,player);
  assert.equal(actor.attack.kind,'special');
  assert.ok(phase.spectralDelay>=5000&&phase.spectralDelay<=7000);
});

function columnChase(index, direction, { cardinal = false, widenAfterWeb = false } = {}) {
  const map = JSON.parse(readFileSync(new URL('../public/assets/maps/swamp-v3-large.tmj', import.meta.url)));
  const columns = ruinsColumnCenters(map);
  const column = columns[index];
  const obstacles = readFootObstacles(map);
  const bounds = { left: 0, top: 0, right: 1920, bottom: 1920 };
  const walk = createFootCollision(obstacles, bounds, SWAMP_PLAYER_FOOT_RADIUS);
  const { bout, player } = encounter(obstacles);
  const radius = 94;
  const onRing = angle => ({ x: column.x + Math.cos(angle) * radius, y: column.y + Math.sin(angle) * radius });
  const cornersAt = (width, top, bottom) => [[-width, bottom], [-width, -top], [width, -top], [width, bottom]]
    .map(([x, y]) => ({ x: column.x + x, y: column.y + y }));
  let corners = cornersAt(60, 40, 43);
  let widened = false;
  let from = 0;
  let angle = Math.PI / 2;
  Object.assign(player, cardinal ? corners[0] : onRing(angle), { body: { velocity: {} } });
  const spider = new GiantSpiderAttacks(bout, cardinal ? { x: 1120, y: 982 } : onRing(angle - direction * 2.7),
    SPIDER_ATTACKS, spiderJumpTerrain(map, bounds));
  const attempts = [];
  const fighter = new GiantSpiderAI(spider, { columns, onColumnIntercept: () => attempts.push(fighter.clock) });
  bout.enemies = [fighter];
  bout.aiRandom = () => .4;
  bout.hurt = () => {};
  return { spider, fighter, bout, player, column, attempts,
    get widened() { return widened; },
    step(turn, respectSlow = false) {
      const stride = PLAYER_SPEED * .016 * (respectSlow ? bout.speedFactor : 1);
      let point;
      if (cardinal) {
        // Walk one cardinal direction at a time with the same swept foot collision as WASD.
        const to = (from + turn + 4) % 4;
        const axis = corners[from].x === corners[to].x ? 'y' : 'x';
        const sign = Math.sign(corners[to][axis] - corners[from][axis]);
        point = walk(player, { ...player, [axis]: player[axis] + sign * stride });
        if ((corners[to][axis] - point[axis]) * sign <= 0) {
          from = to;
          if (widenAfterWeb && !widened && from === 0 && spider.traps.length) {
            widened = true;
            corners = cornersAt(126, 90, 90);
          }
        }
      } else {
        angle += turn * stride / radius;
        point = bout.space.trace(player, onRing(angle), 12).point;
      }
      Object.assign(player.body.velocity, { x: (point.x - player.x) / .016, y: (point.y - player.y) / .016 });
      Object.assign(player, point);
      bout.update(16, player);
    },
  };
}

test('spider intercepts both directions at either Ruins column with a clear ground Web and valid Jump', () => {
  for (const index of [0, 1]) for (const direction of [-1, 1]) {
    const { spider, fighter, bout, column, step } = columnChase(index, direction);
    const intercept = fighter.columnIntercept;
    let triggered, shot, mark, landing;
    for (let time = 0; time < 8000 && !landing; time += 16) {
      step(direction);
      if (intercept.plan && !triggered) {
        triggered = time;
        assert.deepEqual(intercept.sample.column, column);
        assert.equal(intercept.sample.direction, direction);
      }
      if (!shot) {
        shot = spider.projectiles.find(projectile => projectile.floorTarget);
        if (shot) {
          mark = { ...shot.end };
          assert.equal(bout.space.trace(shot.point, mark, spider.config.web.radius).blocked, false);
        }
      } else if (spider.warning) landing = spider.warning;
    }
    assert.ok(triggered >= 3000 && triggered < 3400, `detect ${index}/${direction}`);
    assert.ok(shot && landing, `intercept ${index}/${direction}`);
    assert.ok(spider.traps.some(trap => Math.hypot(trap.x - mark.x, trap.y - mark.y) < .02));
    assert.equal(bout.space.trace(landing, landing, spider.config.footRadius).blocked, false);
  }
});

test('brief cover does not trigger spider interception and reversing cancels an unlaunched floor Web', () => {
  const short = columnChase(0, 1);
  for (let i = 0; i < 80; i++) short.step(1);
  for (let i = 0; i < 240; i++) short.step(0);
  assert.deepEqual(short.attempts, []);

  const loop = columnChase(0, 1);
  for (let i = 0; i < 490 && !loop.spider.attack?.orbitWeb; i++) loop.step(1);
  assert.ok(loop.spider.attack?.orbitWeb);
  for (let i = 0; i < 12; i++) loop.step(-1);
  assert.equal(loop.fighter.columnIntercept.plan, null);
  assert.equal(Boolean(loop.spider.attack?.orbitWeb), false);
  assert.equal(loop.spider.projectiles.some(shot => shot.floorTarget), false);
  loop.fighter.stop();
  assert.equal(loop.fighter.columnIntercept.sample, null);
});

test('spider can complete repeated interceptions at either column while Felipe is slowed by webs', () => {
  for (const index of [0, 1]) for (const direction of [-1, 1]) {
    const { spider, fighter, bout, attempts, step } = columnChase(index, direction);
    const intercept = fighter.columnIntercept;
    const shots = new Set(), landings = new Set();
    let retryAt = 0, cooldowns = 0, slow = false;
    for (let time = 0; time < 29000 && landings.size < 3; time += 16) {
      const before = attempts.length;
      const plan = intercept.plan;
      step(direction, true);
      slow ||= bout.speedFactor < 1;
      if (attempts.length > before) assert.ok(fighter.clock >= retryAt);
      if (intercept.retryAt !== retryAt) {
        retryAt = intercept.retryAt;
        assert.equal(retryAt - fighter.clock, SPIDER_INTERCEPT_COOLDOWN_MS);
        cooldowns++;
      }
      for (const shot of spider.projectiles) if (shot.floorTarget) shots.add(shot);
      if (plan?.phase === 'jump' && spider.impact &&
          Math.hypot(spider.impact.x - plan.jump.landing.x, spider.impact.y - plan.jump.landing.y) < .02) {
        landings.add(spider.impact);
      }
    }
    assert.ok(slow && cooldowns >= 2);
    assert.ok(shots.size >= 3 && landings.size >= 3, `${index}/${direction}: ${shots.size} shots, ${landings.size} jumps`);
    const marks = [...shots].map(shot => shot.end);
    assert.ok(marks.slice(1).some(mark => Math.hypot(mark.x - marks[0].x, mark.y - marks[0].y) > 32));
  }
});

test('spider executes repeated interceptions on tight WASD paths along either column', () => {
  for (const index of [0, 1]) for (const direction of [-1, 1]) {
    const { spider, player, column, fighter, bout, step } = columnChase(index, direction, { cardinal: true });
    const intercept = fighter.columnIntercept;
    const shots = new Set(), armed = new Set();
    let closest = Infinity;
    for (let ms = 0; ms < 30000 && armed.size < 3; ms += 16) {
      step(direction, true);
      closest = Math.min(closest, Math.hypot(player.x - column.x, player.y - column.y));
      if (intercept.sample) assert.equal(intercept.sample.column, column);
      for (const shot of spider.projectiles) if (shot.floorTarget && !shots.has(shot)) {
        assert.equal(bout.space.trace(shot.point, shot.end, spider.config.web.radius).blocked, false);
        shots.add(shot);
      }
      for (const shot of shots) if (spider.traps.some(trap => Math.hypot(trap.x - shot.end.x, trap.y - shot.end.y) < .02)) armed.add(shot);
    }
    assert.ok(closest < 46, `tight route ${index}/${direction} only reached ${closest}px`);
    assert.ok(armed.size >= 3, `${index}/${direction}: ${shots.size} shots, ${armed.size} armed webs`);
  }
});

test('spider continues arming floor webs if Felipe widens his route after the first trap', () => {
  for (const index of [0, 1]) for (const direction of [-1, 1]) {
    const chase = columnChase(index, direction, { cardinal: true, widenAfterWeb: true });
    const { spider, player, column, fighter, step } = chase;
    const intercept = fighter.columnIntercept;
    const wideShots = new Set(), armed = new Set();
    let visitedWideCorner = false;
    for (let ms = 0; ms < 38000 && armed.size < 3; ms += 16) {
      step(direction, true);
      if (!chase.widened) continue;
      if (Math.hypot(player.x - column.x, player.y - column.y) > 146) {
        visitedWideCorner = true;
        assert.equal(intercept.sample?.column, column);
      }
      for (const shot of spider.projectiles) if (shot.floorTarget) wideShots.add(shot);
      for (const trap of spider.traps) if (trap.age >= trap.warningMs &&
          [...wideShots].some(shot => Math.hypot(trap.x - shot.end.x, trap.y - shot.end.y) < .02)) armed.add(trap);
    }
    assert.ok(visitedWideCorner && armed.size >= 3, `${index}/${direction}: ${armed.size} armed webs after widening`);
  }
});

function aerialSpider(playerPoint) {
  const map = JSON.parse(readFileSync(new URL('../public/assets/maps/swamp-v3-large.tmj', import.meta.url)));
  const { bout, player } = encounter(readFootObstacles(map));
  const spider = new GiantSpiderAttacks(bout, { x: 1120, y: 982 });
  const fighter = new GiantSpiderAI(spider);
  bout.enemies = [fighter];
  Object.assign(player, playerPoint, { body: { velocity: { x: 0, y: 0 } } });
  const launch = () => startDeathFromAbove(spider, player, () => 480);
  const advance = (phase, tick) => {
    for (let frame = 0; frame < 560 && (spider.deathFromAbove?.phase ?? 'idle') !== phase; frame++) {
      tick?.();
      bout.update(16, player);
    }
    assert.equal(spider.deathFromAbove?.phase ?? 'idle', phase);
  };
  return { spider, fighter, bout, player, launch, advance };
}

test('Death From Above launches vertically, warns every rainfall shot, and locks only once', () => {
  const { spider, fighter, bout, player, launch, advance } = aerialSpider({ x: 999, y: 970 });
  assert.equal(launch(), true);
  assert.equal(launch(), false);
  advance('rise');
  assert.equal(bout.hitEnemy({ damage: 30 }, fighter, spider.point, player), 0);
  assert.equal(spider.begin('web', player), false);
  const before = { ...spider.point };
  advance('rain');
  assert.equal(spider.lift, 480);
  assert.deepEqual(spider.point, before);
  assert.equal(spider.deathFromAbove.visible, false);
  const drops = new Set(), traps = new Set();
  advance('track', () => {
    for (const drop of spider.deathFromAbove.drops) {
      assert.equal(bout.space.trace(drop.target, drop.target, 8).blocked, false);
      drops.add(drop);
    }
    for (const trap of spider.traps) {
      assert.ok([...drops].some(drop => drop.target.x === trap.x && drop.target.y === trap.y));
      traps.add(trap);
    }
  });
  assert.equal(drops.size, 6);
  assert.equal(traps.size, 6);
  const initialShadow = { ...spider.deathFromAbove.shadow };
  for (let i = 0; i < 12; i++) { player.x += PLAYER_SPEED * .016; bout.update(16, player); }
  assert.ok(spider.deathFromAbove.shadow.x > initialShadow.x + 14);
  const rightmost = spider.deathFromAbove.shadow.x;
  for (let i = 0; i < 12; i++) { player.x -= PLAYER_SPEED * .016; bout.update(16, player); }
  assert.ok(spider.deathFromAbove.shadow.x < rightmost - 10);
  advance('locked');
  const locked = spider.deathFromAbove.landing;
  player.x += 90;
  advance('fall');
  assert.equal(spider.point, locked);
  advance('recovery');
  assert.equal(spider.impact.aerial, true);
  assert.equal(bout.playerHp, 100);
  advance('idle');
  assert.equal(launch(), true);
  fighter.stop();
  assert.equal(spider.busy, false);
  assert.deepEqual(spider.traps, []);
});

test('Death From Above allows a walking dodge under Web Slow and damages a stationary player once', () => {
  for (const dodge of [false, true]) {
    const { spider, bout, player, launch, advance } = aerialSpider({ x: 1000, y: 982 });
    assert.equal(launch(), true);
    advance('track');
    bout.addArea('spider-web', spider.rainWebSource, player, { lifetime: 2500, warningMs: 1 });
    advance('locked');
    assert.equal(bout.speedFactor, .28);
    const config = SPIDER_DEATH_FROM_ABOVE;
    assert.ok(spider.deathFromAbove.lockedMs > config.locked);
    advance('recovery', () => { if (dodge) player.x += PLAYER_SPEED * bout.speedFactor * .016; });
    advance('idle');
    assert.equal(bout.playerHp, 100 - (dodge ? 0 : config.damage));
  }
});

test('Death From Above adjusts the landing when Felipe hugs either column', () => {
  for (const x of [826, 1214]) {
    const { spider, bout, player, launch, advance } = aerialSpider({ x, y: 936 });
    const raw = { x, y: player.y - 3 };
    assert.equal(bout.space.trace(raw, raw, spider.config.footRadius).blocked, true);
    assert.equal(launch(), true);
    advance('locked');
    const mark = spider.deathFromAbove.landing;
    assert.equal(bout.space.trace(mark, mark, spider.config.footRadius).blocked, false);
    assert.equal(bout.clearLine(player, mark), true);
    advance('recovery');
    assert.deepEqual(spider.point, mark);
  }
});

test('phase five interrupts an airborne spider at 40% then changes only its speed and bite', () => {
  const { actor, bout, player }=encounter();
  const phase=Object.create(LichPhaseFive.prototype);
  const point={x:1120,y:982};
  const attacks=new GiantSpiderAttacks(bout,point);
  const fighter=new GiantSpiderAI(attacks,{limitDamage:n=>phase.limitSpiderDamage(n)});
  attacks.attack={phase:'flight',from:point};
  attacks.point={x:1110,y:960};
  attacks.lift=27;
  Object.assign(phase,{config:LICH_PHASE_FIVE,lich:actor,state:'combat',spider:{attacks,fighter},scene:{}});
  assert.equal(bout.hitEnemy({damage:999},fighter,fighter.enemy,player),84);
  assert.equal(phase.state,'transform');
  assert.equal(fighter.enemy.hp,56);
  assert.equal(fighter.combatSuspended,true);
  assert.deepEqual(attacks.point,point);
  assert.equal(attacks.lift,0);
  assert.equal(attacks.busy,false);
  assert.equal(bout.hitEnemy({damage:999},fighter,fighter.enemy,player),0);
  phase.finishTransform();
  assert.equal(fighter.enemy.hp,56);
  assert.equal(fighter.combatSuspended,false);
  assert.equal(fighter.speed,175);
  assert.equal(attacks.config.bite.damage,20);
  assert.equal(attacks.config.bite.windup,520);
  assert.equal(attacks.config.jump,SPIDER_ATTACKS.jump);
  assert.equal(SPIDER_ATTACKS.bite.damage,12);
  assert.equal(bout.hitEnemy({damage:56},fighter,fighter.enemy,player),56);
});

test('phase four loops after the last of 48 skulls with a 1.5 s pause and no spectral bolts', () => {
  const {actor,bout,player}=encounter();
  bout.hurt=()=>{};
  actor.beginPhaseFour();
  const phase=actor.phaseFour, view={left:700,right:1380}, shots=new Set();
  phase.update(0,player,view);
  const firstFormation=actor.formation;
  let firstFinishedAt;
  while(phase.state==='combat'&&actor.formation===firstFormation){
    bout.update(10,player);
    for (const shot of actor.shots) shots.add(shot);
    if(!actor.formation)firstFinishedAt=phase.elapsed;
    phase.update(10,player,view);
  }
  assert.equal(actor.formation,null);
  assert.equal([...shots].filter(shot=>shot.kind==='skull').length,48);
  assert.equal([...shots].filter(shot=>shot.kind==='bolt').length,0);
  phase.update(firstFinishedAt+LICH_PHASE_FOUR.skullLoopPause-phase.elapsed-1,player,view);
  assert.equal(actor.formation,null);
  phase.update(1,player,view);
  assert.equal(phase.elapsed-firstFinishedAt,LICH_PHASE_FOUR.skullLoopPause);
  assert.equal(phase.state,'combat');
  assert.equal(actor.formation.batches,SKULL_FORMATION_V2.batches);
  assert.equal(actor.formation.age,0);
});

test('phase four bats spawn at intervals, wait for a clear dive, retreat, and die in one hit', () => {
  const {actor,bout,player}=encounter();
  bout.aiRandom=()=>.5;
  actor.beginPhaseFour();
  const phase=actor.phaseFour, view={left:700,right:1380};
  phase.skullDelay=Infinity;
  phase.update(2999,player,view);
  assert.equal(phase.bats.length,0);
  phase.update(1,player,view);
  const bat=phase.bats[0];
  assert.equal(bat.enemy.hp,1);
  const target={x:bat.enemy.x+50,y:bat.enemy.y+3};
  Object.assign(player,target);
  actor.shots.push({kind:'skull',x:player.x-45,y:player.y-15,angle:0,speed:190});
  bat.update(LICH_PHASE_FOUR.bat.emergeMs,player);
  assert.notEqual(bat.phase,'windup');
  actor.shots=[];
  bat.update(10,player);
  assert.equal(bat.phase,'windup');
  const aim={...bat.aim};
  player.y+=45;
  bat.update(LICH_PHASE_FOUR.bat.windupMs,player);
  assert.deepEqual(bat.aim,aim);
  assert.equal(bat.phase,'dive');
  Object.assign(player,target);
  for(let i=0;i<50&&bat.phase==='dive';i++)bat.update(10,player);
  assert.equal(bat.phase,'retreat');
  assert.equal(bout.playerHp,100-LICH_PHASE_FOUR.bat.damage);
  bat.update(LICH_PHASE_FOUR.bat.retreatMs,player);
  assert.equal(bat.phase,'rest');
  player.x+=230;
  for(let i=0;i<6;i++)phase.update(3000,player,view);
  assert.equal(phase.bats.length,5);
  assert.equal(bout.hitEnemy({damage:8},bat,bat.enemy,player),1);
  bat.elapsed=bat.deathMs;
  phase.update(1,player,view);
  assert.ok(!bout.enemies.includes(bat));
  assert.equal(phase.bats.length,5);
  actor.stop();
  assert.deepEqual(bout.enemies,[actor]);
});

test('Skulls V2 locks each batch, launches 12 + 16 + 20, and shares cleanup with V1', () => {
  const {actor,bout,player}=encounter();
  const settings=SKULL_FORMATION_V2;
  const view={left:700,right:1380};
  actor.cooldown=Infinity;
  assert.ok(actor.queueSkulls(settings,view));
  assert.equal(actor.queueSkulls(SKULL_FORMATION,view),false);
  const shots=new Set(), locked=[];
  for(let ms=10;ms<=23000&&actor.formation;ms+=10){
    const formation=actor.formation;
    const batch=formation.nextBatch;
    bout.update(10,player);
    if(formation.nextBatch>batch){
      const entries=formation.entries.slice(-settings.batches[batch].lanes.length);
      assert.ok(actor.skullWarnings.includes(entries[0].lanes[0]));
      locked.push(entries.map(entry=>entry.lanes[0].y));
      player.y=player.y===535?1120:535;
    }
    for(const shot of actor.shots) {
      if(shots.has(shot))continue;
      assert.equal(shot.y,locked.flat()[shots.size]);
      assert.equal(shot.speed,190);
      assert.equal(shot.radius,SKULL_FORMATION.radius);
      assert.equal(shot.damage,SKULL_FORMATION.damage);
      assert.equal(shot.visualScale,1.25);
      shots.add(shot);
    }
  }
  assert.deepEqual(locked.map(batch=>batch.length),Array(12).fill(4));
  assert.equal(shots.size,48);
  assert.notDeepEqual(locked[0],locked[1]);
  assert.equal(actor.formation,null);
  assert.ok(actor.queueSkulls(settings,view));
  bout.update(660,player);
  assert.ok(actor.shots.length);
  actor.stop();
  assert.deepEqual(actor.shots,[]);
  assert.deepEqual(actor.skullWarnings,[]);
  assert.ok(actor.queueSkulls(SKULL_FORMATION,view));
});

test('walking at 128 px/s survives the denser V2 from the centre and both rims', () => {
  const map=JSON.parse(readFileSync(new URL('../public/assets/maps/swamp-v3-large.tmj',import.meta.url)));
  const obstacles=readFootObstacles(map);
  for (const [label,startY,meanY,amplitude,phase,minHp] of [
    ['centre',965,964,48,3.8,80],
    ['north',535,555,31,2,60],
    ['south',1120,1080,43,2,40],
  ]){
    for (const walk of [false,true]){
      const {actor,bout,player}=encounter(obstacles);
      Object.assign(player,{x:1040,y:startY});
      const bolts=new Set(), skulls=new Set(), impacts=[];
      actor.onShotImpact=point=>impacts.push(point);
      assert.ok(actor.queueSkulls(SKULL_FORMATION_V2,{left:700,right:1380}));
      for(let ms=10;ms<=24000&&actor.formation&&bout.playerHp;ms+=10){
        if(walk&&ms>=350){
          const t=(ms-350)/1000;
          const goal={x:1040+68*Math.sin(t*1.7),y:meanY+amplitude*Math.cos(t*2.4+phase)};
          Object.assign(player,actor.terrain.move(player,toward(player,goal,1.28)));
        }
        bout.update(10,player);
        for(const shot of actor.shots)(shot.kind==='bolt'?bolts:skulls).add(shot);
      }
      if(walk){
        assert.ok(bout.playerHp>=minHp,label);
        assert.equal(skulls.size,48,label);
        assert.equal(actor.formation,null,label);
      }else assert.ok(bout.playerHp<100,label);
      assert.ok(bolts.size<=1,label);
      if(label==='centre'&&walk){
        assert.equal(bolts.size,1);
        for(const [left,right] of [[775,870],[1170,1265]]){
          assert.ok(impacts.some(({x,y})=>x>=left&&x<=right&&y>=859&&y<=924));
        }
      }
    }
  }
});

test('dodging beyond the Lich pursuit radius keeps DEV practice active', () => {
  const {actor, bout, player} = encounter();
  Object.assign(player, {x: 877, y: 970});
  assert.equal(actor.shouldEndEncounter(player, true), false);
  assert.equal(actor.shouldEndEncounter(player, false), true);
  actor.phaseIndex=2;
  assert.equal(actor.shouldEndEncounter(player, false), false);
  assert.equal(actor.shouldEndEncounter({x:600,y:970}, false), true);
  bout.hurt(bout.playerHp, player);
  assert.equal(actor.shouldEndEncounter(player, true), true);
});

test('the Lich panel can appear before entering the Swamp and only in DEV exploration', () => {
  for (const map of ['school', 'outside', 'swamp-v3-large']) {
    assert.ok(supportsLichDevTools({DEV: true}, map));
    assert.equal(supportsLichDevTools({DEV: false}, map), false);
  }
  assert.equal(supportsLichDevTools({DEV: true}, 'pvp-arena-test'), false);
});

test('real damage crosses the Lich HP threshold once and freezes further damage until the transition ends', () => {
  const {actor, bout, player} = encounter();
  const hit = damage => bout.hitEnemy({damage}, actor, actor.enemy, player);
  const slime = createLichMiniSlime(bout, actor.terrain, {x: player.x, y: player.y});
  bout.enemies.push(slime);
  assert.equal(hit(15), 15);
  assert.equal(actor.pendingPhase, null);
  assert.equal(hit(160), 1);
  assert.equal(actor.enemy.hp, 144);
  assert.equal(actor.pendingPhase, LICH_COMBAT.phases[0]);
  assert.equal(hit(10), 0);
  assert.equal(bout.hitEnemy({damage: 3}, slime, slime.enemy, player), 0);
  const hp = bout.playerHp;
  bout.hurt(10, player);
  bout.update(5000, player);
  assert.equal(bout.playerHp, hp);
  assert.equal(slime.elapsed, 0);
  actor.finishPhase();
  actor.finishPhase();
  assert.equal(actor.phaseIndex, 1);
  assert.equal(bout.suspended, false);
  assert.equal(hit(10), 10);
  assert.equal(actor.pendingPhase, null);
  assert.equal(hit(160), 6);
  assert.equal(actor.enemy.hp, 128);
  assert.equal(actor.pendingPhase, LICH_COMBAT.phases[1]);
  assert.equal(hit(160), 0);
  actor.finishPhase();
  let blocked=0;
  actor.onWardBlock=()=>blocked++;
  assert.equal(hit(160), 0);
  assert.equal(blocked, 1);
  assert.equal(actor.enemy.hp, 128);
  assert.equal(actor.pendingPhase, null);
  assert.equal(bout.hitEnemy({damage:9},actor,actor.enemy,player,false,{periodic:true}),0);
  assert.equal(blocked, 1);
  assert.ok(actor.acceptStephenImpact());
  actor.finishPhase();
  assert.equal(hit(16), 16);
  assert.equal(actor.enemy.hp, 112);
});

test('Next Phase uses actual HP and the same threshold with a living mini slime still present', () => {
  const {actor, bout, player} = encounter();
  const slime = createLichMiniSlime(bout, actor.terrain, {x: player.x, y: player.y});
  bout.enemies.push(slime);
  assert.ok(actor.crossNextThreshold(player));
  assert.equal(actor.enemy.hp, Math.floor(LICH_COMBAT.hp * LICH_COMBAT.phases[0].hpRatio));
  assert.ok(actor.pendingPhase);
  assert.equal(slime.enemy.hp, 3);
  assert.equal(actor.crossNextThreshold(player), false);
  actor.finishPhase();
  assert.equal(actor.crossNextThreshold(player), true);
  assert.equal(actor.enemy.hp, 128);
  actor.finishPhase();
  assert.equal(actor.crossNextThreshold(player), false);
  assert.equal(actor.enemy.hp, 128);
});

test('mini slime moves during hops, deals 1 HP per contact cooldown, and can be killed', () => {
  const {actor: lich, bout, player} = encounter();
  const slime = createLichMiniSlime(bout, lich.terrain, {x: player.x + 23, y: player.y});
  bout.enemies = [slime];
  const start = slime.enemy.x, hp = bout.playerHp;
  const contacts = [];
  for (let ms = 10; ms <= 4400; ms += 10) {
    const before = bout.playerHp;
    bout.update(10, player);
    if (ms < LICH_MINI_SLIME.restMs) assert.equal(slime.enemy.x, start);
    if (bout.playerHp < before) {
      assert.equal(slime.phase, 'hop');
      assert.equal(before - bout.playerHp, 1);
      contacts.push(ms);
    }
  }
  assert.ok(slime.enemy.x < start);
  assert.ok(contacts.length >= 2 && hp - bout.playerHp === contacts.length);
  assert.ok(contacts.slice(1).every((time, i) => time - contacts[i] >= 1500));
  assert.equal(bout.hitEnemy({damage: 5}, slime, slime.enemy, player), 3);
  assert.equal(slime.enemy.hp, 0);
  const after = bout.playerHp;
  bout.update(2000, player);
  assert.equal(bout.playerHp, after);
});

test('the cut-in reveals and types both captions in order and fades out automatically', () => {
  const cut = LICH_CUT_INS['staff-power'];
  const end = cut.beats.reduce((total, beat) => total + beat.ms, cut.exitMs);
  assert.equal(phaseCutInFrame(cut, 0).opacity, 0);
  assert.equal(phaseCutInFrame(cut, cut.repositionAt).veil, 1);
  assert.equal(cut.beats[0].line, 'ENOUGH OF THIS! THAT PATHETIC SLIME WAS CLEARLY A CALIBRATION ERROR IN MY NEW STAFF!');
  assert.equal(phaseCutInFrame(cut, 2150).characters, cut.beats[0].line.length);
  assert.equal(phaseCutInFrame(cut, 2400).index, 1);
  assert.equal(phaseCutInFrame(cut, 2400).characters, 0);
  assert.equal(phaseCutInFrame(cut, 4000).characters, cut.beats[1].line.length);
  assert.equal(phaseCutInFrame(cut, end - 1).done, false);
  assert.equal(phaseCutInFrame(cut, end).done, true);
});

test('Old Tricks and the Stephen cut-ins leave reading time and have no reposition cue', () => {
  const cut = LICH_CUT_INS['old-tricks'];
  assert.equal(cut.beats[1].keepPrevious, true);
  assert.equal(cut.beats[0].art, cut.beats[1].art);
  assert.notEqual(cut.beats[1].art, cut.beats[2].art);
  assert.equal(phaseCutInFrame(cut, cut.beats[0].ms + 329).characters, 0);
  assert.ok(phaseCutInFrame(cut, 5300).zoom > 0);
  for (const sequence of [cut, LICH_CUT_INS['stephen-charge']]) {
    let start = 0;
    for (const [index, beat] of sequence.beats.entries()) {
      const state = phaseCutInFrame(sequence, start + beat.ms - 750);
      assert.equal(state.index, index);
      assert.equal(state.characters, beat.line.length);
      assert.equal(state.veil, 0);
      start += beat.ms;
    }
    assert.equal(phaseCutInFrame(sequence, start + sequence.exitMs - 1).done, false);
    assert.equal(phaseCutInFrame(sequence, start + sequence.exitMs).done, true);
  }
});

test('phase two reveals the cat after the release, then gives both reactions room to land', () => {
  const {releaseAt, catAt, reactionAt, reactionEnd, commandAt, commandEnd, endAt} = CAT_SUMMONING;
  assert.equal(LICH_COMBAT.phases[0].summon, 'cat');
  assert.equal(LICH_COMBAT.phases[0].afterSummon, 'old-tricks');
  assert.equal(catSummoningState(0).line, 'ARISE, MY MOST FEARSOME SERVANT! OBEY YOUR MASTER!');
  assert.ok(releaseAt >= 8000 && releaseAt <= 10000 && catAt > releaseAt);
  assert.equal(catSummoningState(catAt - 1).catVisible, false);
  assert.equal(catSummoningState(catAt).catVisible, true);
  assert.equal(catSummoningState(reactionAt - 1).line, '');
  assert.equal(catSummoningState(reactionAt).line, '...OH, NOT YOU AGAIN.');
  assert.equal(catSummoningState(reactionEnd).line, '');
  assert.equal(catSummoningState(commandAt).line, 'I SAID ATTACK HIM! NOT CLEAN YOURSELF!');
  assert.equal(catSummoningState(commandEnd).line, '');
  assert.equal(catSummoningState(endAt - 1).done, false);
  assert.equal(catSummoningState(endAt).done, true);
});

test('the arena cat walks in all four directions and pauses within its walkable roaming area', () => {
  const map = JSON.parse(readFileSync(new URL('../public/assets/maps/swamp-v3-large.tmj', import.meta.url)));
  const {actor, bout} = encounter(readFootObstacles(map));
  const sprite = {
    x: 1005, y: 930,
    setPosition(x, y) { Object.assign(this, {x, y}); return this; },
    setDepth() {},
    setFrame(frame) { this.frame = frame; },
    destroy() { this.destroyed = true; },
  };
  let seed = 41;
  const cat = new LichArenaCat(sprite, actor.terrain, () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 2 ** 32;
  });
  const walked = new Set();
  let paused = 0;
  for (let ms = 0; ms < 120000; ms += 50) {
    const {x, y} = sprite;
    cat.update(50);
    if (x !== sprite.x || y !== sprite.y) walked.add(cat.row);
    else paused++;
    assert.ok(actor.terrain.clear(sprite));
    assert.ok(Math.abs(sprite.x - 1005) <= 102 && Math.abs(sprite.y - 930) <= 76);
  }
  assert.equal(walked.size, 4);
  assert.ok(paused > 100);
  assert.deepEqual(bout.skillTargets, [actor]);
  cat.destroy();
  assert.ok(sprite.destroyed);
});

test('three skull waves use their warned lanes and stop at the real ruins pillars',()=>{
  const map=JSON.parse(readFileSync(new URL('../public/assets/maps/swamp-v3-large.tmj',import.meta.url)));
  const obstacles=readFootObstacles(map);
  for(const [x,y,damage] of [[1040,965,30],[1040,917,0],[900,917,0]]){
    const {actor,bout,player}=encounter(obstacles);
    actor.cooldown = Infinity; // Measure the skull lanes independently of normal attacks.
    const feet={x,y};
    assert.ok(actor.terrain.canReach({x,y:965},feet));
    Object.assign(player,feet);
    const hp=bout.playerHp, launches=[], impacts=[], warnings=new Map();
    const shots=new Set();
    const view={left:700,right:1380};
    actor.onShotImpact=point=>impacts.push(point);
    assert.ok(actor.queueSkulls(SKULL_FORMATION,view));
    assert.equal(actor.queueSkulls(SKULL_FORMATION,view),false);
    for(let ms=10;actor.formation&&ms<=9500;ms+=10){
      for (const {dir,y} of actor.skullWarnings) {
        const key=dir+':'+y;
        if (!warnings.has(key)) warnings.set(key,ms-10);
      }
      bout.update(10,player);
      assert.ok(actor.shots.every(shot=>shot.kind==='skull'));
      assert.ok(actor.shots.filter(shot=>shot.x>=765&&shot.x<=1300).length<=5);
      for(const shot of actor.shots){
        if(!shots.has(shot)){
          const dir=Math.sign(Math.cos(shot.angle));
          assert.ok(dir>0?shot.x<view.left:shot.x>view.right);
          assert.equal(Math.abs(shot.x-LICH_HOME.x),430);
          assert.equal(ms-warnings.get(dir+':'+shot.y),650);
          launches.push([ms,dir,shot.y]);
          shots.add(shot);
        }
      }
    }
    assert.deepEqual(launches, [
      [650,1,875],[650,1,950],[650,-1,890],[650,-1,985],
      [2500,-1,935],[3000,1,765],
      [4100,1,835],[4250,-1,885],[4825,-1,950],[4950,1,1045],
    ].map(([ms,dir,y])=>[Math.ceil(ms/10)*10,dir,y]));
    assert.ok(impacts.some(p=>p.y===875&&p.x>765&&p.x<815), 'left pillar blocks the upper lane');
    assert.ok(impacts.some(p=>p.y===890&&p.x>1240&&p.x<1300), 'right pillar blocks the upper lane');
    assert.ok(impacts.some(p=>p.y===935&&p.x<=x+17.01), 'the staggered right lane reaches the player corridor');
    assert.ok(impacts.some(p=>p.y===765&&p.x>=1300), 'upper lane crosses the arena');
    assert.ok(impacts.some(p=>p.y===1045&&p.x>=1300), 'lower lane crosses the arena');
    assert.equal(actor.formation,null);
    assert.equal(actor.shots.length,0);
    assert.equal(hp-bout.playerHp,damage,`player at ${x},${y}`);
  }
});

test('phase two repeats skulls alongside normal attacks until the next transition',()=>{
  const {actor,bout,player}=encounter();
  const view={left:700,right:1380};
  actor.updateSkullPressure(2000,view);
  assert.equal(actor.formation,undefined);
  assert.ok(actor.crossNextThreshold(player));
  actor.stop();
  actor.finishPhase();
  actor.updateSkullPressure(SKULL_FORMATION.firstDelay,view);
  assert.equal(actor.skullWarnings.length,4);
  actor.attackIndex=1;
  for(let i=0;i<75;i++)bout.update(10,player);
  assert.ok(actor.shots.some(s=>s.kind==='skull'));
  assert.equal(actor.attack?.kind,'special');
  player.y = 1130;
  for(let i=0;i<1000&&actor.formation;i++)bout.update(10,player);
  assert.equal(actor.formation,null);
  actor.updateSkullPressure(SKULL_FORMATION.repeatDelay-1,view);
  assert.equal(actor.formation,null);
  actor.updateSkullPressure(1,view);
  assert.ok(actor.formation);
  bout.update(650,player);
  assert.equal(actor.shots.filter(s=>s.kind==='skull').length,4);
  actor.launchShot(LICH_HOME,{x:LICH_HOME.x,y:LICH_HOME.y-50},{...LICH_COMBAT.special,kind:'bolt'});
  assert.ok(actor.crossNextThreshold(player));
  assert.equal(actor.enemy.hp,128);
  assert.equal(bout.suspended,true);
  assert.equal(actor.pendingPhase.cutIn,'stephen-charge');
  actor.stop(); // The cut-in clears active shots and queued warnings in the same scene update.
  assert.equal(actor.formation,null);
  assert.deepEqual(actor.shots,[]);
  assert.deepEqual(actor.skullWarnings,[]);
  actor.finishPhase();
  actor.updateSkullPressure(2000,view);
  assert.equal(actor.formation,null);
});

test('Stephen charges through the player once, hits a wall and survives a broken chair',()=>{
  const wall=rectangleFootObstacle({x:1050,y:830,width:10,height:150});
  const {bout,player}=encounter([wall]);
  bout.enemies.length=0;
  const stephen=createStephenCombat(bout,{x:950,y:890});
  bout.enemies.push(stephen);
  Object.assign(player,{x:1000,y:893});
  assert.equal(bout.hitEnemy({damage:200},stephen,stephen.enemy,player),0);
  stephen.heading=0;
  stephen.changePhase('aim');
  bout.update(STEPHEN.aimMs-1,player);
  assert.equal(stephen.phase,'aim');
  bout.update(1,player);
  for(let i=0;i<60&&stephen.phase==='turbo';i++)bout.update(10,player);
  assert.equal(stephen.phase,'repair');
  assert.ok(stephen.enemy.x<=1050-STEPHEN.radius+.01);
  assert.equal(bout.playerHp,100-STEPHEN.damage);
  const attack=()=>bout.hitEnemy({damage:200},stephen,stephen.enemy,player);
  assert.equal(stephen.armorRemaining,5);
  assert.equal(bout.hitEnemy({damage:200},stephen,stephen.enemy,player,false,{periodic:true}),0);
  for (let remaining=4;remaining>=0;remaining--) {
    assert.equal(attack(),1);
    assert.equal(stephen.armorRemaining,remaining);
  }
  assert.equal(attack(),0);
  assert.equal(stephen.enemy.hp,1);
  assert.equal(stephen.finished,false);
  bout.update(STEPHEN.repairMs,player);
  assert.equal(stephen.phase,'cruise');
  assert.equal(STEPHEN_FAREWELL.join(' '),
    "I DID NOT CROSS REALITY FOR THESE GAS PRICES! I'M OUT OF HERE, BITCHES. BYE!");
});

test('Stephen warns only along a reachable trajectory and a missed run can be retried',()=>{
  const map=JSON.parse(readFileSync(new URL('../public/assets/maps/swamp-v3-large.tmj',import.meta.url)));
  const {actor:lich,bout,player}=encounter(readFootObstacles(map));
  lich.phaseIndex=2;
  lich.enemy.hp=128;
  lich.cooldown=Infinity;
  Object.assign(lich.enemy,STEPHEN.lichPost);
  Object.assign(player,{x:1085,y:805});
  const from={x:1040,y:988};
  const chair=createStephenCombat(bout,from,lich);
  bout.enemies.push(chair);
  for (const [heading,side,remaining] of [[Math.PI,'left',5],[0,'right',4]]) {
    Object.assign(chair.enemy,{x:1040,y:890});
    chair.heading=heading;
    chair.changePhase('turbo');
    for(let i=0;i<60&&chair.phase==='turbo';i++)bout.update(10,player);
    assert.equal(chair.phase,'repair',side);
    assert.ok(side==='left' ? chair.enemy.x>800 : chair.enemy.x<1270);
    assert.equal(chair.armorRemaining,remaining);
    bout.update(80,player);
    assert.equal(chair.armorRemaining,remaining);
  }
  for(let i=0;i<4;i++)bout.hitEnemy({damage:1},chair,chair.enemy,player);
  const open=encounter().bout.space;
  const edge=traceStephen(open,from,{x:1040,y:1400});
  assert.equal(edge.blocked,true);
  assert.equal(edge.point.y,STEPHEN.arena.bottom-STEPHEN.radius);

  Object.assign(chair.enemy,{x:1040,y:988});
  chair.heading=0;
  chair.changePhase('aim');
  assert.equal(chair.aimThreat,null);
  for(let i=0;i<170;i++)bout.update(10,player);
  assert.equal(lich.pendingPhase,null);
  assert.equal(chair.finished,false);

  Object.assign(chair.enemy,from);
  chair.heading=-Math.PI/2;
  chair.changePhase('aim');
  assert.ok(chair.aimThreat);
  bout.update(STEPHEN.dangerAimMs-1,player);
  assert.equal(chair.phase,'aim');
  assert.equal(chair.heading,-Math.PI/2);
  bout.update(1,player);
  for(let i=0;i<72&&!lich.pendingPhase;i++)bout.update(10,player);
  assert.equal(lich.pendingPhase?.departure,'stephen');
  assert.equal(bout.suspended,true);
  assert.equal(bout.playerHp,100);
  assert.equal(lich.enemy.hp,128);
  lich.finishPhase();
  assert.equal(lich.spectralReach,undefined);
  assert.equal(bout.suspended,false);
});

test('Stephen motor effects ramp up inside the existing aim and end without changing pose',()=>{
  const peak = (start,end) => Math.max(...Array.from({length: end-start},(_,i)=>
    stephenDrivePose('aim',start+i).flame));
  assert.ok(peak(500,STEPHEN.aimMs) > peak(0,200));
  const launch = stephenDrivePose('turbo',0);
  const inFlight = stephenDrivePose('turbo',260);
  assert.ok(launch.pitch < 0 && launch.flash > 0 && launch.flame > inFlight.flame);
  assert.equal(Math.abs(inFlight.pitch),0);
  assert.equal(inFlight.flash,0);
  const repaired = stephenDrivePose('repair',STEPHEN.repairMs);
  assert.ok(Math.abs(repaired.x)===0 && Math.abs(repaired.y)===0 && repaired.flame===0);
});

test('Stephen follows a swept detour around each Ruins column and the central block before aiming',()=>{
  const map=JSON.parse(readFileSync(new URL('../public/assets/maps/swamp-v3-large.tmj',import.meta.url)));
  const obstacles=readFootObstacles(map);
  for (const [label,from,goal] of [
    ['left column',{x:914,y:884},{x:760,y:889}],
    ['right column',{x:1133,y:876},{x:1290,y:887}],
    ['block toward north',{x:1015,y:835},{x:1015,y:642}],
    ['block toward south',{x:1015,y:642},{x:1015,y:835}],
  ]) {
    const {bout,player}=encounter(obstacles);
    bout.enemies.length=0;
    const chair=createStephenCombat(bout,from);
    bout.enemies.push(chair);
    Object.assign(player,goal);
    chair.heading=Math.atan2(goal.y-from.y,goal.x-from.x);
    chair.elapsed=STEPHEN.cruiseMs;
    assert.ok(chair.trace(chair.enemy,goal).blocked);
    let distanceMoved=0;
    let ms=0;
    while (chair.phase==='cruise' && ms<10000) {
      const {x,y}=chair.enemy, heading=chair.heading;
      bout.update(10,player);
      ms+=10;
      distanceMoved+=Math.hypot(chair.enemy.x-x,chair.enemy.y-y);
      assert.equal(chair.trace({x,y},chair.enemy).blocked,false,label);
      if (chair.phase==='cruise') assert.ok(Math.abs(chair.heading-heading)<=STEPHEN.turnRate/100+.000001);
    }
    assert.ok(distanceMoved>25,label);
    assert.equal(chair.crashes,0,label);
    assert.equal(chair.phase,'aim',label);
    assert.equal(chair.trace(chair.enemy,goal).blocked,false,label);
  }
});

test('Stephen steers out of all three Ruins obstacles after turbo impact and repair',()=>{
  const map=JSON.parse(readFileSync(new URL('../public/assets/maps/swamp-v3-large.tmj',import.meta.url)));
  const obstacles=readFootObstacles(map);
  for (const [label,from,heading] of [
    ['left column',{x:1040,y:890},Math.PI],
    ['right column',{x:1040,y:890},0],
    ['central block',{x:1015,y:835},-Math.PI/2],
  ]) {
    const {bout,player}=encounter(obstacles);
    bout.enemies.length=0;
    const chair=createStephenCombat(bout,from);
    bout.enemies.push(chair);
    chair.heading=heading;
    chair.changePhase('turbo');
    for(let i=0;i<60&&chair.phase==='turbo';i++)bout.update(10,player);
    assert.equal(chair.phase,'repair',label);
    assert.ok(chair.enemy.y>STEPHEN.arena.top+STEPHEN.radius,label);
    const contact={x:chair.enemy.x,y:chair.enemy.y};
    bout.update(STEPHEN.repairMs,player);
    assert.equal(chair.phase,'cruise',label);
    for(let i=0;i<125;i++) {
      const {x,y}=chair.enemy;
      bout.update(10,player);
      assert.equal(chair.trace({x,y},chair.enemy).blocked,false,label);
    }
    assert.ok(Math.hypot(chair.enemy.x-contact.x,chair.enemy.y-contact.y)>25,label);
  }
});

test('Stephen closes the distance to a stationary Felipe beyond the old leash',()=>{
  const map=JSON.parse(readFileSync(new URL('../public/assets/maps/swamp-v3-large.tmj',import.meta.url)));
  const {bout,player}=encounter(readFootObstacles(map));
  bout.enemies.length=0;
  const chair=createStephenCombat(bout,{x:750,y:889});
  bout.enemies.push(chair);
  Object.assign(player,{x:1290,y:895});
  chair.heading=0;
  assert.ok(chair.trace(chair.enemy,player).blocked);
  for(let i=0;i<650&&chair.phase!=='aim';i++){
    const from={x:chair.enemy.x,y:chair.enemy.y};
    bout.update(10,player);
    assert.equal(chair.trace(from,chair.enemy).blocked,false);
  }
  assert.equal(chair.phase,'aim');
  assert.ok(Math.hypot(chair.enemy.x-player.x,chair.enemy.y-player.y)<=STEPHEN.approachRange);
  assert.equal(chair.trace(chair.enemy,player).blocked,false);
});

test('unstable motors leave sparse warned flames with shared damage cooldown and cleanup',()=>{
  const {bout,player}=encounter();
  bout.enemies.length=0;
  const chair=createStephenCombat(bout,{x:900,y:1010});
  bout.enemies.push(chair);
  Object.assign(player,{x:900,y:1090});
  const turbo=plates=>{
    chair.enemy.hp=1+plates;
    Object.assign(chair.enemy,{x:900,y:1010});
    chair.heading=0;
    chair.changePhase('turbo');
    for(let i=0;i<72;i++)bout.update(10,player);
  };
  turbo(3);
  assert.equal(chair.firePatches.length,0);
  turbo(2);
  const {fire}=STEPHEN;
  assert.ok(chair.firePatches.length>=3&&chair.firePatches.length<=fire.maxPatches);
  assert.ok(chair.firePatches.every(p=>p.x<chair.enemy.x&&p.y===1010));
  assert.equal(bout.playerHp,100); // Felipe stayed in the adjacent lane.
  const patch=chair.firePatches.at(-1);
  Object.assign(player,patch);
  bout.update(10,player);
  assert.equal(bout.playerHp,100);
  chair.stunMs=fire.warningMs;
  bout.update(fire.warningMs,player);
  assert.equal(bout.playerHp,100-fire.damage);
  Object.assign(player,chair.firePatches.at(-2));
  bout.update(fire.cooldownMs-10,player);
  assert.equal(bout.playerHp,100-fire.damage);
  bout.update(10,player);
  assert.equal(bout.playerHp,100-fire.damage*2);
  turbo(0);
  assert.ok(chair.firePatches.length>0);
  Object.assign(player,{x:900,y:1090});
  chair.changePhase('repair');
  bout.update(fire.lifeMs,player);
  assert.equal(chair.firePatches.length,0);
  turbo(2);
  chair.stop();
  assert.equal(chair.firePatches.length,0);
});

test('a temporary obstacle stops the chair in Swamp coordinates',()=>{
  const {bout,player}=encounter();
  bout.enemies.length=0;
  const chair=createStephenCombat(bout,{x:950,y:950});
  bout.enemies.push(chair);
  bout.raisedObstacle={
    rect:{x:1050,y:900,width:14,height:120},
    move:()=>assert.fail('The chair should use its swept arena bounds, not the Combat Lab solver'),
  };
  chair.changePhase('turbo');
  for(let i=0;i<60&&chair.phase==='turbo';i++)bout.update(10,player);
  assert.equal(chair.phase,'repair');
  assert.equal(chair.armorRemaining,STEPHEN.armorPlates);
  assert.ok(Math.abs(chair.enemy.x-(1050-STEPHEN.radius))<.01);
  assert.equal(chair.enemy.y,950);
});

test('the Lich holds his post and uses only spectral bolts while Stephen is active',()=>{
  const {actor,bout,player}=encounter();
  actor.phaseIndex=2;
  actor.attackIndex=0;
  const home={x:actor.enemy.x,y:actor.enemy.y};
  for(let i=0;i<400;i++){
    bout.update(10,player);
    assert.ok(!actor.attack||actor.attack.kind==='special');
    assert.deepEqual({x:actor.enemy.x,y:actor.enemy.y},home);
  }
  assert.ok(bout.playerHp<100);
});

for (const dodge of [false,true]) test('Lich attack release and actual damage, sidestep='+dodge,()=>{
  const {actor,bout,player}=encounter();
  const impacts=[];
  actor.onShotImpact=(point,depth)=>impacts.push({point,depth});
  for (const kind of ['attack','special','slam']) {
    let ms=0;
    while(!actor.attack && ms<2000){bout.update(10,player);ms+=10;}
    assert.equal(actor.attack?.kind,kind);
    const hp=bout.playerHp;
    const attack=actor.attack;
    let frame;
    while((actor.attack||actor.shots.length) && ms<4000){
      if(dodge)player.y+=1.28; // 128 world pixels per second.
      bout.update(10,player);
      if(attack.released && frame===undefined)frame=lichFrame(actor);
      ms+=10;
    }
    assert.equal(frame,LICH_COMBAT[kind].releaseFrame);
    assert.equal(hp-bout.playerHp,dodge?0:LICH_COMBAT[kind].damage);
    if(kind==='special'){
      assert.equal(impacts.length,dodge?0:1);
      if(!dodge)assert.equal(impacts[0].depth,player.y+1);
    }
    player.y=LICH_HOME.y;
  }
});

test('a wall between the casting hand and the target blocks the spectral bolt',()=>{
  const wall=readFootObstacles({layers:[{name:'Collision',type:'objectgroup',objects:[
    {x:LICH_HOME.x+50,y:LICH_HOME.y-65,width:4,height:38},
  ]}]});
  const {actor,bout,player}=encounter(wall);
  player.x+=70;
  actor.attackIndex=1;
  const impacts=[];
  actor.onShotImpact=point=>impacts.push(point);
  let observed=false;
  const hp=bout.playerHp;
  for(let i=0;i<130;i++){
    bout.update(10,player);
    observed ||= actor.shots.length>0;
  }
  assert.ok(observed);
  assert.equal(actor.shots.length,0);
  assert.equal(impacts.length,1);
  assert.ok(impacts[0].x<=LICH_HOME.x+50);
  assert.equal(bout.playerHp,hp);
});
