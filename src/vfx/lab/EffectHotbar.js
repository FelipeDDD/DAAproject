import { labSheets as sheets } from './sheetCatalog.js';

const icons={
  'fire-zone':'meteor','fire-ring':'blast','campfire-ground':'ember','spirit-ground':'venom',
  'healing-ground':'blessing','frost-ground':'frost',chain:'bolt',portal:'gate',
  cleaver:'pfx-cleave',flurry:'pfx-ice-daggers',lash:'pfx-whip',drain:'blood-drop',
  'sacred-ground':'blessing','healing-beam':'ray',
};

export function thumbnail(document,name){
  const icon=document.createElement('span');
  if(name==='blood-drop'||name==='windstep-boot'){
    icon.className='slot-art combat-'+name;
    icon.setAttribute('aria-hidden','true');
    return icon;
  }
  const {width,height,frameMs,poster}=sheets[name];
  const [frame,x,y,w,h]=poster;
  const columns=Math.min(8,frameMs.length);
  const scale=Math.min(42/w,32/h,2);
  icon.className='slot-art';
  icon.style.width=w*scale+'px';
  icon.style.height=h*scale+'px';
  const url=import.meta.env.BASE_URL+'tools/vfx-lab/sheets/'+name+'.png';
  icon.style.backgroundImage='url("'+url+'")';
  icon.style.backgroundSize=columns*width*scale+'px auto';
  icon.style.backgroundPosition=-(frame%columns*width+x)*scale+'px '+(-(Math.floor(frame/columns)*height+y)*scale)+'px';
  return icon;
}

export function effectMatches(effect,query){
  return [effect.label,...Object.keys(effect.variants??{})]
    .some(name=>name.toLowerCase().includes(query.trim().toLowerCase()));
}

export function effectThumbnail(document,{id,effect}){
  const art=icons[id]??effect?.icon??effect?.variants?.Original?.find(clip=>clip.sheet)?.sheet;
  return art?thumbnail(document,art):document.createElement('span');
}

// Most playable skills reuse their sequence directly. Fire Ring shares the
// procedural renderer instead, so its relationship is explicit here.
export function libraryItems(effects,skills){
  const items=Object.entries(effects).map(([id,effect])=>({id,effect,label:effect.label}));
  for(const skill of Object.values(skills)){
    const item=items.find(({id,effect})=>effect===skill.effect||(skill.id==='fire-ring'&&id==='fire-ring'));
    if(item)Object.assign(item,{skillId:skill.id,label:skill.name});
    else items.push({id:skill.id,skillId:skill.id,label:skill.name});
  }
  return items;
}

export function mountEffectLibrary({library,search,empty},items,{selectItem,status,signal}){
  const document=library.ownerDocument,filters=document.getElementById('library-filters');
  let selected,filter='all';
  const cards=items.map(item=>{
    const {id,effect,label}=item;
    const button=document.createElement('button');
    button.type='button';
    button.className='effect-slot';
    button.dataset.item=id;
    button.style.setProperty('--accent',effect?.color??'#e7bf88');
    const icon=effectThumbnail(document,item);
    const name=document.createElement('span');
    name.textContent=label;
    button.append(icon,name);
    button.addEventListener('click',()=>{
      selected=item;
      refresh();
      selectItem(item,icon.cloneNode(true));
    },{signal});
    return {item,button};
  });
  function refresh(){
    const query=search.value.trim().toLowerCase();
    for(const {button,item} of cards){
      const matches=item.label.toLowerCase().includes(query)||(item.effect&&effectMatches(item.effect,query));
      button.hidden=!matches||(filter!=='all'&&status(item.id)!==filter);
      button.setAttribute('aria-pressed',String(item===selected));
    }
    empty.hidden=cards.some(({button})=>!button.hidden);
  }
  filters.addEventListener('click',event=>{
    const choice=event.target.closest('[data-filter]');
    if(!choice)return;
    filter=choice.dataset.filter;
    for(const b of filters.children)b.setAttribute('aria-pressed',String(b===choice));
    refresh();
  },{signal});
  library.replaceChildren(...cards.map(({button})=>button));
  search.addEventListener('input',refresh,{signal});
  (cards.find(({item})=>item.skillId==='cleaver')??cards[0]).button.click();
  return {refresh};
}
