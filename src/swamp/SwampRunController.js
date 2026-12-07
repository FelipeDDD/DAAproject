import { WorldPrompt } from '../ui/WorldPrompt.js';
import { resolveSpawn } from '../maps/tiledObjects.js';
import { nearbyMapTransition } from '../maps/transitions.js';
import { FORGOTTEN_RUINS, SWAMP_MINI_BOSS, SWAMP_RUN, SLOT_KEYS, isForgottenRuinsArrival } from './runConfig.js';
import { SwampMiniBoss } from './SwampMiniBoss.js';
import { SwampSentry } from './SwampSentry.js';
import { COLLECT_MS,TRAIL_CLEAR_MS,collectCrystalFx,createBossFinale,createUltimateCrystal } from './SwampBossFinale.js';
import { localSwampRun, prepareCheckpoint, saveSwampRun } from './SwampRun.js';
import { SwampChoices, SwampSkillHud } from './SwampSkillHud.js';
import { SwampCombatCasts } from './SwampCombatCasts.js';
import { createMobTerrain } from './mobMovement.js';
import { createSpawnReachability } from './mobRoutes.js';
import { rectangleFootObstacle } from '../maps/footCollision.js';
import { SOUTH_TRAIL_BARRIER } from './passageBarriers.js';
import { SWAMP_RESPAWN_DELAY_MS } from './mobConfig.js';
import { TargetReactions } from '../vfx/lab/targetReactions.js';
import Phaser from 'phaser';
import './swampRun.css';

export class SwampRunController {
  constructor(scene,arrival){
    this.scene=scene;
    this.mobs=scene.swampMobs;
    this.bout=this.mobs.bout;
    this.run=localSwampRun(scene.game);
    this.miniBoss=new SwampMiniBoss(this.mobs,this.run);
    this.sentry=new SwampSentry(scene,this.bout);
    this.terrain=createMobTerrain(scene.collisionLayer,scene.physics.world.bounds,scene.playerFootRadius);
    this.prompt=new WorldPrompt(scene,'[E] Collect checkpoint reward');
    this.choices=new SwampChoices(scene,this.run,(category,skill)=>this.choose(category,skill),()=>this.restart(),
      import.meta.env.DEV?()=>this.teleportToLich():null);
    this.createRuinsPortals();
    this.reactions=new TargetReactions(scene,Phaser.Textures.FilterMode.NEAREST);
    this.mobs.onHit=(...hit)=>this.onHit(...hit);
    this.casts=new SwampCombatCasts(scene,this.run,this.bout,()=>this.canCast(),
      amount=>this.reactions.drainResult(scene.player,amount));
    this.hud=new SwampSkillHud(scene,slot=>{
      this.casts.use(slot);
      document.getElementById('game')?.focus({preventScroll:true});
    },()=>this.swapMiddleSkills());
    this.enter(arrival);
    this.createControls();
  }

  get blocking(){return this.choices.active||!this.bout.playerHp||this.miniBoss.introducing||Boolean(this.scene.ruinsLich?.introducing);}
  get trailOpen(){
    return this.run.ruinsUnlocked&&(!this.finale?.coverTrail||this.finale.elapsed>=TRAIL_CLEAR_MS);
  }
  get lichPractice(){return this.scene.ruinsLich?.practice;}
  get playerBout(){return this.lichPractice?.bout??this.bout;}
  get movementFactor(){return this.playerBout.stunMs?0:this.playerBout.speedFactor*this.casts.runner.castSpeed;}

  teleportToLich(){
    if(this.scene.ruinsLich?.teleportForPractice())return true;
    this.openPendingChoice();
    return false;
  }

  enter(arrival){
    const checkpoint=this.run.activeCheckpoint;
    if(this.run.hp===0)this.respawn();
    else if(!(this.run.canEnterRuins&&isForgottenRuinsArrival(arrival))&&checkpoint!==this.run.config.checkpoints[0])
      this.placeAt(this.checkpointPosition(checkpoint));
    this.refresh();
    this.openPendingChoice();
  }

