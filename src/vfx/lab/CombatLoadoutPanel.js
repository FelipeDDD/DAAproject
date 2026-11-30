import { SKILLS,SLOT_KEYS,skillTooltip } from './combatSkills.js';
import catalog from '../../combat/skillCatalog.json' with {type:'json'};
import { canEquip } from '../../combat/skillCatalogSchema.js';
import { LOADOUT_KEY,readLoadout,savePreset,loadPreset,resolveLoadout } from './combatLoadout.js';
import { effectThumbnail,thumbnail } from './EffectHotbar.js';

export class CombatLoadoutPanel{
  constructor(signal){
    const get=id=>document.getElementById('combat-'+id);
    this.casting=get('casting');
    this.hud=get('hud');
    const preset=get('preset'),name=get('preset-name'),message=get('storage-status');
    const compatibility=get('compatibility');
    let storage;
    try{storage=window.localStorage;}catch{/* Use in-memory editing. */}
    this.state=readLoadout(storage);
    this.catalog=catalog;
    this.visualSlots=Array(SLOT_KEYS.length).fill(null);
    const persist=text=>{
      try{
        storage.setItem(LOADOUT_KEY,JSON.stringify(this.state));
        message.textContent=text;
      }catch{message.textContent='Browser storage unavailable. Changes last for this page only.';}
    };
    const showPresets=()=>{
      preset.replaceChildren(...this.state.presets.map((p,i)=>new Option((i+1)+' · '+p.name,String(i))));
      preset.value=String(this.state.selected);
      name.value=this.state.presets[this.state.selected].name;
    };
    const render=()=>{
      this.equipped=resolveLoadout(this.state.slots,this.catalog);
      const changed=SLOT_KEYS.filter((key,i)=>this.equipped[i]!==this.state.slots[i]);
      compatibility.textContent=changed.length?'Slot rules adjusted '+changed.join(', ')+' for this test. Stored choices are kept.':'';
      this.hud.replaceChildren(...this.equipped.map((id,i)=>this.tile(id,SLOT_KEYS[i],this.visualSlots[i])));
    };
    this.applyCatalog=data=>{this.catalog=data;render();};
    this.refreshBalance=render;
    this.equip=(id,slot)=>{
      if(!canEquip(this.catalog,id,slot))return;
      this.state.slots[slot]=id;
      this.visualSlots[slot]=null;
      render();
      persist(SLOT_KEYS[slot]+' equipped.');
    };
    this.toggleVisual=(item,slot)=>{
      this.visualSlots[slot]=this.visualSlots[slot]?.id===item.id?null:item;
      render();
    };
    preset.addEventListener('change',()=>{
      name.value=this.state.presets[Number(preset.value)].name;
      message.textContent='';
    },{signal});
    get('save').addEventListener('click',()=>{
      savePreset(this.state,Number(preset.value),name.value);
      showPresets();persist('Preset saved.');
    },{signal});
    get('load').addEventListener('click',()=>{
      this.visualSlots.fill(null);
      loadPreset(this.state,Number(preset.value));showPresets();render();persist('Preset loaded.');
      this.hud.dispatchEvent(new Event('loadoutchange'));
    },{signal});
    showPresets();this.refreshBalance();
    signal.addEventListener('abort',()=>{
      this.hud.replaceChildren();
    },{once:true});
  }

  tile(id,key,visual){
    const skill=SKILLS[id],el=document.createElement('div');
    el.tabIndex=0;
    el.className='combat-tile';
    if(visual){
      const shortcut=document.createElement('kbd'),label=document.createElement('span');
      shortcut.textContent=key+' · VFX';
      label.textContent=visual.label;
      el.setAttribute('aria-label',key+' · '+visual.label+' · Visual only');
      el.dataset.visual=visual.id;
      el.append(shortcut,effectThumbnail(document,visual),label);
      return el;
    }
    if(id)el.dataset.id=id;
    if(!skill){
      el.classList.add('unavailable');
      const shortcut=document.createElement('kbd');
      shortcut.textContent=key;
      el.append(shortcut,document.createTextNode('Empty slot'));
      return el;
    }
    el.style.setProperty('--accent',skill.effect.color);
    const label=document.createElement('span');
    label.textContent=skill.name;
    const shortcut=document.createElement('kbd');
    shortcut.textContent=key;
    const tip=document.createElement('span');
    tip.className='combat-tip';
    tip.textContent=skillTooltip(skill);
    el.setAttribute('aria-label',(key?key+' · ':'')+tip.textContent);
    tip.setAttribute('aria-hidden','true');
    const icon=thumbnail(document,skill.iconSymbol??skill.icon);
    el.append(shortcut,icon,label,tip);
    const shade=document.createElement('i'),time=document.createElement('b');
    shade.className='cooldown-shade';
    el.append(shade,time);
    return el;
  }

  update(runner){
    const casting=runner.casting;
    let castText=casting?'Casting '+casting.skill.name+' · '+((casting.skill.cast-casting.age)/1000).toFixed(1)+' s':'';
    if(casting?.skill.shape==='healing-channel')castText='Channeling '+casting.skill.name+' · '+
      ((casting.skill.durationMs-casting.age)/1000).toFixed(1)+' s';
    if(runner.bout.defending)castText=runner.bout.parry.blockedDamage?'Healing Parry · Blocked':'Healing Parry · Guarding';
    else if(runner.bout.parry)castText='Healing Parry · Vulnerable';
    if(this.casting.textContent!==castText)this.casting.textContent=castText;
    const bout=runner.bout;
    for(const tile of this.hud.children){
      if(tile.dataset.visual){
        tile.classList.toggle('unavailable',!bout.playerHp);
        continue;
      }
      const id=tile.dataset.id,skill=SKILLS[id],ms=runner.cooldowns.get(id)??0;
      if(!skill)continue;
      const label=ms?(Math.ceil(ms/100)/10).toFixed(1)+'s':'';
      if(tile.lastChild.textContent!==label)tile.lastChild.textContent=label;
      tile.style.setProperty('--cooldown',String(ms/skill.cooldown));
      tile.classList.toggle('just-used',ms>skill.cooldown-200);
      tile.classList.toggle('unavailable',!bout.started||bout.finished||!bout.canCast||Boolean(bout.stunMs||casting||bout.defending));
    }
  }
}
