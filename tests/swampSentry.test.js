import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {createCombatSpace,readFootObstacles} from '../src/maps/footCollision.js';
import {CombatBout} from '../src/vfx/lab/CombatBout.js';
import {SWAMP_PLAYER_COMBAT_GEOMETRY} from '../src/swamp/mobConfig.js';
import {SwampSentry,SWAMP_SENTRY} from '../src/swamp/SwampSentry.js';

const map=JSON.parse(readFileSync(new URL('../public/assets/maps/swamp-v3-large.tmj',import.meta.url)));
const obstacles=readFootObstacles(map);
const bounds={left:0,top:0,right:1920,bottom:1920};
const space=createCombatSpace(obstacles,bounds);
function art(){
  const obj={
    setVisible(value){this.visible=value;return this;},
    setFrame(frame){this.frame=frame;return this;},
    setRotation(angle){this.rotation=angle;return this;},
    setCrop(...bounds){this.crop=bounds;return this;},
  };
  for(const key of ['clear','setDepth','setOrigin','setScale','setPosition',
    'setAlpha','fillStyle','fillRect','fillCircle'])obj[key]=()=>obj;
  return obj;
}
function encounter(){
  const bout=new CombatBout(undefined,Math.random,Math.random,{space,continuous:true});
  const scene={add:{image:art,graphics:art},collisionLayer:obstacles,physics:{world:{bounds}}};
  const sentry=new SwampSentry(scene,bout);
  const player={body:{},combatGeometry:SWAMP_PLAYER_COMBAT_GEOMETRY};
  function move(dx,dy){
    player.body.center={x:SWAMP_SENTRY.origin.x+dx,y:SWAMP_SENTRY.origin.y+dy};
    player.x=player.body.center.x;
    player.y=player.body.center.y+6;
  }
  function tick(ms){for(let t=0;t<ms;t+=10)sentry.update(10,player);}
  return {sentry,bout,move,tick};
}

test('sentinel charges immediately on emergence and turns at a limited rate while charging and firing',()=>{
  const {sentry,bout,move,tick}=encounter();
  move(0,-110);
  tick(10+SWAMP_SENTRY.riseMs);
  assert.equal(sentry.state,'charging');
  assert.equal(sentry.age,0);
  move(46,-100);
  tick(100);
  const turn=7*Math.PI/180;
  assert.ok(Math.abs(sentry.angle+Math.PI/2-turn)<1e-8);
  move(0,-110);
  tick(SWAMP_SENTRY.warningMs-110);
  assert.equal(sentry.state,'charging');
  assert.equal(sentry.jet.visible,false);
  tick(10);
  assert.equal(sentry.state,'firing');
  assert.equal(bout.playerHp,100);
  tick(200);
  assert.equal(bout.playerHp,94);
  move(-46,-100);
  tick(100);
  assert.ok(Math.abs(sentry.angle+Math.PI/2+turn)<1e-8);
  assert.equal(sentry.jet.rotation,sentry.angle);
  assert.equal(bout.playerHp,94);
  move(0,-110);
  tick(1070+SWAMP_SENTRY.fadeMs+SWAMP_SENTRY.cooldownMs+10);
  assert.equal(sentry.state,'charging');
  move(0,-160);
  const hp=bout.playerHp;
  tick(5000);
  assert.equal(sentry.state,'guard');
  assert.equal(bout.playerHp,hp);
  assert.equal(sentry.imp.visible,true);
  assert.equal(sentry.jet.visible,false);
  sentry.reset();
  assert.equal(sentry.state,'hidden');
  assert.equal(sentry.imp.visible,false);
});

test('crossing the angle wrap uses the shortest turn',()=>{
  const {sentry}=encounter();
  const {x,y}=sentry.config.origin;
  sentry.trackAim({x:x-60,y:y+8},0);
  const start=sentry.angle;
  sentry.trackAim({x:x-60,y:y-8},100);
  assert.ok(Math.abs(sentry.angle-start-7*Math.PI/180)<1e-8);
});

test('the jet crosses the two river banks toward the trail while solid obstacles still clip it',()=>{
  const {sentry,bout,move,tick}=encounter();
  move(0,98);
  tick(1000);
  assert.equal(sentry.state,'hidden');
  const {origin}=sentry.config;
  const trail={x:origin.x,y:origin.y-110};
  assert.equal(space.trace(origin,trail,8).blocked,true);
  assert.equal(sentry.space.trace(origin,trail,8).blocked,false);
  move(0,-110);
  tick(10+SWAMP_SENTRY.riseMs+SWAMP_SENTRY.warningMs+180);
  assert.equal(sentry.clipped,false);
  const fullWidth=sentry.jet.crop[2];
  assert.equal(bout.playerHp,94);
  move(64,-92);
  tick(240);
  assert.equal(bout.playerHp,94);
  tick(290);
  assert.ok(sentry.clipped&&sentry.length>108&&sentry.length<SWAMP_SENTRY.reach);
  assert.ok(sentry.jet.crop[2]<fullWidth);
  assert.equal(bout.playerHp,88);
  assert.equal(sentry.seesTrail({x:1118,y:407}),false);
  move(0,-147);
  tick(7500);
  assert.equal(bout.playerHp,88);
  assert.equal(sentry.state,'guard');
});

test('returning before 2.5 seconds restarts the departure timer, then sinking reverses the rise',()=>{
  const {sentry,bout,move,tick}=encounter();
  move(0,-150);
  tick(10);
  move(0,-190);
  tick(900);
  const risingFrame=sentry.imp.frame;
  move(0,-150);
  tick(40);
  assert.equal(sentry.state,'rising');
  assert.ok(sentry.imp.frame>risingFrame);
  move(0,-190);
  tick(SWAMP_SENTRY.retreatDelayMs-10);
  assert.equal(sentry.state,'guard');
  tick(10);
  assert.equal(sentry.state,'sinking');
  const standingFrame=sentry.imp.frame;
  tick(500);
  const sinkingFrame=sentry.imp.frame;
  assert.ok(sinkingFrame<standingFrame&&sentry.imp.visible);

  move(0,-110);
  tick(100);
  assert.equal(sentry.state,'rising');
  assert.ok(sentry.imp.frame>sinkingFrame&&sentry.imp.frame<standingFrame);
  tick(400);
  assert.equal(sentry.state,'charging');
  assert.equal(bout.playerHp,100);

  move(0,-190);
  tick(SWAMP_SENTRY.retreatDelayMs+SWAMP_SENTRY.riseMs);
  assert.equal(sentry.state,'hidden');
  assert.equal(sentry.imp.visible,false);
  move(0,-110);
  tick(10);
  assert.equal(sentry.state,'rising');
  assert.equal(sentry.imp.frame,0);
  tick(SWAMP_SENTRY.riseMs);
  assert.equal(sentry.state,'charging');
});