  createRuinsPortals(){
    const {portal,returnPortal}=FORGOTTEN_RUINS;
    this.ruinsPortals=[
      {...portal,id:'ruins-gate',label:'Forgotten Ruins'},
      {...returnPortal,id:'ruins-return',label:'Return to Swamp trail'},
    ];
    this.ruinsMarkers=this.ruinsPortals.map(portal=>this.scene.add.ellipse(portal.x,portal.y,36,16,0x9872e5,0.3)
      .setStrokeStyle(1,0xdfc4ff,0.85).setDepth(-1).setVisible(this.ruinsPortalVisible(portal)));
    this.ruinsPrompt=new WorldPrompt(this.scene,'');
  }

  nearRuinsPortal(){
    if(!this.trailOpen||this.blocking||this.finale||this.collectionFx||this.nearDrop())return;
    const {body}=this.scene.player;
    const portal=nearbyMapTransition(this.ruinsPortals,body);
    if(portal&&this.ruinsPortalVisible(portal)&&this.terrain.sees(body.center,portal))return portal;
  }

  ruinsPortalVisible(portal){
    return this.trailOpen&&(portal.id!=='ruins-return'||this.run.canEnterRuins);
  }

  interactWithRuinsPortal(){
    const portal=this.nearRuinsPortal();
    if(!portal)return false;
    if(portal.id==='ruins-return'){
      this.scene.travelTo(FORGOTTEN_RUINS.swampReturn);
      return true;
    }
    if(!this.choices.showPortal({
      enter:()=>{if(this.trailOpen&&this.run.canEnterRuins)this.scene.travelTo(FORGOTTEN_RUINS.arena);},
      leave:()=>{if(this.trailOpen&&this.run.canEnterRuins)this.scene.travelTo(FORGOTTEN_RUINS.mainHall);},
    }))return false;
    if(this.run.reachRuinsPortal())saveSwampRun(this.run,{milestone:true});
    this.ruinsPrompt.setVisible(false);
    return true;
  }

  canCast(){
    const bout=this.playerBout;
    return this.scene.scene.isActive()&&this.scene.input.enabled&&!this.blocking&&!bout.stunMs&&bout.started&&
      bout.playerHp>0&&!this.scene.chat?.isInputActive&&!document.querySelector(
        '[data-block-game-shortcuts]:not([hidden]),.boss-reward-overlay:not([hidden])',
      );
  }

  nearDrop(){
    if(!this.dropStep||this.blocking)return false;
    const center=this.scene.player.body.center,point=this.dropPoint;
    return Math.hypot(center.x-point.x,center.y-point.y)<=SWAMP_RUN.pickupRange&&this.terrain.sees(center,point);
  }

  acceptsInteractionKey(event){
    const target=event?.target;
    return !event?.ctrlKey&&!event?.altKey&&!event?.metaKey&&!event?.isComposing&&
      !target?.isContentEditable&&!target?.closest?.('input, select, textarea, button, [role="textbox"]');
  }

  collectNearby(){
    if(!this.nearDrop()||!this.run.collect(this.dropStep.id))return false;
    if(this.dropStep.elite===SWAMP_MINI_BOSS.id){
      this.collectionFx=collectCrystalFx(this.scene,this.dropPoint);
      this.collectionMs=0;
      this.collectionFx.update(0);
    }
    this.refresh({milestone:true});
    this.openPendingChoice();
    return true;
  }

  defeatElite(id){
    const step=this.run.next;
    if(step?.elite!==id||!step.drop||!this.terrain.clear(step.drop)||!this.run.defeat(id,this.finale?.point))return false;
    this.refresh({milestone:true});
    return true;
  }

  choose(category,skill){
    if(!this.run.choose(category,skill))return;
    this.choices.close();
    this.refresh({milestone:true});
    this.checkDefeatedCheckpoint();
  }

  openPendingChoice(){
    if(!this.lichPractice&&!this.collectionFx&&this.bout.playerHp&&this.run.pendingChoice&&!this.choices.active)
      this.choices.show(this.run.pendingChoice);
  }

