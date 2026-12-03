import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { CAMERA_ZOOM, cameraZoomForMap } from '../src/game/settings.js';
import { readFootObstacles, isFootPositionClear, rectangleFootObstacle } from '../src/maps/footCollision.js';
import { FORGOTTEN_RUINS, SWAMP_MINI_BOSS, SWAMP_RUN, isForgottenRuinsArrival } from '../src/swamp/runConfig.js';
import { SwampMiniBoss } from '../src/swamp/SwampMiniBoss.js';
import { SwampBossDialogue } from '../src/swamp/SwampBossDialogue.js';
import { MINI_ARENA_BARRIERS,SOUTH_TRAIL_BARRIER,swampPassageCollision } from '../src/swamp/passageBarriers.js';
import { createMobTerrain, createSwampSpawnTerrain, SwampMob, withSouthGate } from '../src/swamp/mobMovement.js';
import { resolveSpawn } from '../src/maps/tiledObjects.js';
import { nearbyMapTransition } from '../src/maps/transitions.js';
import { SWAMP_PLAYER_FOOT_RADIUS } from '../src/swamp/mobConfig.js';
import { SwampRun, prepareCheckpoint } from '../src/swamp/SwampRun.js';
import { bindSwampCastInput, bindSwampMovementFocus } from '../src/swamp/swampCastInput.js';
import { CombatBout } from '../src/vfx/lab/CombatBout.js';
import { boxCenter } from '../src/vfx/lab/combatGeometry.js';
import { initMushroomBoss,MUSHROOM_BOSS } from '../src/vfx/lab/mushroomBoss.js';
import { CombatSkillRunner } from '../src/vfx/lab/CombatSkillRunner.js';
import catalog from '../src/combat/skillCatalog.json' with {type:'json'};

const [entrance,southeast,north,ultimate]=SWAMP_RUN.checkpoints;
test('floating indicators default to visible and preserve the hidden preference on reentry',()=>{
  const run=new SwampRun(SWAMP_RUN);
  assert.equal(run.skillIndicators,'player');
  run.skillIndicators='hidden';
  assert.equal(new SwampRun(SWAMP_RUN,run.snapshot()).skillIndicators,'hidden');
  assert.equal(new SwampRun(SWAMP_RUN,{version:1,skillIndicators:'player'}).skillIndicators,'player');
});

function collect(run,step){
  assert.equal(run.defeat(step.elite),true);
  assert.equal(run.defeat(step.elite),false);
  assert.equal(run.pendingDrop,step);
  assert.equal(run.collect(step.id),true);
  assert.equal(run.collect(step.id),false);
}

test('new Swamp offers use catalog slots and categories while earned choices survive edits',()=>{
  const run=new SwampRun();
  assert.ok(run.choose('starter','lash'));
  collect(run,southeast);
  assert.ok(run.choose('offense','cleaver'));
  const draft=structuredClone(catalog);
  draft.lash={category:'survival',slots:['Q','E']};
  draft.cleaver={category:'survival',slots:['LMB']};
  draft.meteor.slots.push('LMB','Q','E');
  draft.tesla={category:'damage',slots:['LMB','Q','E','R']};
  const fresh=new SwampRun(SWAMP_RUN,undefined,draft);
  const offered=fresh.offers()[0].skills;
  assert.ok(offered.includes('flurry'));
  for(const id of ['lash','cleaver','meteor','tesla'])assert.ok(!offered.includes(id));
  const resumed=new SwampRun(SWAMP_RUN,run.snapshot(),draft);
  assert.deepEqual(resumed.skills,['lash','cleaver',null,null]);
  collect(resumed,north);
  assert.deepEqual(resumed.offers().map(offer=>offer.id),['survival']);
  assert.ok(resumed.choose('survival','drain'));
  collect(resumed,ultimate);
  assert.deepEqual(resumed.offers()[0].skills,['meteor']);
});

test('Swamp V3 is the only map with the experimental zoom factor',()=>{
  assert.equal(CAMERA_ZOOM.swampV3Factor,0.85);
  assert.equal(cameraZoomForMap('swamp-v3-large'),1.36);
  assert.equal(cameraZoomForMap('swamp'),1.6);
  assert.equal(cameraZoomForMap('arena'),1.3);
});

test('every reward location has room for player feet in the real map',()=>{
  const url=new URL('../public/assets/maps/swamp-v3-large.tmj',import.meta.url);
  const obstacles=readFootObstacles(JSON.parse(readFileSync(url)));
  for(const {drop} of SWAMP_RUN.checkpoints.filter(step=>step.drop)){
    assert.ok(isFootPositionClear(obstacles,{left:0,top:0,right:1920,bottom:1920},8,drop));
  }
});

