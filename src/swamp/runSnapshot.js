import { SwampRun } from './SwampRun.js';
import { SWAMP_RUN } from './runConfig.js';

// Convex and JSON storage need not return object keys in insertion order.
export function sameSnapshot(a,b){
  if(a===b)return true;
  if(!a||!b||typeof a!=='object'||typeof b!=='object'||Array.isArray(a)!==Array.isArray(b))return false;
  const keys=Object.keys(a);
  return keys.length===Object.keys(b).length&&keys.every(k=>Object.hasOwn(b,k)&&sameSnapshot(a[k],b[k]));
}

const validId=id=>typeof id==='string'&&id.length>0&&id.length<=160;
export function validateSnapshot(value){
  const invalid=()=>{throw new Error('Invalid Swamp campaign snapshot.');};
  if(value?.version!==1||!Number.isInteger(value.hp)||value.hp<0||value.hp>SWAMP_RUN.maxHp||
    !Array.isArray(value.choices)||value.choices.length!==SWAMP_RUN.checkpoints.length||
    ![value.defeated,value.collected].every(list=>Array.isArray(list)&&list.length<SWAMP_RUN.checkpoints.length)||
    !Array.isArray(value.firedTraps)||value.firedTraps.length>4096||!value.firedTraps.every(validId))invalid();
  if(value.ambushVariant!==undefined&&!validId(value.ambushVariant))invalid();
  if(value.ambushReadyAt!==undefined&&(!Array.isArray(value.ambushReadyAt)||value.ambushReadyAt.length>4096||
    !value.ambushReadyAt.every(pair=>Array.isArray(pair)&&pair.length===2&&validId(pair[0])&&
      Number.isSafeInteger(pair[1])&&pair[1]>=0)))invalid();
  // Replay checkpoint prerequisites, distinct earned skills, drop collection and portal access.
  const restored=new SwampRun(SWAMP_RUN,value).snapshot();
  // An editor can later restrict Q/E slots in the skill catalog. The saved
  // layout was valid when earned; the runtime already handles that change.
  if(value.middleSlotsSwapped===true&&restored.choices[1]&&restored.choices[2])restored.middleSlotsSwapped=true;
  if(!sameSnapshot(restored,value))invalid();
  return restored;
}

export function continuesCampaign(previous,next){
  return previous.choices.every((choice,i)=>!choice||sameSnapshot(choice,next.choices[i]))&&
    previous.defeated.every(id=>next.defeated.includes(id))&&previous.collected.every(id=>next.collected.includes(id))&&
    (!previous.reachedRuinsPortal||next.reachedRuinsPortal);
}
