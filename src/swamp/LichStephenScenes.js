import { WorldPrompt } from '../ui/WorldPrompt.js';
import { SheetSequence } from '../vfx/lab/SheetSequence.js';
import { rng, zigzag } from '../vfx/lab/vendor/pixelfx/fx/lightning/_lib.js';
import { summoningSheet, summoningStaffPoint, summoningView } from './LichFirstSummoning.js';
import { reachableStephenPoint, STEPHEN, traceStephen } from './lichStephen.js';
import { drawStephenFlame, StephenDriveEffects, stephenDrivePose } from './StephenDriveEffects.js';

const reaction = '...WHY DOES HIS WHEELCHAIR HAVE ROCKET ENGINES?!';
export const STEPHEN_FAREWELL = [
  'I DID NOT CROSS REALITY FOR THESE GAS PRICES!',
  "I'M OUT OF HERE, BITCHES. BYE!",
];
const violet = 0xb25aff;
const cyan = 0x8feaff;
const unit = value => Math.max(0,Math.min(1,value));
const prompt = scene => new WorldPrompt(scene,'',{className:'boss-speech-prompt',clamp:true});
const dialogueGapMs=1100;
const cues = [
  {text:'HA! THIS SUMMON MIGHT ACTUALLY WORK!',hold:2300,ready:a=>a.hasMoved},
  {text:"I DIDN'T ASK TO BE SUMMONED... BUT I DO APPROVE OF THE ROCKETS.",hold:3100,rider:true,ready:a=>a.hasMoved},
  {text:"AS LONG AS HE DOESN'T RUN ME OVER, THIS SHOULD BE PERFECTLY FINE!",hold:3100,ready:a=>a.dashes>0},
  {text:'OK... THAT WAS A CALIBRATION TEST.',hold:2300,rider:true,ready:a=>a.crashes>0},
];
const objective = {
  text:'WAIT... WHY IS HE STILL CHARGING?! KEEP THAT THING AWAY FROM ME!',
  hold:3100, ready:a=>a.armorRemaining===0,
};
const descentLine = {
  text:"HA! LOOK AT HIM! HE'S PRACTICALLY UNSTOPPABLE!",
  hold:2500, ready:a=>a.armorRemaining<=1,
};
const dangerLine='WAIT... WAIT! WRONG TARGET! WRONG TARGET!';
export const STEPHEN_EXIT = {
  fallMs:2000, settleMs:360, firstLineMs:2700, secondLineMs:2600, driveMs:490,
  cameraInMs:380, cameraDelayMs:620, cameraReturnMs:480,
};

export const STEPHEN_HEIGHTS = [64,80,96];
export const stephenVisual = { height: 80 };
const chairArt = [
  {key:'lich-stephen-chair-320', file:'stephen_phase3_new_320px.png',
    size:320, height:273, pivotX:162, pivotY:296, exhaustX:50, exhaustY:192, upperExhaust:[55,151], filter:0},
  {key:'lich-stephen-chair-192', file:'stephen_phase3_new_192px_crisp.png',
    size:192, height:164, pivotX:97, pivotY:177, exhaustX:30, exhaustY:115, upperExhaust:[33,91]},
  {key:'lich-stephen-chair', file:'stephen_hawking_sprite_160px.png',
    size:160, height:132, pivotX:76, pivotY:148, exhaustX:25, exhaustY:98},
];

export function preloadStephenArt(scene) {
  const art = import.meta.glob('./phase3-art/stephen*.png',
    {eager:true,query:'?url',import:'default'});
  for (const {key,file} of chairArt) {
    const url = art['./phase3-art/'+file];
    if (url && !scene.textures.exists(key)) scene.load.image(key,url);
  }
}

