import { InventoryHotbar } from '../inventory/InventoryHotbar.js';
import { GameMenuModal, node } from '../ui/GameMenuModal.js';
import { WORLD_INDICATOR_DEPTH } from '../ui/PlayerHealthBar.js';
import { worldToViewport } from '../ui/WorldPrompt.js';
import { SKILLS, skillTooltip } from '../vfx/lab/combatSkills.js';
import { thumbnail } from '../vfx/lab/EffectHotbar.js';
import { SLOT_KEYS } from './runConfig.js';

function skillIcon(doc,skill){
  const image=thumbnail(doc,skill.icon??skill.iconSymbol??'pfx-charge');
  image.setAttribute('aria-hidden','true');
  return image;
}

function lockIcon(doc){
  const svg=doc.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('viewBox','0 0 24 24');
  svg.setAttribute('aria-hidden','true');
  const path=doc.createElementNS('http://www.w3.org/2000/svg','path');
  path.setAttribute('d','M8 11V7a4 4 0 0 1 8 0v4M6 11h12v10H6zM12 14v4');
  svg.append(path);
  return svg;
}

export class SwampSkillHud {
  constructor(scene,onUse,onSwap){
    this.scene=scene;
    this.hotbar=new InventoryHotbar(null,{quickSlotActions:SLOT_KEYS.map((keyLabel,index)=>({
      id:keyLabel,slot:index+1,keyLabel,label:keyLabel,onUse:()=>onUse(index),
    }))});
    this.hotbar.root.classList.add('swamp-skill-hotbar');
    this.hotbar.root.setAttribute('aria-label','Swamp skills');
    this.hotbar.quickGroup.setAttribute('aria-label','LMB, Q, E and R abilities');
    this.presentations=new Map();
    this.previousCooldowns=new Map();
    this.pendingReady=new Set();
    this.indicators=node(document,'div','swamp-indicators');
    this.indicators.hidden=true;
    this.indicators.setAttribute('aria-hidden','true');
    document.getElementById('game-shell').append(this.indicators);
    this.scene.game.events.on('postrender',this.placeIndicators,this);
    this.slots=SLOT_KEYS.map(key=>{
      const {slot}=this.hotbar.actionViews.get(key);
      const mini=node(document,'div','swamp-indicator');
      this.indicators.append(mini);
      for(const element of [slot,mini]){
        element.dataset.swampKey=key;
        element.append(node(document,'span','swamp-ready-glow'));
      }
      if(key==='Q'||key==='E'){
        slot.addEventListener('dragstart',event=>{
          this.draggedKey=key;
          event.dataTransfer.setData('text/plain',key);
          event.dataTransfer.effectAllowed='move';
        });
        slot.addEventListener('dragend',()=>{this.draggedKey=null;});
        slot.addEventListener('dragover',event=>{
          if(!this.draggedKey||this.draggedKey===key||!slot.draggable)return;
          event.preventDefault();
          event.dataTransfer.dropEffect='move';
        });
        slot.addEventListener('drop',event=>{
          if(!this.draggedKey||this.draggedKey===key||!slot.draggable)return;
          event.preventDefault();
          this.draggedKey=null;
          onSwap();
        });
      }
      return {slot,mini};
    });
  }