  update(dt){
    if(this.scene.ruinsLich?.introducing)return;
    const elapsed=Math.min(dt,50);
    const practice=this.lichPractice;
    if(practice){
      const hp=practice.bout.playerHp;
      practice.bout.update(elapsed,this.scene.player);
      this.scene.ruinsLich?.spiderPreview?.update(elapsed);
      this.casts.update(elapsed);
      practice.reactions.update(elapsed);
      if(practice.bout.playerHp!==hp)this.scene.gameHud?.setHealth(practice.bout.playerHp,this.run.config.maxHp);
      this.updateSkillHud();
      return;
    }
    if(this.collectionFx){
      this.collectionMs+=elapsed;
      this.collectionFx.update(this.collectionMs);
      if(this.collectionMs>=COLLECT_MS){
        this.collectionFx.destroy();
        this.collectionFx=null;
      }
    }
    this.mobs.updateAmbushPreview(elapsed);
    if(!this.bout.playerHp)this.syncCombatHealth();
    this.openPendingChoice();
    if(!this.choices.active){
      if(this.bout.playerHp){
        this.miniBoss.start();
        this.miniBoss.update(elapsed,this.reactions);
        if(this.miniBoss.introducing){
          const {player}=this.scene;
          player.setVelocity(0,0);
          player.setFacing(player.facing,false);
        }else{
          this.mobs.update(elapsed);
          if(this.bout.playerHp)this.sentry.update(elapsed,this.scene.player);
          this.casts.update(elapsed);
        }
        this.syncCombatHealth();
        this.checkDefeatedCheckpoint();
        if(this.finale){
          const finale=this.finale;
          finale.elapsed+=elapsed;
          finale.view.update(finale.elapsed);
          if(finale.elapsed>=finale.duration){
            finale.view.destroy();
            this.finale=null;
            this.syncDrop();
          }
        }
      }else{
        this.deathMs-=elapsed;
        if(this.deathMs<=0)this.respawn();
      }
      this.updateReactions(elapsed);
    }
    this.prompt.setVisible(this.nearDrop());
    this.ruinsMarkers.forEach((marker,index)=>marker.setVisible(this.ruinsPortalVisible(this.ruinsPortals[index])));
    const portal=this.nearRuinsPortal();
    if(portal)this.ruinsPrompt.setText('[E] '+portal.label).setPosition(portal.x,portal.y-22);
    this.ruinsPrompt.setVisible(Boolean(portal));
    this.drop?.update?.(elapsed);
    this.miniBoss.updateHud();
    this.updateSkillHud();
  }

  refresh(saveOptions){
    this.bout.playerHp=this.run.hp;
    this.bout.started=Boolean(this.run.skills[0]);
    saveSwampRun(this.run,saveOptions);
    this.scene.gameHud?.setHealth(this.run.hp,SWAMP_RUN.maxHp);
    this.mobs.removeWhere(mob=>mob.enemy.hp&&mob!==this.miniBoss.practiceMob&&this.run.defeated.has(mob.spawnId));
    this.syncDrop();
    this.updateSkillHud();
    this.updateDevSkills();
  }

  updateSkillHud(){
    const runner=this.casts.runner;
    const practice=this.lichPractice;
    const reason=this.playerBout.stunMs?'Stun':runner.casting?'Casting':'';
    const display=practice?{config:this.run.config,skillIndicators:this.run.skillIndicators,
      equippedSkills:practice.skills,hp:practice.bout.playerHp,canSwapMiddleSkills:false}:this.run;
    this.hud.update(display,runner,this.canCast(),reason);
    if(this.swapButton)this.swapButton.disabled=Boolean(practice)||!this.run.canSwapMiddleSkills||this.blocking;
    const pressed=String(this.run.skillIndicators==='player');
    if(this.indicatorsButton?.getAttribute('aria-pressed')!==pressed)
      this.indicatorsButton?.setAttribute('aria-pressed',pressed);
  }

  updateDevSkills(){
    if(this.devState)this.devState.textContent=SLOT_KEYS.map(
      (key,i)=>key+' '+(this.run.equippedSkills[i]??'locked'),
    ).join(' · ');
  }

