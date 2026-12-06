import { CombatEnemy } from '../vfx/lab/combatEnemy.js';
import { circleTouchesBox, clamp, playerFeetBox, segmentContact } from '../vfx/lab/combatGeometry.js';
import { createCombatSpace, rectangleFootObstacle } from '../maps/footCollision.js';
import { createMobRoutes } from './mobRoutes.js';
import { SWAMP_ROUTING } from './mobConfig.js';

export const STEPHEN = {
  armorPlates: 6, crashPlateLoss: 1, directHitPlateLoss: 1,
  radius: 20, ramRadius: 13, cruiseSpeed: 123, turnRate: 3.5,
  hurtbox: {width: 62, height: 54},
  // The Ruins floor continues north past the diagonal block to the Tiled wall.
  arena: {left: 680, right: 1370, top: 485, bottom: 1144},
  cruiseMs: 1350, aimMs: 660, dangerAimMs: 2250,
  turboSpeed: 330, turboMs: 720, repairMs: 1600, damage: 16,
  approachRange: 215, stallMs: 1050, progressDistance: 12,
  fire: {armorLimit: 2, spacing: 48, rearGap: 27, radius: 11, safeSpawn: 31,
    lifeMs: 2800, warningMs: 475, damage: 2, cooldownMs: 1000, maxPatches: 8},
  lichPost: {x: 1040, y: 850},
};

const route = [
  {x: 950, y: 865}, {x: 1100, y: 825}, {x: 1150, y: 948},
  {x: 1060, y: 1020}, {x: 910, y: 985},
];
const angleTo = (a,b) => Math.atan2(b.y-a.y,b.x-a.x);
const distance = (a,b) => Math.hypot(b.x-a.x,b.y-a.y);
const cruiseTurns = [0,.5,-.5,1,-1,1.8,-1.8,Math.PI];
const stepIn = (point, heading, length) =>
  ({x:point.x+Math.cos(heading)*length,y:point.y+Math.sin(heading)*length});
const obstacleSpaces = new WeakMap();

export function insideStephenArena({x,y}) {
  const {left,right,top,bottom}=STEPHEN.arena;
  return x>=left&&x<=right&&y>=top&&y<=bottom;
}

export function traceStephen(space, from, to) {
  const {arena, radius}=STEPHEN;
  const left=arena.left+radius, right=arena.right-radius, top=arena.top+radius, bottom=arena.bottom-radius;
  if (from.x<left || from.x>right || from.y<top || from.y>bottom) return {point:from,blocked:true};
  const dx=to.x-from.x, dy=to.y-from.y;
  const capX=dx>0?(right-from.x)/dx:dx<0?(left-from.x)/dx:Infinity;
  const capY=dy>0?(bottom-from.y)/dy:dy<0?(top-from.y)/dy:Infinity;
  const t=Math.min(1,capX,capY);
  const trace=space.trace(from,{x:clamp(from.x+dx*t,left,right),y:clamp(from.y+dy*t,top,bottom)},radius);
  return {point:trace.point,blocked:trace.blocked||t<1};
}

export function reachableStephenPoint(from, space, length = 50, heading = Math.PI/2) {
  for (const turn of cruiseTurns) {
    const point = stepIn(from, heading + turn, length);
    if (!traceStephen(space,from,point).blocked) return point;
  }
  return null;
}

class StephenCombatant extends CombatEnemy {
  routeIndex = 0;
  heading = 0;
  crashes = 0;
  dashes = 0;
  firePatches = [];
  fireTime = 0;
  nextFireHit = 0;

  get armorRemaining() { return this.enemy.hp-1; }
  get unstable() { return this.armorRemaining<=STEPHEN.fire.armorLimit; }

  clearFire() {
    this.firePatches.length=0;
    this.nextFireHit=0;
  }

  stop() {
    super.stop();
    this.clearFire();
  }

  update(dt,player) {
    // Ground fire follows the encounter clock even when the chair is stunned.
    this.updateFire(player,dt);
    if (this.bout.playerHp) super.update(dt,player);
  }

  updateFire(player,dt) {
    this.fireTime+=dt;
    const config=STEPHEN.fire;
    while (this.firePatches.length && this.fireTime-this.firePatches[0].born>=config.lifeMs) {
      this.firePatches.shift();
    }
    if (this.fireTime<this.nextFireHit) return;
    const patch=this.firePatches.find(p=>this.fireTime-p.born>=config.warningMs&&
      circleTouchesBox(p,config.radius,playerFeetBox(player))&&this.bout.clearLine(p,player));
    if (patch) {
      this.nextFireHit=this.fireTime+config.cooldownMs;
      this.bout.hurt(config.damage,patch,undefined,undefined,undefined,{periodic:true});
    }
  }

  dropFire(from,to,player) {
    if (!this.unstable) return;
    const config=STEPHEN.fire;
    const previous=this.turboTravel;
    this.turboTravel+=distance(from,to);
    while (this.turboTravel>=this.nextFireDrop) {
      const point=stepIn(from,this.heading,this.nextFireDrop-previous-config.rearGap);
      this.nextFireDrop+=config.spacing;
      if (distance(point,player)<config.safeSpawn) continue;
      if (this.firePatches.length>=config.maxPatches) this.firePatches.shift();
      this.firePatches.push({...point,born:this.fireTime,heading:this.heading,
        dash:this.dashes,drop:this.nextFireDrop});
    }
  }

