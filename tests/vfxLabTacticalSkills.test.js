import assert from 'node:assert/strict';
import test from 'node:test';
import { CombatBout } from '../src/vfx/lab/CombatBout.js';
import { CombatSkillRunner } from '../src/vfx/lab/CombatSkillRunner.js';
import { SKILLS } from '../src/vfx/lab/combatSkills.js';
import { LAB_EFFECTS } from '../src/vfx/lab/effects.js';
import catalog from '../src/combat/skillCatalog.json' with {type:'json'};
import { balanceFields } from '../src/combat/balanceSchema.js';

function setup(id){
  const bout=new CombatBout(undefined,undefined,undefined,{continuous:true});
  bout.reset(['slime','slime']);
  bout.started=true;
  const runner=new CombatSkillRunner(bout);
  const player={x:400,y:304,displayHeight:64};
  const aim={x:476,y:284};
  return {bout,runner,player,aim,skill:SKILLS[id],
    cast:()=>runner.use(1,[null,id],player,()=>aim),
    tick:ms=>runner.update(ms,player)};
}

test('Twin Awl samples the aim separately and hits only the first body on each thrust',()=>{
  const {bout,aim,skill,cast,tick}=setup('twin-awl');
  const [one,two]=bout.enemies.map(a=>a.enemy);
  Object.assign(two,{x:492,y:304});
  const hp=one.hp;
  const rolls=[0.99,0];
  bout.random=()=>rolls.shift();
  assert.ok(cast());
  tick(skill.cast);
  assert.deepEqual([one.hp,two.hp],[hp-skill.damage,hp]);
  Object.assign(two,{x:400,y:230});
  Object.assign(aim,{x:400,y:212});
  tick(skill.followupMs-1);
  assert.equal(two.hp,hp);
  tick(1);tick(200);
  assert.deepEqual([one.hp,two.hp],[hp-skill.damage,hp-skill.critical]);
  assert.equal(rolls.length,0);
});

test('Snapwire shocks multiple enemies once each, rolls stun independently and expires',()=>{
  const {bout,runner,aim,skill,cast,tick}=setup('tripwire');
  const enemy=bout.enemies[0].enemy,hp=enemy.hp;
  Object.assign(aim,{x:450,y:304});
  assert.ok(cast());tick(skill.cast);
  const {from,to}=runner.actions[0].segment;
  assert.equal(from.x,to.x);
  assert.equal(Math.abs(to.y-from.y),skill.radius*2);
  assert.equal(enemy.hp,hp);
  const other=bout.enemies[1],rolls=[0,0.99];
  const reactions=[];
  bout.onHit=(_victim,_damage,_point,{actor,reaction})=>reactions.push([actor.stunMs??0,reaction]);
  bout.random=()=>rolls.shift();
  Object.assign(other.enemy,{x:450,y:318});
  enemy.x=450;tick(16);tick(16);tick(180);
  assert.equal(enemy.hp,hp-skill.damage);
  assert.equal(other.enemy.hp,hp-skill.damage);
  assert.equal(bout.enemies[0].stunMs,skill.stunMs);
  assert.ok(!other.stunMs);
  assert.deepEqual(reactions,[[skill.stunMs,'Electrified'],[0,'Electrified']]);
  const elapsed=bout.enemies[0].elapsed;
  bout.enemies[0].update(skill.stunMs,{x:400,y:304});
  assert.equal(bout.enemies[0].elapsed,elapsed);
  assert.equal(bout.enemies[0].stunMs,0);
  assert.equal(runner.actions.length,1);
  tick(skill.durationMs);
  assert.equal(runner.actions.length,0);
  enemy.x=other.enemy.x=530;tick(skill.cooldown);assert.ok(cast());
  tick(skill.cast);tick(skill.durationMs);
  assert.equal(runner.actions.length,0);
  assert.equal(enemy.hp,hp-skill.damage);
});

test('Shard Mantle absorbs direct damage up to capacity, passes periodic damage and expires',()=>{
  const {bout,player,runner,skill,cast,tick}=setup('shard-mantle');
  assert.ok(cast());tick(skill.cast);
  bout.hurt(7,player);
  assert.equal(bout.shardMantle.hp,skill.capacity-7);
  assert.equal(bout.playerHp,100);
  bout.hurt(3,player,undefined,undefined,undefined,{periodic:true});
  assert.equal(bout.playerHp,97);
  assert.equal(bout.shardMantle.hp,skill.capacity-7);
  bout.hurt(skill.capacity,player);
  assert.equal(bout.playerHp,90);
  assert.equal(bout.shardMantle,null);
  tick(16);assert.equal(runner.actions.length,0);
  tick(skill.cooldown);assert.ok(cast());tick(skill.cast);
  bout.update(skill.durationMs,player,true);tick(skill.durationMs);
  assert.equal(bout.shardMantle,null);
  assert.equal(runner.actions.length,0);
});

test('Windstep scales ordinary movement after release, allows another attack, and clears on death or timeout',()=>{
  const {runner,player,bout,aim,skill,cast,tick}=setup('windstep');
  assert.deepEqual(Object.keys(skill.effect.variants),['Jade Slipstream']);
  assert.ok(cast());assert.equal(runner.movementBoost,1);
  tick(skill.cast);
  assert.equal(runner.movementBoost,1+skill.boostPercent/100);
  assert.ok(runner.use(0,['cleaver'],player,()=>aim));
  tick(skill.durationMs);assert.equal(runner.movementBoost,1);
  tick(skill.cooldown);assert.ok(cast());tick(skill.cast);
  bout.hurt(100,player);tick(1);
  assert.equal(runner.movementBoost,1);
});

test('both offensive and both survival skills are sandbox-only and expose their gameplay values in the editor',()=>{
  for(const [i,id] of ['twin-awl','tripwire','shard-mantle','windstep'].entries()){
    assert.equal(SKILLS[id].sandboxOnly,true);
    assert.equal(catalog[id].category,i<2?'damage':'survival');
    assert.ok(!catalog[id].slots.includes('R'));
    assert.equal(SKILLS[id].effect,LAB_EFFECTS[id]);
    assert.equal(Object.keys(LAB_EFFECTS[id].variants).length,id==='shard-mantle'?2:1);
    const editable=balanceFields.filter(({path})=>path[0]==='michael'&&path[1]===id);
    assert.ok(editable.length>=4);
    for(const {path} of editable)assert.ok(Number.isFinite(SKILLS[id][path[2]]));
  }
});
