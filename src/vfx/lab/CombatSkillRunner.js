import { SKILLS } from './combatSkills.js';
import { traceCombatProjectile } from './defensiveSkills.js';
import { DRAIN_ORBS,handOf,orbArrivalProgress } from './precisionDemo.js';
import { toward,segmentContact,circleTouchesBox,boxCenter,rayEnd } from './combatGeometry.js';
import { proximityTrigger,SENTRY_FLASH_MS } from './proximityDemo.js';

// One clock for cast locks, cooldowns, projectile travel and their visuals.
export class CombatSkillRunner{
  constructor(bout,onDrainComplete,{onParryComplete,onHealingTick,sentrySpace=bout.space,beamSpace=sentrySpace}={}){
    this.bout=bout;
    this.onDrainComplete=onDrainComplete;
    this.onParryComplete=onParryComplete;
    this.onHealingTick=onHealingTick;
    this.sentrySpace=sentrySpace;
    this.beamSpace=beamSpace;
    this.reset();
  }

  reset(){
    this.interrupt();
    this.cooldowns=new Map();
    this.cooldownDurations=new Map();
  }

  interrupt(){
    this.bout.shardMantle=null;
    for(const action of this.actions??[])action.dispose?.();
    this.actions=[];
  }

  get targets(){return this.bout.skillTargets??this.bout.enemies;}
  get movementBoost(){
    const wind=this.actions.find(a=>a.released&&a.skill.id==='windstep');
    return wind?1+wind.skill.boostPercent/100:1;
  }
  startCooldown(skill){
    this.cooldowns.set(skill.id,skill.cooldown);
    this.cooldownDurations.set(skill.id,skill.cooldown);
  }

  syncCooldowns(){
    for(const [id,remaining] of this.cooldowns){
      const duration=SKILLS[id].cooldown;
      const revised=remaining+duration-this.cooldownDurations.get(id);
      if(revised>0){
        this.cooldowns.set(id,revised);
        this.cooldownDurations.set(id,duration);
      }else{
        this.cooldowns.delete(id);
        this.cooldownDurations.delete(id);
      }
    }
  }
  get casting(){return this.actions.find(action=>!action.released||action.skill.shape==='healing-channel');}
  get castSpeed(){
    if(this.bout.defending)return SKILLS['healing-parry'].castSpeed;
    if(this.bout.stunMs||this.bout.finished)return 1;
    const action=this.casting;
    if(action?.skill.shape==='healing-channel')return 0;
    if(action?.skill.rampCastSpeed){
      const {cast,castSpeed}=action.skill;
      return 1+(castSpeed-1)*Math.min(1,action.age/cast);
    }
    return action?.skill.castSpeed??1;
  }

  canUse(skill){
    const bout=this.bout;
    if(!skill||!bout.started||bout.suspended||!(bout.canCast??bout.alive)||bout.finished||bout.stunMs||bout.defending||
      this.casting||this.cooldowns.get(skill.id)>0)return false;
    if(skill.shape==='sentry'&&this.actions.some(action=>action.sentry))return false;
    if(skill.technique&&this.actions.some(a=>a.skill.id===skill.id))return false;
    return true;
  }

  use(slot,slots,player,captureAim,labTiming){
    let skill=SKILLS[slots[slot]];
    if(!this.canUse(skill))return false;
    const bout=this.bout;
    if(skill.id==='drain'&&labTiming){
      // Only a Lab cast receives playback overrides. Keep orb arrivals and healing on one clock.
      const {castMs,effectMs}=labTiming;
      skill={...skill,cast:castMs,visualMs:castMs+effectMs,
        clips:skill.clips.map(clip=>({...clip,ms:effectMs}))};
    }
    if(skill.parry){
      if(!bout.beginParry(skill.parry,this.onParryComplete))return false;
      if(skill.castSpeed===0)player.setVelocity?.(0,0);
      this.startCooldown(skill);
      return true;
    }
    const placed=skill.shape==='sentry'||skill.shape==='healing-area'||skill.technique?.placed;
    const self=skill.shape==='self-area'||(skill.technique&&skill.effect.aim==='self');
    const aim=self?{x:player.x,y:player.y}:
      toward(placed||skill.id==='tripwire'?player:handOf(player),captureAim(),skill.range);
    const anchor=(skill.shape==='ground'&&bout.space?.trace(player,aim).point)||
      (placed&&this.sentrySpace?.trace(player,aim,4).point)||aim;
    const action={skill,anchor,captureAim,age:0,released:false};
    skill.technique?.prepare?.(action,this,player);
    this.startCooldown(skill);
    this.actions.push(action);
    if(skill.shape==='healing-channel')player.setVelocity?.(0,0);
    if(!skill.cast)this.release(action,player);
    return true;
  }

