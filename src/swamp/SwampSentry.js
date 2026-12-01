import sheets from '../../tools/vfx-lab/sheets/sentry-pixelfx.json' with {type:'json'};
import { createCombatSpace } from '../maps/footCollision.js';
import { clamp, playerBox, segmentContact } from '../vfx/lab/combatGeometry.js';

export const SWAMP_SENTRY = {
  origin:{x:1038,y:502}, northBankY:444, wakeRadius:175, reach:124, riseMs:2200, warningMs:720,
  scale:.9125,
  fireMs:1350, fadeMs:230, cooldownMs:2100, damage:6, tickMs:360,
  retreatDelayMs:2500, turnDegreesPerSecond:70,
};

const riseKey='pfx-summon-rise', jetKey='pfx-flamethrower';
const mouthHeight=21/.73, jetSourceReach=112, growMs=160;
// The original demon dissolves after 3.5 s. Hold the fully emerged, lit pose instead.
const standingFrame=67;
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);

export function preloadSwampSentry(scene,base){
  for(const [key,{width,height,frameMs}] of Object.entries(sheets)){
    if(!scene.textures.exists(key))scene.load.spritesheet(key,base+'tools/vfx-lab/sheets/'+key+'.png',{
      frameWidth:width,frameHeight:height,endFrame:frameMs.length-1,
    });
  }
}

function anchoredImage(scene,key,{x,y}){
  const {width,height,anchor}=sheets[key];
  return scene.add.image(x,y,key,0).setOrigin(anchor[0]/width,anchor[1]/height).setVisible(false);
}

function sentryCombatSpace(scene){
  // The river polylines also stop foot movement. Skip only the two bank sections
  // facing the sentry so the overhead jet can cross the river into the marked trail.
  const riverBanks=[{left:951,right:1092,top:485,bottom:513},{left:943,right:1185,top:383,bottom:453}];
  const obstacles=scene.collisionLayer.map(obstacle=>obstacle.kind!=='polyline'?obstacle:{
    ...obstacle,
    edges:obstacle.edges.filter(({a,b})=>!riverBanks.some(bank=>[a,b].every(({x,y})=>
      x>=bank.left&&x<=bank.right&&y>=bank.top&&y<=bank.bottom))),
  });
  return createCombatSpace(obstacles,scene.physics.world.bounds);
}

export class SwampSentry {
  constructor(scene,bout,config=SWAMP_SENTRY){
    this.bout=bout;
    this.config=config;
    this.space=sentryCombatSpace(scene);
    const origin=config.origin;
    this.mouth={x:origin.x,y:origin.y-mouthHeight*config.scale};
    this.imp=anchoredImage(scene,riseKey,origin).setScale(config.scale).setDepth(origin.y+1);
    this.rune=anchoredImage(scene,riseKey,origin).setScale(config.scale).setDepth(origin.y+.9);
    this.jet=anchoredImage(scene,jetKey,this.mouth);
    this.charge=scene.add.graphics().setPosition(this.mouth.x,this.mouth.y).setDepth(origin.y+3);
    this.reset();
  }

  reset(){
    this.enter('hidden');
    this.outsideMs=0;
    this.riseProgressMs=0;
    this.angle=undefined;
    this.imp.setVisible(false).setCrop();
    this.rune.setVisible(false);
    this.jet.setVisible(false);
    this.charge.clear();
  }

  enter(state){
    this.state=state;
    this.age=0;
  }

  trackAim(feet,dt){
    const {origin,reach}=this.config;
    const targetAngle=Math.atan2(feet.y-origin.y,feet.x-origin.x);
    this.angle??=targetAngle;
    const difference=targetAngle-this.angle;
    const shortestTurn=Math.atan2(Math.sin(difference),Math.cos(difference));
    const maxTurn=this.config.turnDegreesPerSecond*Math.PI/180*dt/1000;
    this.angle+=clamp(shortestTurn,-maxTurn,maxTurn);
    this.dx=Math.cos(this.angle);
    this.dy=Math.sin(this.angle);
    const end={x:origin.x+this.dx*reach,y:origin.y+this.dy*reach};
    // Sweep the width of the hot core as well as the centre line.
    const hit=this.space.trace(origin,end,8);
    this.length=distance(origin,hit.point);
    this.clipped=hit.blocked;
    this.jet.setRotation(this.angle).setDepth(Math.max(origin.y,hit.point.y)+2);
  }

  seesTrail(feet){
    return feet.y<=this.config.northBankY&&!this.space.trace(this.config.origin,feet).blocked;
  }

  startCharge(feet,range){
    if(range>this.config.reach||!this.seesTrail(feet))return;
    this.trackAim(feet,0);
    this.enter('charging');
    this.drawCharge();
  }

