import original from '../../combat/balance.original.json' with {type:'json'};
import { boxCenter,playerBox,rayEnd,segmentContact,toward } from './combatGeometry.js';
import { labSheets } from './sheetCatalog.js';
import { handOf } from './precisionDemo.js';
import { drawHealingPulse } from './SheetSequence.js';

const PALETTES={
  'Consecration':[0x347853,0x98e993,0xffe6a1],
  'Astral Garden':[0x365787,0x8cf6cc,0xd9c8ff],
  'Radiant Thread':[0x389869,0x9afbaf,0xf4ffde],
  'Aurora Weave':[0x3a6d9a,0x9c9bff,0xabfff2],
  'Verdant Weave':[0x347a63,0x7be5ab,0xd7ffcd],
};
const DEFAULT_BEAM_VARIANT='Verdant Weave';

const turn=Math.PI*2;
const polar=(r,a)=>({x:r*Math.cos(a),y:r*Math.sin(a)});

function star(g,x,y,size,color,alpha){
  g.fillStyle(color,alpha)
    .fillTriangle(x,y-size,x+size*0.35,y,x,y+size)
    .fillTriangle(x,y-size,x-size*0.35,y,x,y+size)
    .lineStyle(1,color,alpha).lineBetween(x-size*0.7,y,x+size*0.7,y);
}

function drawGroundSeal(g,r,age,astral){
  const [base,rim,light]=PALETTES[astral?'Astral Garden':'Consecration'];
  drawHealingPulse(g,(age%1850)/1850,r,1);
  g.fillStyle(base,0.15).fillCircle(0,0,r)
    .lineStyle(3,rim,0.16).strokeCircle(0,0,r-1)
    .lineStyle(1,light,0.74).strokeCircle(0,0,r);
  for(let i=0;i<8;i++){
    const a=turn*i/8+(astral?age/14000:0);
    const tip=polar(r*0.93,a);
    const pulse=0.72+0.24*Math.sin(age/420+i);
    g.lineStyle(1,rim,0.7).beginPath().arc(0,0,r*0.88,a+0.09,a+0.68).strokePath();
    if(astral){
      const inner=polar(r*(i%2?0.56:0.71),a+0.32);
      const next=polar(r*0.93,a+turn/8);
      g.lineStyle(1,rim,0.32).strokePoints([tip,inner,next]);
      g.fillStyle(rim,pulse).fillCircle(inner.x,inner.y,1.6);
      star(g,tip.x,tip.y,i%2?3:5,light,pulse);
    }else{
      // Paired leaves grow from each gilded node, leaving the centre readable.
      for(const side of [-1,1]){
        const bud=polar(r*0.69,a+side*0.17);
        const leaf=polar(r*0.78,a+side*0.18);
        const vein=polar(r*0.80,a+side*0.07);
        g.fillStyle(rim,0.74).fillPoints([tip,leaf,bud,vein],true)
          .lineStyle(1,light,0.73).lineBetween(tip.x,tip.y,bud.x,bud.y);
      }
      star(g,tip.x,tip.y,4,light,pulse);
    }
  }
}

export function createSacredGroundView(scene,anchor,radius,variant){
  const astral=variant==='Astral Garden';
  const sheet=astral?'pfx-runes':'pfx-bloom';
  const art=labSheets[sheet];
  const g=scene.add.graphics().setPosition(anchor.x,anchor.y).setDepth(-0.45);
  const motif=scene.add.image(anchor.x,anchor.y,'vfx-lab-sheet-'+sheet,0)
    .setOrigin(art.anchor[0]/art.width,art.anchor[1]/art.height)
    .setScale(radius/(astral?95:122)).setDepth(-0.44);
  return {update(age){
    drawGroundSeal(g,radius,age,astral);
    // After the authored opening, hold the luminous frames without restarting the bloom.
    const peak=art.poster[0],frameAge=age/art.frameMs[0];
    const frame=frameAge<peak?frameAge:peak+4*Math.sin((frameAge-peak)/5);
    motif.setFrame(Math.floor(frame)).setAlpha(astral?0.75:0.88);
  },destroy(){motif.destroy();g.destroy();}};
}

// The hit test includes aim tolerance. Bring the painted impact just inside
// the actual body, including for a grazing hit on the padded corner.
export function beamImpactPoint(contact,box){
  const nearest={x:Math.max(box.x,Math.min(contact.x,box.x+box.width)),
    y:Math.max(box.y,Math.min(contact.y,box.y+box.height))};
  return toward(nearest,boxCenter(box),5);
}

