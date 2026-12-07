import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import { CombatBout } from '../src/vfx/lab/CombatBout.js';
import { createCombatSpace, createMobTerrain } from '../src/swamp/mobMovement.js';
import { readFootObstacles, rectangleFootObstacle } from '../src/maps/footCollision.js';
import { createLichCombat, LICH_HOME, LICH_COMBAT, SKULL_FORMATION, SKULL_FORMATION_V2, lichFrame } from '../src/swamp/lichCombat.js';
import { SWAMP_PLAYER_COMBAT_GEOMETRY } from '../src/swamp/mobConfig.js';
import { createLichMiniSlime, LICH_MINI_SLIME } from '../src/swamp/lichMiniSlime.js';
import { LICH_CUT_INS, phaseCutInFrame } from '../src/swamp/LichPhaseCutIn.js';
import { supportsLichDevTools } from '../src/swamp/LichDevTools.js';
import { CAT_SUMMONING, catSummoningState } from '../src/swamp/LichCatSummoning.js';
import { LichArenaCat } from '../src/swamp/LichArenaCat.js';
import { createStephenCombat, STEPHEN, traceStephen } from '../src/swamp/lichStephen.js';
import { STEPHEN_FAREWELL } from '../src/swamp/LichStephenScenes.js';
import { stephenDrivePose } from '../src/swamp/StephenDriveEffects.js';
import { toward } from '../src/vfx/lab/combatGeometry.js';
import { LICH_PHASE_FOUR } from '../src/swamp/lichPhaseFour.js';
import { phaseFourCombatLine, phaseFourSpeech } from '../src/swamp/LichPhaseFourView.js';
import { GiantSpiderPreview, spiderWalkFrame, spiderWalkModes, spiderWalkSettings } from '../src/swamp/GiantSpiderPreview.js';
import { GiantSpiderAttacks, SPIDER_ATTACKS, spiderLanding } from '../src/swamp/GiantSpiderAttacks.js';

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

test('spider bite needs a nearby target, locks the front hitbox, and damages once per attack', () => {
  const { bout, player } = encounter();
  const spider = new GiantSpiderAttacks(bout, { x: 1040, y: 982 });
  const cfg = SPIDER_ATTACKS.bite;
  Object.assign(player, { x: 900, y: 982 });
  assert.equal(spider.begin('bite', player), false);
  player.x = 982;
  assert.ok(spider.begin('bite', player));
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
  assert.ok(spider.begin('bite', player));
  player.x = 1100;
  spider.update(cfg.windup, player);
  spider.update(cfg.active, player);
  assert.equal(bout.playerHp, 100 - cfg.damage);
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

test('spider web uses swept contact, respects walls, and clears its 60% slow on the bout clock', () => {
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
    if (spider.webbed) {
      assert.equal(bout.slowMs, 2000);
      bout.update(1999, player);
      assert.equal(bout.speedFactor, 0.4);
      bout.update(1, player);
      assert.equal(bout.speedFactor, 1);
      assert.equal(spider.webbed, false);
    }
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

test('phase four protects the Lich and finishes on survival alone, clearing all threats before the outro', () => {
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
    assert.equal(phase.state,'outro');
    assert.equal(phase.elapsed,23000);
    assert.equal(phaseFourCombatLine(phase),"WAIT... I'M OUT OF SKULLS?! HOW IS THAT EVEN POSSIBLE?!");
    assert.equal(actor.enemy.hp,128);
    assert.deepEqual(bout.enemies,[actor]);
    assert.equal(actor.formation,null);
    assert.deepEqual(actor.skullWarnings,[]);
    assert.deepEqual(actor.shots,[]);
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