test('old saves keep their checkpoints and the respawn anchors connect to their paths',()=>{
  const map=JSON.parse(readFileSync(new URL('../public/assets/maps/swamp-v3-large.tmj',import.meta.url)));
  const bounds={left:0,top:0,right:1920,bottom:1920};
  const obstacles=readFootObstacles(map),start=resolveSpawn(map,{targetSpawn:'default'});
  const feet=({x,y})=>({x,y:y-6.9});
  const before=createSwampSpawnTerrain([...obstacles,rectangleFootObstacle(SOUTH_TRAIL_BARRIER)],
    bounds,SWAMP_PLAYER_FOOT_RADIUS,feet(start)).marker;
  const run=new SwampRun();
  assert.ok(prepareCheckpoint(run,ultimate,{defeat:false}));
  run.setHealth(0);
  const old=new SwampRun(SWAMP_RUN,run.snapshot());
  assert.equal(old.respawn(),north);
  assert.ok(before.reachable(feet(north.respawnPosition)));
  const approach=feet(SWAMP_MINI_BOSS.practiceRespawn);
  assert.ok(before.reachable(approach));
  assert.ok(before.canReach(approach,{x:680,y:201}));
  assert.ok(swampPassageCollision(obstacles,bounds,SWAMP_PLAYER_FOOT_RADIUS).canCloseArena(approach));
  collect(old,ultimate);
  assert.ok(old.choose('ultimate','meteor'));
  assert.ok(old.reachRuinsPortal());
  const finished=new SwampRun(SWAMP_RUN,old.snapshot());
  assert.equal(finished.respawn(),FORGOTTEN_RUINS.checkpoint);
  assert.deepEqual(finished.skills,old.skills);
  const after=createSwampSpawnTerrain(obstacles,bounds,SWAMP_PLAYER_FOOT_RADIUS,feet(start)).marker;
  const portal=feet(FORGOTTEN_RUINS.checkpoint.position);
  assert.ok(after.reachable(portal));
  assert.ok(after.canReach(portal,FORGOTTEN_RUINS.portal));
});

test('both arena passages admit the player before combat and stop swept feet during combat',()=>{
  const map=JSON.parse(readFileSync(new URL('../public/assets/maps/swamp-v3-large.tmj',import.meta.url)));
  const bounds={left:0,top:0,right:1920,bottom:1920};
  const collision=swampPassageCollision(readFootObstacles(map),bounds,8);
  const crossings=[
    [{x:602,y:201},{x:680,y:201}],
    [{x:333,y:606},{x:333,y:682}],
  ];
  assert.ok(collision.canCloseArena(SWAMP_MINI_BOSS.spawn));
  assert.ok(collision.canCloseArena(SWAMP_MINI_BOSS.checkpointDrop));
  for(const [i,[inside,outside]] of crossings.entries()){
    const {x,y,width,height}=MINI_ARENA_BARRIERS[i];
    assert.ok(!collision.canCloseArena({x:x+width/2,y:y+height/2}));
    assert.deepEqual(collision.resolve(inside,outside,false),outside);
    assert.deepEqual(collision.resolve(outside,inside,false),inside);
    const axis=i===0?'x':'y',edge=i===0?x:y,size=i===0?width:height;
    assert.equal(collision.resolve(inside,outside,true)[axis],edge-8);
    assert.equal(collision.resolve(outside,inside,true)[axis],edge+size+8);
    if(i===1)assert.deepEqual(collision.resolve(inside,outside,true,true),outside);
    else assert.equal(collision.resolve(inside,outside,true,true)[axis],edge-8);
  }
  const {y,height}=SOUTH_TRAIL_BARRIER;
  for(const closed of [false,true]){
    const north={x:337,y:1139},south={x:337,y:1220};
    assert.equal(collision.resolve(north,south,closed).y,y-8);
    assert.equal(collision.resolve(south,north,closed).y,y+height+8);
    assert.equal(collision.resolve(south,north,closed,true).y,y+height+8);
    assert.deepEqual(collision.resolve(north,south,closed,true,true),south);
  }
});

test('Ultimate pickup keeps the exact death position across reload, independently of checkpoint respawn',()=>{
  const run=new SwampRun();
  assert.ok(prepareCheckpoint(run,ultimate,{defeat:false}));
  const feet={x:355.75,y:1142};
  assert.ok(run.defeat(ultimate.elite,feet));
  feet.x++;
  const loaded=new SwampRun(SWAMP_RUN,run.snapshot());
  assert.deepEqual(loaded.bossDrop,{x:355.75,y:1142});
  assert.equal(loaded.pendingDrop,ultimate);
  assert.equal(loaded.skills[3],null);
  assert.ok(loaded.collect(ultimate.id));
  assert.equal(loaded.pendingChoice,ultimate);
  assert.ok(loaded.choose('ultimate','meteor'));
  assert.equal(loaded.respawn(),ultimate);
  assert.deepEqual(ultimate.drop,{x:350,y:500});
  loaded.restart();
  assert.equal(loaded.bossDrop,null);
});

