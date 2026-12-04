import { guestCampaign,SwampCampaignSave } from './SwampCampaignSave.js';
import { SWAMP_RUN } from './runConfig.js';

function description(snapshot){
  if(!snapshot)return 'No saved campaign';
  const skills=snapshot.choices.flatMap(choice=>choice?[choice.skill]:[]);
  return [snapshot.hp+' HP',skills.join(', ')||'no skills',snapshot.defeated.length+' bosses / elites defeated',
    snapshot.collected.length+' rewards',snapshot.firedTraps.length+' triggered events',
    ...(snapshot.reachedRuinsPortal?['Forgotten Ruins checkpoint']:[])].join(' · ');
}

function chooseSave(kind,local,current,owner){
  const legacy=kind==='legacy';
  const dialog=document.createElement('dialog');
  const title=document.createElement('h2');
  title.textContent=legacy?'Import the old Swamp campaign?':'Choose the Swamp campaign to keep';
  const message=document.createElement('p');
  message.textContent=legacy?'This tab has a save from before profiles owned their campaigns. Importing it replaces the saved campaign for '+owner+'.':
    'Another session saved a different campaign for '+owner+'. Choose which version to continue.';
  dialog.append(title,message);
  for(const [label,snapshot] of [['This device',local],['Currently saved',current]]){
    const line=document.createElement('p');
    line.textContent=label+' — '+description(snapshot);
    dialog.append(line);
  }
  const result=new Promise((resolve,reject)=>{
    for(const [value,label] of [['local',legacy?'Import this tab’s save':'Keep this device’s changes'],
      ['saved',legacy?'Leave old save for later':'Keep currently saved version']]){
      const button=document.createElement('button');
      button.textContent=label;
      button.onclick=()=>dialog.close(value);
      dialog.append(button);
    }
    dialog.onclose=()=>{
      dialog.remove();
      if(!dialog.returnValue)reject(new Error('Save selection cancelled.'));
      else resolve(dialog.returnValue==='local');
    };
  });
  document.body.append(dialog);
  dialog.showModal();
  return result;
}

export function createCampaignSession(presence,profile,token,notify){
  if(profile&&(!profile.profileId||!token))throw new Error('Missing profile session.');
  const owner=profile?'profile.'+profile.profileId:'guest';
  const source=profile?{
    load:async()=>{
      // The WebSocket client waits for reconnection. Let character selection
      // offer a retry or logout if the initial read cannot complete.
      let timer;
      try{
        return await Promise.race([presence.client.query(presence.api.swampRuns.load,{token}),
          new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error('Swamp save connection timed out.')),10000);})]);
      }finally{clearTimeout(timer);}
    },
    save:draft=>presence.client.mutation(presence.api.swampRuns.save,{...draft,token}),
  }:guestCampaign(localStorage,SWAMP_RUN.storageKey+'.guest');
  return new SwampCampaignSave({owner,source,storage:localStorage,legacy:sessionStorage,notify,
    ...(profile?{}:{delay:400,milestoneDelay:400}),
    decide:(kind,local,current)=>chooseSave(kind,local,current,profile?.profileName??'Guest on this browser')});
}
