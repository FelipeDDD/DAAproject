import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import { CombatBout } from '../src/vfx/lab/CombatBout.js';
import { createCombatSpace, createMobTerrain } from '../src/swamp/mobMovement.js';
import { readFootObstacles } from '../src/maps/footCollision.js';
import { createLichCombat, LICH_HOME, LICH_COMBAT, SKULL_FORMATION, lichFrame } from '../src/swamp/lichCombat.js';
import { SWAMP_PLAYER_COMBAT_GEOMETRY } from '../src/swamp/mobConfig.js';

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