  swapMiddleSkills(){
    if(this.blocking||!this.run.swapMiddleSkills())return;
    saveSwampRun(this.run);
    this.updateSkillHud();
    this.updateDevSkills();
    document.getElementById('game')?.focus({preventScroll:true});
  }

  syncDrop(){
    const next=this.run.pendingDrop;
    if(this.finale&&next?.elite===SWAMP_MINI_BOSS.id)return;
    if(this.dropStep===next)return;
    this.drop?.destroy();
    this.drop=null;
    this.dropStep=null;
    this.prompt.setVisible(false);
    if(!next)return;
    const ultimate=next.elite===SWAMP_MINI_BOSS.id;
    const saved=ultimate&&this.run.bossDrop;
    this.dropPoint=saved&&this.terrain.clear(saved)?saved:next.drop;
    if(!this.terrain.clear(this.dropPoint))return;
    const {x,y}=this.dropPoint;
    this.dropStep=next;
    this.drop=ultimate?createUltimateCrystal(this.scene,this.dropPoint):this.scene.add.graphics().setPosition(x,y).setDepth(y+1)
      .fillStyle(0xf3ba58,0.25).fillEllipse(0,1,27,11)
      .fillStyle(0x2d2020).fillRoundedRect(-8,-15,16,15,3)
      .lineStyle(1,0xffcd79).strokeRoundedRect(-8,-15,16,15,3)
      .lineBetween(0,-12,0,-3).lineBetween(-3,-8,3,-8);
    this.prompt.setPosition(x,y-21);
  }

  checkpointPosition(step,preferred){
    const {scene}=this;
    const entrance=resolveSpawn(scene.source,{targetSpawn:this.run.config.checkpoints[0].spawn});
    const bounds=scene.physics.world.bounds;
    const radius=scene.playerFootRadius;
    const {player}=scene,{body}=player;
    // Arcade reset() initially uses the sprite's top-left. Sync the real
    // foot offset before checking a destination, including just after a teleport.
    body.updateFromGameObject();
    const offsetX=body.center.x-player.x,offsetY=body.center.y-player.y;
    const toFeet=point=>({x:point.x+offsetX,y:point.y+offsetY});
    if(!this.run.ruinsUnlocked&&!this.reachableBeforeBoss){
      const obstacles=[...scene.collisionLayer,rectangleFootObstacle(SOUTH_TRAIL_BARRIER)];
      const terrain=createMobTerrain(obstacles,bounds,radius);
      this.reachableBeforeBoss=createSpawnReachability(terrain,bounds,toFeet(entrance));
    }
    const reachable=this.run.ruinsUnlocked?this.mobs.terrain.marker.reachable:this.reachableBeforeBoss;
    const checkpoint=step.respawnPosition??step.position??step.drop;
    return [preferred,checkpoint].find(point=>point&&reachable(toFeet(point)))??entrance;
  }

  placeAt(point){
    const {player,input}=this.scene;
    const {body}=player;
    body.reset(point.x,point.y);
    body.updateFromGameObject();
    // Reset uses the sprite's top-left. Keep the physics baselines at the
    // actual feet if teleporting before Arcade's postUpdate in this frame.
    body.prev.copy(body.position);
    body.prevFrame.copy(body.position);
    body.autoFrame.copy(body.position);
    input.keyboard.resetKeys();
  }

  setHealth(hp){
    if(hp<=0)this.bout.hurt(this.bout.playerHp,this.scene.player.body.center);
    else this.bout.playerHp=Math.min(this.run.config.maxHp,hp);
    this.syncCombatHealth();
  }

