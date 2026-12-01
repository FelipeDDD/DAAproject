import original from '../../combat/balance.original.json' with {type:'json'};
import { segmentContact,rayEnd,toward } from './combatGeometry.js';
import { handOf } from './precisionDemo.js';
import { drawTacticalSkill } from './tacticalSkillArt.js';
import { defensiveTechniques } from './defensiveSkills.js';

const strikeFlashMs=160;
const clip=(space,from,to)=>space?.trace(from,to).point??to;

function needle(player,aim,skill,space){
  const hand=handOf(player);
  const from=space?.trace(player,hand).blocked?player:hand;
  return {from,to:clip(space,from,rayEnd(from,aim,skill.range))};
}

function thrust(action,runner,player,at){
  const {skill}=action;
  const {from,to}=needle(player,action.captureAim(),skill,runner.beamSpace);
  let target,tip=to,nearest=Infinity;
  for(const actor of runner.targets){
    if(!actor.enemy.hp)continue;
    const contact=segmentContact(from,to,actor.spec.box(actor.enemy),skill.rayPadding);
    if(!contact||runner.beamSpace?.trace(contact,actor.enemy).blocked)continue;
    const distance=Math.hypot(contact.x-from.x,contact.y-from.y);
    if(distance<nearest){nearest=distance;target=actor;tip=contact;}
  }
  action.segment={from:{x:from.x,y:from.y},to:tip};
  action.flashAt=at;
  if(target)runner.bout.hitEnemy(skill,target,tip,player,runner.bout.random()<skill.criticalChance);
}

function wireSegment(player,aim,skill,space){
  const center=clip(space,player,toward(player,aim,skill.range));
  const angle=Math.atan2(aim.y-player.y,aim.x-player.x)+Math.PI/2;
  const dx=skill.radius*Math.cos(angle),dy=skill.radius*Math.sin(angle);
  return {from:clip(space,center,{x:center.x-dx,y:center.y-dy}),
    to:clip(space,center,{x:center.x+dx,y:center.y+dy})};
}

const techniques={
  ...defensiveTechniques,
  'twin-awl':{
    label:'Twin Awl',icon:'pfx-daggers',color:'#ffc27c',variants:['Brass'],
    description:'Two fine thrusts. Redirect the cursor between them to strike a different target.',
    duration:skill=>skill.followupMs+strikeFlashMs,
    release(a,r,p){thrust(a,r,p,a.skill.cast);},
    update(a,r,p){
      const second=a.skill.cast+a.skill.followupMs;
      if(a.age>=second&&a.flashAt<second){
        if(r.bout.stunMs)return false;
        thrust(a,r,p,second);
      }
      return a.age<a.skill.visualMs;
    },
  },
  tripwire:{
    label:'Snapwire',icon:'pfx-roots',color:'#e8ad67',variants:['Copper Filament'],
    description:'Stretch a live wire across your aim. Each enemy touching it is shocked once and may be stunned.',
    prepare(a,r,p){a.segment=wireSegment(p,a.anchor,a.skill,r.sentrySpace);},
    release(a){a.shocked=new Set();},
    update(a,r,p){
      if(a.age>=a.skill.visualMs)return false;
      for(const actor of r.targets){
        if(!actor.enemy.hp||a.shocked.has(actor))continue;
        const {x,y}=actor.enemy,body=actor.spec.box(actor.enemy);
        const feet={x:x-body.width/2,y:y-4,width:body.width,height:6};
        const point=segmentContact(a.segment.from,a.segment.to,feet);
        if(!point||r.sentrySpace?.trace(point,actor.enemy).blocked)continue;
        a.flashAt=a.age;
        a.shocked.add(actor);
        r.bout.hitEnemy({...a.skill,reaction:'Electrified'},actor,point,p);
      }
      return true;
    },
  },
  'shard-mantle':{
    label:'Shard Mantle',icon:'pfx-prism',color:'#93d9ff',variants:['Glacier Glass','Amber Glass'],
    description:'Orbiting shards absorb a finite amount of direct damage. Ongoing damage passes through.',
    release(a,r){
      r.bout.shardMantle={hp:a.skill.capacity,remaining:a.skill.durationMs};
      a.shield=r.bout.shardMantle;
    },
    update:(a,r)=>r.bout.shardMantle===a.shield&&a.shield.hp>0&&a.age<a.skill.visualMs,
  },
  windstep:{
    label:'Windstep',icon:'windstep-boot',color:'#89ecd1',variants:['Jade Slipstream'],
    description:'Accelerate normal movement briefly. Steer freely and keep attacking while it lasts.',
  },
};

export function tacticalSkillDefinitions(config){
  return Object.entries(techniques).map(([id,technique])=>{
    const settings=config[id];
    return {...settings,id,name:technique.label,description:technique.description,icon:technique.icon,
      shape:id,sandboxOnly:true,clips:[],technique,effect:tacticalEffects[id],
      visualMs:settings.cast+(technique.duration?.(settings)??settings.durationMs)};
  });
}

export const tacticalEffects=Object.fromEntries(Object.entries(techniques).map(([id,technique])=>{
  const skill={...original.michael[id],id};
  const targeted=Boolean(skill.range);
  const durationMs=skill.cast+(technique.duration?.(skill)??skill.durationMs);
  return [id,{label:technique.label,icon:technique.icon,color:technique.color,aim:targeted?'pointer':'self',
    durationMs,defaultVariant:technique.variants[0],variants:Object.fromEntries(technique.variants.map(v=>[v,[]])),
    create(scene,anchor,_filter,player,{settings,captureAim,combatSkill}={}){
      const a={skill:skill.width&&combatSkill?combatSkill:skill,anchor};
      if(technique.view){
        if(!targeted)a.anchor={x:player.x,y:player.y};
        const view=technique.view(scene,a,player,settings?.variant??technique.variants[0]);
        return {durationMs:a.skill.cast+a.skill.durationMs,
          update(ms){a.age=ms;a.released=ms>=a.skill.cast;view.update();},destroy:()=>view.destroy()};
      }
      const g=scene.add.graphics();
      return {update(ms){
        a.age=ms;
        a.released=ms>=skill.cast;
        if(id==='twin-awl'){
          const at=skill.cast+(ms>=skill.cast+skill.followupMs?skill.followupMs:0);
          if(a.released&&a.flashAt!==at){
            a.flashAt=at;
            a.segment=needle(player,captureAim?.()??anchor,skill);
          }
        }
        if(id==='tripwire')a.segment??=wireSegment(player,anchor,skill);
        drawTacticalSkill(g,a,player,settings?.variant);
      },destroy:()=>g.destroy()};
    }}];
}));
