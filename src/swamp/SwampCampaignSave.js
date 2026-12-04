import { createSessionId } from '../playerIdentity.js';
import { SwampRun } from './SwampRun.js';
import { SWAMP_RUN } from './runConfig.js';
import { continuesCampaign,sameSnapshot,validateSnapshot } from './runSnapshot.js';

const fresh=()=>new SwampRun().snapshot();
const read=(storage,key)=>JSON.parse(storage.getItem(key));
export const CAMPAIGN_SYNC_MS=5*60*1000;
const MILESTONE_SYNC_MS=2000;

export function guestCampaign(storage,key,locks=globalThis.navigator?.locks){
  const load=()=>read(storage,key);
  return {load,save:draft=>{
    const write=()=>{
      const current=load();
      if((current?.revision??0)!==draft.revision||
        current&&!draft.replace&&!continuesCampaign(current.snapshot,draft.snapshot))return {conflict:true};
      const revision=draft.revision+1;
      storage.setItem(key,JSON.stringify({revision,snapshot:draft.snapshot}));
      return {revision};
    };
    return locks?locks.request(key,write):write();
  }};
}

// Each tab journals its own changes before sending. A second tab/device can
// advance the remote revision but cannot overwrite this tab's recovery copy.
export class SwampCampaignSave {
  constructor({owner,source,storage,legacy,decide,notify=()=>{},delay=CAMPAIGN_SYNC_MS,milestoneDelay=MILESTONE_SYNC_MS}){
    Object.assign(this,{source,storage,legacy,decide,notify,delay,milestoneDelay});
    this.prefix=SWAMP_RUN.storageKey+'.'+owner+'.pending.';
    this.key=this.prefix+createSessionId();
  }

  async open(){
    let current=await this.source.load();
    if(current)validateSnapshot(current.snapshot);
    const keys=[];
    for(let i=0;i<this.storage.length;i++){
      const key=this.storage.key(i);
      if(key?.startsWith(this.prefix))keys.push(key);
    }
    for(const key of keys){
      const raw=this.storage.getItem(key);
      if(raw===null)continue;
      const draft=JSON.parse(raw);
      validateSnapshot(draft.snapshot);
      current=await this.recover(current,draft);
      if(this.storage.getItem(key)===raw)this.storage.removeItem(key);
    }
    const raw=this.legacy?.getItem(SWAMP_RUN.storageKey);
    if(raw){
      // Earlier v1 saves predate ambush tracking.
      let snapshot;
      try{snapshot=validateSnapshot({firedTraps:[],...JSON.parse(raw)});}
      catch{this.notify('legacyInvalid');}
      if(snapshot&&(sameSnapshot(snapshot,fresh())||sameSnapshot(snapshot,current?.snapshot))){
        this.legacy.removeItem(SWAMP_RUN.storageKey);
      }else if(snapshot&&await this.decide('legacy',snapshot,current?.snapshot)){
        const draft={revision:current?.revision??0,snapshot,replace:true};
        // The tab-only copy would otherwise disappear if the network failed
        // and the player closed the tab during migration.
        this.storage.setItem(this.key,JSON.stringify(draft));
        this.legacy.removeItem(SWAMP_RUN.storageKey);
        current=await this.recover(current,draft);
        this.storage.removeItem(this.key);
      }
    }
    this.revision=current?.revision??0;
    this.confirmed=this.last=current?.snapshot??fresh();
    this.run=new SwampRun(SWAMP_RUN,this.last);
    return this.run;
  }

  async recover(current,draft){
    while(!sameSnapshot(current?.snapshot??fresh(),draft.snapshot)){
      const revision=current?.revision??0;
      const conflict=revision!==draft.revision||
        current&&!draft.replace&&!continuesCampaign(current.snapshot,draft.snapshot);
      if(conflict&&!await this.decide('conflict',draft.snapshot,current?.snapshot))break;
      const result=await this.source.save({snapshot:draft.snapshot,revision,replace:Boolean(conflict||draft.replace)});
      if(!result.conflict)return {revision:result.revision,snapshot:draft.snapshot};
      current=await this.source.load();
    }
    return current;
  }

  record(snapshot,{restart=false,milestone=false}={}){
    if(!this.run||this.closed||!restart&&sameSnapshot(snapshot,this.last))return;
    this.last=snapshot;
    if(!this.busy&&!this.uncertain&&sameSnapshot(snapshot,this.confirmed)){
      this.clearPending();
      return;
    }
    this.pending={snapshot,revision:this.revision,replace:restart||Boolean(this.pending?.replace)};
    this.urgent=Boolean(this.urgent||restart||milestone);
    this.journal();
    this.schedule();
  }

  journal(){
    try{
      this.storage.setItem(this.key,JSON.stringify(this.pending));
      this.durable=true;
      this.notify(this.conflict?'conflict':'pending');
    }catch{this.durable=false;this.notify('memory');}
  }

  schedule(){
    if(!this.pending||this.busy||this.conflict||this.closed)return;
    const now=Date.now();
    const due=this.retryAt??now+(this.urgent||!this.durable?this.milestoneDelay:this.delay);
    if(this.timer&&this.due<=due)return;
    clearTimeout(this.timer);
    this.due=due;
    this.timer=setTimeout(()=>void this.flush(),Math.max(0,due-now));
  }

  flush(){
    clearTimeout(this.timer);
    this.timer=null;
    if(this.pending&&this.conflict&&!this.durable&&!this.closed)this.journal();
    if(this.closed||this.busy||this.conflict||!this.pending)return this.busy;
    if(!this.uncertain&&sameSnapshot(this.pending.snapshot,this.confirmed)){
      this.clearPending();
      return;
    }
    this.busy=this.send().finally(()=>{
      this.busy=null;
      this.schedule();
    });
    return this.busy;
  }

  async send(){
    const sent=this.pending;
    this.urgent=false;
    this.retryAt=null;
    try{
      this.uncertain=true;
      const result=await this.source.save(sent);
      let revision=result.revision;
      if(result.conflict){
        const remote=await this.source.load();
        if(!sameSnapshot(remote?.snapshot,sent.snapshot)){
          this.conflict=true;
          this.notify(this.durable?'conflict':'memory');
          return;
        }
        revision=remote.revision;
      }
      this.uncertain=false;
      this.revision=revision;
      this.confirmed=sent.snapshot;
      if(this.pending===sent){
        this.clearPending();
      }else{
        this.pending.revision=revision;
        this.journal();
      }
    }catch{
      this.retryAt=Date.now()+Math.max(5000,this.delay);
      if(!this.durable)this.journal();
      this.notify(this.durable?'retry':'memory');
    }
  }

  clearPending(){
    this.pending=null;
    this.urgent=false;
    this.retryAt=null;
    try{this.storage.removeItem(this.key);}catch{/* An acknowledged copy is safe to recover again. */}
    this.notify('');
  }

  close(){
    this.closed=true;
    clearTimeout(this.timer);
  }
}
