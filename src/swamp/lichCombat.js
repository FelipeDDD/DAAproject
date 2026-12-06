import { CombatEnemy } from '../vfx/lab/combatEnemy.js';
import { toward, boxCenter, playerBox, playerFeetBox, circleTouchesBox } from '../vfx/lab/combatGeometry.js';
import { LICH_DEATH_MS, LICH_LORD_SCALE, lichClips } from './lichLordArt.js';

export const LICH_HOME = { x: 1040, y: 890 };
export const LICH_COMBAT = {
  hp: 160, speed: 54, leash: 180, recoveryMs: 650,
  phases: [{ hpRatio: .70, cutIn: 'staff-power', summon: 'cat' }],
  attack: { reach: 48, offset: 31, radius: 25, damage: 12, prepareMs: 200, releaseFrame: 2 },
  special: { reach: 165, radius: 5, speed: 148, lifetime: 1450, damage: 10, prepareMs: 150, releaseFrame: 3 },
  slam: { reach: 76, radius: 80, damage: 18, prepareMs: 300, releaseFrame: 4 },
};
const sequence = ['attack', 'special', 'slam'];
export const SKULL_FORMATION = { count:5, spacing:70, speed:190, interval:1000, warning:650, radius:5, damage:10 };
export const skullLaneY=(f,i)=>LICH_HOME.y-25+(i-(f.count-1)/2)*f.spacing;

// Probe outwards from the floor between each side wall and its first pillar.
// The approach from beyond the camera is visual until the skull enters the room.
class LichCombatant extends CombatEnemy {
  phaseIndex = 0;
  pendingPhase = null;

  get nextPhase() { return LICH_COMBAT.phases[this.phaseIndex]; }

  shouldEndEncounter(player, practice) {
    return !this.bout.playerHp || !this.bout.enemies.includes(this) ||
      (!practice && dist(player, LICH_HOME) > LICH_COMBAT.leash);
  }

  adjustIncomingDamage(damage) {
    const next = this.nextPhase;
    const remaining = this.enemy.hp - damage;
    if (next && remaining > 0 && remaining <= this.spec.maxHp * next.hpRatio) {
      this.pendingPhase = next;
      this.combatSuspended = this.bout.suspended = true;
    }
    return damage;
  }

  crossNextThreshold(player) {
    if (!this.nextPhase || this.finished || this.bout.suspended) return false;
    const hp = Math.max(1, Math.floor(this.spec.maxHp * this.nextPhase.hpRatio));
    const damage = Math.max(0, this.enemy.hp - hp);
    return this.takeHit(damage, player);
  }

  takeHit(damage, player) {
    return this.bout.hitEnemy({damage}, this, boxCenter(this.spec.box(this.enemy)), player) > 0;
  }

  finishPhase() {
    if (!this.pendingPhase) return;
    this.phaseIndex++;
    this.pendingPhase = null;
    this.combatSuspended = this.bout.suspended = false;
    this.recover();
    this.cooldown = LICH_COMBAT.recoveryMs;
  }

  queueSkulls(settings, view) {
    if(this.finished || this.bout.suspended || this.formation || this.shots.some(s=>s.kind==='skull'))return false;
    this.formation={...settings,view,age:0,waves:0};
    return true;
  }

  advanceFormation(dt) {
    const f=this.formation;
    if(!f)return false;
    f.age+=dt;
    if(f.waves<2 && f.age>=f.warning+f.waves*f.interval){
      const dir=f.waves===0?1:-1;
      const start=dir===1?Math.min(610,f.view.left-24):Math.max(1450,f.view.right+24);
      for(let i=0;i<f.count;i++){
        const y=skullLaneY(f,i);
        const inside={x:dir===1?765:1300,y};
        const edge=this.bout.space.trace(inside,{x:start,y},f.radius).point.x;
        const entryX=edge+dir;
        this.shots.push({kind:'skull',special:true,x:start,y,entryX,angle:dir===1?0:Math.PI,
          speed:f.speed,radius:f.radius,damage:f.damage,elapsed:0,lifetime:(Math.abs(start-(dir===1?1450:610))+24)*1000/f.speed});
      }
      f.waves++;
    }
    if(f.waves===2 && !this.shots.some(s=>s.kind==='skull'))this.formation=null;
    return true;
  }

