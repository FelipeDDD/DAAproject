import assert from 'node:assert/strict';
import test from 'node:test';
import { CombatBout } from '../src/vfx/lab/CombatBout.js';
import { CombatSkillRunner } from '../src/vfx/lab/CombatSkillRunner.js';
import { SKILLS } from '../src/vfx/lab/combatSkills.js';
import { groundArea } from '../src/vfx/lab/combatAreas.js';
import { createCombatSpace,readFootObstacles } from '../src/maps/footCollision.js';
import { RING } from '../src/vfx/lab/combatGeometry.js';
import { canEquip } from '../src/combat/skillCatalogSchema.js';
import catalog from '../src/combat/skillCatalog.json' with {type:'json'};

function encounter(id){
  const bout=new CombatBout(undefined,undefined,undefined,{continuous:true});
  bout.started=true;
  const player={x:320,y:304,displayHeight:64};
  const runner=new CombatSkillRunner(bout,null,{sentrySpace:createCombatSpace([],RING)});
  const skill=SKILLS[id],aim={x:365,y:304};
  const cast=()=>{
    assert.ok(runner.use(1,[null,id],player,()=>aim));
    runner.update(skill.cast,player);
  };
  assert.deepEqual([0,1,2,3].map(slot=>canEquip(catalog,id,slot)),[false,true,true,false]);
  assert.ok(skill.sandboxOnly);
  return {bout,player,runner,skill,aim,cast,actor:bout.enemies[0]};
}

test('ward checks live feet on each hit, including periodic damage, then expires',()=>{
  const {bout,player,runner,skill,aim,cast}=encounter('defensive-ground');
  cast();
  bout.hurt(10,aim,'Poisoned');
  assert.equal(bout.playerHp,95);
  assert.ok(bout.poison);
  player.x-=60;
  bout.hurt(10,aim);
  assert.equal(bout.playerHp,85);
  player.x=aim.x;
  bout.hurt(3,aim,undefined,undefined,undefined,{periodic:true});
  assert.equal(bout.playerHp,83.5);
  runner.update(skill.durationMs,player);
  bout.hurt(10,aim);
  assert.equal(bout.playerHp,73.5);
});

test('mirror reverses the existing homing shot once and a return hit deals original damage',()=>{
  const {bout,actor,player,cast}=encounter('projectile-reflection');
  cast();
  Object.assign(actor.enemy,{x:381,y:304});
  const from={x:355,y:283};
  actor.launchShot(from,{x:300,y:283},{kind:'acid',speed:200,radius:4,lifetime:1500,damage:13,turnRate:0.1,status:'Poisoned'});
  const [shot]=actor.shots;
  assert.ok(actor.updateShot(shot,160,player));
  assert.ok(shot.reflected);
  const angle=shot.angle,hp=actor.enemy.hp;
  assert.equal(actor.updateShot(shot,400,player),false);
  assert.equal(shot.angle,angle);
  assert.equal(actor.enemy.hp,hp-13);
  assert.equal(bout.playerHp,100);
  assert.equal(bout.poison,null);
  bout.hurt(11,player);
  assert.equal(bout.playerHp,89);
});

test('missed returned shot expires without poison and resetting removes the guard',()=>{
  const {actor,player,bout,runner,cast}=encounter('projectile-reflection');
  cast();
  const shot={x:380,y:240,angle:0,speed:100,radius:3,lifetime:200,elapsed:0,damage:5,reflected:true};
  assert.equal(actor.updateShot(shot,400,player),false);
  assert.deepEqual(bout.areas,[]);
  runner.reset();
  assert.equal(bout.shotMirror,null);
});

test('a late reflection can finish its flash without extending protection or multiplying volley damage',()=>{
  const {actor,player,bout,runner,skill,cast}=encounter('projectile-reflection');
  cast();
  runner.update(skill.durationMs-10,player);
  const volley={},hp=actor.enemy.hp;
  for(let i=0;i<2;i++){
    const shot={x:355,y:283,angle:Math.PI,speed:250,radius:4,lifetime:1500,elapsed:0,damage:12,volley};
    assert.ok(actor.updateShot(shot,160,player));
    assert.ok(shot.reflected);
    assert.equal(actor.updateShot(shot,700,player),false);
  }
  assert.equal(actor.enemy.hp,hp-12);
  runner.update(20,player);
  assert.equal(bout.shotMirror,null);
  assert.equal(runner.actions.length,1);
  runner.update(200,player);
  assert.equal(runner.actions.length,0);
});

