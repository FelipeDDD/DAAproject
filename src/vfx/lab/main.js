import './lab.css';

// The DEV page is not a production build entry or part of the main game's scene list.
export let game;

if(import.meta.env.DEV){
  const [{default:Phaser},{VFX_LAB_SIZE},{CombatSandboxScene}]=await Promise.all([
    import('phaser'),import('./layout.js'),import('./CombatSandboxScene.js'),
  ]);
  const byId=id=>document.getElementById(id);
  const params=new URLSearchParams(location.search);
  const fromGame=params.get('from')==='game';
  const scene=new CombatSandboxScene({
    ready:()=>{byId('arena-loading').hidden=true;scene.focusArena();},
    start:byId('fight-start'),togglePause:byId('fight-toggle-pause'),pause:byId('fight-pause'),
    boxes:byId('fight-boxes'),status:byId('fight-status'),monster:byId('fight-monster'),
    composition:byId('fight-composition'),cloud:byId('fight-cloud'),cloudOption:byId('fight-cloud-option'),
    bossDebug:byId('fight-boss-debug'),bossPhase:byId('fight-boss-phase'),bossInfo:byId('fight-boss-info'),
    randomized:byId('fight-randomized'),retreat:byId('fight-retreat'),special:byId('fight-special'),
    parryVisual:byId('fight-parry-visual'),
    dummyCount:byId('dummy-count'),itemStatus:byId('item-status'),
    play:byId('play'),resetPreview:byId('reset'),loop:byId('loop'),
    casting:byId('casting'),library:byId('effect-library'),search:byId('effect-search'),
    empty:byId('effect-empty'),
    variant:byId('variant'),variantControl:byId('variant-control'),
    reactions:{dummy:byId('reaction-dummy'),status:byId('reaction-status'),duration:byId('reaction-duration'),
      motion:byId('reaction-motion'),critical:byId('reaction-crit'),apply:byId('reaction-apply'),hit:byId('reaction-hit')},
    showCastRange:byId('cast-range'),camoControls:byId('camo-controls'),mode:byId('camo-mode'),
    observer:byId('observer'),opacity:byId('opacity'),opacityValue:byId('opacity-value'),
    castDuration:byId('cast-duration'),castValue:byId('cast-value'),
    effectDuration:byId('effect-duration'),effectValue:byId('effect-value'),
    castRange:byId('cast-range-px'),rangeValue:byId('cast-range-value'),
    areaControl:byId('area-control'),areaRadius:byId('area-radius'),areaValue:byId('area-value'),
    projectileControl:byId('projectile-control'),projectile:byId('projectile'),
    timingHint:byId('timing-hint'),
  });
  byId('lab').hidden=false;
  byId('unavailable').hidden=true;
  const leave=byId('leave');
  leave.href=import.meta.env.BASE_URL;
  if(fromGame){
    leave.addEventListener('click',event=>{
      event.preventDefault();
      window.close();
      if(!window.closed)location.replace(leave.href);
    });
  }
  game=new Phaser.Game({
    type:Phaser.AUTO,parent:'vfx-canvas',...VFX_LAB_SIZE,
    backgroundColor:'#15191f',pixelArt:true,roundPixels:true,
    scale:{mode:Phaser.Scale.FIT,autoCenter:Phaser.Scale.CENTER_BOTH,autoRound:true},
    physics:{default:'arcade',arcade:{gravity:{x:0,y:0}}},
    scene:[scene],
  });
  window.addEventListener('pagehide',event=>{
    if(!event.persisted)game.destroy(true);
  });
}
