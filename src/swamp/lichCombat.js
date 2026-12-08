import { CombatEnemy } from '../vfx/lab/combatEnemy.js';
import { toward, boxCenter, playerBox, playerFeetBox, circleTouchesBox, clamp } from '../vfx/lab/combatGeometry.js';
import { LICH_DEATH_MS, LICH_LORD_SCALE, lichClips } from './lichLordArt.js';
import { STEPHEN, insideStephenArena } from './lichStephen.js';
import { LichPhaseFour } from './lichPhaseFour.js';

export const LICH_HOME = { x: 1040, y: 890 };
export const LICH_COMBAT = {
  hp: 160, speed: 54, leash: 180, recoveryMs: 650,
  phases: [
    {hpRatio: .90, cutIn: 'staff-power', summon: 'cat', afterSummon: 'old-tricks', skullPressure: true},
    {hpRatio: .80, cutIn: 'stephen-charge', summon: 'stephen', spectralReach: 220},
    {departure: 'stephen', hpFloorRatio: .70},
  ],
  attack: { reach: 48, offset: 31, radius: 25, damage: 12, prepareMs: 200, releaseFrame: 2 },
  special: { reach: 165, radius: 5, speed: 148, lifetime: 1450, damage: 10, prepareMs: 150, releaseFrame: 3 },
  slam: { reach: 76, radius: 80, damage: 18, prepareMs: 300, releaseFrame: 4 },
};
const sequence = ['attack', 'special', 'slam'];
export const SKULL_FORMATION = {
  speed: 190, warning: 650, radius: 5, damage: 10,
  firstDelay: 1200, repeatDelay: 1500,
  // Offsets are relative to the start of each wave. Lanes are world Y coordinates.
  waves: [
    {at: 0, entries: [{offset: 0, left: [875, 950], right: [890, 985]}]},
    {at: 1850, entries: [{offset: 0, right: [935]}, {offset: 500, left: [765]}]},
    {at: 3450, entries: [
      {offset: 0, left: [835]}, {offset: 150, right: [885]},
      {offset: 725, right: [950]}, {offset: 850, left: [1045]},
    ]},
  ],
};

export const SKULL_FORMATION_V2 = {
  speed: SKULL_FORMATION.speed, warning: SKULL_FORMATION.warning,
  radius: SKULL_FORMATION.radius, damage: SKULL_FORMATION.damage,
  arena: STEPHEN.arena, topInset: 8, bottomInset: 28, visualScale: 1.25,
  // The Ruins narrow past the diagonal block to the north, and taper again
  // at the south stairs. These probes are on the arena side of those walls.
  entrances: [
    {untilY: 610, left: 1040, right: 1040},
    {untilY: 675, left: 900, right: 1160},
    {fromY: 1030, left: 900, right: 1180},
  ],
  spectralWindow: {start: 10700, end: 12100},
  // Each batch snapshots Felipe on its first warning. Each lane specifies
  // the warning delay, side, and Y offset from the centre of his hurtbox.
  batches: [
    // Siege (12).
    {at: 0, lanes: [
      [0, 'left', 0], [160, 'right', 84], [340, 'left', -84], [510, 'right', 180],
    ]},
    {at: 980, rimShift: 38, lanes: [
      [0, 'right', 0], [205, 'left', -88], [360, 'right', -182], [550, 'left', 92],
    ]},
    {at: 2100, lanes: [
      [0, 'left', -40], [135, 'right', 52], [350, 'right', 144], [480, 'left', -148],
    ]},
    // Repositioning (16).
    {at: 3400, rimShift: 41, lanes: [
      [0, 'right', 0], [145, 'left', 80], [330, 'right', -104], [550, 'left', -210],
    ]},
    {at: 4450, lanes: [
      [0, 'left', 0], [185, 'right', -80], [330, 'left', 118], [530, 'right', 220],
    ]},
    {at: 5670, rimShift: 34, lanes: [
      [0, 'right', 34], [160, 'left', -58], [290, 'left', 130], [520, 'right', -168],
    ]},
    {at: 6870, lanes: [
      [0, 'left', 0], [165, 'right', 94], [360, 'right', -96], [580, 'left', 212],
    ]},
    // Final pressure (20).
    {at: 8110, rimShift: 38, lanes: [
      [0, 'right', 0], [155, 'left', -84], [315, 'left', 94], [520, 'right', -198],
    ]},
    {at: 9200, lanes: [
      [0, 'left', -45], [155, 'right', 46], [310, 'right', 150], [485, 'left', -163],
    ]},
    {at: 10380, rimShift: 40, lanes: [
      [0, 'right', 0], [155, 'left', 102], [345, 'right', -80], [525, 'left', 216],
    ]},
    {at: 11600, lanes: [
      [0, 'left', 0], [185, 'right', -94], [290, 'left', 100], [505, 'right', -222],
    ]},
    {at: 12850, rimShift: 36, lanes: [
      [0, 'right', 38], [130, 'left', -57], [350, 'left', 143], [530, 'right', -171],
    ]},
  ],
};

