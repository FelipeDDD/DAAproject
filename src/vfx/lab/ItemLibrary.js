import { LAB_EFFECTS } from './effects.js';
import { libraryItems,mountEffectLibrary } from './EffectHotbar.js';
import { SKILLS,SLOT_KEYS } from './combatSkills.js';
import { canEquip } from '../../combat/skillCatalogSchema.js';

export function mountItemLibrary(scene,signal){
  const get=id=>document.getElementById(id);
  const equip=get('item-equip'),details=get('skill-details');
  let selected;
  function renderSlots(){
    const id=selected?.skillId;
    equip.replaceChildren();
    if(!selected)return;
    for(const [i,slot] of SLOT_KEYS.entries()){
      if(id&&!canEquip(scene.loadout.catalog,id,i))continue;
      const button=document.createElement('button');
      button.type='button';
      button.dataset.slot=i;
      const assigned=scene.loadout.visualSlots[i]?.id===selected.id;
      button.textContent=id?'Equip '+slot:assigned?'Clear '+slot:'Test on '+slot;
      equip.append(button);
    }
  }
  equip.addEventListener('click',event=>{
    const button=event.target.closest('[data-slot]');
    if(!button)return;
    const slot=Number(button.dataset.slot);
    if(selected.skillId)scene.loadout.equip(selected.skillId,slot);
    else scene.loadout.toggleVisual(selected,slot);
    renderSlots();
  },{signal});
  scene.loadout.hud.addEventListener('loadoutchange',renderSlots,{signal});
  scene.editorState.addEventListener('change',renderSlots,{signal});
  return mountEffectLibrary(scene.controls,libraryItems(LAB_EFFECTS,SKILLS),{
    signal,status:scene.preview.status,selectItem(item,icon){
      selected=item;
      get('selected-name').textContent=item.label;
      get('selected-art').replaceChildren(icon);
      get('visual-name').textContent=!item.skillId?'Visual only':item.effect?'Visual · '+item.effect.label:'';
      scene.preview.select(item.id);
      details.hidden=!item.skillId;
      scene.skillEditor.open(item);
      renderSlots();
    },
  });
}
