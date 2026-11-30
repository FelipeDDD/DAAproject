import { LAB_EFFECTS } from './effects.js';
import { SKILL_IDS } from '../../combat/skillCatalogSchema.js';
import { defaultTiming } from './timing.js';
import { ALLY_SMOKE_OPACITY } from './visibilityDemo.js';

export const previewVariants=effect=>Object.keys(effect.variants??{Original:[]});

export function previewDefaults(effect,variant){
  const defaults=defaultTiming(effect,variant);
  const area=effect.areaRadius??effect.variantRadius?.[variant];
  if(area)defaults.areaRadiusPx=area.defaultPx;
  if(variant==='Camouflage')Object.assign(defaults,{mode:'teams',observer:'blue',opacity:ALLY_SMOKE_OPACITY});
  return {...defaults,variant};
}

export function previewFields(effect,variant){
  const fields={};
  if(effect.preparation)fields.castMs=[0,effect.preparation.maxMs??1500];
  if(effect.timing)fields.effectMs=[effect.timing.minMs,effect.timing.maxMs];
  if(effect.castRangePx!==undefined)fields.castRangePx=[32,384];
  const area=effect.areaRadius??effect.variantRadius?.[variant];
  if(area)fields.areaRadiusPx=[area.minPx,area.maxPx];
  if(effect.projectileEnabled!==undefined)fields.projectileEnabled='boolean';
  if(variant==='Camouflage')Object.assign(fields,{mode:['teams','all'],observer:['blue','red'],opacity:[0,1]});
  return fields;
}

function record(value){return value!==null&&typeof value==='object'&&!Array.isArray(value);}

export function validatePreviewSettings(data){
  if(!record(data))return 'Expected effect settings.';
  for(const [id,variants] of Object.entries(data)){
    if((!Object.hasOwn(LAB_EFFECTS,id)&&!SKILL_IDS.includes(id))||!record(variants))return 'Unknown effect: '+id;
    const effect=LAB_EFFECTS[id];
    for(const [variant,values] of Object.entries(variants)){
      if(variant==='status'){
        if(!['approved','testing'].includes(values))return 'Invalid library status.';
        continue;
      }
      if(!effect||!previewVariants(effect).includes(variant)||!record(values))return 'Unknown variant: '+variant;
      const fields=previewFields(effect,variant);
      for(const [key,value] of Object.entries(values)){
        if(!Object.hasOwn(fields,key))return 'Unavailable preview setting: '+key;
        const rule=fields[key];
        const valid=rule==='boolean'?typeof value==='boolean':typeof rule[0]==='string'?rule.includes(value):
          Number.isFinite(value)&&value>=rule[0]&&value<=rule[1];
        if(!valid)return 'Invalid preview setting: '+key;
      }
    }
  }
  return '';
}