for(const first of ['offense','survival'])test('ordered unlocks with '+first+' first',()=>{
  const run=new SwampRun();
  assert.equal(run.pendingChoice,entrance);
  assert.deepEqual(run.skills,[null,null,null,null]);
  assert.equal(run.defeat(southeast.elite),false);
  assert.equal(run.choose('ultimate','meteor'),false);
  assert.ok(run.choose('starter','fireball'));
  assert.equal(run.collect(southeast.id),false);
  assert.equal(run.defeat(ultimate.elite),false);
  collect(run,southeast);
  assert.deepEqual(run.offers().map(offer=>offer.id),['offense','survival']);
  assert.equal(run.choose('offense','fireball'),false);
  assert.equal(run.choose('ultimate','meteor'),false);
  run.setHealth(22);
  assert.ok(run.choose(first,first==='offense'?'lash':'drain'));
  assert.equal(run.hp,100);
  collect(run,north);
  const second=first==='offense'?'survival':'offense';
  assert.deepEqual(run.offers().map(offer=>offer.id),[second]);
  assert.ok(run.choose(second,second==='offense'?'lash':'drain'));
  collect(run,ultimate);
  assert.deepEqual(run.offers().map(offer=>offer.id),['ultimate']);
  assert.ok(run.choose('ultimate','meteor'));
  assert.equal(run.activeCheckpoint,ultimate);
  assert.equal(run.next,undefined);
});

test('pending drops and choices survive a reload, with respawn and restart restoring consistent state',()=>{
  const run=new SwampRun();
  assert.ok(run.choose('starter','lash'));
  assert.ok(run.defeat(southeast.elite));
  const afterDrop=new SwampRun(SWAMP_RUN,run.snapshot());
  assert.equal(afterDrop.pendingDrop,southeast);
  assert.ok(afterDrop.collect(southeast.id));
  const afterPickup=new SwampRun(SWAMP_RUN,afterDrop.snapshot());
  assert.equal(afterPickup.pendingDrop,undefined);
  assert.equal(afterPickup.pendingChoice,southeast);
  assert.ok(afterPickup.choose('survival','drain'));
  afterPickup.setHealth(0);
  assert.equal(afterPickup.respawn(),southeast);
  assert.equal(afterPickup.hp,100);
  assert.deepEqual(afterPickup.skills,['lash','drain',null,null]);
  assert.equal(afterPickup.defeat(southeast.elite),false);
  afterPickup.restart();
  assert.equal(afterPickup.pendingChoice,entrance);
  assert.deepEqual(afterPickup.skills,[null,null,null,null]);
  assert.equal(afterPickup.defeated.size+afterPickup.collected.size,0);
});

test('swapping Q and E moves the skill cooldown without changing checkpoint choices',()=>{
  const run=new SwampRun();
  assert.ok(run.choose('starter','fireball'));
  collect(run,southeast);
  assert.ok(run.choose('offense','cleaver'));
  assert.equal(run.swapMiddleSkills(),false);
  collect(run,north);
  assert.ok(run.choose('survival','drain'));
  const {choices,defeated,collected}=run.snapshot();
  const bout=new CombatBout(undefined,undefined,undefined,{continuous:true});
  bout.started=true;
  const runner=new CombatSkillRunner(bout);
  const player={x:400,y:304,displayHeight:64};
  const aim=()=>({x:500,y:285});
  assert.ok(runner.use(2,run.equippedSkills,player,aim));
  assert.ok(run.swapMiddleSkills());
  assert.deepEqual(run.equippedSkills,['fireball','drain','cleaver',null]);
  assert.deepEqual(run.snapshot().choices,choices);
  assert.deepEqual(run.snapshot().defeated,defeated);
  assert.deepEqual(run.snapshot().collected,collected);
  assert.equal(run.activeCheckpoint,north);
  runner.update(1000,player);
  assert.ok(runner.cooldowns.get('drain')>0);
  assert.equal(runner.use(1,run.equippedSkills,player,aim),false);
  assert.ok(runner.use(2,run.equippedSkills,player,aim));
  const restored=new SwampRun(SWAMP_RUN,run.snapshot());
  assert.deepEqual(restored.equippedSkills,run.equippedSkills);
  assert.equal(restored.respawn(),north);
  assert.deepEqual(restored.equippedSkills,run.equippedSkills);
  const restricted=structuredClone(catalog);
  restricted.drain.slots=['E'];
  assert.equal(new SwampRun(SWAMP_RUN,run.snapshot(),restricted).canSwapMiddleSkills,false);
  restored.restart();
  assert.equal(restored.middleSlotsSwapped,false);
});

test('dev checkpoint jump sets legal prerequisites and creates only one pending reward',()=>{
  const run=new SwampRun();
  assert.ok(prepareCheckpoint(run,ultimate));
  assert.equal(run.pendingDrop,ultimate);
  assert.equal(run.skills[3],null);
  assert.equal(run.collected.size,2);
  assert.equal(run.activeCheckpoint,north);
  assert.ok(run.collect(ultimate.id));
  assert.equal(run.pendingChoice,ultimate);
  assert.equal(prepareCheckpoint(run,southeast),false);
  assert.equal(prepareCheckpoint(run,ultimate),false);
});