export class StephenChairView {
  constructor(scene) {
    this.scene = scene;
    this.sprite = chairArt.find(({key})=>scene.textures.exists(key));
    if (this.sprite) {
      const {key,size,pivotX,pivotY,filter=1}=this.sprite;
      this.body=scene.add.image(0,0,key).setOrigin(pivotX/size,pivotY/size).setVisible(false);
      this.body.texture.setFilter(filter); // Phaser.Textures.FilterMode: LINEAR = 0, NEAREST = 1.
      this.exhaust=scene.add.graphics();
    } else this.body = scene.add.graphics().setVisible(false);
    this.aim = scene.add.graphics().setDepth(-.4);
    this.armorFeedback=scene.add.text(0,0,'',{
      fontFamily:'Arial',fontSize:'12px',fontStyle:'bold',color:'#ffe2a6',stroke:'#21182e',strokeThickness:3,
    }).setOrigin(.5,0).setVisible(false);
    this.drive = new StephenDriveEffects(scene);
  }

  draw(point, heading, mode, age = 0, target, aimMs, threat=false, strongImpact=false, unstable=false) {
    const {x,y}=point;
    const horizontal=Math.cos(heading);
    if (!this.face || Math.abs(horizontal)>.14) this.face=horizontal<0?-1:1;
    const face=this.face;
    const tilt=Math.sin(heading)*face*.21;
    const now=this.scene.time.now;
    this.tilt=this.tilt==null?tilt:this.tilt+(tilt-this.tilt)*(1-Math.exp(-(now-this.lastDraw)/95));
    this.lastDraw=now;
    if (mode==='cruise' && this.drive.mode==='repair') this.restartAt=now;
    const restart = mode==='cruise' ? .42 * (1-unit((now-(this.restartAt??-Infinity))/240)) : 0;
    const drive = stephenDrivePose(mode,age,restart,aimMs);
    if (unstable && (mode==='aim'||mode==='turbo')) {
      drive.flame*=.86+.25*Math.sin(age*.064);
      drive.flash=Math.max(drive.flash,.17*Math.max(0,Math.sin(age*.09)));
    }
    const drawX=x+drive.x, drawY=y+drive.y, rotation=this.tilt+face*drive.pitch;
    const scale=stephenVisual.height/(this.sprite?.height??33);
    this.body.setPosition(drawX,drawY).setDepth(y).setScale(face*scale,scale).setRotation(rotation).setVisible(true);
    const g=this.sprite?this.exhaust.clear().setPosition(drawX,drawY).setDepth(y-.1)
      .setScale(face*scale,scale).setRotation(rotation).setVisible(true):this.body.clear();
    if (!this.sprite) g.fillStyle(0x12101c,.55).fillEllipse(0,0,33,9)
      .fillStyle(0x15151f).fillCircle(-6,-7,9).fillCircle(11,-3,4)
      .fillStyle(0x738a9f).fillCircle(-6,-7,6).fillCircle(11,-3,2)
      .fillStyle(0x272d43).fillCircle(-6,-7,4).fillRoundedRect(-15,-21,8,14,2)
      .fillStyle(0x627486).fillRoundedRect(-9,-16,23,6,2)
      .fillStyle(0x33394d).fillRoundedRect(-7,-23,10,11,2).fillRect(3,-16,9,4)
      .fillStyle(0xdfb798).fillCircle(-2,-28,5).fillRect(1,-21,5,3)
      .fillStyle(0xa6a7af).fillRect(-6,-32,7,3)
      .fillStyle(0x212632).fillRect(0,-29,3,2)
      .fillStyle(0x8946d0).fillRect(-15,-17,5,4);
    const nozzleX=this.sprite?this.sprite.exhaustX-this.sprite.pivotX:-14;
    const nozzleY=this.sprite?this.sprite.exhaustY-this.sprite.pivotY:-15;
    const upper=this.sprite?.upperExhaust;
    const upperX=upper?upper[0]-this.sprite.pivotX:nozzleX;
    const upperY=upper?upper[1]-this.sprite.pivotY:nozzleY-11/scale;
    const fxScale=this.sprite?3*this.sprite.height/132:1;
    if (!unstable||mode==='repair') {
      drawStephenFlame(g,nozzleX,nozzleY,fxScale,drive);
      if (upper) drawStephenFlame(g,upperX,upperY,fxScale*.83,drive);
    }
    this.aim.clear();
    if (mode==='aim'&&target) {
      this.aim.lineStyle(threat?3:2,threat?0xff796f:0xf2ab59,.78).lineBetween(x,y,target.x,target.y);
      if (threat) this.aim.lineStyle(1,0xffd5aa,.9).strokeCircle(threat.x,threat.y,8);
    }
    const cos=Math.cos(rotation), sin=Math.sin(rotation);
    const port=(localX,localY)=>{
      const px=localX*face*scale, py=localY*scale;
      return {x:drawX+px*cos-py*sin,y:drawY+px*sin+py*cos,depth:y};
    };
    const nozzle=port(nozzleX,nozzleY);
    this.drive.drawJets(point,[nozzle,port(upperX,upperY)],heading,mode,age,drive,now,unstable,
      stephenVisual.height/80);
    this.drive.draw(mode,age,point,nozzle,heading,now,strongImpact,unstable);
  }

