import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import { CombatBout } from '../src/vfx/lab/CombatBout.js';
import { createCombatSpace, createMobTerrain } from '../src/swamp/mobMovement.js';
import { readFootObstacles } from '../src/maps/footCollision.js';
import { createLichCombat, LICH_HOME, LICH_COMBAT, SKULL_FORMATION, lichFrame } from '../src/swamp/lichCombat.js';
import { SWAMP_PLAYER_COMBAT_GEOMETRY } from '../src/swamp/mobConfig.js';
import { createLichMiniSlime, LICH_MINI_SLIME } from '../src/swamp/lichMiniSlime.js';
import { LICH_CUT_INS, phaseCutInFrame } from '../src/swamp/LichPhaseCutIn.js';
import { supportsLichDevTools } from '../src/swamp/LichDevTools.js';
import { CAT_SUMMONING, catSummoningState } from '../src/swamp/LichCatSummoning.js';
import { LichArenaCat } from '../src/swamp/LichArenaCat.js';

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

test('dodging beyond the Lich pursuit radius keeps DEV practice active', () => {
  const {actor, bout, player} = encounter();
  Object.assign(player, {x: 877, y: 970});
  assert.equal(actor.shouldEndEncounter(player, true), false);
  assert.equal(actor.shouldEndEncounter(player, false), true);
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
  assert.equal(hit(47), 47);
  assert.equal(actor.pendingPhase, null);
  assert.equal(hit(8), 8);
  assert.equal(actor.enemy.hp, 105);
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
  assert.equal(actor.crossNextThreshold(player), false);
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

test('phase two reveals the cat after the release, then gives both reactions room to land', () => {
  const {releaseAt, catAt, reactionAt, reactionEnd, commandAt, commandEnd, endAt} = CAT_SUMMONING;
  assert.equal(LICH_COMBAT.phases[0].summon, 'cat');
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

test('skull formations cross from opposite sides, leave dodge lanes and stop at ruins pillars',()=>{
  const map=JSON.parse(readFileSync(new URL('../public/assets/maps/swamp-v3-large.tmj',import.meta.url)));
  for(const [x,y,damage] of [[1040,965,20],[1040,999,0],[1040,895,0],[900,965,20]]){
    const {actor,bout,player}=encounter(readFootObstacles(map));
    Object.assign(player,{x,y});
    const hp=bout.playerHp;
    const shots=new Set();
    const view={left:700,right:1380};
    assert.ok(actor.queueSkulls(SKULL_FORMATION,view));
    assert.equal(actor.queueSkulls(SKULL_FORMATION,view),false);
    for(let ms=0;actor.formation&&ms<10000;ms+=10){
      bout.update(10,player);
      for(const shot of actor.shots){
        if(!shots.has(shot)){
          assert.ok(Math.cos(shot.angle)>0?shot.x<view.left:shot.x>view.right);
          assert.equal(ms+10,Math.cos(shot.angle)>0?650:1650);
          shots.add(shot);
        }
      }
    }
    assert.equal(shots.size,10);
    assert.equal(actor.formation,null);
    assert.equal(actor.shots.length,0);
    assert.equal(hp-bout.playerHp,damage,`player at ${x},${y}`);
  }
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
