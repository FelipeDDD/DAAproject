// Fit scaling changes the DOM rectangle, while the camera consumes game pixels.
export function worldPointAt(canvas,camera,clientX,clientY,{outside=false}={}){
  const rect=canvas.getBoundingClientRect();
  if(!rect.width||!rect.height||!Number.isFinite(clientX)||!Number.isFinite(clientY))return null;
  const x=(clientX-rect.left)*canvas.width/rect.width;
  const y=(clientY-rect.top)*canvas.height/rect.height;
  if(!outside&&(x<0||x>canvas.width||y<0||y>canvas.height))return null;
  const point=camera.getWorldPoint(x,y);
  return Number.isFinite(point.x)&&Number.isFinite(point.y)?{x:point.x,y:point.y}:null;
}

export function trackArenaAim(canvas,camera,fallback,{signal}){
  let pointer=null;
  let windowPointer=null;
  let last=fallback;
  const point=()=>pointer&&worldPointAt(canvas,camera,pointer.clientX,pointer.clientY);
  const track=({clientX,clientY})=>{
    pointer={clientX,clientY};
    last=point()??last;
  };
  canvas.addEventListener('pointermove',track,{signal});
  canvas.addEventListener('pointerdown',track,{signal});
  canvas.addEventListener('pointerleave',()=>{
    last=point()??last;
    pointer=null;
  },{signal});
  canvas.ownerDocument?.defaultView?.addEventListener('pointermove',event=>{windowPointer=event;},{signal});
  return {
    capture:()=>({...(point()??last)}),
    captureDirection:()=>{
      const position=pointer??windowPointer;
      const aim=position&&worldPointAt(canvas,camera,position.clientX,position.clientY,{outside:true});
      return {...(aim??last)};
    },
  };
}
