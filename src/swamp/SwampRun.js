import { SKILLS } from '../vfx/lab/combatSkills.js';
import catalog from '../combat/skillCatalog.json' with {type:'json'};
import { canEquip } from '../combat/skillCatalogSchema.js';
import { FORGOTTEN_RUINS, SWAMP_MINI_BOSS, SWAMP_RUN } from './runConfig.js';

const availableInCampaign=id=>Object.hasOwn(SKILLS,id)&&!SKILLS[id].sandboxOnly;

export class SwampRun {
  constructor(config=SWAMP_RUN,saved,skillCatalog=catalog){
    this.config=config;
    this.skillCatalog=skillCatalog;
    this.restart();
    if(saved?.version!==1)return;
    if(typeof saved.ambushVariant==='string')this.ambushVariant=saved.ambushVariant;
    // Replay only a legal, contiguous sequence when restoring the tab.
    const defeated=Array.isArray(saved.defeated)?saved.defeated:[];
    const collected=Array.isArray(saved.collected)?saved.collected:[];
    if(Array.isArray(saved.firedTraps))this.firedTraps=new Set(saved.firedTraps.filter(id=>typeof id==='string'));
    if(Array.isArray(saved.ambushReadyAt))this.ambushReadyAt=new Map(saved.ambushReadyAt.filter(entry=>
      Array.isArray(entry)&&typeof entry[0]==='string'&&Number.isFinite(entry[1])));
    for(const step of config.checkpoints){
      if(step.elite&&defeated.includes(step.elite))this.defeat(step.elite,saved.bossDrop);
      if(collected.includes(step.id))this.collect(step.id);
      const choice=saved.choices?.[step.slot];
      // Previously earned choices keep their checkpoint and category, even if
      // the catalog now offers that skill in another category or slot.
      if(this.pendingChoice===step&&choice&&step.categories.includes(choice.category)&&
        this.allowsCategory(step,choice.category)&&availableInCampaign(choice.skill)&&!this.skills.includes(choice.skill)){
        this.recordChoice(step,choice.category,choice.skill);
      }
    }
    if(saved.middleSlotsSwapped===true)this.swapMiddleSkills();
    if(saved.skillIndicators==='hidden')this.skillIndicators='hidden';
    if(saved.reachedRuinsPortal===true)this.reachRuinsPortal();
    if(Number.isFinite(saved.hp))this.setHealth(saved.hp);
  }

  restart(){
    this.bossDrop=null;
    this.middleSlotsSwapped=false;
    this.skillIndicators='player';
    this.swampCooldowns=null;
    this.reachedRuinsPortal=false;
    this.choices=this.config.checkpoints.map(()=>null);
    this.defeated=new Set();
    this.collected=new Set();
    this.firedTraps=new Set();
    this.ambushReadyAt=new Map();
    this.hp=this.config.maxHp;
  }

  get skills(){return this.choices.map(choice=>choice?.skill??null);}
  get equippedSkills(){
    const skills=this.skills;
    if(this.middleSlotsSwapped)[skills[1],skills[2]]=[skills[2],skills[1]];
    return skills;
  }
  get canSwapMiddleSkills(){
    const [,q,e]=this.equippedSkills;
    return Boolean(q&&e&&canEquip(this.skillCatalog,q,2)&&canEquip(this.skillCatalog,e,1));
  }
  swapMiddleSkills(){
    if(!this.canSwapMiddleSkills)return false;
    this.middleSlotsSwapped=!this.middleSlotsSwapped;
    return true;
  }
  get next(){return this.config.checkpoints.find(step=>!this.choices[step.slot]);}
  get ruinsUnlocked(){return this.defeated.has(SWAMP_MINI_BOSS.id);}
  get canEnterRuins(){return this.ruinsUnlocked&&this.reachedRuinsPortal;}
  get activeCheckpoint(){
    if(this.canEnterRuins)return FORGOTTEN_RUINS.checkpoint;
    return this.config.checkpoints.findLast(step=>this.choices[step.slot])??this.config.checkpoints[0];
  }

