import test from 'node:test';
import assert from 'node:assert/strict';
import { CombatBout } from '../src/vfx/lab/CombatBout.js';
import { CombatSkillRunner } from '../src/vfx/lab/CombatSkillRunner.js';
import { CombatSkillView } from '../src/vfx/lab/CombatSkillView.js';
import { beamImpactPoint } from '../src/vfx/lab/healingSkillVisuals.js';
import { SKILLS } from '../src/vfx/lab/combatSkills.js';
import { LAB_EFFECTS } from '../src/vfx/lab/effects.js';
import { previewVariants } from '../src/vfx/lab/previewSettings.js';
import { createCombatSpace } from '../src/maps/footCollision.js';

function setup(id,options){
  const bout=new CombatBout(undefined,undefined,undefined,{continuous:true});
  bout.started=true;
  bout.playerHp=80;
  const [monster]=bout.enemies;
  const player={x:400,y:304,displayHeight:64};
  const runner=new CombatSkillRunner(bout,undefined,options);
  return {bout,monster,player,runner,skill:SKILLS[id],
    cast:aim=>runner.use(0,[id],player,aim),tick:ms=>runner.update(ms,player)};
}

test('Sacred Ground ticks only while the player or monster remains inside and stops at expiry',()=>{
  const {bout,monster,player,skill,cast,tick,runner}=setup('sacred-ground');
  const hp=monster.enemy.hp;
  assert.ok(cast(()=>({x:440,y:304})));
  tick(skill.tickMs-1);
  assert.deepEqual([bout.playerHp,monster.enemy.hp],[80,hp]);
  tick(1);
  const afterFirst=Math.min(100,80+skill.heal);
  assert.deepEqual([bout.playerHp,monster.enemy.hp],[afterFirst,hp-skill.damage]);
  player.x=440-skill.radius-20;
  monster.enemy.y=304+skill.radius+80;
  tick(2*skill.tickMs);
  assert.deepEqual([bout.playerHp,monster.enemy.hp],[afterFirst,hp-skill.damage]);
  assert.equal(monster.burning,undefined);
  player.x=440;
  tick(skill.durationMs);
  const remainingTicks=Math.floor(skill.durationMs/skill.tickMs)-3;
  assert.equal(bout.playerHp,Math.min(100,afterFirst+remainingTicks*skill.heal));
  assert.equal(runner.actions.length,0);
});

test('Healing Beam locks movement, tracks aim and only heals on a tick that damages a monster',()=>{
  const {bout,monster,player,runner,skill,cast,tick}=setup('healing-beam');
  let aim={x:480,y:282},stopped=false;
  player.setVelocity=(x,y)=>{stopped=x===0&&y===0;};
  assert.ok(cast(()=>aim));
  assert.ok(stopped);
  assert.equal(runner.castSpeed,0);
  const hp=monster.enemy.hp;
  tick(skill.tickMs);
  assert.deepEqual([bout.playerHp,monster.enemy.hp],[80+skill.heal,hp-skill.damage]);
  aim={x:390,y:200};
  tick(skill.tickMs);
  assert.deepEqual([bout.playerHp,monster.enemy.hp],[80+skill.heal,hp-skill.damage]);
  bout.stun(100);
  tick(1);
  assert.equal(runner.actions.length,0);
  assert.equal(runner.castSpeed,1);
});

test('Healing Beam stops at walls and can hit a training dummy without healing Michael',()=>{
  const space={trace(from,to){
    if(from.x<440&&to.x>=440){
      const t=(440-from.x)/(to.x-from.x);
      return {blocked:true,point:{x:440,y:from.y+(to.y-from.y)*t}};
    }
    return {blocked:false,point:to};
  }};
  const {bout,monster,skill,cast,tick,runner}=setup('healing-beam',{sentrySpace:space});
  const hp=monster.enemy.hp;
  assert.ok(cast(()=>({x:480,y:282})));
  tick(skill.tickMs);
  assert.equal(runner.actions[0].beam.end.x,440);
  assert.deepEqual([bout.playerHp,monster.enemy.hp],[80,hp]);
  const dummy={id:'dummy',training:true,enemy:{x:430,y:304,hp:Infinity},
    spec:{box:()=>({x:425,y:260,width:10,height:44})}};
  const hits=[];
  bout.trainingTargets=[dummy];
  bout.onHit=(_victim,damage,_point,{actor})=>hits.push([damage,actor.id]);
  tick(skill.tickMs);
  assert.deepEqual(hits,[[skill.damage,'dummy']]);
  assert.deepEqual([bout.playerHp,monster.enemy.hp],[80,hp]);
});

