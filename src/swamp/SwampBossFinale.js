import { SheetSequence,preloadLabSheets } from '../vfx/lab/SheetSequence.js';
import { labSheets } from '../vfx/lab/sheetCatalog.js';
import { SOUTH_TRAIL_BARRIER } from './passageBarriers.js';
import Phaser from 'phaser';

const nearest=Phaser.Textures.FilterMode.NEAREST;
const sporeSheet='pfx-spores',gasSheet='pfx-gas',crystalSheet='pfx-prism';
export const TRAIL_CLEAR_MS=960;
export const COLLECT_MS=340;

export function preloadBossFinale(scene,base){
  preloadLabSheets(scene,base,[sporeSheet,gasSheet,crystalSheet,'spark','smoke']);
}

export function createBossFinale(scene,actor,coverTrail){
  const {x,y}=actor.enemy,point={x,y};
  const burst=[
    {sheet:sporeSheet,at:380,ms:820,frames:[.24,.91],scale:.95,offset:[0,-12],fade:true},
    {sheet:'smoke',at:445,ms:790,scale:1.15,tint:0xc38aee,offset:[-12,-6],drift:[-7,-11],fade:true},
    {sheet:'smoke',at:500,ms:745,scale:.88,tint:0xb8ed85,offset:[16,-5],drift:[8,-8],fade:true},
  ];
  const barrier=SOUTH_TRAIL_BARRIER;
  if(coverTrail){
    for(let i=0;i<5;i++){
      const offset=[barrier.x+barrier.width*(i+.5)/5-x,barrier.y+barrier.height-y];
      burst.push({sheet:gasSheet,at:650+25*i,ms:510,scale:.58,offset,fade:true,
        frames:[.10,.62],tint:i%2?0xb6e88a:0xdfb2ef});
      burst.push({sheet:'smoke',at:680+20*i,ms:490,scale:1.25,offset,
        smokePhase:i*.23,tint:i%2?0xd4a5ee:0xafcf83,fade:true});
    }
  }
  const view=new SheetSequence(scene,burst,point,point,nearest);
  return {point,coverTrail,elapsed:0,duration:actor.deathMs,view};
}

export function collectCrystalFx(scene,point){
  return new SheetSequence(scene,[-9,0,9].map((x,i)=>({
    sheet:'spark',at:i*24,ms:COLLECT_MS-i*24,offset:[x,-11],drift:[x,-14],
    scale:i===1?1.5:.85,tint:0xffe6af,fade:true,
  })),point,point,nearest);
}

export function createUltimateCrystal(scene,{x,y}){
  const sheet=labSheets[crystalSheet];
  const image=scene.add.image(0,-5,'vfx-lab-sheet-'+crystalSheet,sheet.poster[0])
    .setOrigin(sheet.anchor[0]/sheet.width,sheet.anchor[1]/sheet.height).setScale(.48);
  const glints=scene.add.graphics();
  const root=scene.add.container(x,y,[glints,image]).setDepth(y+2);
  let age=0;
  function draw(dt){
    age+=dt;
    image.y=-5-2*Math.sin(age/400);
    const flash=Math.max(0,1-age/300);
    glints.clear().fillStyle(0xc396ff,.18+flash*.35).fillEllipse(0,0,24+flash*10,8)
      .fillStyle(0xffedb5,flash*.8).fillCircle(0,-13,4+flash*11);
    for(let i=0;i<4;i++){
      const t=(age/1400+i/4)%1;
      glints.fillStyle(i%2?0xffe6aa:0xceaeff,Math.sin(t*Math.PI)*.9)
        .fillRect(Math.round(Math.sin(i*2.4+t)*14),Math.round(-3-t*24),2,2);
    }
  }
  draw(0);
  return {update:draw,destroy:()=>root.destroy()};
}