  syncCombatHealth(){
    if(this.run.hp===this.bout.playerHp)return;
    this.run.setHealth(this.bout.playerHp);
    this.scene.gameHud?.setHealth(this.run.hp,SWAMP_RUN.maxHp);
    saveSwampRun(this.run);
    if(this.run.hp)return;
    this.sentry.reset();
    this.deathMs=SWAMP_RESPAWN_DELAY_MS;
    this.deathRespawn=this.devBossAttempt&&this.miniBoss.entry?.mob===this.devBossAttempt
      ?SWAMP_MINI_BOSS.practiceRespawn:null;
    this.devBossAttempt=null;
    this.scene.player.setVelocity(0,0).setAlpha(0.35);
    this.scene.input.keyboard.resetKeys();
    this.miniBoss.clearSummons(this.reactions);
    this.reactions.clearStatuses();
    this.hud.resetRechargeFeedback();
    this.casts.reset();
  }

  onHit(victim,amount,point,{actor,critical,status}){
    const lichSprite=this.scene.ruinsLich?.reactionSprite(actor);
    if(lichSprite){
      this.reactions.hit(lichSprite,critical,point,amount);
      return;
    }
    const sprite=actor?this.mobs.entries.find(entry=>entry.mob===actor)?.sprite:this.scene.player;
    if(sprite)this.reactions.hit(sprite,critical,point,amount);
    if(actor&&!actor.enemy.hp){
      this.mobs.vanquished.add(actor.spawnId);
      this.reactions.clearStatuses(sprite);
      if(actor.miniBoss){
        this.miniBoss.clearSummons(this.reactions);
        this.finale?.view.destroy();
        this.finale=createBossFinale(this.scene,actor,!this.trailOpen);
      }
    }else if(actor&&status==='Slowed'&&sprite)this.reactions.apply(sprite,status,actor.slow.ms);
    else if(victim==='player'&&status==='Cloud'&&!this.statusName)
      this.reactions.apply(sprite,'Poisoned',760);
  }

  updateReactions(dt){
    const {bout}=this;
    const status=bout.stunMs?'Stunned':bout.speedFactor<1?'Slowed':bout.poison?'Poisoned':null;
    if(status!==this.statusName){
      this.reactions.clearStatuses(this.scene.player);
      if(status)this.reactions.apply(this.scene.player,status,Infinity);
      this.statusName=status;
    }
    this.reactions.update(dt);
  }

  checkDefeatedCheckpoint(){
    const id=this.run.next?.elite;
    if(id&&!this.run.defeated.has(id)&&this.mobs.vanquished.has(id))this.defeatElite(id);
  }

  respawn({testing=false}={}){
    this.sentry.reset();
    this.clearFinaleEffects();
    this.placeAt(this.checkpointPosition(this.run.respawn(),testing?null:this.deathRespawn));
    this.deathRespawn=null;
    this.scene.player.setAlpha(1);
    this.hud.resetRechargeFeedback();
    this.casts.reset();
    this.reactions.clear();
    this.mobs.resetEncounter(this.run.defeated,{testing});
    this.refresh();
  }

  restart(){
    this.scene.ruinsLich?.cancelIntro();
    this.devBossAttempt=this.deathRespawn=null;
    this.run.restart();
    saveSwampRun(this.run,{restart:true});
    this.respawn();
    this.openPendingChoice();
  }