  drawArmor(actor) {
    const {x,y}=actor.enemy, count=actor.armorRemaining;
    const now=this.scene.time.now, previous=this.armorRemaining??STEPHEN.armorPlates;
    if (count<previous) {
      const recent=now-(this.armorFlashAt??-Infinity)<320;
      this.armorFlashFrom=recent?this.armorFlashFrom:previous;
      const lost=previous-count;
      this.armorFeedback.setText(count ? `−${lost} ${lost===1?'PLATE':'PLATES'}` : `−${lost} · ARMOR BROKEN`);
      this.drive.emit('spark',{x,y:y-28,depth:y},actor.heading,now,count ? 'armor' : 'impact');
      this.armorFlashAt=now;
    }
    this.armorRemaining=count;
    const age=now-(this.armorFlashAt??-Infinity);
    const flash=1-unit(age/420);
    const labelLife=count?950:1350;
    this.armorFeedback.setPosition(x,y+15+Math.min(age,500)*.013).setDepth(y+1)
      .setAlpha(unit((labelLife-age)/220)).setVisible(age<labelLife);
    for (let i=0;i<STEPHEN.armorPlates;i++) {
      const active=i<count;
      const left=x-STEPHEN.armorPlates*4+i*8;
      const lost=!active&&i<this.armorFlashFrom;
      this.aim.fillStyle(active?0x191732:0x37293b,active?.90:.55)
        .fillRect(left,y+7,6,4)
        .fillStyle(active?0xa9d7ed:0xffbb72,active?.87:flash*.9)
        .fillRect(left,y+7,6,3);
      if (lost&&flash>0) this.aim.fillStyle(0xffdf98,flash)
        .fillRect(left+(i%2?1:-1)*age*.02,y+6-age*.025,3,2);
    }
  }

  clearDrive() {
    this.exhaust?.clear();
    this.drive.clear();
    this.aim.clear();
    this.armorFeedback.setVisible(false);
    this.restartAt=undefined;
  }

  hide() {
    this.body.setVisible(false);
    this.exhaust?.setVisible(false);
    this.clearDrive();
  }

  destroy() {
    this.body.destroy();
    this.exhaust?.destroy();
    this.aim.destroy();
    this.armorFeedback.destroy();
    this.drive.destroy();
  }
}

export function stephenSpawn(scene, lich) {
  const {player,cameras,swampRun}=scene;
  const space=swampRun.bout.space;
  const view=summoningView(cameras.main,player);
  for (const [dx,dy] of [[-45,85],[45,85],[0,105],[-60,112],[60,112],[0,75]]) {
    const point={x:lich.x+dx,y:lich.y+dy};
    if (point.x<view.left+25 || point.x>view.right-25 || point.y<view.top+35 || point.y>view.bottom-18) continue;
    if (Math.hypot(point.x-player.x,point.y-player.y)>=40 && !traceStephen(space,point,point).blocked) return point;
  }
  return reachableStephenPoint(lich,space,75) ?? {x:lich.x,y:lich.y};
}

