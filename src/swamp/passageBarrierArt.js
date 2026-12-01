import { preloadLabSheets } from '../vfx/lab/SheetSequence.js';
import { labSheets } from '../vfx/lab/sheetCatalog.js';

const ROOTS='pfx-roots';
const ROOTS_TEXTURE='vfx-lab-sheet-'+ROOTS;
const foliage=[0x243127,0x35402a,0x465033,0x5d613c];

export function preloadPassageBarriers(scene,base){
  preloadLabSheets(scene,base,[ROOTS]);
}

export function drawPassageBarrier(scene,{x,y,width,height}){
  const objects=[];
  const vertical=height>width;
  const length=vertical?height:width;
  const clusters=Math.ceil(length/15);
  for(let i=0;i<clusters;i++){
    const along=(i+.5)*length/clusters;
    const cx=vertical?x+width/2:x+along,cy=vertical?y+along:y+height/2;
    const branch=scene.add.graphics().setPosition(cx,cy).setDepth(cy+6);
    objects.push(branch);
    branch.fillStyle(0x171d19,.68).fillEllipse(0,3,vertical?width:29,vertical?26:height);
    for(let n=0;n<11;n++){
      const angle=(i*1.9+n*2.39),spread=3+n%5*2;
      const px=Math.round(Math.cos(angle)*spread),py=Math.round(Math.sin(angle)*spread*.72)-6;
      branch.fillStyle(foliage[n%foliage.length]).fillEllipse(px,py,12-n%3*2,8-n%4);
    }
    for(let n=0;n<4;n++){
      const side=n%2?1:-1,baseY=5-n*3,tipX=side*(11+n%3*2),tipY=baseY-11-n%2*4;
      branch.lineStyle(3,0x2d2720).lineBetween(-tipX*.65,baseY,tipX,tipY)
        .lineStyle(1,0x837551).lineBetween(-tipX*.55,baseY-1,tipX,tipY)
        .fillStyle(0xa2996a).fillTriangle(tipX,tipY,tipX-side*5,tipY+2,tipX-side*4,tipY+5);
    }
    if(i%2===0)objects.push(scene.add.image(cx,cy,ROOTS_TEXTURE,39)
      .setOrigin(56/111,44/61).setScale(.41,.64).setTint(0x848168).setDepth(cy+7));
  }
  return {setVisible:visible=>objects.forEach(object=>object.setVisible(visible))};
}

export function playBarrierSpores(scene,{x,y,width,height}){
  const sheet=labSheets['pfx-spores'];
  const clouds=[.2,.5,.8].map(position=>scene.add.image(x+width*position,y+height/2,'pfx-spores',9)
    .setOrigin(sheet.anchor[0]/sheet.width,sheet.anchor[1]/sheet.height)
    .setDepth(scene.ambushLeafDepth).setTint(0xd0d5a5));
  const tween=scene.tweens.addCounter({
    from:0,to:1,duration:480,
    onUpdate(timer){
      const progress=timer.getValue();
      for(const cloud of clouds){
        cloud.setFrame(9+Math.floor((sheet.frameMs.length-10)*progress))
          .setScale(.48+progress*.45).setAlpha(1-progress);
      }
    },
    onComplete(){for(const cloud of clouds)cloud.destroy();},
  });
  return ()=>{
    tween.remove();
    for(const cloud of clouds)if(cloud.scene)cloud.destroy();
  };
}
