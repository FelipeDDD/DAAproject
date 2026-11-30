import test from 'node:test';
import assert from 'node:assert/strict';
import { handleArenaPauseShortcut } from '../src/vfx/lab/arenaInput.js';

test('Space alternates pause without repeating or stealing keystrokes from editor fields',()=>{
  let paused=false;
  function press(props={}){
    const event={code:'Space',target:{},preventDefault(){this.defaultPrevented=true;},...props};
    handleArenaPauseShortcut(event,()=>{paused=!paused;});
    return event.defaultPrevented;
  }
  assert.equal(press(),true);
  assert.equal(paused,true);
  assert.equal(press({repeat:true}),true);
  assert.equal(paused,true);
  assert.equal(press({target:{closest:()=>true}}),undefined);
  assert.equal(press({target:{isContentEditable:true}}),undefined);
  assert.equal(paused,true);
  assert.equal(press(),true);
  assert.equal(paused,false);
});