test('Forgotten Ruins checkpoint preserves the earned loadout and clears on restart',()=>{
  const run=new SwampRun(SWAMP_RUN,{version:1,reachedRuinsPortal:true});
  assert.equal(run.canEnterRuins,false);
  assert.equal(run.reachRuinsPortal(),false);
  assert.ok(prepareCheckpoint(run,ultimate));
  assert.equal(run.canEnterRuins,false);
  assert.ok(run.collect(ultimate.id));
  assert.ok(run.choose('ultimate','meteor'));
  run.setHealth(38);
  assert.ok(run.reachRuinsPortal());
  assert.equal(run.hp,38);
  const resumed=new SwampRun(SWAMP_RUN,run.snapshot());
  assert.equal(resumed.hp,38);
  assert.equal(resumed.canEnterRuins,true);
  assert.equal(resumed.pendingChoice,undefined);
  assert.deepEqual(resumed.skills,run.skills);
  resumed.setHealth(0);
  assert.equal(resumed.respawn(),FORGOTTEN_RUINS.checkpoint);
  assert.equal(resumed.hp,SWAMP_RUN.maxHp);
  assert.ok(resumed.defeated.has(SWAMP_MINI_BOSS.id));
  assert.equal(resumed.canEnterRuins,true);
  resumed.restart();
  assert.equal(resumed.ruinsUnlocked,false);
  assert.equal(resumed.canEnterRuins,false);
  assert.equal(resumed.activeCheckpoint,entrance);
  assert.deepEqual(resumed.skills,[null,null,null,null]);
});

test('Forgotten Ruins landings are walkable and outside the reverse portal trigger',()=>{
  const map=JSON.parse(readFileSync(new URL('../public/assets/maps/swamp-v3-large.tmj',import.meta.url)));
  const obstacles=readFootObstacles(map),bounds={left:0,top:0,right:1920,bottom:1920};
  const terrain=createMobTerrain(obstacles,bounds,SWAMP_PLAYER_FOOT_RADIUS);
  const {arena,portal,returnPortal,swampReturn,checkpoint,mainHall,mainHallPortal}=FORGOTTEN_RUINS;
  assert.deepEqual({x:portal.x,y:portal.y},SWAMP_MINI_BOSS.escape.corner);
  assert.ok(terrain.findRoute({x:337,y:1220},portal)?.length);
  assert.ok(terrain.findRoute({x:337,y:1220},checkpoint.position)?.length);
  for(const [destination,reversePortal] of [[arena,returnPortal],[swampReturn,portal]]){
    const landing=resolveSpawn(map,destination);
    assert.ok(isForgottenRuinsArrival(destination));
    assert.ok(terrain.clear(landing));
    assert.ok(terrain.canReach(landing,reversePortal));
    assert.equal(nearbyMapTransition([reversePortal],{center:landing}),undefined);
  }
  assert.ok(!isForgottenRuinsArrival({targetX:checkpoint.position.x,targetY:checkpoint.position.y}));
  const school=JSON.parse(readFileSync(new URL('../public/assets/maps/classroom.tmj',import.meta.url)));
  const point=resolveSpawn(school,{targetSpawn:mainHallPortal.spawn});
  const hub={...point,x:point.x+mainHallPortal.offsetX,radius:mainHallPortal.radius};
  assert.ok(isFootPositionClear(readFootObstacles(school),{left:0,top:0,right:1280,bottom:960},10,hub));
  assert.equal(nearbyMapTransition([hub],{center:resolveSpawn(school,mainHall)}),undefined);
});

test('the first portal interaction unlocks the hub even with the Ultimate crystal still at the death point',()=>{
  const run=new SwampRun(),deathPoint={x:346,y:1142};
  assert.ok(prepareCheckpoint(run,ultimate,{defeat:false}));
  assert.ok(run.defeat(SWAMP_MINI_BOSS.id,deathPoint));
  const returned=new SwampRun(SWAMP_RUN,run.snapshot());
  assert.ok(returned.ruinsUnlocked);
  assert.equal(returned.canEnterRuins,false);
  assert.equal(returned.pendingDrop,ultimate);
  returned.setHealth(38);
  const equipped=returned.equippedSkills;
  assert.ok(returned.reachRuinsPortal());
  assert.equal(returned.reachRuinsPortal(),false);
  const viaHub=new SwampRun(SWAMP_RUN,returned.snapshot());
  assert.ok(viaHub.canEnterRuins);
  assert.equal(viaHub.hp,38);
  assert.deepEqual(viaHub.equippedSkills,equipped);
  assert.equal(viaHub.pendingDrop,ultimate);
  assert.deepEqual(viaHub.bossDrop,deathPoint);
});