  release(action,player){
    if(action.released)return;
    const {skill}=action;
    action.released=true;
    if(skill.technique){
      skill.technique.release?.(action,this,player);
    }else if(skill.tickMs){
      action.nextTick=skill.tickMs;
    }else if(skill.shape==='missile'){
      const hand=handOf(player),aim=action.captureAim();
      const muzzle=this.bout.space?.trace(player,hand);
      if(muzzle?.blocked){
        action.impactAt=action.age;
        action.anchor=muzzle.point;
        return;
      }
      const angle=Math.atan2(aim.y-hand.y,aim.x-hand.x);
      action.shot={...hand,angle,traveled:0};
    }else if(skill.shape==='sentry'){
      const {anchor}=action;
      const trigger=proximityTrigger(skill.radius,Infinity,skill.targetCooldownMs,0,
        ({actor})=>!this.sentrySpace?.trace(anchor,actor.enemy).blocked);
      action.sentry={trigger,flashes:new Map()};
    }else{
      if(skill.shape==='self-area')action.anchor={x:player.x,y:player.y};
      else if(skill.shape!=='ground')action.anchor=toward(handOf(player),action.captureAim(),skill.range);
      action.contact=this.bout.playerStrike(skill.id,player,action.anchor);
      if(action.contact?.heal){
        action.returnedOrbs=0;
        action.restoredHp=0;
      }
    }
  }

  advanceHealing(action,player){
    const {skill,anchor,age}=action;
    const space=skill.shape==='healing-channel'?this.beamSpace:this.sentrySpace;
    const clear=(from,to)=>!space?.trace(from,to).blocked;
    if(skill.shape==='healing-channel'){
      const hand=handOf(player);
      const from=clear(player,hand)?hand:player;
      const aim=action.captureAim();
      if(Number.isFinite(aim.x)&&Number.isFinite(aim.y)&&(aim.x!==from.x||aim.y!==from.y)){
        action.beamDirection={x:aim.x-from.x,y:aim.y-from.y};
      }
      const direction=action.beamDirection??{
        x:Number(player.facing==='right')-Number(player.facing==='left'),
        y:player.facing==='up'?-1:player.facing==='left'||player.facing==='right'?0:1,
      };
      const desired=rayEnd(from,{x:from.x+direction.x,y:from.y+direction.y},skill.range);
      const wall=space?.trace(from,desired);
      const end=wall?.point??desired;
      let contact,hitActor,best=Infinity;
      if(from.x!==end.x||from.y!==end.y){
        for(const actor of this.targets){
          if(!actor.enemy.hp)continue;
          const point=segmentContact(from,end,actor.spec.box(actor.enemy),skill.rayPadding);
          if(!point||!clear(point,actor.enemy))continue;
          const distance=Math.hypot(point.x-from.x,point.y-from.y);
          if(distance>=best)continue;
          best=distance;
          contact=point;
          hitActor=actor;
        }
      }
      action.beam={from,end:contact??end,contact,hitActor,direction};
    }
    while(action.nextTick<=Math.min(age,skill.durationMs)){
      action.nextTick+=skill.tickMs;
      let shouldHeal=false;
      if(action.beam){
        const {hitActor,contact}=action.beam;
        if(hitActor){
          const damage=this.bout.hitEnemy(skill,hitActor,contact,player);
          shouldHeal=damage>0&&!hitActor.training;
        }
      }else{
        shouldHeal=Math.hypot(player.x-anchor.x,player.y-anchor.y)<=skill.radius&&clear(anchor,player);
        for(const actor of this.targets){
          const box=actor.spec.box(actor.enemy);
          if(!actor.enemy.hp||!circleTouchesBox(anchor,skill.radius,box)||!clear(anchor,actor.enemy))continue;
          this.bout.hitEnemy(skill,actor,boxCenter(box),player);
        }
      }
      if(shouldHeal){
        const healed=this.bout.restoreHp(skill.heal);
        if(healed>0)this.onHealingTick?.(healed);
      }
    }
    return age<skill.durationMs;
  }