export class LichStephenSummoning {
  age = 0;
  release = 3600;

  constructor(scene, lich, reducedMotion) {
    Object.assign(this,{scene,lich,reducedMotion});
    this.point=stephenSpawn(scene,lich);
    this.direction=scene.player.x<lich.x?'left':'right';
    this.view=new StephenChairView(scene);
    this.speech=prompt(scene);
    this.floor=scene.add.graphics().setDepth(-.35);
    this.sky=scene.add.graphics().setDepth(lich.y+3);
    this.runes=[1,2,3].map(i=>summoningSheet(scene,'pfx-runes',lich.x,lich.y,-.35+i*.01).setTint(i===2?cyan:violet));
    const view=summoningView(scene.cameras.main,scene.player);
    this.clouds=[-138,-68,12,91,150].map((dx,i)=>summoningSheet(scene,'smoke',lich.x+dx,
      Math.max(view.top+34,lich.y-130)+i%2*14,lich.y-1).setScale(3.4,1.66).setTint(i%2?0xa866ed:0x8155ab));
    this.charge=summoningSheet(scene,'pfx-charge',lich.x,lich.y,lich.y+4)
      .setOrigin(58/104,50/81).setTint(0xca87ff);
    this.burst=new SheetSequence(scene,[
      {sheet:'pfx-spawn',at:0,ms:760,scale:1.55,tint:violet,fade:true},
      {sheet:'smoke',at:85,ms:800,scale:1.4,tint:0xac6bd9,drift:[-36,-15],fade:true},
      {sheet:'pfx-spores',at:40,ms:690,scale:1.16,tint:cyan,fade:true},
    ],this.point,lich,1);
    lich.anims.stop();
  }

  update(dt) {
    const before=this.age;
    this.age+=Math.min(dt,50);
    const {age,release,lich,direction,point}=this;
    const power=unit(age/release);
    const fade=1-unit((age-release)/440);
    if (age>=release && before<release && !this.reducedMotion) {
      this.scene.cameras.main.shake(310,.006);
      this.shook=true;
    }
    const frame=age<release?Math.min(2,Math.floor(age/400)):Math.min(5,3+Math.floor((age-release)/95));
    if (age>=release+380) lich.play('lich_lord_idle_'+direction,true);
    else lich.setTexture('lich_lord_special_'+direction,frame);
    const staff=summoningStaffPoint(lich,direction,frame);
    this.floor.clear();
    this.sky.clear();
    const radius=60+106*power;
    this.runes.forEach((ring,i)=>ring.setVisible(fade>0).setFrame(14+Math.floor(age/(65+i*23))%50)
      .setScale((1.05+i*.61)*(1+.44*power)).setRotation((i%2?-1:1)*age/(1800+i*700))
      .setAlpha(fade*(.38+power*.25)));
    this.floor.lineStyle(2.4,violet,power*fade).strokeEllipse(lich.x,lich.y,2*radius,.88*radius)
      .lineStyle(1.4,cyan,.72*power*fade).strokeEllipse(point.x,point.y,1.28*radius,.52*radius);
    this.charge.setPosition(staff.x,staff.y).setVisible(age<release).setFrame(8+Math.floor(age/55)%18)
      .setScale(.35+1.4*power).setAlpha(.42+.47*power);
    this.clouds.forEach((cloud,i)=>cloud.setVisible(fade>0).setFrame(5+Math.floor(age/(115+i*11))%6)
      .setAlpha(unit(age/860)*fade*(.41+power*.32)));
    if (age>=750 && fade>0) {
      const tick=Math.floor(age/230);
      const strength=fade*power*(1-.72*(age%230)/230);
      for (let i=0;i<3;i++) {
        const cloud=this.clouds[(tick+i*2)%this.clouds.length];
        const target=i===0?staff:i===1?point:{x:lich.x+112*Math.sin(tick),y:lich.y+24};
        const bolt=zigzag(rng(tick*19+i),cloud.x,cloud.y,target.x,target.y,.25,.87,1.24);
        for (const {pts,w} of bolt.paths) {
          const vertices=pts.map(([x,y])=>({x,y}));
          this.sky.lineStyle(6*w,violet,.35*strength).strokePoints(vertices)
            .lineStyle(2*w,i===0?cyan:0xe6b8ff,strength).strokePoints(vertices);
        }
      }
    }
    this.burst.update(age-release);
    if (age>=release+230) this.view.draw(point,0,'idle',age);
    if (age>=release+650) {
      if (!this.speech.requestedVisible) this.speech.setText(reaction).setPosition(lich.x,lich.y-93).setVisible(true);
      else this.speech.update();
    }
    return age>=release+3150;
  }

