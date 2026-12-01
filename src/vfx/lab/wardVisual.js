import { labSheets } from './sheetCatalog.js';

const tau=Math.PI*2;
const silver=0xd6e5ec,steel=0x78909e,white=0xf5ffff;
const polar=(r,a)=>({x:r*Math.cos(a),y:r*Math.sin(a)});

// Keep the baked highlights/shadows of the authored frames. Recolour the
// sheet once per game (also works with the Canvas renderer).
function silverSprite(scene,name){
  const key='lab-argent-'+name,art=labSheets[name];
  if(!scene.textures.exists(key)){
    const source=scene.textures.get('vfx-lab-sheet-'+name).getSourceImage();
    const canvas=document.createElement('canvas');
    canvas.width=source.width;
    canvas.height=source.height;
    const ctx=canvas.getContext('2d');
    ctx.filter='grayscale(1) brightness(1.35)';
    ctx.drawImage(source,0,0);
    scene.textures.addSpriteSheet(key,canvas,{frameWidth:art.width,frameHeight:art.height,endFrame:art.frameMs.length-1});
  }
  return scene.add.image(0,0,key,0).setDepth(-0.31);
}

function escutcheon(g,r){
  // Embossed shield with a folded rim, flanked by overlapping laurel leaves.
  const shape=[[-.20,-.16],[0,-.23],[.20,-.16],[.17,.06],[.10,.17],[0,.25],[-.10,.17],[-.17,.06]];
  const points=shape.map(([x,y])=>({x:x*r,y:y*r}));
  g.fillStyle(0x344653,.94).fillPoints(points,true).lineStyle(2,silver,.95).strokePoints(points,true)
    .fillStyle(steel,.86).fillPoints([points[1],points[2],points[3],points[5]],true);
  g.lineStyle(2,white,.94).strokePoints([{x:-r*.12,y:0},{x:0,y:-r*.09},{x:r*.12,y:0}])
    .lineStyle(1,silver,.9).lineBetween(0,-r*.09,0,r*.15);
  for(const side of [-1,1]){
    const laurel=[];
    for(let i=0;i<8;i++){
      const angle=.29+i*.19,x=side*r*.53*Math.sin(angle),y=r*.53*Math.cos(angle);
      laurel.push({x,y});
      g.fillStyle(i%2?steel:silver,.88).fillPoints([{x,y},{x:x+side*r*.08,y:y-r*.06},
        {x:x+side*r*.11,y:y-r*.17},{x:x+side*r*.015,y:y-r*.09}],true);
    }
    g.lineStyle(1,silver,.9).strokePoints(laurel);
  }
}

export function createWardVisual(scene,a,variant){
  const orbit=variant==='Satellite Ward',woven=variant==='Argent Lattice';
  const sheet=orbit?'barrier':'pfx-runes';
  const images=Array.from({length:orbit?3:1},()=>silverSprite(scene,sheet));
  const g=scene.add.graphics().setPosition(a.anchor.x,a.anchor.y).setDepth(-.35);
  return {update(){
    const {cast,durationMs,radius}=a.skill;
    const form=Math.max(0,Math.min(1,a.age/cast,(cast+durationMs-a.age)/180));
    const r=radius*(.75+.25*form),phase=a.age/1300;
    g.clear().setAlpha(form).fillStyle(0x657d8e,a.containsPlayer?.() ? .21 : .13).fillCircle(0,0,r)
      .lineStyle(1,silver,.72).strokeCircle(0,0,r);
    if(woven){
      for(let strand=0;strand<3;strand++){
        const points=[];
        for(let i=0;i<=96;i++){
          const angle=tau*i/96;
          points.push(polar(r*(.75+.16*Math.cos(8*angle+strand*tau/3+phase)),angle));
        }
        g.lineStyle(strand===1?2:1,strand===1?steel:silver,.78).strokePoints(points);
      }
    }else if(!orbit)escutcheon(g,r);
    for(let i=0;i<16;i++){
      const t=(a.age/1150+i*.618)%1,angle=i*2.4+(orbit?phase:0);
      const {x,y}=polar(r*(.74+.19*t),angle);
      const light=Math.sin(t*Math.PI)*form;
      g.lineStyle(1,white,light).lineBetween(x-2,y,x+2,y).lineBetween(x,y-3*light,x,y+3*light);
    }
    for(const [i,image] of images.entries()){
      if(orbit){
        const angle=phase+i*tau/3,{x,y}=polar(r*.83,angle);
        for(let j=1;j<=6;j++){
          const tail=polar(r*.83,angle-j*.06);
          g.fillStyle(silver,.6-j*.07).fillCircle(tail.x,tail.y,3-j*.32);
        }
        image.setPosition(a.anchor.x+x,a.anchor.y+y-3).setScale(r/136).setRotation(.22*Math.sin(angle))
          .setFrame(10+Math.round(3*Math.sin(phase*3+i))).setAlpha(form*.92);
      }else{
        const phaseFrame=52+Math.round(9*Math.sin(phase*1.7));
        image.setFrame(phaseFrame).setPosition(a.anchor.x,a.anchor.y-r*.22)
          .setScale(r/(woven?95:58),r/(woven?90:57)).setAlpha(form*(woven?.8:.34));
      }
    }
  },destroy(){g.destroy();for(const image of images)image.destroy();}};
}