test('Healing Beam can point into a distant corner while its muzzle is outside the walking ring',()=>{
  const ring=createCombatSpace([],{left:270,top:144,right:560,bottom:432});
  const map=createCombatSpace([],{left:0,top:0,right:832,bottom:576});
  const {player,skill,cast,tick,runner}=setup('healing-beam',{sentrySpace:ring,beamSpace:map});
  player.y=150;
  assert.ok(cast(()=>({x:790,y:32})));
  tick(16);
  const {from,end}=runner.casting.beam;
  assert.equal(ring.trace(player,from).blocked,true);
  assert.ok(end.x>from.x&&end.y<from.y);
  assert.ok(Math.abs(Math.hypot(end.x-from.x,end.y-from.y)-skill.range)<1e-6);
});

test('both healing abilities expose their visual variants under their playable cards',()=>{
  for(const id of ['sacred-ground','healing-beam']){
    assert.equal(SKILLS[id].effect,LAB_EFFECTS[id]);
    assert.deepEqual(previewVariants(LAB_EFFECTS[id]),id==='healing-beam'?
      ['Verdant Weave','Radiant Thread','Aurora Weave']:['Consecration','Astral Garden']);
    assert.equal(SKILLS[id].sandboxOnly,true);
  }
  assert.equal(LAB_EFFECTS['healing-beam'].defaultVariant,'Verdant Weave');
});

test('a blocked muzzle still draws a short beam without applying damage or healing',()=>{
  const space={trace(from,to){
    return from.y===304?{blocked:false,point:to}:{blocked:true,point:{x:from.x,y:from.y}};
  }};
  const {bout,monster,skill,player,runner,cast,tick}=setup('healing-beam',{beamSpace:space});
  player.facing='left';
  const hp=monster.enemy.hp;
  assert.ok(cast(()=>({x:NaN,y:NaN})));
  tick(skill.tickMs);
  const action=runner.casting;
  assert.equal(action.beam.direction.x,-1);
  assert.deepEqual(action.beam.from,action.beam.end);
  assert.deepEqual([monster.enemy.hp,bout.playerHp],[hp,80]);
  const lines=[];
  const graphics=new Proxy({}, {get(_target,name){
    return (...args)=>{
      if(name==='lineBetween')lines.push(args);
      return graphics;
    };
  }});
  const view=new CombatSkillView({player,add:{graphics:()=>graphics}},action,0);
  view.draw();
  assert.ok(lines.some(([x1,,x2])=>x2>x1));
});

test('beam impact is drawn inside the body even on a grazing padded hit',()=>{
  const contact={x:94,y:74},box={x:100,y:80,width:14,height:18};
  const tip=beamImpactPoint(contact,box);
  assert.ok(tip.x>100&&tip.x<107&&tip.y>80&&tip.y<89);
  assert.deepEqual(contact,{x:94,y:74});
});

test('each variant draws a distinct preview and releases its graphics and floor art',()=>{
  const player={x:400,y:304,displayHeight:64},anchor={x:450,y:304};
  for(const id of ['sacred-ground','healing-beam']){
    const renderings=previewVariants(LAB_EFFECTS[id]).map(variant=>{
      const calls=[];
      const graphics=new Proxy({}, {get(_target,method){
        return (...args)=>{calls.push([method,...args]);return graphics;};
      }});
      const scene={add:{graphics:()=>graphics,image:(_x,_y,key)=>{
        calls.push(['image',key]);
        return graphics;
      }}};
      const view=LAB_EFFECTS[id].create(scene,anchor,0,player,{settings:{variant}});
      view.update(600);
      view.destroy();
      assert.equal(calls.at(-1)[0],'destroy');
      assert.equal(calls.filter(([op])=>op==='destroy').length,id==='sacred-ground'?2:1);
      return calls;
    });
    assert.notDeepEqual(renderings[0],renderings[1]);
  }
});