  takeChair() {
    const view=this.view;
    this.view=null;
    return {view,point:this.point};
  }

  destroy() {
    if (this.shook&&this.age<this.release+310) this.scene.cameras.main.shakeEffect.reset();
    for (const item of [this.view,this.speech,this.floor,this.sky,this.charge,this.burst,...this.runes,...this.clouds]) item?.destroy();
  }
}

export class StephenCombatDialogue {
  constructor(scene) {
    this.speech=prompt(scene);
    this.shown=new Set();
    this.remaining=0;
    this.gap=0;
  }

  update(dt, actor, lich) {
    const elapsed=Math.min(dt,50);
    const danger=actor.phase==='aim' && actor.aimThreat;
    if (danger) {
      this.line=null;
      this.remaining=0;
      this.gap=dialogueGapMs;
      this.show(dangerLine,lich);
      return;
    }
    if (this.line) this.remaining-=elapsed;
    else this.gap=Math.max(0,this.gap-elapsed);
    if (this.line&&this.remaining<=0) {
      this.line=null;
      this.gap=dialogueGapMs;
    }
    if (!this.line && this.gap===0 && (actor.phase==='cruise'||actor.phase==='repair')) {
      this.line=[descentLine,objective,...cues].find(cue=>!this.shown.has(cue)&&cue.ready(actor));
      if (this.line) {
        this.shown.add(this.line);
        this.remaining=this.line.hold;
      }
    }
    if (this.line) this.show(this.line.text,this.line.rider?actor.enemy:lich,this.line.rider?83:92);
    else if (this.speech.requestedVisible) this.speech.setVisible(false);
  }

  show(text, point, offset=92) {
    if (this.speech.root.textContent!==text) this.speech.setText(text);
    this.speech.setPosition(point.x,point.y-offset);
    if (!this.speech.requestedVisible) this.speech.setVisible(true);
  }

  destroy() { this.speech.destroy(); }
}

export class LichStephenDeparture {
  age = 0;
  part = -1;