test('barricade uses one footprint, blocks a long ground step and releases its collider once',()=>{
  for(const expiry of ['reset','timeout','death']){
    const {bout,actor,player,aim,runner,skill,cast}=encounter('temporary-obstacle');
    let removed=0;
    bout.addObstacleCollider=rect=>{
      assert.deepEqual(rect,{x:aim.x-skill.width/2,y:aim.y-skill.height/2,width:skill.width,height:skill.height});
      return ()=>removed++;
    };
    cast();
    actor.moveGround(player);
    assert.ok(actor.enemy.x>=aim.x+skill.width/2);
    if(expiry==='timeout')runner.update(skill.durationMs,player);
    if(expiry==='death'){bout.hurt(200,player);runner.update(16,player);}
    runner.reset();
    assert.equal(removed,1);
    actor.moveGround(player);
    assert.equal(actor.enemy.x,player.x);
  }
});

test('obstacle placement refuses actors and the arena boundary at release',()=>{
  for(const owner of ['player','enemy','boundary']){
    const {bout,player,aim,actor,cast}=encounter('temporary-obstacle');
    if(owner==='player')Object.assign(aim,player);
    if(owner==='enemy')Object.assign(actor.enemy,aim);
    if(owner==='boundary')aim.x=RING.left;
    cast();
    assert.equal(bout.raisedObstacle,undefined);
  }
});

test('Null Bell only removes reachable hostile ground hazards as its radius expands',()=>{
  const {bout,player,aim,runner,skill,cast}=encounter('null-bell');
  const far=groundArea('ice',1,{x:player.x+260,y:player.y});
  const ally={...groundArea('haze',2,player),team:'ally'};
  const blocked=groundArea('poison',3,{x:player.x-20,y:player.y});
  bout.areas=[groundArea('electric',0,aim),far,ally,blocked];
  bout.renewPoison();
  runner.sentrySpace={trace:(_,to)=>({blocked:to===blocked})};
  cast();
  assert.equal(bout.areas.length,4);
  runner.update(skill.durationMs,player);
  assert.deepEqual(bout.areas,[far,ally,blocked]);
  assert.ok(bout.poison);
});

test('placement fits a wide shallow footprint near the rim and rejects an enclosed map obstacle',()=>{
  const {left,top}=RING;
  const rect={x:left+5,y:top+4,width:72,height:8};
  const space=objects=>createCombatSpace(readFootObstacles({layers:[{name:'Collision',type:'objectgroup',objects}]}),RING);
  assert.ok(space([]).fitsFootprint(rect,4));
  assert.ok(!space([]).fitsFootprint({...rect,y:top+3},4));
  assert.ok(!space([{x:left+28,y:top+6,width:3,height:2}]).fitsFootprint(rect,4));
  assert.ok(space([{x:left+28,y:top+18,width:3,height:2}]).fitsFootprint(rect,4));
});

test('ice blocks ground and missiles on both sides, coexists with the barricade and expires cleanly',()=>{
  const {bout,player,aim,cast,actor,runner,skill}=encounter('ice-pillar');
  cast();
  assert.ok(bout.icePillar);
  const {x,y}=aim;
  const enemyShot=()=>({x:x+52,y:y-18,angle:Math.PI,speed:400,elapsed:0,lifetime:1000,radius:3,damage:12});
  assert.equal(actor.updateShot(enemyShot(),250,player),false);
  assert.equal(bout.playerHp,100);
  const hp=actor.enemy.hp;
  const missile={skill:SKILLS.fireball,shot:{x:x-42,y:y-18,angle:0,traveled:0},age:100};
  runner.advanceShot(missile,1000,player);
  assert.equal(missile.shot,null);
  assert.ok(missile.anchor.x<x);
  assert.equal(actor.enemy.hp,hp);
  actor.moveGround(player);
  assert.ok(actor.enemy.x>=x+skill.width/2);
  assert.ok(runner.use(2,[null,null,'temporary-obstacle'],player,()=>({x,y:y+60})));
  runner.update(SKILLS['temporary-obstacle'].cast,player);
  assert.ok(bout.icePillar&&bout.raisedObstacle);
  runner.update(skill.durationMs,player);
  assert.equal(bout.icePillar,null);
  assert.equal(actor.updateShot(enemyShot(),250,player),false);
  assert.equal(bout.playerHp,88);
});

test('ice field slows travel only while inside and preserves stronger timed slows',()=>{
  const {bout,player,aim,actor,runner,cast,skill}=encounter('ice-pillar');
  cast();
  const timings=[];
  actor.spec={...actor.spec,update:(_actor,_player,move,dt)=>timings.push([Math.round(move),dt])};
  actor.enemy.x=aim.x+skill.radius-1;
  actor.update(100,player);
  actor.slow={percent:70,ms:50};
  actor.update(100,player);
  actor.enemy.x=aim.x+skill.radius+1;
  actor.update(100,player);
  assert.deepEqual(timings,[[65,100],[48,100],[100,100]]);
  runner.reset();
  assert.equal(bout.icePillar,null);
});
