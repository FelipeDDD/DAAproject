import { toward } from '../vfx/lab/combatGeometry.js';
import { SWAMP_MINI_BOSS } from './runConfig.js';
import { SOUTH_TRAIL_BARRIER } from './passageBarriers.js';

const {hpThreshold,speed,southApproach,corner,negotiationRadius,pace}=SWAMP_MINI_BOSS.escape;
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const pacingRoute=[
  {x:corner.x,y:corner.y+pace.height},
  {x:corner.x-pace.width,y:corner.y+pace.height},
  {x:corner.x-pace.width,y:corner.y},
  corner,
];

function routeTo(terrain,start,goal){
  if(terrain.canReach(start,goal))return [goal];
  if(!terrain.clear(goal))return null;
  const path=terrain.findRoute(start,goal);
  if(!path)return null;
  // Skip grid turns only when the boss's full footprint can sweep the shortcut.
  const route=[];
  let from=start;
  for(let i=0;i<path.length;i++){
    let furthest=path.length-1;
    while(furthest>i&&!terrain.canReach(from,path[furthest]))furthest--;
    from=path[furthest];
    route.push(from);
    i=furthest;
  }
  return route;
}

export class SwampBossEscape {
  constructor(actor){
    this.actor=actor;
  }

  adjustDamage(damage){
    if(this.state==='fleeing')return 0;
    if(this.state==='cornered')return damage;
    const {actor}=this,{enemy}=actor;
    if(enemy.hp-damage>hpThreshold)return damage;

    const approach=routeTo(actor.terrain,enemy,southApproach);
    const trail=routeTo(actor.terrain,southApproach,corner);
    const untilEscape=Math.max(0,enemy.hp-hpThreshold);
    // Keep the death intercepted even if a future map edit breaks the route.
    // The controller can retry from the boss's next reachable combat position.
    if(!approach||!trail){
      this.waitingForRoute=true;
      return untilEscape;
    }

    this.waitingForRoute=false;
    this.route=[...approach,...trail];
    this.southIndex=approach.length-1;
    this.index=0;
    this.traveled=0;
    this.length=this.route.reduce((length,point,index)=>
      length+distance(index?this.route[index-1]:enemy,point),0);
    this.state='fleeing';
    actor.boss.dialogue.startEscape();
    actor.combatSuspended=true;
    actor.stop();
    actor.burning=undefined;
    actor.stunMs=0;
    actor.boss.pendingSummons.length=0;
    actor.boss.reinforcementRemaining=null;
    actor.bout.areas=actor.bout.areas.filter(area=>area.sourceId!==actor.id);
    actor.phase='fleeing';
    return untilEscape;
  }

  update(dt,playerFeet){
    if(this.waitingForRoute)this.adjustDamage(0);
    if(this.state==='cornered'){
      const playerNearby=distance(this.actor.enemy,playerFeet)<=negotiationRadius;
      if(playerNearby)this.actor.boss.dialogue.startNegotiation();
      this.updatePacing(dt);
      return playerNearby;
    }
    if(this.state!=='fleeing')return;
    const {actor}=this,{enemy}=actor;
    let budget=speed*dt/1000;
    while(budget>0&&this.index<this.route.length){
      const target=this.route[this.index];
      const remaining=distance(enemy,target);
      const movement=Math.min(remaining,budget);
      if(Math.abs(target.x-enemy.x)>1)enemy.facing=target.x>enemy.x?-1:1;
      Object.assign(enemy,toward(enemy,target,movement));
      this.traveled+=movement;
      budget-=movement;
      if(movement<remaining)break;
      if(this.index===this.southIndex)this.southOpen=true;
      this.index++;
    }
    enemy.poseMs+=dt*2;
    enemy.hp=Math.max(1,Math.ceil(hpThreshold-(hpThreshold-1)*this.traveled/this.length));
    if(this.index===this.route.length){
      enemy.hp=1;
      actor.phase='cornered';
      this.state='cornered';
      this.pacingEnabled=pacingRoute.every((target,index)=>target.y+actor.footRadius<SOUTH_TRAIL_BARRIER.y&&
        actor.terrain.canReach(index?pacingRoute[index-1]:corner,target));
      this.paceIndex=0;
      this.paceWaitMs=pace.pauseMs;
    }
  }

  updatePacing(dt){
    if(!this.pacingEnabled)return;
    if(this.paceWaitMs>0){
      this.paceWaitMs-=dt;
      return;
    }
    const {enemy}=this.actor,target=pacingRoute[this.paceIndex];
    if(Math.abs(target.x-enemy.x)>1)enemy.facing=target.x>enemy.x?-1:1;
    Object.assign(enemy,toward(enemy,target,pace.speed*dt/1000));
    enemy.poseMs+=dt;
    if(distance(enemy,target)>0.01)return;
    this.paceIndex=(this.paceIndex+1)%pacingRoute.length;
    if(!this.paceIndex)this.paceWaitMs=pace.pauseMs;
  }
}