  advanceSentry(action,player){
    const {anchor,skill,sentry:{trigger,flashes}}=action;
    const elapsed=action.age-skill.cast;
    for(const [actor,shotAt] of flashes)if(elapsed-shotAt>=SENTRY_FLASH_MS)flashes.delete(actor);
    const targets=this.targets.filter(({enemy})=>enemy.hp>0).map(actor=>({
      actor,id:actor.id,team:'red',x:actor.enemy.x-anchor.x,y:actor.enemy.y-anchor.y,
    }));
    for(const {actor} of trigger(targets,elapsed)){
      const impact=boxCenter(actor.spec.box(actor.enemy));
      flashes.set(actor,elapsed);
      this.bout.hitEnemy(skill,actor,impact,player);
    }
  }

  advanceShot(action,dt,player){
    const {skill,shot}=action;
    const distance=Math.min(skill.speed*dt/1000,skill.range-shot.traveled);
    const desired={x:shot.x+distance*Math.cos(shot.angle),y:shot.y+distance*Math.sin(shot.angle)};
    const trace=traceCombatProjectile(this.bout,shot,desired,skill.missileRadius);
    const end=trace?.point??desired;
    let nearest=null,min=Infinity;
    for(const actor of this.targets){
      if(!actor.enemy.hp)continue;
      const point=segmentContact(shot,end,actor.spec.box(actor.enemy),skill.missileRadius);
      if(!point)continue;
      if(trace?.blocked&&Math.hypot(point.x-end.x,point.y-end.y)<1e-6)continue;
      if(this.bout.space&&!this.bout.clearLine(point,actor.enemy))continue;
      const d=Math.hypot(point.x-shot.x,point.y-shot.y);
      if(d<min){min=d;nearest={actor,point};}
    }
    Object.assign(shot,nearest?.point??end);
    shot.traveled+=distance;
    if(!nearest&&!trace?.blocked&&shot.traveled<skill.range)return;
    action.impactAt=action.age;
    action.anchor={x:shot.x,y:shot.y};
    action.shot=null;
    if(trace?.pillar&&!nearest)return;
    if(skill.radius){
      for(const actor of this.targets){
        const box=actor.spec.box(actor.enemy);
        if(actor.enemy.hp&&circleTouchesBox(action.anchor,skill.radius,box)&&
          (!this.bout.space||this.bout.clearLine(action.anchor,actor.enemy)))this.bout.hitEnemy(skill,actor,boxCenter(box),player);
      }
    }else if(nearest)this.bout.hitEnemy(skill,nearest.actor,nearest.point,player);
  }

  update(dt,player){
    if(this.bout.suspended)return;
    if(!this.bout.started||!this.bout.playerHp){
      if(this.actions.length||this.cooldowns.size)this.reset();
      return;
    }
    for(const [id,ms] of this.cooldowns){
      if(ms<=dt){
        this.cooldowns.delete(id);
        this.cooldownDurations.delete(id);
      }
      else this.cooldowns.set(id,ms-dt);
    }
    const previous=this.actions;
    this.actions=previous.filter(action=>{
      const {skill}=action;
      if(this.bout.suspended)return true;
      if(this.bout.finished&&action.returnedOrbs===undefined)return false;
      action.age+=dt;
      if(skill.tickMs){
        if(skill.shape==='healing-channel'&&this.bout.stunMs)return false;
        return this.advanceHealing(action,player);
      }
      if(!action.released){
        if(this.bout.stunMs)return false;
        if(action.age>=skill.cast)this.release(action,player);
      }
      if(skill.technique&&action.released){
        return skill.technique.update?.(action,this,player)??(action.age<skill.visualMs);
      }
      if(action.shot)this.advanceShot(action,dt,player);
      if(action.sentry){
        if(action.age>=skill.visualMs)return false;
        this.advanceSentry(action,player);
      }
      if(action.returnedOrbs!==undefined){
        const progress=(action.age-skill.cast)/(skill.visualMs-skill.cast);
        const total=action.contact.heal;
        while(action.returnedOrbs<DRAIN_ORBS&&progress>=orbArrivalProgress(action.returnedOrbs)){
          const arrived=++action.returnedOrbs;
          action.restoredHp+=this.bout.restoreHp(Math.ceil(arrived*total/DRAIN_ORBS)-Math.ceil((arrived-1)*total/DRAIN_ORBS));
          if(arrived===DRAIN_ORBS&&action.restoredHp>0)this.onDrainComplete?.(action.restoredHp);
        }
      }
      if(skill.shape==='missile')return Boolean(action.shot)||action.age-action.impactAt<skill.impactMs;
      return action.age<skill.visualMs;
    });
    for(const action of previous)if(action.dispose&&!this.actions.includes(action))action.dispose();
  }
}