  update(run,runner,playable,blockReason){
    const player=this.scene.player;
    const visible=run.skillIndicators==='player';
    if(this.showIndicators!==visible){
      this.showIndicators=visible;
      player.setCombatHudVisible(visible);
      if(visible)player.combatHealthBar.setDepth(WORLD_INDICATOR_DEPTH);
      this.indicators.hidden=!visible;
    }
    if(visible){
      if(player.combatHealthBar.current!==run.hp||player.combatHealthBar.max!==run.config.maxHp)
        player.setCombatHealth(run.hp,run.config.maxHp);
      player.updateCombatHudPosition();
    }
    const swappable=run.canSwapMiddleSkills;
    for(const [i,id] of run.equippedSkills.entries()){
      const skill=SKILLS[id],step=run.config.checkpoints[i];
      const key=id??step.id;
      if(!this.presentations.has(key))this.presentations.set(key,skill?{
        name:skill.name,icon:skillIcon(document,skill),tooltip:skillTooltip(skill),locked:false,
      }:{
        name:'Locked',icon:lockIcon(document),tooltip:'Unlock at '+step.label+'.',locked:true,
      });
      const {slot,mini}=this.slots[i];
      const presentation=this.presentations.get(key);
      const remaining=runner.cooldowns.get(id)??0;
      const ready=playable&&runner.canUse(skill);
      const state=!skill?'locked':remaining>0?'cooldown':ready?'ready':'blocked';
      const status=remaining>0?(Math.ceil(remaining/100)/10).toFixed(1)+'s':
        state==='blocked'?blockReason:'';
      this.hotbar.setQuickSlotActionState(SLOT_KEYS[i],{
        enabled:ready,status,presentation,
      });
      if(i===1||i===2)slot.draggable=swappable;
      const progress=remaining>0?Math.max(0,1-remaining/skill.cooldown):Number(Boolean(skill));
      for(const element of [slot,mini]){
        if(element.dataset.rechargeState!==state)element.dataset.rechargeState=state;
        if(element.style.getPropertyValue('--swamp-recharge')!==String(progress))
          element.style.setProperty('--swamp-recharge',progress);
      }
      if(!skill)continue;
      if(this.previousCooldowns.get(id)>0&&remaining===0)this.pendingReady.add(id);
      this.previousCooldowns.set(id,remaining);
      if(remaining>0)this.pendingReady.delete(id);
      if(ready&&this.pendingReady.delete(id)&&!window.matchMedia('(prefers-reduced-motion: reduce)').matches){
        for(const element of [slot,mini]){
          const glow=element.querySelector('.swamp-ready-glow');
          glow.animate([{opacity:1},{opacity:0}],{duration:420,easing:'ease-out'});
        }
      }
    }
  }

  placeIndicators(){
    if(!this.showIndicators)return;
    const {graphics,config}=this.scene.player.combatHealthBar;
    const {x,y,canvas}=worldToViewport(this.scene,graphics.x,graphics.y+config.height+2);
    this.indicators.hidden=x<canvas.left||x>canvas.right||y<canvas.top||y>canvas.bottom;
    if(this.indicators.hidden)return;
    const bounds=this.indicators.parentElement.getBoundingClientRect();
    this.indicators.style.width=(config.width*this.scene.cameras.main.zoomX*canvas.width/this.scene.scale.gameSize.width)+'px';
    this.indicators.style.left=Math.round(x-bounds.left)+'px';
    this.indicators.style.top=Math.round(y-bounds.top)+'px';
  }

  resetRechargeFeedback(){
    this.previousCooldowns.clear();
    this.pendingReady.clear();
    for(const {slot,mini} of this.slots){
      for(const element of [slot,mini])
        for(const animation of element.querySelector('.swamp-ready-glow').getAnimations())animation.cancel();
    }
  }

  destroy(){
    this.scene.game.events.off('postrender',this.placeIndicators,this);
    this.scene.player.setCombatHudVisible(false);
    this.indicators.remove();
    this.hotbar.destroy();
  }
}

export class SwampChoices extends GameMenuModal {
  constructor(scene,run,onChoose,onRestart,onLichPractice){
    super({scene,title:'Swamp abilities',eyebrow:'CHECKPOINT',footerText:'Abilities are equipped for this run.'});
    Object.assign(this,{run,onChoose,onRestart,onLichPractice});
    this.root.classList.add('swamp-choices');
    const back=this.button('← Categories','collections-back',()=>{
      this.category=null;
      this.showOverview();
    });
    this.back.replaceWith(back);
    this.back=back;
    this.checkpointEyebrow=this.header.querySelector('.collections-eyebrow');
    this.checkpointFooter=this.root.querySelector('.collections-footer span');
  }

