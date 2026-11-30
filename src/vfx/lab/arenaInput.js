const movementKeys=new Set(['w','a','s','d','arrowup','arrowdown','arrowleft','arrowright']);

export function handleArenaPauseShortcut(event,toggle){
  if(event.code!=='Space'||event.defaultPrevented||event.isComposing||
    event.ctrlKey||event.altKey||event.metaKey||event.shiftKey||event.target?.isContentEditable||
    event.target?.closest?.('input, select, textarea, button, summary, a, dialog, [role="textbox"]'))return;
  event.preventDefault();
  if(!event.repeat)toggle();
}

// Phaser listens on window. Let native controls keep their keys before events reach it.
export function bindArenaInput(scene,{label,onPointer,onKey,onPause},signal){
  const canvas=scene.game.canvas;
  const document=canvas.ownerDocument;
  const window=document.defaultView;
  const active=()=>scene.sys.isActive();
  const clear=()=>{
    scene.input.keyboard.resetKeys();
    scene.player.setVelocity(0,0);
  };
  const clearActive=()=>{if(active())clear();};
  const focus=()=>{
    if(!active())return;
    if(document.activeElement!==canvas)clear();
    canvas.focus({preventScroll:true});
  };
  canvas.tabIndex=0;
  canvas.setAttribute('aria-label',label);
  clear();
  scene.input.keyboard.disableGlobalCapture();
  canvas.addEventListener('blur',clearActive,{signal});
  window.addEventListener('blur',clearActive,{signal});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)clearActive();},{signal});
  document.addEventListener('keydown',event=>{
    if(!document.hidden&&onPause)handleArenaPauseShortcut(event,onPause);
    if(active()&&movementKeys.has(event.key?.toLowerCase())&&
      (event.target!==canvas||event.repeat||document.hidden))event.stopPropagation();
  },{signal});
  window.addEventListener('keydown',event=>{
    if(!active()||event.target!==canvas)return;
    // Phaser has already handled the arrow press. Keep it from scrolling the page.
    if(event.key?.startsWith('Arrow'))event.preventDefault();
    onKey?.(event);
  },{signal});
  canvas.addEventListener('contextmenu',event=>{if(active())event.preventDefault();},{signal});
  canvas.addEventListener('pointerdown',event=>{
    if(!active()||event.button!==0)return;
    event.preventDefault();
    if(document.activeElement!==canvas){focus();return;}
    onPointer();
  },{signal});
  return focus;
}