  constructor(scene, {actor,view}, lich, reducedMotion) {
    this.contact={x:actor.enemy.x,y:actor.enemy.y};
    const side=actor.heading+Math.PI/2;
    const space=actor.bout.space;
    // Let the chair roll aside so its tall sprite doesn't cover the fallen Lich.
    this.source=reachableStephenPoint(this.contact,space,61,side)
      ?? reachableStephenPoint(this.contact,space,42,side) ?? this.contact;
    this.dest=reachableStephenPoint(this.source,space,65,side)
      ?? reachableStephenPoint(this.source,space,30,side) ?? this.source;
    this.heading=Math.atan2(this.dest.y-this.source.y,this.dest.x-this.source.x);
    this.scene=scene;
    this.reducedMotion=reducedMotion;
    const camera=scene.cameras.main;
    this.follow=camera.followOffset.clone();
    const points=[this.contact,this.source,this.dest,lich];
    this.focus={
      x:(Math.min(...points.map(p=>p.x))+Math.max(...points.map(p=>p.x)))/2,
      y:(Math.min(...points.map(p=>p.y))+Math.max(...points.map(p=>p.y)))/2-27,
    };
    this.view=view;
    this.speech=prompt(scene);
    this.portal=summoningSheet(scene,'pfx-spawn',this.dest.x,this.dest.y,this.dest.y+.5).setTint(violet);
    this.burst=new SheetSequence(scene,[
      {sheet:'pfx-spawn',at:0,ms:490,scale:.72,tint:cyan,fade:true},
      {sheet:'pfx-spores',at:0,ms:480,scale:.62,tint:violet,fade:true},
    ],this.dest,this.dest,1);
    this.impact=new SheetSequence(scene,[
      {sheet:'pfx-spawn',at:0,ms:440,scale:.88,tint:violet,fade:true},
      {sheet:'spark',at:0,ms:270,scale:.48,tint:cyan,fade:true},
      {sheet:'smoke',at:65,ms:620,scale:.78,tint:0xad8dcc,drift:[8,-18],fade:true},
    ],{x:lich.x,y:lich.y},lich,1);
    lich.anims.stop();
    lich.setTexture('lich_lord_death_down',5);
    if (!reducedMotion) camera.shake(250,.0034);
  }

  say(part) {
    this.part=part;
    this.speech.setText(STEPHEN_FAREWELL[part]).setPosition(this.source.x,this.source.y-36).setVisible(true);
  }

  update(dt) {
    const {fallMs,settleMs,firstLineMs,secondLineMs,driveMs,cameraInMs,cameraDelayMs,cameraReturnMs}=STEPHEN_EXIT;
    this.age+=Math.min(dt,50);
    this.impact.update(this.age);
    if (this.part<0 && this.age>=fallMs) this.say(0);
    if (this.part===0 && this.age>=fallMs+firstLineMs) this.say(1);
    this.speech.update();
    if (this.launchAt==null && this.part===1 && this.age>=fallMs+firstLineMs+secondLineMs) {
      this.launchAt=this.age;
      this.speech.setVisible(false);
    }
    const drive=this.launchAt==null?0:this.age-this.launchAt;
    const t=unit(drive/driveMs);
    const enter = this.reducedMotion ? 1 : unit(this.age/cameraInMs);
    const depart = unit((drive-cameraDelayMs)/cameraReturnMs);
    const focusWeight=(1-(1-enter)**2)*(1-depart**2*(3-2*depart));
    const {player,cameras}=this.scene;
    cameras.main.setFollowOffset(this.follow.x + (player.x-this.focus.x-this.follow.x)*focusWeight,
      this.follow.y + (player.y-this.focus.y-this.follow.y)*focusWeight);
    this.portal.setVisible(this.part===1).setFrame(10+Math.floor(this.age/55)%13)
      .setScale(.64+.07*Math.sin(this.age/100)).setAlpha(.78);
    if (t<1) {
      const settle=1-(1-unit(this.age/settleMs))**2;
      this.view.draw({
        x:this.contact.x+(this.source.x-this.contact.x)*settle+(this.dest.x-this.source.x)*t*t,
        y:this.contact.y+(this.source.y-this.contact.y)*settle+(this.dest.y-this.source.y)*t*t,
      },this.heading,drive?'turbo':'idle',drive);
    } else {
      this.view.hide();
      this.portal.setVisible(false);
      this.burst.update(drive-driveMs);
    }
    return drive>=Math.max(driveMs+490,cameraDelayMs+cameraReturnMs);
  }

  destroy() {
    const camera=this.scene.cameras.main;
    camera.setFollowOffset(this.follow.x,this.follow.y);
    if (!this.reducedMotion && this.age<250) camera.shakeEffect.reset();
    for (const item of [this.view,this.speech,this.portal,this.burst,this.impact]) item.destroy();
  }
}