  adjustIncomingDamage(_damage, {periodic} = {}) {
    // Reserve the final point so combat never treats the rider as dead.
    return this.phase==='repair' && !periodic
      ? Math.min(STEPHEN.directHitPlateLoss,this.armorRemaining) : 0;
  }

  ramContact(from,to) {
    const lich=this.lich?.enemy;
    if (!lich || this.armorRemaining || distance(from,to)<.01) return null;
    const hit=segmentContact(from,to,playerFeetBox(lich),STEPHEN.ramRadius);
    return hit && this.bout.clearLine(hit,lich) ? hit : null;
  }

  get aimEnd() {
    const end=stepIn(this.enemy,this.heading,STEPHEN.turboSpeed*STEPHEN.turboMs/1000);
    return this.trace(this.enemy,end).point;
  }

  trace(from,to) {
    let result=traceStephen(this.bout.space,from,to);
    for (const obstacle of [this.bout.raisedObstacle,this.bout.icePillar]) {
      if (!obstacle) continue;
      if (!obstacleSpaces.has(obstacle)) {
        obstacleSpaces.set(obstacle,createCombatSpace([rectangleFootObstacle(obstacle.rect)],STEPHEN.arena));
      }
      const hit=obstacleSpaces.get(obstacle).trace(from,result.point,STEPHEN.radius);
      if (hit.blocked) result={...hit,temporary:true};
    }
    return result;
  }

  waypoint(goal,dt) {
    const enemy=this.enemy;
    this.routeRetryMs=Math.max(0,(this.routeRetryMs??0)-dt);
    if (!this.trace(enemy,goal).blocked) return goal;
    const routeChanged=!this.routeGoal||distance(goal,this.routeGoal)>=SWAMP_ROUTING.cellSize;
    const first=this.waypoints?.[0];
    const exhausted=this.waypoints?.length===1 && distance(enemy,first)<2;
    if (!this.routeRetryMs && (routeChanged||!first||exhausted||this.trace(enemy,first).blocked)) {
      this.waypoints=this.findRoute(enemy,goal);
      this.routeGoal={x:goal.x,y:goal.y};
      this.routeRetryMs=SWAMP_ROUTING.retryMs;
    }
    if (this.waypoints?.length) {
      while (this.waypoints.length>1 && !this.trace(enemy,this.waypoints[1]).blocked) {
        this.waypoints.shift();
      }
      const step=this.waypoints[0];
      if (!this.trace(enemy,step).blocked) return step;
    }
    return null;
  }

  recoverRoute() {
    this.waypoints=null;
    this.routeRetryMs=0;
    for (let offset=1;offset<=route.length;offset++) {
      const index=(this.routeIndex+offset)%route.length;
      const goal=route[index];
      if (distance(this.enemy,goal)<24) continue;
      const step=this.trace(this.enemy,goal).blocked ? this.findRoute(this.enemy,goal)?.[0] : goal;
      if (!step || this.trace(this.enemy,step).blocked) continue;
      this.routeIndex=index;
      this.escapeGoal=goal;
      return;
    }
    this.escapeGoal=null;
  }

  changePhase(phase) {
    this.phase = phase;
    this.elapsed = 0;
    if (phase==='cruise') {
      this.waypoints=null;
      this.routeRetryMs=0;
      this.pursuing=false;
      this.escapeGoal=null;
      this.progressPoint={x:this.enemy.x,y:this.enemy.y};
      this.stalledMs=0;
    }
    if (phase==='aim') this.aimThreat=this.ramContact(this.enemy,this.aimEnd);
    if (phase==='turbo') {
      this.dashes++;
      this.dashHit=false;
      this.turboTravel=0;
      this.nextFireDrop=STEPHEN.fire.spacing;
    }
    if (phase==='repair') this.crashes++;
  }
}

function cruise(actor, dt, goal, pursuing) {
  const {enemy} = actor;
  const dest=actor.waypoint(goal,dt);
  if (!dest) return;
  const remaining=distance(enemy,dest);
  const error=angleTo(enemy,dest)-actor.heading;
  const turn = STEPHEN.turnRate*dt/1000;
  actor.heading += clamp(Math.atan2(Math.sin(error),Math.cos(error)),-turn,turn);
  const throttle=pursuing||actor.escapeGoal?1:clamp((STEPHEN.cruiseMs-actor.elapsed)/310,.22,1);
  // Retain broad curves on open ground. Near a waypoint, slow down enough to
  // make the tight turn instead of repeatedly overshooting the corner.
  const turnRadius=STEPHEN.cruiseSpeed/STEPHEN.turnRate;
  const cornerSpeed=remaining<turnRadius
    ? Math.max(0,Math.cos(angleTo(enemy,dest)-actor.heading)) : 1;
  const length=Math.min(remaining,STEPHEN.cruiseSpeed*dt/1000*throttle*cornerSpeed);
  const point=stepIn(enemy,actor.heading,length);
  if (length>0 && !actor.trace(enemy,point).blocked) {
    Object.assign(enemy,point);
    actor.hasMoved=true;
  }
}