test('the Mushroom Boss spawns once after North Trail and awards the reachable Ultimate checkpoint once',()=>{
  const map=JSON.parse(readFileSync(new URL('../public/assets/maps/swamp-v3-large.tmj',import.meta.url)));
  const terrain=createSwampSpawnTerrain(readFootObstacles(map),{left:0,top:0,right:1920,bottom:1920},8,resolveSpawn(map));
  const {id,kind,spawn,checkpointDrop}=SWAMP_MINI_BOSS;
  assert.equal(terrain.marker.reachable(checkpointDrop),true);
  assert.equal(terrain[kind].canReach(spawn,checkpointDrop),true);
  const run=new SwampRun(),bout=new CombatBout();
  const feet={...checkpointDrop};
  const mobs={bout,terrain,scene:{player:{body:{center:feet}}},entries:[],
    add(data){
      const mob=new SwampMob(bout,data,terrain[kind],0);
      initMushroomBoss(mob,1);
      this.entries.push({mob});
      return mob;
    }};
  const encounter=Object.assign(Object.create(SwampMiniBoss.prototype),{mobs,run});
  assert.equal(encounter.start(),false);
  assert.ok(prepareCheckpoint(run,ultimate,{defeat:false}));
  assert.equal(run.activeCheckpoint,north);
  assert.equal(run.pendingDrop,undefined);
  feet.y=800;
  assert.equal(encounter.start(),false);
  Object.assign(feet,checkpointDrop);
  assert.equal(encounter.start(),true);
  assert.equal(encounter.start(),false);
  assert.equal(encounter.entry.mob.enemy.hp,MUSHROOM_BOSS.maxHp);
  mobs.entries.length=0;
  assert.equal(run.respawn(),north);
  assert.equal(encounter.start(),true);
  collect(run,ultimate);
  assert.ok(run.choose('ultimate','meteor'));
  mobs.entries.length=0;
  assert.equal(encounter.start(),false);
  assert.equal(encounter.start({force:true,practice:true}),true);
  assert.equal(run.defeat(id),false);
  assert.equal(run.pendingDrop,undefined);
  run.restart();
  mobs.entries.length=0;
  assert.equal(encounter.start(),false);
});

test('Swamp boss flees at 40 HP for direct, fatal and periodic damage and can be finished only at the corner',()=>{
  const map=JSON.parse(readFileSync(new URL('../public/assets/maps/swamp-v3-large.tmj',import.meta.url)));
  const {kind,spawn,escape:{corner,hpThreshold,negotiationRadius,pace}}=SWAMP_MINI_BOSS;
  const bounds={left:0,top:0,right:1920,bottom:1920},obstacles=readFootObstacles(map);
  const terrain=createSwampSpawnTerrain(obstacles,bounds,8,resolveSpawn(map));
  const player={...spawn,displayHeight:70};
  for(const damage of [1,200,'burning']){
    const run=new SwampRun(),bout=new CombatBout(undefined,undefined,undefined,{continuous:true});
    assert.ok(prepareCheckpoint(run,ultimate,{defeat:false}));
    const encounter=Object.assign(Object.create(SwampMiniBoss.prototype),{run,mobs:{
      bout,terrain,scene:{player:{body:{center:player}}},entries:[],
      add(data){
        const mob=new SwampMob(bout,data,terrain[kind],0);
        initMushroomBoss(mob,1);
        bout.enemies=[mob];
        this.entries.push({mob});
        return mob;
      },
    }});
    assert.ok(encounter.start());
    const {mob}=encounter.entry;
    const dialogue=mob.boss.dialogue;
    assert.equal(bout.hitEnemy({damage:200},mob,mob.enemy,player),0);
    while(encounter.introducing)dialogue.update(50);
    mob.boss.cursor=MUSHROOM_BOSS.marks.length;
    mob.enemy.hp=hpThreshold+1;
    mob.shots.push({});
    mob.boss.pendingSummons.push({});
    bout.areas.push({sourceId:mob.id});
    if(damage==='burning'){
      mob.burning={damage:10,remaining:3000,untilTick:1};
      bout.advanceBurning(mob,50,player);
    }else{
      assert.equal(bout.hitEnemy({damage},mob,mob.enemy,player),1);
    }
    assert.equal(mob.escape.state,'fleeing');
    assert.equal(mob.enemy.hp,hpThreshold);
    assert.equal(bout.hitEnemy({damage:200},mob,mob.enemy,player),0);
    assert.equal(mob.burning,undefined);
    assert.equal(mob.shots.length+mob.boss.pendingSummons.length+bout.areas.length,0);
    const south={x:333,y:682},inside={x:333,y:606};
    const ordinaryMob=new SwampMob(bout,{kind:'slime',...south},terrain.slime,1);
    ordinaryMob.navigation.terrain=withSouthGate(terrain.slime,obstacles,bounds,ordinaryMob.footRadius,
      ()=>encounter.active&&!encounter.southExitOpen);
    const playerCollision=swampPassageCollision(obstacles,bounds,8);
    const playerCrossing=()=>playerCollision.resolve(south,inside,encounter.active,encounter.southExitOpen);
    mob.escape.update(0,player);
    assert.equal(encounter.southExitOpen,false);
    ordinaryMob.moveGround(inside);
    const gateBottom=MINI_ARENA_BARRIERS[1].y+MINI_ARENA_BARRIERS[1].height;
    assert.ok(ordinaryMob.enemy.y>=gateBottom+ordinaryMob.footRadius);
    assert.ok(playerCrossing().y>=gateBottom+8);
    const still={x:mob.enemy.x,y:mob.enemy.y};
    mob.escape.update(50,player);
    assert.notDeepEqual({x:mob.enemy.x,y:mob.enemy.y},still);
    assert.equal(encounter.southExitOpen,true);
    ordinaryMob.moveGround(inside);
    assert.equal(ordinaryMob.enemy.y,inside.y);
    assert.deepEqual(playerCrossing(),inside);
    for(let i=0;i<180&&mob.escape.state==='fleeing';i++){
      const before={...mob.enemy};
      mob.escape.update(50,player);
      dialogue.update(50);
      assert.ok(terrain[kind].clear(mob.enemy));
      assert.ok(mob.enemy.hp>=1&&mob.enemy.hp<=before.hp);
      assert.equal(encounter.southExitOpen,true);
    }
    assert.equal(mob.escape.state,'cornered');
    assert.deepEqual([mob.enemy.x,mob.enemy.y,mob.enemy.hp],[corner.x,corner.y,1]);
    const advance=(ms,feet)=>{
      for(let elapsed=0;elapsed<ms;elapsed+=50){
        const dt=Math.min(50,ms-elapsed);
        const playerNearby=mob.escape.update(dt,feet);
        dialogue.update(dt,playerNearby);
        assert.ok(terrain[kind].clear(mob.enemy));
        assert.ok(mob.enemy.y+mob.footRadius<SOUTH_TRAIL_BARRIER.y);
      }
    };
    advance(pace.pauseMs+1200,player);
    assert.notDeepEqual([mob.enemy.x,mob.enemy.y],[corner.x,corner.y]);
    assert.equal(dialogue.text,'');
    assert.equal(bout.hitEnemy({damage:200},mob,mob.enemy,player),0);
    assert.equal(negotiationRadius,190);
    const near={x:mob.enemy.x,y:mob.enemy.y-negotiationRadius};
    advance(50,near);
    assert.match(dialogue.text,/^WARTE! GNADE!/);
    assert.equal(bout.hitEnemy({damage:200},mob,mob.enemy,player),0);
    advance(5200+4600+4000,player); // Moving away cannot restart the negotiation.
    assert.ok(dialogue.negotiated);
    assert.equal(dialogue.shieldsBoss,false);
    advance(5000,{x:corner.x,y:corner.y-negotiationRadius/2});
    assert.match(dialogue.text,/^Ich hab 12 Bitcoin!/);
    assert.equal(dialogue.shieldsBoss,false);
    assert.equal(bout.hitEnemy({damage:200},mob,mob.enemy,player),1);
    assert.equal(mob.enemy.hp,0);
    assert.ok(!encounter.active);
  }
});