const skullSides = [
  {key: 'left', dir: 1, probeX: 765},
  {key: 'right', dir: -1, probeX: 1300},
];

function lockSkullBatch(formation, batch, player, space) {
  const {arena, radius, topInset, bottomInset, entrances, warning, distance} = formation;
  // Alternate which part of the rim is covered, so the gap next to the
  // boundary lane moves even when Felipe holds still against a wall.
  const rimShift = batch.rimShift ?? 0;
  const minY = arena.top + topInset + rimShift;
  const maxY = arena.bottom - bottomInset - rimShift;
  const offsets = batch.lanes.map(([, , offset]) => offset);
  const targetY = boxCenter(playerBox(player)).y;
  // Shift the whole pattern by the rim, preserving the gaps between lanes.
  const anchor = clamp(targetY, minY - Math.min(...offsets), maxY - Math.max(...offsets));
  for (const [delay, key, offset] of batch.lanes) {
    const side = skullSides.find(side => side.key === key);
    const y = anchor + offset;
    const entrance = entrances.find(({fromY = -Infinity, untilY = Infinity}) => y >= fromY && y < untilY);
    const probe = entrance?.[key] ?? side.probeX;
    let probeX = probe;
    // Narrow parts of the room can put the regular entrance probe in a wall.
    // Pick the first clear point inward, before tracing back toward the edge.
    while (Math.abs(probeX - probe) < 64 &&
      space.trace({x:probeX,y},{x:probeX,y},radius).blocked) probeX += side.dir * 8;
    const start = LICH_HOME.x - side.dir * distance;
    const edge = space.trace({x:probeX,y},{x:start,y},radius).point.x;
    const entryX = clamp(edge,arena.left+radius,arena.right-radius) + side.dir;
    formation.entries.push({at: batch.at + warning + delay, lanes: [{
      ...side, y, probeX: entryX, start, entryX,
    }]});
  }
}

// Probe outwards from the floor between each side wall and its first pillar.
// The approach from beyond the camera is visual until the skull enters the room.
class LichCombatant extends CombatEnemy {
  phaseIndex = 0;
  pendingPhase = null;
  skullDelay = SKULL_FORMATION.firstDelay;

  get nextPhase() { return LICH_COMBAT.phases[this.phaseIndex]; }
  get spectralReach() { return LICH_COMBAT.phases[this.phaseIndex - 1]?.spectralReach; }

  get nextPhaseHp() {
    const ratio = this.nextPhase?.hpRatio;
    return ratio == null ? null : Math.max(1, Math.floor(this.spec.maxHp * ratio));
  }

  shouldEndEncounter(player, practice) {
    const inRuinsArena=(this.nextPhase?.departure==='stephen'||this.phaseFour||this.phaseFive)&&insideStephenArena(player);
    return !this.bout.playerHp || !this.bout.enemies.includes(this) ||
      (!practice && !inRuinsArena && dist(player, LICH_HOME) > LICH_COMBAT.leash);
  }

  adjustIncomingDamage(damage, {periodic} = {}) {
    const next = this.nextPhase;
    if (this.phaseFour || this.phaseFive || next?.departure==='stephen') {
      if (!periodic) this.onWardBlock?.();
      return 0;
    }
    const hp = this.nextPhaseHp;
    if (hp != null && this.enemy.hp - damage <= hp) {
      this.pendingPhase = next;
      this.combatSuspended = this.bout.suspended = true;
      return this.enemy.hp - hp;
    }
    if (next?.hpFloorRatio != null) {
      const floor = Math.max(1, Math.floor(this.spec.maxHp * next.hpFloorRatio));
      return Math.min(damage, Math.max(0, this.enemy.hp-floor));
    }
    return damage;
  }

  crossNextThreshold(player) {
    if (this.nextPhaseHp == null || this.finished || this.bout.suspended) return false;
    const damage = this.enemy.hp - this.nextPhaseHp;
    return this.takeHit(damage, player);
  }