  updateRise(dt,feet,range){
    const {riseMs,wakeRadius}=this.config;
    if(this.state==='sinking'&&range<=wakeRadius&&this.seesTrail(feet))
      this.enter('rising');
    const rising=this.state==='rising';
    this.riseProgressMs=clamp(this.riseProgressMs+(rising?dt:-dt),0,riseMs);
    this.imp.setFrame(Math.floor(standingFrame*this.riseProgressMs/riseMs));
    if(!rising&&this.riseProgressMs===0){
      this.reset();
    }else if(rising&&this.riseProgressMs===riseMs){
      const [x,y]=sheets[riseKey].anchor;
      // Keep the 46x46 horned figure while the original dust and runes dissipate behind it.
      this.imp.setCrop(x-24,y-47,48,47);
      this.rune.setFrame(standingFrame).setVisible(true);
      this.runeAge=0;
      this.enter('guard');
      this.startCharge(feet,range);
    }
  }

  startRetreat(){
    this.jet.setVisible(false);
    this.rune.setVisible(false);
    this.charge.clear();
    this.imp.setCrop();
    this.enter('sinking');
  }

  drawCharge(){
    const t=this.age/this.config.warningMs,g=this.charge;
    g.clear();
    for(let i=0;i<5;i++){
      const a=i*Math.PI*2/5+t*3,r=(1-t)*12+3;
      g.fillStyle(i%2?0xff9638:0xffe6a2,.5+t*.5).fillRect(Math.cos(a)*r,Math.sin(a)*r,2,2);
    }
    g.fillStyle(0xd34721,.45).fillCircle(0,0,3+t*4).fillStyle(0xffde86,.95).fillCircle(0,0,1+t*2);
    for(let d=12;d<this.length*t;d+=12){
      g.fillStyle(0xffae5f,.5).fillCircle(d*this.dx,d*this.dy,1.3);
    }
  }

  drawJet(age,alpha,extension){
    const sheet=sheets[jetKey],scale=this.config.reach/jetSourceReach;
    const length=this.length*extension;
    const cut=this.clipped||extension<1?Math.floor(sheet.anchor[0]+length/scale):sheet.width;
    this.jet.setVisible(true).setAlpha(alpha).setScale(scale,1)
      .setFrame(Math.floor(age/sheet.frameMs[0])%sheet.frameMs.length)
      .setCrop(0,0,cut,sheet.height);
    return length;
  }

  update(dt,player){
    const cfg=this.config,feet=player.body.center;
    const range=distance(feet,cfg.origin);
    this.age+=dt;
    this.outsideMs=range>cfg.wakeRadius?this.outsideMs+dt:0;
    if(this.state!=='hidden'&&this.state!=='sinking'&&this.outsideMs>=cfg.retreatDelayMs){
      this.startRetreat();
      return;
    }
    if(this.rune.visible){
      this.runeAge+=dt;
      const sheet=sheets[riseKey];
      const frame=standingFrame+Math.floor(this.runeAge/sheet.frameMs[0]);
      if(frame<sheet.frameMs.length)this.rune.setFrame(frame);
      else this.rune.setVisible(false);
    }
    switch(this.state){
      case 'hidden':
        if(range<=cfg.wakeRadius&&this.seesTrail(feet)){
          this.imp.setVisible(true).setFrame(0);
          this.enter('rising');
        }
        break;
      case 'rising':
      case 'sinking':
        this.updateRise(dt,feet,range);
        break;
      case 'guard':
        this.startCharge(feet,range);
        break;
      case 'charging':
        if(range>cfg.reach||!this.seesTrail(feet)){
          this.charge.clear();
          this.enter('cooldown');
          break;
        }
        this.trackAim(feet,dt);
        if(this.age<cfg.warningMs){
          this.drawCharge();
          break;
        }
        this.charge.clear();
        this.enter('firing');
        this.nextHit=0;
        this.extension=0;
        break;
      case 'firing': {
        if(range>cfg.reach||feet.y>cfg.northBankY||this.age>=cfg.fireMs){
          this.fadeFrom=this.age;
          this.enter('fading');
          break;
        }
        this.trackAim(feet,dt);
        this.extension=Math.min(1,this.age/growMs);
        const length=this.drawJet(this.age,1,this.extension);
        if(this.age>=this.nextHit&&this.seesTrail(feet)){
          const from=this.mouth;
          const end={x:from.x+this.dx*length,y:from.y+this.dy*length};
          const point=segmentContact(from,end,playerBox(player),2);
          if(point){
            this.bout.hurt(cfg.damage,point);
            this.nextHit=this.age+cfg.tickMs;
          }
        }
        break;
      }
      case 'fading':
        if(this.age>=cfg.fadeMs){
          this.jet.setVisible(false);
          this.enter('cooldown');
        }else if(this.extension>0)this.drawJet(this.fadeFrom+this.age,1-this.age/cfg.fadeMs,this.extension);
        break;
      case 'cooldown':
        if(this.age>=cfg.cooldownMs)this.enter('guard');
        break;
    }
  }

  destroy(){
    this.imp.destroy();
    this.rune.destroy();
    this.jet.destroy();
    this.charge.destroy();
  }
}