  createControls(){
    const root=document.createElement('div');
    root.className='swamp-run-controls';
    const button=(label,action)=>{
      const control=document.createElement('button');
      control.type='button';control.textContent=label;
      control.onclick=()=>{control.blur();action();};
      return control;
    };
    root.append(button('Restart Run',()=>this.choices.confirmRestart()));
    this.swapButton=button('Swap Q/E',()=>this.swapMiddleSkills());
    this.swapButton.title='Swap equipped Q and E skills once both are unlocked and compatible.';
    this.indicatorsButton=button('Indicators near player',()=>{
      this.run.skillIndicators=this.run.skillIndicators==='player'?'hidden':'player';
      saveSwampRun(this.run);
      this.updateSkillHud();
      document.getElementById('game')?.focus({preventScroll:true});
    });
    root.append(this.swapButton,this.indicatorsButton);
    this.updateSkillHud();
    document.getElementById('play-toolbar')?.append(root);
    this.controls=root;
    if(!import.meta.env.DEV)return;
    const details=this.scene.swampMobs?.editor.advanced;
    if(!details)return;
    this.dev=document.createElement('div');
    this.dev.className='swamp-run-controls';
    const select=document.createElement('select');
    select.setAttribute('aria-label','Checkpoint to test');
    const checkpoints=SWAMP_RUN.checkpoints.filter(step=>step.elite);
    for(const step of checkpoints)select.add(new Option(step.label,step.id));
    const selected=()=>checkpoints.find(step=>step.id===select.value);
    const status=document.createElement('small');
    status.setAttribute('role','status');
    this.devState=document.createElement('small');
    this.dev.append(select,button('Simulate defeat & drop',()=>{
      status.textContent=this.defeatElite(selected().elite)?'Reward spawned.':'Choose the previous checkpoint first, or the reward already exists.';
    }),button('Test checkpoint here',()=>{
      const step=selected();
      if(!this.terrain.clear(step.drop)||!prepareCheckpoint(this.run,step)){
        status.textContent='Checkpoint unavailable. Restart to test an earlier step.';
        return;
      }
      this.placeAt(step.drop);
      this.refresh();
      status.textContent='Reward ready. Press E to collect.';
    }),button('Simulate death',()=>this.setHealth(0)),button('Restore HP',()=>{
      if(this.bout.playerHp)this.setHealth(SWAMP_RUN.maxHp);
    }),status,this.devState);
    const miniBossStep=checkpoints.find(step=>step.elite===SWAMP_MINI_BOSS.id);
    this.dev.append(button('Start mini-boss here',()=>{
      if(this.blocking||(!this.run.defeated.has(SWAMP_MINI_BOSS.id)&&!prepareCheckpoint(this.run,miniBossStep,{defeat:false}))){
        status.textContent='Finish the current activity before testing the mini-boss.';
        return;
      }
      this.placeAt(miniBossStep.drop);
      this.refresh();
      if(this.miniBoss.start({force:true,practice:this.run.defeated.has(SWAMP_MINI_BOSS.id)}))
        this.devBossAttempt=this.miniBoss.entry.mob;
      status.textContent=this.miniBoss.entry?'Mini-boss ready.':'Mini-boss unavailable.';
    }),button('Reset mini-boss',()=>{
      if(!this.blocking&&this.miniBoss.reset(this.reactions)){
        this.devBossAttempt=this.miniBoss.entry.mob;
        status.textContent='Mini-boss reset.';
      }else status.textContent='Start the mini-boss encounter first.';
    }),button('Damage mini-boss for test (200 HP)',()=>{
      const mob=this.miniBoss.entry?.mob;
      if(!mob?.enemy.hp||this.blocking){status.textContent='Start the mini-boss encounter first.';return;}
      this.bout.hitEnemy({damage:200},mob,mob.enemy,this.scene.player);
      this.checkDefeatedCheckpoint();
      status.textContent=this.run.pendingDrop===miniBossStep?'Ultimate reward ready.':
        mob.escape.state==='fleeing'?'Follow the Mushroom Boss south.':
        mob.enemy.hp?'Mini-boss at '+mob.enemy.hp+' HP. Let the current milestone finish before hitting again.':'Mini-boss defeated.';
    }));
    details.append(button('Teleport to Lich Lord (DEV)',()=>{
      if(!this.teleportToLich())status.textContent='Finish the current activity before entering Lich practice.';
    }),this.dev);
    this.refresh();
  }

  destroy(){
    this.sentry.destroy();
    this.clearFinaleEffects();
    this.choices.destroy();
    this.casts.destroy();
    this.mobs.onHit=null;
    this.reactions.clear();
    this.miniBoss.destroy();
    this.hud.destroy();
    this.prompt.destroy();
    this.ruinsPrompt.destroy();
    for(const marker of this.ruinsMarkers)marker.destroy();
    this.drop?.destroy();
    this.controls.remove();
    this.dev?.remove();
    this.scene.gameHud?.resetHealth();
  }

  clearFinaleEffects(){
    this.finale?.view.destroy();
    this.finale=null;
    this.collectionFx?.destroy();
    this.collectionFx=null;
  }
}