  show(step){
    if(this.active)return false;
    this.step=step;
    this.category=null;
    this.restart=false;
    this.portalActions=null;
    return this.open();
  }

  showPortal(actions){
    if(this.active)return false;
    this.restart=false;
    this.portalActions=actions;
    return this.open();
  }

  confirmRestart(){
    if(this.active)return false;
    this.restart=true;
    this.portalActions=null;
    return this.open();
  }

  open(){
    if(!super.open())return false;
    this.body.querySelector('button')?.focus();
    return true;
  }

  requestClose(){if(this.restart||this.portalActions)this.close();}

  showOverview(focus=true){
    const dismissible=this.restart||Boolean(this.portalActions);
    this.closeButton.hidden=!dismissible;
    this.footerHint.hidden=!dismissible;
    this.checkpointEyebrow.hidden=dismissible;
    this.checkpointFooter.hidden=dismissible;
    const title=this.header.querySelector('h2');
    this.back.hidden=true;
    this.body.replaceChildren();
    if(this.portalActions){
      title.textContent='Forgotten Ruins';
      this.root.setAttribute('aria-label',title.textContent);
      const actions=node(this.doc,'div','swamp-dialog-actions');
      const {enter,leave}=this.portalActions;
      actions.append(
        this.button('Enter the Forgotten Ruins','swamp-choice-button swamp-choice-primary',()=>{this.close();enter();}),
        this.button('Return to Main Hall','swamp-choice-button',()=>{this.close();leave();}),
      );
      this.body.append(actions);
      return;
    }
    if(this.restart){
      title.textContent='Restart Run?';
      this.root.setAttribute('aria-label',title.textContent);
      const actions=node(this.doc,'div','swamp-dialog-actions');
      actions.append(this.button('Cancel','swamp-choice-button',()=>this.close()),
        this.button('Restart','swamp-choice-button',()=>{this.close();this.onRestart();}));
      this.body.append(node(this.doc,'p','','All current run progress, collected skills and unlocked checkpoints will be lost.'),actions);
      return;
    }

    this.root.setAttribute('aria-label','Swamp abilities');
    const offers=this.run.offers(this.step);
    title.textContent=this.step.label+' · '+SLOT_KEYS[this.step.slot];
    const offer=offers.find(entry=>entry.id===this.category)??(offers.length===1?offers[0]:null);
    this.body.append(node(this.doc,'p','',offer?'Choose an ability from '+offer.label+'.':'Choose a category.'));
    const grid=node(this.doc,'div','swamp-choice-grid');
    this.body.append(grid);
    if(this.onLichPractice&&this.step.slot===0){
      this.body.append(this.button('Teleport to Lich Lord (DEV)','swamp-choice-button',()=>{
        this.close({restoreFocus:false});
        this.onLichPractice();
      }));
    }
    if(!offer){
      for(const entry of offers)grid.append(this.button(entry.label,'swamp-choice-button',()=>{
        this.category=entry.id;this.showOverview();
      }));
    }else{
      this.back.hidden=offers.length<2;
      for(const id of offer.skills){
        const skill=SKILLS[id];
        const card=node(this.doc,'article','swamp-choice-card');
        const heading=node(this.doc,'h3','',skill.name);
        const stats=skillTooltip(skill).split('\n').slice(2).join('\n');
        card.append(skillIcon(this.doc,skill),heading,node(this.doc,'p','',skill.description),
          node(this.doc,'small','swamp-choice-stats',stats),
          this.button('Choose '+skill.name,'swamp-choice-button',()=>this.onChoose(offer.id,id)));
        grid.append(card);
      }
    }
    if(focus)grid.querySelector('button')?.focus();
  }
}