  updateShot(shot,dt,player) {
    if(shot.entryX!==undefined){
      const approach=Math.abs(shot.entryX-shot.x)*1000/shot.speed;
      if(dt<approach){
        shot.x+=Math.cos(shot.angle)*shot.speed*dt/1000;
        shot.elapsed+=dt;
        return true;
      }
      shot.x=shot.entryX;
      delete shot.entryX;
      shot.elapsed+=approach;
      dt-=approach;
    }
    return super.updateShot(shot,dt,player);
  }

  stop(){
    super.stop();
    this.formation=null;
  }
}
const dist = (a,b) => Math.hypot(a.x-b.x,a.y-b.y);
const vectors = { down:[0,1], up:[0,-1], left:[-1,0], right:[1,0] };
// Centre of the baked violet orb on release, in the untrimmed 64px frame.
const releasePixel = { down:[32,43], up:[32,6], left:[18,33], right:[50,33] };
const facing = (dx,dy) => Math.abs(dx)>Math.abs(dy) ? (dx<0?'left':'right') : (dy<0?'up':'down');

export function lichFrame(actor) {
  const clip = lichClips[actor.attack.kind];
  return Math.min(clip.frames-1, Math.floor(Math.max(0, actor.elapsed-LICH_COMBAT[actor.attack.kind].prepareMs)*clip.fps/1000));
}

function updateLich(actor, player, dt) {
  const {enemy} = actor;
  if (dist(player, LICH_HOME)>LICH_COMBAT.leash) return;
  if (actor.attack) {
    const attack = actor.attack, cfg = LICH_COMBAT[attack.kind], clip = lichClips[attack.kind];
    if (!attack.released && lichFrame(actor)>=cfg.releaseFrame) {
      attack.released = true;
      if (attack.kind==='special') actor.launchShot(attack.hand,attack.to,{...cfg,kind:'bolt'});
      else if (attack.kind==='slam') actor.groundImpact('slam',cfg.radius,cfg.damage,player);
      else if (circleTouchesBox(attack.to,cfg.radius,playerFeetBox(player)) && actor.canContact(player))
        actor.bout.hurt(cfg.damage,boxCenter(playerBox(player)));
    }
    if (actor.elapsed>=cfg.prepareMs+1000*clip.frames/clip.fps) {
      actor.recover();
      actor.cooldown=LICH_COMBAT.recoveryMs;
    }
    return;
  }
  if(actor.advanceFormation(dt)){
    actor.phase='idle';
    return;
  }
  if (actor.cooldown) return;
  const distance=dist(enemy,player);
  actor.direction=facing(player.x-enemy.x,player.y-enemy.y);
  const kind=sequence[actor.attackIndex], cfg=LICH_COMBAT[kind];
  if (distance>cfg.reach || !actor.canContact(player)) {
    actor.phase='chase';
    actor.moveGround(actor.terrain.move(enemy,toward(enemy,player,dt*LICH_COMBAT.speed/1000)));
    return;
  }
  const [dx,dy]=vectors[actor.direction];
  const to=kind==='special'?boxCenter(playerBox(player)):{x:enemy.x+dx*(cfg.offset??0),y:enemy.y+dy*(cfg.offset??0)};
  actor.windup(kind,to,0);
  if(kind==='special'){
    const [x,y]=releasePixel[actor.direction];
    actor.attack.hand={x:enemy.x+(x-32)*LICH_LORD_SCALE,y:enemy.y+(y-56)*LICH_LORD_SCALE};
  }
  actor.attackIndex=(actor.attackIndex+1)%sequence.length;
}

export function createLichCombat(bout,terrain) {
  const actor = new LichCombatant(bout,'lich',-1,LICH_HOME,{
    maxHp:LICH_COMBAT.hp, size:1, poseMs:0, deathMs:LICH_DEATH_MS, accent:0xcfaaff, update:updateLich,
    box:e=>({x:e.x-18,y:e.y-62,width:36,height:59}),
  });
  actor.direction='down';
  actor.attackIndex=0;
  actor.terrain=terrain;
  return actor;
}