export function drawHealingBeam(g,from,end,age,variant,contact,direction){
  variant??=DEFAULT_BEAM_VARIANT;
  const [glow,rim,core]=PALETTES[variant]??PALETTES[DEFAULT_BEAM_VARIANT];
  const dx=end.x-from.x,dy=end.y-from.y;
  const distance=Math.hypot(dx,dy);
  // Show the muzzle flash as a short beam even if contact is at its origin.
  const length=direction&&!contact?Math.max(distance,10):distance;
  const angle=distance||!direction?Math.atan2(dy,dx):Math.atan2(direction.y,direction.x);
  g.clear().setPosition(from.x,from.y).setRotation(angle);
  g.lineStyle(12,glow,0.35).lineBetween(0,0,length,0)
    .lineStyle(5,rim,0.9).lineBetween(0,0,length,0)
    .lineStyle(2,core,0.98).lineBetween(0,0,length,0);
  if(variant==='Aurora Weave'||variant==='Verdant Weave'){
    for(const side of [-1,1]){
      const points=Array.from({length:17},(_,i)=>({
        x:i*length/16,y:side*Math.sin(i*0.74-age/105)*6*Math.sin(i*Math.PI/16),
      }));
      g.lineStyle(2,side>0?rim:core,0.83).strokePoints(points);
    }
  }else{
    // Small highlights flow back toward the hand along the green thread.
    for(let i=0;i<3;i++){
      const t=1-(age/780+i/3)%1,x=t*length;
      g.lineStyle(2,core,0.7*Math.sin(t*Math.PI))
        .lineBetween(Math.max(0,x-5),-2,x,-2);
    }
  }
  const pulse=0.5+0.5*Math.sin(age/140);
  g.fillStyle(glow,0.30).fillCircle(0,0,8+pulse)
    .fillStyle(rim,0.90).fillCircle(0,0,4+pulse)
    .fillStyle(core).fillCircle(0,0,2);
  for(let i=0;i<4;i++){
    const a=age/380+i*turn/4, x=Math.cos(a)*9,y=Math.sin(a)*6;
    g.fillStyle(i%2?rim:core,0.86).fillTriangle(x,y-2,x+2,y+1,x-1,y+2);
  }
  if(contact){
    const pulse=(1+Math.sin(age/95))/2;
    g.fillStyle(glow,0.32).fillCircle(distance,0,9+2*pulse)
      .fillStyle(rim,0.83).fillCircle(distance,0,3+pulse);
    for(let i=0;i<5;i++){
      const t=(age/530+i/5)%1,a=i*turn/5+age/1900;
      const p=polar(5+t*9,a);
      star(g,distance+p.x,p.y,3.4*(1-t)+0.8,i%2?rim:core,1-t);
    }
    star(g,distance,0,6+2*pulse,core,1);
  }
}

const ground=original.michael['sacred-ground'];
const beam=original.michael['healing-beam'];

export const healingSkillEffects={
  'sacred-ground':{
    label:'Sacred Ground',color:'#ffd67a',aim:'pointer',castRangePx:ground.range,aimPreview:true,
    durationMs:ground.durationMs,defaultVariant:'Consecration',variants:{Consecration:[],'Astral Garden':[]},
    create(scene,anchor,_nearest,_player,{settings}={}){
      return createSacredGroundView(scene,anchor,ground.radius,settings?.variant);
    },
  },
  'healing-beam':{
    label:'Healing Beam',color:'#b1e391',aim:'pointer',castRangePx:beam.range,
    durationMs:beam.durationMs,defaultVariant:DEFAULT_BEAM_VARIANT,variants:{'Verdant Weave':[],'Radiant Thread':[],'Aurora Weave':[]},
    create(scene,anchor,_nearest,player,{settings,captureAim}={}){
      const g=scene.add.graphics();
      return {update(ms){
        const hand=handOf(player);
        const end=rayEnd(hand,captureAim?.()??anchor,settings?.castRangePx??beam.range);
        const dummy=scene.selectedDummy;
        const box=dummy&&playerBox(dummy);
        const contact=box&&segmentContact(hand,end,box,beam.rayPadding);
        g.setDepth(Math.max(player.y,contact?dummy.y:player.y)+6);
        drawHealingBeam(g,hand,contact?beamImpactPoint(contact,box):end,ms,settings?.variant,contact);
      },destroy:()=>g.destroy()};
    },
  },
};