function updateStephen(actor, player, dt) {
  const {enemy, bout} = actor;
  switch (actor.phase) {
    case 'cruise': {
      if (actor.escapeGoal && distance(enemy,actor.escapeGoal)<20) actor.escapeGoal=null;
      if (distance(enemy,actor.progressPoint)>=STEPHEN.progressDistance) {
        actor.progressPoint={x:enemy.x,y:enemy.y};
        actor.stalledMs=0;
      } else actor.stalledMs+=dt;
      const ready=actor.elapsed>=STEPHEN.cruiseMs;
      const {arena,radius}=STEPHEN;
      const target={x:clamp(player.x,arena.left+radius,arena.right-radius),
        y:clamp(player.y,arena.top+radius,arena.bottom-radius)};
      const line=actor.trace(enemy,target);
      const canAim=!line.blocked || (distance(line.point,player)<=STEPHEN.ramRadius+8 &&
        !line.temporary && actor.trace(target,target).blocked && bout.clearLine(line.point,player));
      if (actor.stalledMs>=STEPHEN.stallMs) {
        actor.recoverRoute();
        actor.stalledMs=0;
      }
      const pursuing=(!ready&&actor.pursuing)||!canAim ||
        (insideStephenArena(player)&&distance(enemy,player)>STEPHEN.approachRange);
      if (pursuing!==actor.pursuing && !actor.escapeGoal) {
        actor.waypoints=null;
        actor.routeRetryMs=0;
      }
      actor.pursuing=pursuing;
      if (ready && !pursuing && !actor.escapeGoal) {
        actor.heading = angleTo(enemy,player);
        actor.changePhase('aim');
      } else {
        if (!pursuing && !actor.escapeGoal && distance(enemy,route[actor.routeIndex])<23) {
          actor.routeIndex=(actor.routeIndex+1)%route.length;
        }
        cruise(actor,dt,actor.escapeGoal??(pursuing?target:route[actor.routeIndex]),pursuing);
      }
      break;
    }
    case 'aim':
      if (actor.elapsed < (actor.aimThreat ? STEPHEN.dangerAimMs : STEPHEN.aimMs)) break;
      actor.changePhase('turbo');
      break;
    case 'turbo': {
      const remaining = Math.max(0,STEPHEN.turboMs-(actor.elapsed-dt));
      const desired = stepIn(enemy,actor.heading,STEPHEN.turboSpeed*Math.min(dt,remaining)/1000);
      const travel = actor.trace(enemy,desired);
      const start = {x:enemy.x,y:enemy.y};
      Object.assign(enemy,travel.point);
      const impact = actor.ramContact(start,enemy);
      if (impact) Object.assign(enemy,impact);
      if (!actor.dashHit && distance(start,enemy)>.01 &&
          segmentContact(start,enemy,playerFeetBox(player),STEPHEN.ramRadius) &&
          bout.clearLine(enemy,player)) {
        actor.dashHit = true;
        bout.hurt(STEPHEN.damage,enemy);
        if (actor.finished) break;
      }
      if (impact && actor.lich.acceptStephenImpact()) break;
      actor.dropFire(start,enemy,player);
      if (travel.blocked) {
        actor.strongImpact=!travel.temporary;
        if (actor.strongImpact) enemy.hp-=Math.min(STEPHEN.crashPlateLoss,actor.armorRemaining);
        actor.changePhase('repair');
      }
      else if (actor.elapsed >= STEPHEN.turboMs) actor.changePhase('cruise');
      break;
    }
    case 'repair':
      if (actor.elapsed >= STEPHEN.repairMs) actor.changePhase('cruise');
      break;
  }
}

export function createStephenCombat(bout, point, lich) {
  const {width,height}=STEPHEN.hurtbox;
  const actor = new StephenCombatant(bout,'stephen',-3,point,{
    maxHp: STEPHEN.armorPlates+1, size: 1, update: updateStephen,
    footRadius: STEPHEN.radius, sweepsGroundObstacles: true,
    box: ({x,y})=>({x:x-width/2,y:y-height,width,height}),
  });
  actor.lich=lich;
  const {arena}=STEPHEN;
  const makeRoutes=()=>createMobRoutes({
    clear:point=>!actor.trace(point,point).blocked,
    canReach:(from,to)=>!actor.trace(from,to).blocked,
    sees:(from,to)=>!bout.space.trace(from,to).blocked,
  },arena,{...SWAMP_ROUTING,cellSize:16});
  let routes, raisedObstacle, icePillar;
  actor.findRoute=(from,goal)=>{
    if (!routes||raisedObstacle!==bout.raisedObstacle||icePillar!==bout.icePillar) {
      raisedObstacle=bout.raisedObstacle;
      icePillar=bout.icePillar;
      routes=makeRoutes();
    }
    return routes(from,goal);
  };
  actor.changePhase('cruise');
  return actor;
}
