import { CombatEnemy } from '../vfx/lab/combatEnemy.js';
import { boxCenter, playerBox, playerFeetBox, segmentContact, toward } from '../vfx/lab/combatGeometry.js';

export const LICH_PHASE_FOUR = {
  duration: 23000,
  skullLoopPause: 1500,
  batDialogueAt: 6000,
  batDialogueDuration: 3400,
  outroDuration: 4200,
  bat: {
    interval: [2500, 3500], maxAlive: 5, hp: 1, damage: 6,
    flightHeight: 24, radius: 8, emergeMs: 350, deathMs: 230,
    approachSpeed: 86, approachRange: 78, windupMs: 480,
    diveSpeed: 200, diveMs: 410, retreatSpeed: 112, retreatMs: 680, restMs: 600,
    skullSeparationMs: 920,
  },
};

const spawnOffsets = [[-97, 39], [102, 39], [-62, -60], [66, -60], [0, 96]];
const distance = (a,b) => Math.hypot(a.x-b.x,a.y-b.y);
const committing = bat => bat.enemy.hp > 0 && (bat.phase === 'windup' || bat.phase === 'dive');

export class LichPhaseFour {
  constructor(lich, skulls, config = LICH_PHASE_FOUR) {
    Object.assign(this,{lich,skulls,config});
    this.elapsed=0;
    this.outroElapsed=0;
    this.state='combat';
    this.skullDelay=0;
    this.bats=[];
    this.spawnIndex=0;
    this.batDelay=this.nextBatDelay();
  }

  nextBatDelay() {
    const [min,max]=this.config.bat.interval;
    return min+(max-min)*this.lich.bout.aiRandom();
  }

  get batAttacking() { return this.bats.some(committing); }

  skullNear(player, horizon) {
    const {formation,shots}=this.lich;
    const body=playerBox(player);
    const crosses=(y,x,dir,speed,delay=0)=>{
      if(y<body.y-10 || y>body.y+body.height+10)return false;
      const arrival=(player.x-x)*dir*1000/speed+delay;
      return arrival>=-100 && arrival<=horizon;
    };
    if(shots.some(shot=>shot.kind==='skull' && !shot.reflected &&
      crosses(shot.y,shot.x,Math.cos(shot.angle),shot.speed)))return true;
    return Boolean(formation?.entries.slice(formation.next).some(entry=>entry.lanes.some(lane=>
      crosses(lane.y,lane.start,lane.dir,formation.speed,entry.at-formation.age))));
  }

  canDive(player) {
    return this.state==='combat'&&!this.batAttacking&&!this.skullNear(player,this.config.bat.skullSeparationMs);
  }

  update(dt, player, view) {
    const {lich,config}=this;
    if(this.state==='complete'||lich.finished||lich.bout.suspended)return;
    if(this.state==='draining'){
      if(!lich.shots.some(shot=>shot.kind==='skull'))this.state='outro';
      return;
    }
    if(this.state==='outro'){
      this.outroElapsed+=dt;
      if(this.outroElapsed>=config.outroDuration)this.state='complete';
      return;
    }
    this.elapsed=Math.min(this.elapsed+dt,config.duration);
    if(this.elapsed===config.duration){
      lich.formation=null;
      this.clearBats();
      this.state=lich.shots.some(shot=>shot.kind==='skull')?'draining':'outro';
      return;
    }

    if(!lich.formation){
      this.skullDelay-=dt;
      if(this.skullDelay<=0&&lich.queueSkulls(this.skulls,view))this.skullDelay=config.skullLoopPause;
    }
    this.pruneBats(bat=>!bat.enemy.hp&&bat.elapsed>=bat.deathMs);
    this.batDelay=Math.max(0,this.batDelay-dt);
    if(!this.batDelay&&this.bats.filter(bat=>bat.enemy.hp).length<config.bat.maxAlive&&this.spawnBat(player)){
      this.batDelay=this.nextBatDelay();
    }
  }

  spawnBat(player) {
    const {enemy,terrain,bout}=this.lich;
    for(let i=0;i<spawnOffsets.length;i++){
      const slot=(this.spawnIndex+i)%spawnOffsets.length;
      const [dx,dy]=spawnOffsets[slot];
      const point={x:enemy.x+dx,y:enemy.y+dy};
      if(!terrain.clear(point)||distance(player,point)<58||
        this.bats.some(bat=>bat.enemy.hp&&distance(point,bat.enemy)<30))continue;
      this.spawnIndex=slot+1;
      const bat=createBat(bout,terrain,point,this);
      this.bats.push(bat);
      bout.enemies.push(bat);
      return true;
    }
    return false;
  }

  pruneBats(remove) {
    const removed=this.bats.filter(remove);
    if(!removed.length)return;
    removed.forEach(bat=>bat.stop());
    this.bats=this.bats.filter(bat=>!removed.includes(bat));
    const {bout}=this.lich;
    bout.enemies=bout.enemies.filter(actor=>!removed.includes(actor));
  }

  clearBats() { this.pruneBats(()=>true); }
}

function createBat(bout,terrain,home,phase) {
  const config=phase.config.bat;
  const bat=new CombatEnemy(bout,'lich-bat',bout.nextSummonId++,home,{
    maxHp:config.hp, size:1, poseMs:0, deathMs:config.deathMs,
    box:({x,y})=>({x:x-10,y:y-config.flightHeight-8,width:20,height:16}),
    update:(actor,player,dt)=>updateBat(actor,player,dt,phase),
  });
  Object.assign(bat,{terrain,home,phase:'emerging',emergeMs:config.emergeMs});
  return bat;
}

function updateBat(bat,player,dt,phase) {
  const cfg=phase.config.bat;
  const {enemy,terrain,bout}=bat;
  const target=boxCenter(playerFeetBox(player));
  const change=next=>{bat.phase=next;bat.elapsed=0;};
  if(bat.phase==='windup'){
    if(bat.elapsed>=cfg.windupMs)change('dive');
    return;
  }
  if(bat.phase==='dive'){
    const end=toward(enemy,bat.aim,cfg.diveSpeed*dt/1000);
    const trace=bout.space.trace(enemy,end,cfg.radius);
    const hit=segmentContact(enemy,trace.point,playerFeetBox(player),cfg.radius);
    Object.assign(enemy,trace.point);
    if(hit&&!trace.blocked&&bout.clearLine(hit,target)){
      bout.hurt(cfg.damage,boxCenter(playerBox(player)));
      change('retreat');
    }else if(trace.blocked||bat.elapsed>=cfg.diveMs||distance(enemy,bat.aim)<1)change('retreat');
    return;
  }
  if(bat.phase==='retreat'){
    bat.moveGround(terrain.move(enemy,toward(enemy,bat.home,cfg.retreatSpeed*dt/1000)));
    if(bat.elapsed>=cfg.retreatMs||distance(enemy,bat.home)<8)change('rest');
    return;
  }
  if(bat.phase==='rest'){
    if(bat.elapsed>=cfg.restMs)change('chase');
    return;
  }
  const gap=distance(enemy,target);
  const aim=bout.space.trace(enemy,target,cfg.radius);
  if(!aim.blocked&&gap<=cfg.approachRange){
    if(phase.canDive(player)){
      bat.aim=target;
      change('windup');
    }
  }else if(gap>25){
    // Keep an approach speed lower than Felipe's, and reuse terrain sliding.
    bat.moveGround(terrain.move(enemy,toward(enemy,target,cfg.approachSpeed*dt/1000)));
  }
}