  acceptStephenImpact() {
    if (this.nextPhase?.departure !== 'stephen' || this.finished || this.bout.suspended) return false;
    this.pendingPhase = this.nextPhase;
    this.combatSuspended = this.bout.suspended = true;
    return true;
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

  beginPhaseFour() {
    this.finishPhase();
    this.phaseIndex=LICH_COMBAT.phases.length;
    this.combatSuspended=this.bout.suspended=false;
    this.stop();
    this.cooldown=0;
    this.phaseFour=new LichPhaseFour(this,SKULL_FORMATION_V2);
  }

  updateSkullPressure(dt, view) {
    if (!LICH_COMBAT.phases[this.phaseIndex - 1]?.skullPressure || this.bout.suspended || this.formation) return;
    this.skullDelay -= dt;
    if (this.skullDelay <= 0 && this.queueSkulls(SKULL_FORMATION, view)) {
      this.skullDelay = SKULL_FORMATION.repeatDelay;
    }
  }

  queueSkulls(settings, view) {
    if(this.finished || this.bout.suspended || this.formation || this.shots.some(s=>s.kind==='skull'))return false;
    // Use the same approach distance on both sides so a paired launch crosses
    // the centre together, even when the camera is following Felipe off-centre.
    const distance = Math.max(LICH_HOME.x - 610, 1450 - LICH_HOME.x,
      LICH_HOME.x - view.left + 24, view.right - LICH_HOME.x + 24);
    const entries = settings.waves?.flatMap(({at, entries}) =>
      entries.map(({offset, ...lanes}) => ({
        at: settings.warning + at + offset,
        lanes: skullSides.flatMap(side => (lanes[side.key] ?? []).map(y => ({
          ...side, y, start: LICH_HOME.x - side.dir * distance,
        }))),
      }))).sort((a, b) => a.at - b.at) ?? [];
    this.formation={...settings,entries,distance,age:0,next:0,nextBatch:0};
    return true;
  }

  get skullWarnings() {
    const f = this.formation;
    if (!f || this.finished) return [];
    return f.entries.slice(f.next).filter(entry => f.age >= entry.at - f.warning).flatMap(entry => entry.lanes);
  }

  advanceFormation(dt, player) {
    const f=this.formation;
    if(!f)return;
    f.age+=dt;
    while (f.batches?.[f.nextBatch]?.at <= f.age) {
      lockSkullBatch(f, f.batches[f.nextBatch++], player, this.bout.space);
    }
    while (f.entries[f.next]?.at <= f.age) {
      for (const {dir, probeX, y, start, entryX: lockedEntry} of f.entries[f.next].lanes) {
        const inside={x:probeX,y};
        const entryX=lockedEntry??this.bout.space.trace(inside,{x:start,y},f.radius).point.x+dir;
        this.shots.push({kind:'skull',special:true,x:start,y,entryX,angle:dir===1?0:Math.PI,
          speed:f.speed,radius:f.radius,damage:f.damage,visualScale:f.visualScale,elapsed:0,
          lifetime:(Math.abs(start-LICH_HOME.x)+440)*1000/f.speed});
      }
      f.next++;
    }
    if ((!f.batches || f.nextBatch === f.batches.length) &&
      f.next === f.entries.length && !this.shots.some(s => s.kind === 'skull')) {
      this.formation = null;
    }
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
    this.phaseFour?.clearBats();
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
  actor.advanceFormation(dt, player);
  if (!actor.phaseFive && dist(player, LICH_HOME)>LICH_COMBAT.leash) return;
  if (actor.attack) {
    const attack = actor.attack, cfg = LICH_COMBAT[attack.kind], clip = lichClips[attack.kind];
    if (!attack.released && lichFrame(actor)>=cfg.releaseFrame) {
      attack.released = true;
      if (attack.kind==='special') {
        actor.launchShot(attack.hand,attack.to,{...cfg,kind:'bolt',visualLift:actor.visualLift??0});
      }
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
  if (actor.cooldown) return;
  const distance=dist(enemy,player);
  actor.direction=facing(player.x-enemy.x,player.y-enemy.y);
  if (actor.phaseFive) {
    if (distance <= actor.phaseFive.config.spectralReach && actor.phaseFive.canCast(player)) {
      startLichAttack(actor,player,'special');
      actor.phaseFive.setSpectralDelay();
    }
    return;
  }
  if(actor.phaseFour)return;
  const formation=actor.formation;
  if (formation?.batches) {
    const window=formation.spectralWindow;
    if (!formation.spectralCast && window && formation.age>=window.start && formation.age<window.end &&
      distance<=LICH_COMBAT.special.reach && actor.canContact(player)) {
      formation.spectralCast=true;
      startLichAttack(actor,player,'special');
    }
    return;
  }
  const {spectralReach}=actor;
  const kind=spectralReach?'special':sequence[actor.attackIndex], cfg=LICH_COMBAT[kind];
  if (distance>(spectralReach??cfg.reach) || !actor.canContact(player)) {
    if (spectralReach) {
      actor.phase='idle';
      return;
    }
    actor.phase='chase';
    actor.moveGround(actor.terrain.move(enemy,toward(enemy,player,dt*LICH_COMBAT.speed/1000)));
    return;
  }
  startLichAttack(actor, player, kind);
  if (!spectralReach) actor.attackIndex=(actor.attackIndex+1)%sequence.length;
}

function startLichAttack(actor, player, kind) {
  const {enemy}=actor, cfg=LICH_COMBAT[kind];
  const [dx,dy]=vectors[actor.direction];
  const to=kind==='special'?boxCenter(playerBox(player)):{x:enemy.x+dx*(cfg.offset??0),y:enemy.y+dy*(cfg.offset??0)};
  actor.windup(kind,to,0);
  if(kind==='special'){
    const [x,y]=releasePixel[actor.direction];
    actor.attack.hand={x:enemy.x+(x-32)*LICH_LORD_SCALE,y:enemy.y+(y-56)*LICH_LORD_SCALE};
  }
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
