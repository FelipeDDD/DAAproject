import { WorldPrompt } from '../ui/WorldPrompt.js';
import { SheetSequence } from '../vfx/lab/SheetSequence.js';
import { LICH_PHASE_FOUR } from './lichPhaseFour.js';

const lines=[
  "THAT'S IT! I'M DONE WITH THESE RIDICULOUS SUMMONS!",
  'BACK TO THE ONLY SPELL THAT ACTUALLY WORKS...',
  'SKULLS! MORE SKULLS! ALL THE SKULLS!',
];
const recoveryMs=460, characterMs=24, holdMs=2000, gapMs=280;

export function phaseFourSpeech(age,reducedMotion=false) {
  let time=age-recoveryMs;
  for(const [index,line] of lines.entries()){
    const revealMs=reducedMotion?0:line.length*characterMs;
    if(time<revealMs+holdMs)return {
      text:time<0?'':reducedMotion?line:line.slice(0,Math.floor(time/characterMs)+1),
      castAge:index===lines.length-1?time:null, release:revealMs,
    };
    time-=revealMs+holdMs+gapMs;
  }
  return {text:'',done:time>=0};
}

export class LichPhaseFourIntro {
  constructor(scene,lich,reducedMotion) {
    Object.assign(this,{lich,reducedMotion,age:0});
    this.direction=scene.player.x<lich.x?'left':'right';
    this.speech=new WorldPrompt(scene,'',{className:'boss-speech-prompt',clamp:true});
    this.charge=new SheetSequence(scene,[
      {sheet:'pfx-runes',at:0,ms:720,scale:.7,tint:0xaf62ff,fade:true},
      {sheet:'pfx-spawn',at:50,ms:520,scale:.55,tint:0xa9f4f8,fade:true,offset:[0,-22]},
    ],{x:lich.x,y:lich.y},lich,1);
    this.lich.anims.stop();
  }

  update(dt) {
    this.age+=Math.min(dt,50);
    const {lich,direction}=this;
    const frame=phaseFourSpeech(this.age,this.reducedMotion);
    if(this.age<recoveryMs&&!this.reducedMotion){
      lich.setTexture('lich_lord_death_down',5-Math.floor(this.age/(recoveryMs/6)));
    }else if(frame.castAge!=null&&frame.castAge>=0&&frame.castAge<frame.release+400){
      const pose=frame.castAge<frame.release?2:Math.min(5,3+Math.floor((frame.castAge-frame.release)/110));
      lich.anims.stop();
      lich.setTexture('lich_lord_special_'+direction,pose);
      this.charge.update(frame.castAge-frame.release);
    }else{
      lich.play('lich_lord_idle_'+direction,true);
      this.charge.update(-1);
    }
    if(this.speech.root.textContent!==frame.text)this.speech.setText(frame.text);
    this.speech.setPosition(lich.x,lich.y-92).setVisible(Boolean(frame.text));
    return frame.done;
  }

  destroy() { this.speech.destroy(); this.charge.destroy(); }
}

export function phaseFourCombatLine({state,elapsed,config}) {
  if(state==='outro')return "WAIT... I'M OUT OF SKULLS?! HOW IS THAT EVEN POSSIBLE?!";
  if(state==='combat'&&elapsed>=config.batDialogueAt&&elapsed<config.batDialogueAt+config.batDialogueDuration)
    return "OH, AND A FEW BATS WOULDN'T HURT!";
  return '';
}

export class LichPhaseFourDialogue {
  constructor(scene) {
    this.speech=new WorldPrompt(scene,'',{className:'boss-speech-prompt',clamp:true});
  }

  update(phase,lich) {
    const text=phaseFourCombatLine(phase);
    if(this.speech.root.textContent!==text)this.speech.setText(text);
    if(text)this.speech.setPosition(lich.x,lich.y-92);
    if(this.speech.requestedVisible!==Boolean(text))this.speech.setVisible(Boolean(text));
  }

  destroy() { this.speech.destroy(); }
}

// No bat art is present in the project. Draw a two-pose pixel silhouette
// directly, using the same summon sheet as the other Ruins creatures.
export class LichBatView {
  constructor(scene,bat) {
    this.body=scene.add.graphics();
    this.warning=scene.add.graphics();
    this.spawn=new SheetSequence(scene,[
      {sheet:'pfx-spawn',at:0,ms:380,scale:.34,tint:0xb05df0,fade:true},
      {sheet:'smoke',at:20,ms:330,scale:.38,tint:0xaa67d3,fade:true},
    ],bat.enemy,bat.enemy,1);
    this.age=0;
  }

  update(dt,bat) {
    this.age+=dt;
    this.spawn.update(this.age);
    const {x,y,hp}=bat.enemy;
    const {flightHeight,windupMs,emergeMs}=LICH_PHASE_FOUR.bat;
    const lift=flightHeight+Math.round(2*Math.sin(this.age/95));
    const charged=bat.phase==='windup';
    const wing=bat.phase==='dive'?1:Math.floor(this.age/94)%2;
    const tip=wing?-6:4, wrist=wing?-4:1;
    const color=charged?0xcf8ef9:0x9a5dc4;
    const alpha=hp?Math.min(1,this.age/emergeMs):Math.max(0,1-bat.elapsed/bat.deathMs);
    this.body.clear().setPosition(x,y-lift).setDepth(y+1).setAlpha(alpha);
    for (const side of [-1,1]) {
      const points=[[2,-2],[7,wrist-3],[15,tip],[12,3],[8,1],[7,6],[3,3]]
        .map(([px,py])=>({x:px*side,y:py}));
      this.body.fillStyle(0x291733).fillPoints(points,true)
        .lineStyle(2,color).strokePoints(points.slice(0,3));
    }
    this.body.fillStyle(0x482948).fillRect(-3,-5,6,9)
      .fillRect(-3,-7,2,2).fillRect(1,-7,2,2)
      .fillStyle(charged?0xffdda8:0xe9a9fc).fillRect(-2,-3,1,1).fillRect(1,-3,1,1);
    this.warning.clear().setDepth(y+.1);
    if(charged&&hp){
      const {aim}=bat;
      this.warning.lineStyle(2,0xf1ad94,.35+.6*bat.elapsed/windupMs)
        .lineBetween(x,y,aim.x,aim.y).strokeEllipse(aim.x,aim.y,20,11);
    }
  }

  destroy() { this.body.destroy(); this.warning.destroy(); this.spawn.destroy(); }
}
