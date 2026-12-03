import { CombatArenaEffects, landingShadow } from '../vfx/lab/CombatArenaEffects.js';
import { labSheets } from '../vfx/lab/sheetCatalog.js';
import sheets from '../../tools/vfx-lab/sheets/combat-pixelfx.json' with {type:'json'};
import { lichClips, skullSheet } from './lichLordArt.js';
import { LICH_COMBAT, skullLaneY } from './lichCombat.js';

// Offsets in world pixels from the feet, following the original 1.5x staff poses.
const swing = {
  right: [19,-24,0], down: [0,-17,90], left: [-18,-29,180], up: [0,-43,-90],
};

function layer(scene, name) {
  const {width,height,anchor}=labSheets[name];
  return scene.add.sprite(0,0,'vfx-lab-sheet-'+name)
    .setOrigin(anchor[0]/width,anchor[1]/height).setVisible(false);
}

export class LichAttackEffects extends CombatArenaEffects {
  constructor(scene) {
    super(scene,'ghost',sheets);
    this.blade=layer(scene,'sweep').setTint(0xdfbaff);
    this.dust=layer(scene,'quake').setTint(0xf0dce8).setDepth(-0.4);
    this.spark=layer(scene,'spark').setTint(0xe4c6ff);
    this.spark.anims.create({key:'contact',frames:scene.anims.generateFrameNumbers('vfx-lab-sheet-spark',{start:0,end:7}),frameRate:40});
    this.spark.on('animationcomplete',()=>this.spark.setVisible(false));
    this.wisps=scene.add.graphics();
    this.skulls=new Map();
  }

  impact(point, depth) {
    this.spark.setPosition(point.x,point.y).setDepth(depth).setScale(1.05)
      .setAlpha(.9).setVisible(true).play('contact');
  }

  draw(actor,deathArea,player) {
    const bolts=actor.shots.filter(shot=>shot.kind==='bolt');
    super.draw(actor,deathArea,player,bolts);
    const scene=this.floor.scene;
    for(const [shot,sprite] of this.skulls){
      if(!actor.finished&&actor.shots.includes(shot))continue;
      sprite.destroy();
      this.skulls.delete(shot);
    }
    for(const shot of actor.shots){
      if(actor.finished||shot.kind!=='skull')continue;
      let sprite=this.skulls.get(shot);
      if(!sprite){
        // The bone face bobs around row 64; the plume extends past the hit circle.
        sprite=scene.add.image(0,0,'lich-flying-skull').setOrigin(.5,64/skullSheet.height).setScale(.48);
        this.skulls.set(shot,sprite);
      }
      sprite.setPosition(shot.x,shot.y).setDepth(shot.y+15).setFlipX(Math.cos(shot.angle)<0)
        .setFrame(Math.floor(shot.elapsed/skullSheet.frameMs[0])%skullSheet.frameMs.length);
    }
    const f=actor.formation;
    if(!actor.attack&&!actor.finished&&f&&f.waves<2&&f.age>=f.waves*f.interval){
      const view=scene.cameras.main.worldView,dir=f.waves===0?1:-1;
      const x=dir===1?Math.max(765,view.left+12):Math.min(1300,view.right-12);
      this.floor.lineStyle(2,0xa9f1d7,.75);
      for(let i=0;i<f.count;i++){
        const y=skullLaneY(f,i);
        this.floor.lineBetween(x,y-4,x+dir*6,y).lineBetween(x+dir*6,y,x,y+4);
      }
    }
    const {attack,land,enemy,elapsed,direction}=actor;
    this.blade.setVisible(false);
    this.dust.setVisible(false);
    const g=this.wisps.clear();
    const shot=bolts[0];
    if(shot){
      // Only draw behind the distance actually flown (also resets on reflection).
      const length=Math.min(19,shot.speed*shot.elapsed/1000);
      const dx=Math.cos(shot.angle),dy=Math.sin(shot.angle);
      g.setDepth(this.accent.depth-.1);
      for(let i=4;i>=1;i--){
        const distance=length*i/4;
        g.fillStyle(i>2?0xa580e2:0xd9b7ff,.63-i*.1)
          .fillCircle(shot.x-dx*distance,shot.y-dy*distance,4.4-i*.75);
      }
    }
    if(land?.kind==='slam'){
      const t=land.elapsed/360;
      if(this.lastLand!==land){
        this.lastLand=land;
        // Keep the ground decal on the clear side of nearby walls and pillars.
        let reach=52;
        for(let i=0;i<16;i++){
          const angle=i*Math.PI/8;
          const end={x:land.x+52*Math.cos(angle),y:land.y+52*Math.sin(angle)};
          const trace=actor.bout.space?.trace(land,end);
          if(trace?.blocked)reach=Math.min(reach,Math.hypot(trace.point.x-land.x,trace.point.y-land.y));
        }
        this.dustScale=reach/52;
      }
      this.dust.setPosition(land.x,land.y).setFrame(6+Math.floor(t*20))
        .setScale(this.dustScale).setAlpha(.75*(1-t)).setVisible(true);
    }
    if(!attack)return;
    const cfg=LICH_COMBAT[attack.kind], clip=lichClips[attack.kind];
    const release=cfg.prepareMs+1000*cfg.releaseFrame/clip.fps;
    if(!attack.released){
      const t=Math.min(1,elapsed/release);
      if(attack.kind==='special'){
        const {hand}=attack,depth=enemy.y+(direction==='up'?-1:1);
        this.showOrb(hand,elapsed,.09+.17*t,.5+.48*t,depth);
        g.setDepth(depth+.1);
        for(let i=0;i<3;i++){
          const angle=i*Math.PI*2/3+t*3.5,r=13-9*t;
          g.fillStyle(0xdac0ff,.45+.35*t).fillCircle(hand.x+r*Math.cos(angle),hand.y+.72*r*Math.sin(angle),1+t*.65);
        }
      }else landingShadow(this.floor,attack.to,t,cfg.radius,actor.spec.accent);
    }else if(attack.kind==='attack'){
      const t=(elapsed-release)/(3000/clip.fps);
      if(t>=0&&t<1&&actor.bout.clearLine(enemy,attack.to)){
        const [x,y,angle]=swing[direction];
        this.blade.setPosition(enemy.x+x,enemy.y+y).setAngle(angle).setFrame(Math.floor(t*10))
          .setScale(.58,.46).setAlpha(.78*(1-t)).setDepth(enemy.y+(direction==='up'?-1:1)).setVisible(true);
      }
    }
  }

  destroy() {
    for(const sprite of this.skulls.values())sprite.destroy();
    this.skulls.clear();
    super.destroy();
    for(const object of [this.blade,this.dust,this.spark,this.wisps])object.destroy();
  }
}
