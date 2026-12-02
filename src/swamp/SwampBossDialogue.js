// Durations use the encounter clock, so pausing or restarting cannot leave a speech timer behind.
const question='Wer bist du?';
const questions=question+' Was machst du hier?';
const intro=[
  [question,2000],
  [questions,2000],
  [questions+' Ich wette, du bist auch nur hier, um Pilze zu rauchen!',3000],
  ['',180],
  ["Hier gibt's nichts zu rauchen! ICH bin der Boss in diesem Sumpf, und ich werfe dich raus!",6200],
];
const waves={
  90:'Dachtest du, ich bin allein? Ich hab ein paar Freunde mitgebracht!',
  70:'Das waren nur die Praktikanten! Jetzt lernst du die Profis kennen!',
  35:"JETZT REICHT'S! Ich hol die Nachtschicht!",
};
const combatAside='DU BIST GEFEUERT! ... Moment mal, du arbeitest ja gar nicht hier!';
const reinforcementLine='Das waren nur Subunternehmer! Ich kenne die nicht mal!';
const escapeLine='STRATEGISCHER RÜCKZUG! DAS IST KEINE FLUCHT!';
const negotiation=[
  ['WARTE! GNADE! Können wir nicht wie zivilisierte Leute reden?',5200],
  ['Ich hab eine Wallet voller Bitcoin! Die gehört dir!',4600],
  ['Ich muss sie nur kurz von zu Hause holen...',4000],
];
const pleas=[
  'Ich hab 12 Bitcoin! ... Glaube ich zumindest.',
  'Meine ganze Familie wurde schon geraucht! Und jetzt wollt ihr auch noch mich?',
  "Ich geb dir das Passwort! Ich weiß nur nicht mehr, wo ich's aufgeschrieben hab...",
  'Können wir nicht einfach Tee trinken? ... Moment, nein! Keinen Pilztee!',
  'Ich bin doch nur ein kleiner Pilz mit großen Träumen!',
];
const pleaPauseMs=5000;

export class SwampBossDialogue {
  constructor(){
    this.pending=[];
    this.plea=0;
    this.play('intro',intro);
  }

  get text(){return this.lines?.[this.index][0]??'';}
  get shieldsBoss(){
    return this.mode==='intro'||this.mode==='milestone'||this.escaping&&!this.negotiated||
      this.pending.some(({mode})=>mode==='milestone');
  }

  play(mode,lines){
    this.mode=mode;
    this.lines=lines;
    this.index=0;
    this.remaining=lines[0][1];
  }

  enqueue(mode,lines){
    if(!this.lines||this.mode==='aside')this.play(mode,lines);
    else this.pending.push({mode,lines});
  }

  announceMilestone(mark){
    if(waves[mark])this.enqueue('milestone',[[waves[mark],mark===70?5800:4600]]);
  }

  announceReinforcements(){
    this.enqueue('reinforcement',[[reinforcementLine,4600]]);
  }

  startEscape(){
    this.escaping=true;
    this.enqueue('escape',[[escapeLine,4600]]);
  }

  startNegotiation(){
    if(this.negotiationStarted)return;
    this.negotiationStarted=true;
    this.enqueue('negotiation',negotiation);
  }

  update(dt,playerNearby=false){
    this.remaining-=dt;
    if(this.remaining>0)return;
    if(this.lines){
      if(++this.index<this.lines.length){
        this.remaining=this.lines[this.index][1];
        return;
      }
      if(this.mode==='negotiation')this.negotiated=true;
      const next=this.pending.shift();
      if(next){
        this.play(next.mode,next.lines);
        return;
      }
      this.lines=null;
      this.mode='idle';
      this.remaining=this.negotiated?pleaPauseMs:20000;
    }else if(!this.escaping){
      this.play('aside',[[combatAside,4600]]);
    }else if(this.negotiated&&playerNearby){
      this.play('aside',[[pleas[this.plea],4600]]);
      this.plea=(this.plea+1)%pleas.length;
    }
  }
}
