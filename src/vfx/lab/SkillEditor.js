import { SKILL_CATEGORIES,SLOT_KEYS } from '../../combat/skillCatalogSchema.js';
import { BalanceFieldsView,button,element } from './balanceFieldsView.js';

export class SkillEditor{
  constructor(scene,mount,state,saveDialog,signal){
    Object.assign(this,{scene,mount,state});
    this.notices=new Map();
    const action=(text,run)=>button(text,run,signal);
    this.category=element('select');
    this.category.replaceChildren(...Object.entries(SKILL_CATEGORIES).map(([id,label])=>new Option(label,id)));
    const categoryLabel=element('label','Category');
    categoryLabel.append(this.category);
    this.category.addEventListener('change',()=>this.editRules(),{signal});
    const slots=element('fieldset');
    slots.append(element('legend','Allowed slots'));
    this.slots=SLOT_KEYS.map(key=>{
      const input=element('input'),label=element('label',key);
      input.type='checkbox';
      label.prepend(input);
      slots.append(label);
      input.addEventListener('change',()=>this.editRules(),{signal});
      return input;
    });
    const fields=new BalanceFieldsView(state,{compact:true});
    this.fields=fields;
    this.status=element('output');
    this.status.setAttribute('aria-live','polite');
    this.notice=element('p');
    this.notice.setAttribute('role','status');
    const actions=element('div');
    actions.className='lab-button-row';
    this.save=action('Save',()=>{
      const {id,item}=this,visual=scene.preview.settings;
      saveDialog.show(id,message=>this.report(message,item.id),visual.dirty(item.id)?
        {label:item.label,save:()=>visual.save(item.id)}:null);
    });
    this.restore=action('Discard',async()=>{
      const {item,id}=this;
      const results=await Promise.all([
        id?state.restore(id,{quiet:true}):'',
        scene.preview.settings.discard(item.id),
      ]);
      this.report(results.filter(Boolean).join(' '),item.id);
    });
    this.original=action('Defaults',()=>{
      const {item,id}=this;
      if(id)state.resetOriginal(id);
      scene.preview.settings.defaults(item.id);
      this.report('',item.id);
    });
    actions.append(this.save,this.restore,this.original);
    mount.append(categoryLabel,slots,fields.table);
    document.getElementById('skill-source-actions').append(actions,this.status,this.notice);
    state.addEventListener('change',event=>this.update(event.detail.replaceInputs),{signal});
    signal.addEventListener('abort',()=>mount.replaceChildren(),{once:true});
  }

  open(item){
    this.item=item;
    this.id=item.skillId??undefined;
    if(this.id)this.fields.render(['michael',this.id]);
    this.notice.textContent=this.notices.get(item.id)??'';
    this.mount.hidden=false;
    this.update(true);
  }

  report(message,id=this.item.id){
    this.notices.set(id,message);
    if(this.item.id===id)this.notice.textContent=message;
  }

  editRules(){
    this.state.setDraftRule(this.id,{category:this.category.value,slots:SLOT_KEYS.filter((_,i)=>this.slots[i].checked)});
  }

  update(replaceInputs){
    if(!this.item)return;
    const {state,id,item}=this,visual=this.scene.preview.settings;
    const busy=Boolean(state.busy||visual.busy);
    if(id){
      this.fields.update(replaceInputs);
      const rule=state.docs.catalog.draft[id];
      this.category.value=rule.category;
      this.category.disabled=busy;
      for(const [i,input] of this.slots.entries()){
        input.checked=rule.slots.includes(SLOT_KEYS[i]);
        input.disabled=busy;
      }
    }
    const plans=id?state.plans(id):[];
    const pending=id?state.plans(id,'applied'):[];
    const visualDirty=visual.dirty(item.id);
    const dirty=visualDirty||plans.length>0;
    const error=state.error(plans)||state.error(pending);
    const unavailable=(plans.length&&!state.canSave(plans))||(visualDirty&&!visual.canSave);
    this.status.textContent=error||(busy?'Working…':dirty?
      unavailable?visual.loadError||'Saving requires a local Vite connection.':'Unsaved changes.':'');
    this.restore.disabled=busy||!dirty;
    this.original.disabled=busy;
    this.save.disabled=busy||!dirty||Boolean(error)||Boolean(unavailable);
  }
}
