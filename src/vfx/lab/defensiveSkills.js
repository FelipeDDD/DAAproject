import { rectangleFootCollision } from '../../maps/footCollision.js';
import { createDefenseView } from './defensiveSkillView.js';
import { RING,boxesOverlap,circleTouchesBox,playerFeetBox,segmentContact } from './combatGeometry.js';
import { icePillarShape,iceProjectileContact } from './icePillarShape.js';

function register(bout,key,action,cleanup){
  bout[key]=action;
  action.dispose=()=>{
    if(bout[key]===action)bout[key]=null;
    cleanup?.();
    action.dispose=null;
  };
}

function raiseObstacle(a,runner,player){
  const {anchor,skill}=a,{bout,sentrySpace}=runner;
  const rect={x:anchor.x-skill.width/2,y:anchor.y-skill.height/2,width:skill.width,height:skill.height};
  const ice=skill.id==='ice-pillar';
  const other=ice?bout.raisedObstacle:bout.icePillar;
  const occupied=boxesOverlap(rect,player.body??playerFeetBox(player))||
    (other&&boxesOverlap(rect,other.rect))||
    runner.targets.some(actor=>actor.enemy.hp&&circleTouchesBox(actor.enemy,footRadius(actor),rect));
  if(occupied||sentrySpace&&!sentrySpace.fitsFootprint(rect,4)){
    a.failed=true;
    return;
  }
  const solvers=new Map();
  a.rect=rect;
  if(ice)a.projectileOutline=icePillarShape(skill,1,anchor).outline;
  a.move=(actor,from,to)=>{
    const radius=footRadius(actor);
    if(!solvers.has(radius))solvers.set(radius,rectangleFootCollision(rect,RING,radius));
    return solvers.get(radius)(from,to);
  };
  register(bout,ice?'icePillar':'raisedObstacle',a,bout.addObstacleCollider?.(rect));
}

const footRadius=actor=>actor.spec.footRadius??Math.max(6,9*(actor.spec.size??1));
const obstacleActive=a=>a.age<a.skill.cast+(a.failed?220:a.skill.durationMs);

export function traceCombatProjectile(bout,from,to,radius){
  const terrain=bout.space?.trace(from,to,radius);
  const pillar=bout.icePillar;
  const hit=pillar&&iceProjectileContact(from,terrain?.point??to,pillar.projectileOutline,radius);
  return hit?{point:hit,blocked:true,pillar:true}:terrain;
}

export function obstacleGroundStep(bout,actor,from,to){
  const clipped=bout.raisedObstacle?.move(actor,from,to)??to;
  return bout.icePillar?.move(actor,from,clipped)??clipped;
}

export function iceMovementFactor(bout,point){
  const pillar=bout.icePillar;
  return pillar&&Math.hypot(point.x-pillar.anchor.x,point.y-pillar.anchor.y)<=pillar.skill.radius?
    1-pillar.skill.percent/100:1;
}

export function hitWithReflectedShot(actor,shot,end,player){
  let nearest,contact,min=Infinity;
  for(const target of actor.bout.enemies){
    if(!target.enemy.hp)continue;
    const hit=segmentContact(shot,end,target.spec.box(target.enemy),shot.radius);
    if(!hit||!actor.bout.clearLine(hit,target.enemy))continue;
    const distance=Math.hypot(hit.x-shot.x,hit.y-shot.y);
    if(distance<min){min=distance;nearest=target;contact=hit;}
  }
  if(!nearest)return false;
  if(shot.volley){
    // A spread is one attack per victim, just like the incoming volley.
    shot.volley.returnHits??=new Set();
    if(shot.volley.returnHits.has(nearest))return true;
    shot.volley.returnHits.add(nearest);
  }
  actor.bout.hitEnemy({damage:shot.damage},nearest,contact,player);
  actor.onShotImpact?.(contact,nearest.enemy.y+1);
  return true;
}

export const defensiveTechniques={
  'defensive-ground':{
    view:createDefenseView,
    label:'Defensive Ground',icon:'pfx-runes',color:'#c6d6e0',placed:true,
    variants:['Heraldic Seal','Satellite Ward','Argent Lattice'],
    description:'Place a silver ward. While your feet are inside, direct and ongoing damage are reduced.',
    release(a,r,p){
      a.containsPlayer=()=>Math.hypot(p.x-a.anchor.x,p.y-a.anchor.y)<=a.skill.radius&&
        !r.sentrySpace?.trace(a.anchor,p).blocked;
      register(r.bout,'groundWard',a);
    },
  },
  'projectile-reflection':{
    view:createDefenseView,
    label:'Projectile Reflection',icon:'pfx-prism',color:'#97e9f2',variants:['Prism Break','Quicksilver'],
    description:'Reverse incoming enemy shots on contact. Returned shots keep their speed and damage.',
    release(a,r){register(r.bout,'shotMirror',a);},
    update(a){
      if(a.age<a.skill.visualMs)return true;
      a.dispose?.();
      return a.flash&&a.age-a.flash.at<200;
    },
  },
  'temporary-obstacle':{
    view:createDefenseView,
    label:'Temporary Obstacle',icon:'pfx-roots',color:'#d2bb92',placed:true,variants:['Basalt Gate','Briar Spire'],
    description:'Raise a short barricade on clear ground. Blocks feet. Flying ghosts and missiles pass over.',
    release:raiseObstacle,
    update:obstacleActive,
  },
  'ice-pillar':{
    view:createDefenseView,label:'Ice Pillar',icon:'pfx-prism',color:'#9ce7ff',placed:true,
    variants:['Glacier Monolith','Rime Cathedral'],
    description:'Raise solid ice that stops ground movement and missiles. Frost slows enemies inside its field.',
    release:raiseObstacle,update:obstacleActive,
  },
  'null-bell':{
    view:createDefenseView,
    label:'Null Bell',icon:'pfx-circle',color:'#a9a0ff',variants:['Tuning Fork','Echo Glass'],
    description:'Send a resonant wave from your feet to dispel hostile ground hazards within reach.',
    release(a,r,p){a.anchor={x:p.x,y:p.y};a.ripples=[];},
    update(a,r){
      const radius=Math.min(1,(a.age-a.skill.cast)/a.skill.durationMs)*a.skill.radius;
      r.bout.areas=r.bout.areas.filter(area=>{
        if(area.team!=='enemy'||Math.hypot(area.x-a.anchor.x,area.y-a.anchor.y)>radius+area.radius||
          r.sentrySpace?.trace(a.anchor,area).blocked)return true;
        a.ripples.push({x:area.x,y:area.y,at:a.age});
        return false;
      });
      return a.age<a.skill.visualMs;
    },
  },
};