test('Swamp dialogue adds the intro in place and protects each wave speech past the native release',()=>{
  const speech=new SwampBossDialogue();
  assert.equal(speech.text,'Wer bist du?');
  speech.update(1000);
  assert.equal(speech.text,'Wer bist du?');
  speech.update(1000);
  assert.equal(speech.text,'Wer bist du? Was machst du hier?');
  speech.update(2000);
  assert.equal(speech.text,'Wer bist du? Was machst du hier? Ich wette, du bist auch nur hier, um Pilze zu rauchen!');
  speech.update(3000);
  assert.equal(speech.text,'');
  speech.update(180);
  assert.match(speech.text,/^Hier gibt's nichts/);
  while(speech.mode==='intro')speech.update(50);
  const bout=new CombatBout();
  bout.reset('mushroom');
  const actor=bout.enemies[0];
  actor.boss.dialogue=speech;
  const hit=()=>bout.hitEnemy({damage:200},actor,actor.enemy,actor.enemy);
  for(const mark of MUSHROOM_BOSS.marks){
    assert.ok(hit()>0);
    assert.equal(actor.boss.event.mark,mark);
    actor.boss.event=null; // The native event can finish before the player finishes reading.
    if([90,70,35].includes(mark)){
      assert.equal(speech.mode,'milestone');
      assert.equal(hit(),0);
      assert.equal(actor.boss.event,null);
      while(speech.shieldsBoss)speech.update(50);
    }
  }
});

test('negotiation waits for the full escape shout when the player is already nearby',()=>{
  const speech=new SwampBossDialogue();
  while(speech.mode==='intro')speech.update(50);
  speech.startEscape();
  speech.update(3600);
  speech.startNegotiation();
  speech.startNegotiation();
  speech.update(999);
  assert.equal(speech.text,'STRATEGISCHER RÜCKZUG! DAS IST KEINE FLUCHT!');
  speech.update(1);
  assert.match(speech.text,/^WARTE! GNADE!/);
  assert.equal(speech.pending.length,0);
  assert.ok(speech.shieldsBoss);
});

test('negotiation plays once and nearby pleas cycle with five seconds of silence',()=>{
  const speech=new SwampBossDialogue();
  while(speech.mode==='intro')speech.update(50);
  speech.startEscape();
  speech.update(4600);
  speech.startNegotiation();
  assert.equal(speech.text,'WARTE! GNADE! Können wir nicht wie zivilisierte Leute reden?');
  speech.update(5200,false);
  assert.equal(speech.text,'Ich hab eine Wallet voller Bitcoin! Die gehört dir!');
  speech.update(4600,false);
  assert.equal(speech.text,'Ich muss sie nur kurz von zu Hause holen...');
  speech.update(4000,false);
  assert.equal(speech.negotiated,true);

  speech.update(5000,false);
  assert.equal(speech.text,'');
  const expected=[
    'Ich hab 12 Bitcoin! ... Glaube ich zumindest.',
    'Meine ganze Familie wurde schon geraucht! Und jetzt wollt ihr auch noch mich?',
    "Ich geb dir das Passwort! Ich weiß nur nicht mehr, wo ich's aufgeschrieben hab...",
    'Können wir nicht einfach Tee trinken? ... Moment, nein! Keinen Pilztee!',
    'Ich bin doch nur ein kleiner Pilz mit großen Träumen!',
  ];
  speech.startNegotiation();
  speech.update(1,true);
  for(const line of expected){
    assert.equal(speech.text,line);
    speech.update(4600,true);
    speech.update(4999,true);
    assert.equal(speech.text,'');
    speech.update(1,true);
  }
  assert.equal(speech.text,expected[0]);
  assert.equal(speech.shieldsBoss,false);
});

test('Fireball and Burning cannot cut off a queued milestone or repeat a reinforcement announcement',()=>{
  const speech=new SwampBossDialogue();
  while(speech.mode==='intro')speech.update(50);
  const bout=new CombatBout();
  bout.reset('mushroom');
  bout.started=true;
  const [actor]=bout.enemies;
  actor.boss.dialogue=speech;
  const player={x:actor.enemy.x-80,y:actor.enemy.y,displayHeight:64};
  const runner=new CombatSkillRunner(bout);
  const fireball=()=>{
    runner.reset();
    assert.ok(runner.use(0,['fireball'],player,()=>boxCenter(actor.spec.box(actor.enemy))));
    runner.update(300,player);
  };
  const tick=(ms,target=player)=>{
    for(let time=0;time<ms;time+=25){
      bout.restoreHp(100);
      const dt=Math.min(25,ms-time);
      speech.update(dt);
      bout.update(dt,target);
    }
  };
  actor.cooldown=1000000;
  bout.hitEnemy({damage:70},actor,actor.enemy,player);
  fireball();
  assert.equal(actor.enemy.hp,720);
  const original=speech.text;
  tick(2500);
  assert.equal(actor.boss.event,null);
  fireball();
  actor.burning={damage:200,remaining:1000,untilTick:1};
  tick(50);
  assert.equal(actor.enemy.hp,720);
  assert.equal(speech.text,original);
  tick(2050);
  assert.equal(speech.text,'');

  const wave=()=>bout.enemies.filter(mob=>mob.summonWaveMark===90&&mob.enemy.hp);
  assert.equal(wave().length,3);
  for(const mob of wave())bout.hitEnemy({damage:mob.enemy.hp},mob,mob.enemy,player);
  const far={...player,x:0};
  tick(MUSHROOM_BOSS.reinforcementMs,far);
  assert.equal(wave().length,1);
  assert.equal(speech.mode,'reinforcement');
  bout.hitEnemy({damage:200},actor,actor.enemy,player); // 80% has no dialogue.
  tick(2200,far);
  bout.hitEnemy({damage:200},actor,actor.enemy,player); // 70% queues behind the reinforcement.
  assert.equal(actor.enemy.hp,560);
  assert.equal(speech.mode,'reinforcement');
  assert.equal(speech.pending.length,1);
  fireball();
  assert.equal(actor.enemy.hp,560);
  tick(2400,far);
  assert.equal(speech.mode,'milestone');
  assert.match(speech.text,/^Das waren nur die Praktikanten!/);
  assert.equal(speech.pending.length,0);
  assert.equal(wave().length,3);
});

test('an editor input keeps Q for editing until the player returns to the canvas',()=>{
  const run=new SwampRun();
  assert.ok(run.choose('starter','fireball'));
  const bout=new CombatBout();
  bout.started=true;
  const runner=new CombatSkillRunner(bout);
  const input={closest:()=>input};
  const listeners=new Map();
  const listen=(type,callback)=>listeners.set(type,callback);
  const document={activeElement:input,defaultView:{addEventListener:listen}};
  const game={focus(){document.activeElement=game;}};
  const canvas={ownerDocument:document,closest:selector=>selector==='#game'?game:null,addEventListener:listen};
  const player={x:400,y:304,displayHeight:64};
  bindSwampCastInput(canvas,slot=>runner.use(slot,run.skills,player,()=>({x:500,y:285})));
  const pressQ=()=>{
    let used=false;
    listeners.get('keydown')({key:'q',target:document.activeElement,preventDefault(){used=true;}});
    return used;
  };
  assert.equal(pressQ(),false);
  collect(run,southeast);
  assert.ok(run.choose('offense','lance'));
  assert.equal(pressQ(),false);
  assert.equal(run.respawn(),southeast);
  runner.reset();
  listeners.get('pointerdown')({button:2});
  assert.equal(runner.actions.length,0);
  assert.equal(document.activeElement,input);
  listeners.get('pointerdown')({button:0});
  assert.equal(document.activeElement,game);
  assert.equal(pressQ(),true);
  assert.deepEqual(runner.actions.map(action=>action.skill.id),['fireball','lance']);
});

test('Swamp focus loss resets Phaser movement and only a fresh game key press can resume it',()=>{
  const window=new EventTarget(), document=new EventTarget(), canvas=new EventTarget(), game=new EventTarget();
  document.defaultView=window;
  canvas.ownerDocument=document;
  canvas.closest=()=>game;
  game.contains=target=>target===game;
  const editorInput=new EventTarget();
  editorInput.closest=selector=>selector==='.swamp-editor'?editorInput:null;
  let down=false,velocity=0,active=true;
  const manager={queue:[]};
  const scene={game:{canvas},sys:{isActive:()=>active},input:{keyboard:{manager,isActive:()=>active,resetKeys(){down=false;}}},
    player:{setVelocity(x){velocity=x;}}};
  const fire=(target,type,fields={})=>{
    const event=new Event(type,{cancelable:true});
    for(const [key,value] of Object.entries(fields))Object.defineProperty(event,key,{value});
    let stopped=false;
    event.stopPropagation=()=>{stopped=true;};
    target.dispatchEvent(event);
    return {stopped,defaultPrevented:event.defaultPrevented};
  };
  const press=(target=game,repeat=false)=>{
    const result=fire(document,'keydown',{key:'w',target,repeat});
    if(!result.stopped){down=true;velocity=-128;}
    return result;
  };
  const controller=new AbortController();
  const consumeInteractionPress=bindSwampMovementFocus(scene,controller.signal);
  for(const loseFocus of [
    ()=>fire(window,'blur'),
    ()=>{document.hidden=true;fire(document,'visibilitychange');document.hidden=false;},
    ()=>fire(game,'focusout',{relatedTarget:editorInput}),
    ()=>fire(document,'focusin',{target:editorInput}),
  ]){
    press();
    const interact={type:'keydown',key:'e'};
    manager.queue=[{type:'keydown',key:'w'},interact];
    fire(document,'keydown',{key:'e',target:game});
    loseFocus();
    assert.equal(consumeInteractionPress(),false);
    assert.deepEqual([down,velocity],[false,0]);
    assert.deepEqual(manager.queue,[interact]);
    assert.equal(press(game,true).stopped,true);
    assert.deepEqual([down,velocity],[false,0]);
    assert.equal(press().stopped,false);
    assert.equal(down,true);
  }
  assert.deepEqual(press(editorInput),{stopped:true,defaultPrevented:false});
  assert.equal(fire(canvas,'contextmenu').defaultPrevented,true);
  assert.equal(fire(editorInput,'contextmenu').defaultPrevented,false);
  active=false;
  assert.equal(fire(canvas,'contextmenu').defaultPrevented,false);
  active=true;
  controller.abort();
  assert.equal(fire(canvas,'contextmenu').defaultPrevented,false);
  fire(document,'keydown',{key:'e',target:game});
  assert.equal(consumeInteractionPress(),false);
});

test('a fast E tap survives a stale Phaser key and never retries a refused cast',()=>{
  const window=new EventTarget(), document=new EventTarget(), canvas=new EventTarget();
  document.defaultView=window;
  canvas.ownerDocument=document;
  canvas.closest=()=>null;
  let keyboardActive=true;
  const key={isDown:true}; // Phaser never saw the keyup from a previous press.
  const scene={game:{canvas},interactKey:key,sys:{isActive:()=>true},input:{keyboard:{isActive:()=>keyboardActive}}};
  const listeners=new AbortController();
  const consume=bindSwampMovementFocus(scene,listeners.signal);
  const player={x:400,y:304,displayHeight:64};
  const bout=new CombatBout(undefined,undefined,undefined,{continuous:true});
  bout.started=true;
  const runner=new CombatSkillRunner(bout);
  const press=(type='keydown',fields={})=>{
    const event=new Event(type,{cancelable:true});
    for(const [name,value] of Object.entries({key:'e',target:canvas,...fields}))
      Object.defineProperty(event,name,{value});
    document.dispatchEvent(event);
    return event;
  };
  const tap=()=>{const event=press();press('keyup');return event;};
  const frame=()=>Boolean(consume())&&runner.use(2,[null,null,'drain'],player,()=>({x:500,y:285}));
  tap();
  assert.equal(frame(),true);
  assert.equal(runner.casting.skill.id,'drain');
  assert.equal(key.isDown,true);
  assert.equal(frame(),false);
  tap();
  assert.equal(frame(),false);
  runner.update(runner.cooldowns.get('drain'),player);
  assert.equal(frame(),false);
  bout.stun(500);
  tap();
  assert.equal(frame(),false);
  bout.stunMs=0;
  assert.equal(frame(),false);
  press('keydown',{repeat:true});
  assert.equal(frame(),false);
  press('keydown',{target:{closest:()=>true}});
  assert.equal(consume(),false);
  keyboardActive=false;
  tap();
  assert.equal(consume(),false);
  keyboardActive=true;
  const event=tap();
  assert.equal(consume(),event);
  assert.equal(consume(),false);
  listeners.abort();
});
