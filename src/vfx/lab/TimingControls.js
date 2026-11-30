import sourceDefaults from './previewSettings.json' with {type:'json'};
import { PREVIEW_ROUTE, PREVIEW_TOKEN } from './previewRoute.js';
import { previewDefaults, previewVariants, validatePreviewSettings } from './previewSettings.js';

export function mountTimingControls(controls,effects,{signal,selected,onStatusChange}){
  const {
    castDuration,castValue,effectDuration,effectValue,castRange,rangeValue,timingHint,
    areaControl,areaRadius,areaValue,projectileControl,projectile,
  }=controls;
  const statusDrafts=new Map(),drafts=new Map(),variantsByEffect=new Map();
  let saved=sourceDefaults,source,busy=false,loadError='',renderedEffect;
  const variantFor=id=>variantsByEffect.get(id)??effects[id]?.defaultVariant??(effects[id]?previewVariants(effects[id])[0]:'Original');
  const draftKey=(id,variant)=>id+' / '+variant;
  const savedFor=(id,variant)=>saved[id]?.[variant]??{};
  const get=id=>{
    const variant=variantFor(id);
    return {...previewDefaults(effects[id],variant),...(drafts.get(draftKey(id,variant))??savedFor(id,variant))};
  };
  const changedVariants=id=>effects[id]?previewVariants(effects[id]).filter(variant=>drafts.has(draftKey(id,variant))):[];
  const dirty=id=>statusDrafts.has(id)||changedVariants(id).length>0;
  const refresh=()=>{render();onStatusChange();};
  const savedStatus=id=>saved[id]?.status==='approved'?'approved':'testing';
  const status=id=>statusDrafts.get(id)??savedStatus(id);
  const render=()=>{
    const id=selected(),effect=effects[id];
    controls.itemStatus.value=status(id);
    controls.itemStatus.disabled=busy;
    const current=effect?get(id):{variant:'Original'};
    const variants=effect?previewVariants(effect):[];
    controls.variantControl.hidden=variants.length<2;
    if(renderedEffect!==id){
      renderedEffect=id;
      controls.variant.replaceChildren(...variants.map(name=>new Option(name,name)));
    }
    document.getElementById('preview-playback').hidden=!effect;
    if(!effect)return;
    controls.variant.value=current.variant;
    controls.casting.labels[0].hidden=!effect.preparation||Boolean(effect.preparation.always);
    controls.showCastRange.labels[0].hidden=effect.castRangePx===undefined;
    castDuration.disabled=!effect.preparation;
    castDuration.hidden=castDuration.labels[0].hidden=castDuration.disabled;
    castDuration.max=Math.max(1500,effect.preparation?.durationMs??0,current.castMs);
    castDuration.value=current.castMs;
    castValue.textContent=effect.preparation?`${current.castMs} ms`:'Unavailable';
    effectDuration.disabled=!effect.timing;
    effectDuration.hidden=effectDuration.labels[0].hidden=effectDuration.disabled;
    if(effect.timing){
      const {minMs,maxMs,stepMs}=effect.timing;
      effectDuration.min=minMs;
      effectDuration.max=maxMs;
      effectDuration.step=stepMs;
      effectDuration.value=current.effectMs;
    }
    effectValue.textContent=`${current.effectMs} ms`;
    castRange.disabled=effect.castRangePx===undefined;
    castRange.hidden=castRange.disabled;
    castRange.labels[0].hidden=castRange.disabled&&!effect.fixedReachPx;
    castRange.value=current.castRangePx??castRange.min;
    rangeValue.textContent=effect.fixedReachPx?`Fixed · ${Math.round(effect.fixedReachPx)} px`:
      current.castRangePx===undefined?'Unavailable':`${current.castRangePx} px`;
    const area=effect.areaRadius??effect.variantRadius?.[current.variant];
    areaControl.hidden=!area;
    areaRadius.disabled=areaControl.hidden;
    if(area){
      const {minPx,maxPx,stepPx}=area;
      areaRadius.min=minPx;
      areaRadius.max=maxPx;
      areaRadius.step=stepPx;
      areaRadius.value=current.areaRadiusPx??area.defaultPx;
      areaValue.textContent=`${areaRadius.value} px`;
    }
    controls.camoControls.hidden=current.variant!=='Camouflage';
    controls.mode.value=current.mode??'teams';
    controls.observer.value=current.observer??'blue';
    controls.observer.disabled=controls.mode.value!=='teams';
    if(current.opacity!==undefined)controls.opacity.value=current.opacity;
    controls.opacityValue.textContent=Math.round(controls.opacity.valueAsNumber*100)+'%';
    projectileControl.hidden=effect.projectileEnabled===undefined;
    projectile.disabled=projectileControl.hidden;
    projectile.checked=current.projectileEnabled??false;
    timingHint.textContent=id==='lash'?'Aim, then press Play to lash. Match the tip to the selected dummy. Green confirms a hit.':
      id==='drain'?'Cast Preparation times the charge. Effect Duration times the four returning orbs. Both apply to the next Lab cast.':
      id==='snare'?'Cast Preparation holds the ground circle before the roots emerge.':
      current.variant==='Camouflage'?'Cast over Sarina, then walk in or out. Observer and opacity change live.':
      current.variant==='Sentry'||current.variant==='Proximity mine'?'Blue is friendly. Red targets trigger the field.':
      effect.clickToCast?'Aim in the arena, then press Play.':
      effect.timing?.hint??'';
  };
  controls.itemStatus.addEventListener('change',()=>{
    const id=selected(),value=controls.itemStatus.value;
    if(value===savedStatus(id))statusDrafts.delete(id);
    else statusDrafts.set(id,value);
    refresh();
  },{signal});
  window.addEventListener('beforeunload',event=>{
    if(drafts.size||statusDrafts.size){event.preventDefault();event.returnValue=true;}
  },{signal});
  const writeDraft=(id,variant,values)=>{
    const key=draftKey(id,variant);
    const baseline=savedFor(id,variant);
    const keys=new Set([...Object.keys(values),...Object.keys(baseline)]);
    if([...keys].every(field=>Object.is(values[field],baseline[field])))drafts.delete(key);
    else drafts.set(key,values);
  };
  const set=(field,value)=>{
    if(busy)return;
    const id=selected(),variant=variantFor(id),values={...(drafts.get(draftKey(id,variant))??savedFor(id,variant))};
    if(value===previewDefaults(effects[id],variant)[field])delete values[field];
    else values[field]=value;
    writeDraft(id,variant,values);
    refresh();
  };
  castDuration.addEventListener('input',()=>set('castMs',castDuration.valueAsNumber),{signal});
  effectDuration.addEventListener('input',()=>set('effectMs',effectDuration.valueAsNumber),{signal});
  castRange.addEventListener('input',()=>set('castRangePx',castRange.valueAsNumber),{signal});
  areaRadius.addEventListener('input',()=>set('areaRadiusPx',areaRadius.valueAsNumber),{signal});
  for(const id of ['mode','observer'])controls[id].addEventListener('change',()=>set(id,controls[id].value),{signal});
  controls.opacity.addEventListener('input',()=>set('opacity',controls.opacity.valueAsNumber),{signal});
  projectile.addEventListener('change',()=>set('projectileEnabled',projectile.checked),{signal});
  controls.variant.addEventListener('change',()=>{
    variantsByEffect.set(selected(),controls.variant.value);
    render();
  },{signal});
  async function request(data){
    const response=await fetch(PREVIEW_ROUTE,{method:data?'PUT':'GET',cache:'no-store',signal,
      headers:data?{'Content-Type':'application/json',[PREVIEW_TOKEN]:source.token}:undefined,
      body:data?JSON.stringify({data,revision:source.revision}):undefined,
    });
    if(!response.headers.get('content-type')?.includes('application/json'))throw new Error('Local save is unavailable.');
    const result=await response.json();
    if(!response.ok)throw new Error(result.error??'HTTP '+response.status);
    const error=validatePreviewSettings(result.data);
    if(error)throw new Error(error);
    source=result;
    saved=result.data;
  }
  async function save(id){
    if(!source||busy||!dirty(id))return '';
    const data=structuredClone(saved),entry={...data[id]};
    const variants=changedVariants(id);
    for(const variant of variants){
      const values=drafts.get(draftKey(id,variant));
      if(Object.keys(values).length)entry[variant]=values;
      else delete entry[variant];
    }
    if(statusDrafts.has(id))entry.status=statusDrafts.get(id);
    if(Object.keys(entry).length)data[id]=entry;
    else delete data[id];
    busy=true;
    refresh();
    try{
      await request(data);
      clearDrafts(id);
      return 'Saved previewSettings.json.';
    }catch(error){
      return 'Could not save previewSettings.json. '+error.message;
    }finally{
      busy=false;
      if(!signal.aborted)refresh();
    }
  }

  function clearDrafts(id){
    for(const variant of changedVariants(id))drafts.delete(draftKey(id,variant));
    statusDrafts.delete(id);
  }

  async function load(){
    busy=true;
    try{await request();}
    catch(error){loadError=error.message;}
    finally{
      busy=false;
      if(!signal.aborted)refresh();
    }
  }

  async function discard(id){
    if(busy||!dirty(id))return '';
    busy=true;
    refresh();
    try{
      if(source)await request();
      clearDrafts(id);
      return '';
    }catch(error){
      return 'Could not restore previewSettings.json. '+error.message;
    }finally{
      busy=false;
      if(!signal.aborted)refresh();
    }
  }

  render();
  if(['localhost','127.0.0.1','[::1]'].includes(location.hostname))void load();
  return {
    get,render,status,dirty,save,
    get busy(){return busy;},
    get canSave(){return Boolean(source);},
    get loadError(){return loadError;},
    discard,
    defaults(id){
      if(effects[id]){
        for(const variant of previewVariants(effects[id]))writeDraft(id,variant,{});
        variantsByEffect.delete(id);
      }
      refresh();
    },
  };
}