  reachRuinsPortal(){
    if(!this.ruinsUnlocked||this.reachedRuinsPortal)return false;
    this.reachedRuinsPortal=true;
    return true;
  }
  get pendingDrop(){
    const step=this.next;
    if(step?.elite&&this.defeated.has(step.elite)&&!this.collected.has(step.id))return step;
  }
  get pendingChoice(){
    const step=this.next;
    if(step&&(!step.elite||this.collected.has(step.id)))return step;
  }

  offers(step=this.pendingChoice){
    if(!step)return [];
    const chosen=new Set(this.skills);
    return step.categories.flatMap(id=>{
      if(!this.allowsCategory(step,id))return [];
      const {label,category}=this.config.categories[id];
      const available=Object.keys(this.skillCatalog).filter(skill=>this.skillCatalog[skill].category===category&&
        canEquip(this.skillCatalog,skill,step.slot)&&availableInCampaign(skill)&&!chosen.has(skill));
      return available.length?[{id,label,skills:available}]:[];
    });
  }

  allowsCategory(step,category){
    return !this.config.requireUnusedMiddleCategory||this.choices[step.excludeCategoryFromSlot]?.category!==category;
  }

  defeat(elite,point){
    if(this.next?.elite!==elite||!elite||this.defeated.has(elite))return false;
    this.defeated.add(elite);
    if(elite===SWAMP_MINI_BOSS.id&&Number.isFinite(point?.x)&&Number.isFinite(point?.y))
      this.bossDrop={x:point.x,y:point.y};
    return true;
  }

  collect(id){
    if(this.pendingDrop?.id!==id)return false;
    this.collected.add(id);
    return true;
  }

  choose(category,skill){
    const step=this.pendingChoice;
    if(!step||!this.offers(step).some(offer=>offer.id===category&&offer.skills.includes(skill)))return false;
    this.recordChoice(step,category,skill);
    return true;
  }

  recordChoice(step,category,skill){
    this.choices[step.slot]={category,skill};
    this.setHealth(this.hp+this.config.checkpointHeal);
  }

  setHealth(hp){
    if(Number.isFinite(hp))this.hp=Math.max(0,Math.min(this.config.maxHp,Math.round(hp)));
  }

  respawn(){
    this.hp=this.config.maxHp;
    return this.activeCheckpoint;
  }

  snapshot(){
    return {version:1,choices:[...this.choices],defeated:[...this.defeated],collected:[...this.collected],
      ...(this.bossDrop?{bossDrop:this.bossDrop}:{}),
      ...(this.middleSlotsSwapped?{middleSlotsSwapped:true}:{}),
      ...(this.skillIndicators==='hidden'?{skillIndicators:'hidden'}:{}),
      ...(this.canEnterRuins?{reachedRuinsPortal:true}:{}),
      firedTraps:[...this.firedTraps],...(this.ambushReadyAt.size?{ambushReadyAt:[...this.ambushReadyAt]}:{}),
      ...(this.ambushVariant?{ambushVariant:this.ambushVariant}:{}),hp:this.hp};
  }
}

const tabRuns=new WeakMap();
export function localSwampRun(game){
  if(tabRuns.has(game))return tabRuns.get(game);
  let saved;
  try{saved=JSON.parse(globalThis.sessionStorage.getItem(SWAMP_RUN.storageKey));}catch{/* Memory still works. */}
  const run=new SwampRun(SWAMP_RUN,saved);
  tabRuns.set(game,run);
  return run;
}

export function saveSwampRun(run){
  try{globalThis.sessionStorage.setItem(run.config.storageKey,JSON.stringify(run.snapshot()));}catch{/* Memory still works. */}
}

// Dev tools can jump ahead with legal defaults for earlier choices. The
// selected checkpoint still goes through its normal defeat and drop flow.
export function prepareCheckpoint(run,target,{defeat=true}={}){
  if(!run.next||target.slot<run.next.slot)return false;
  while(run.next&&run.next.slot<target.slot){
    const step=run.next;
    if(step.elite){run.defeat(step.elite);run.collect(step.id);}
    const [offer]=run.offers();
    if(!offer||!run.choose(offer.id,offer.skills[0]))return false;
  }
  return run.next===target&&(!defeat||Boolean(run.pendingDrop)||run.defeat(target.elite));
}
