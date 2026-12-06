// Contours in background-image pixels. The foreground is sampled from the
// existing art at runtime so it stays registered with the painted scenery.
const pillar = [
  [802,813],[811,804],[826,802],[837,807],[845,818],[845,863],
  [855,865],[870,882],[878,891],[876,904],[859,920],[837,924],
  [817,923],[782,905],[783,882],[798,872],[803,859],
];
const ruin = [
  [939,715],[963,711],[965,697],[1015,680],[1068,657],[1082,661],
  [1102,676],[1102,699],[1091,711],[1062,721],[1034,728],[1007,738],
  [970,752],[949,751],[931,743],[924,731],[935,727],
];
const regions = [
  {rect:[778,798,104,132],shape:pillar,depth:923.125},
  {rect:[1166,798,104,132],shape:pillar.map(([x,y])=>[x+388,y]),depth:922.94},
  // The central block runs obliquely; its front edge gets shallower to the east.
  {rect:[920,652,187,106],shape:ruin,slices:5,depth:x=>754-Math.max(0,x-955)*.36},
];

export function createRuinsOcclusion(scene, backdropKey, overlay) {
  const {textures}=scene;
  const backdrop=textures.get(backdropKey);
  const background=backdrop.getSourceImage();
  const foreground=overlay.texture.getSourceImage();
  const objects=[], keys=[];
  const canvas = (id,w,h,source) => {
    const key=scene.mapKey+'-ruins-occlusion-'+id;
    const texture=textures.createCanvas(key,w,h);
    keys.push(key);
    texture.setFilter(source.source[0].scaleMode);
    return texture;
  };
  const add = (texture,x,y,depth) => {
    texture.refresh();
    objects.push(scene.add.image(overlay.x+x,overlay.y+y,texture.key).setOrigin(0).setDepth(depth).setVisible(false));
  };

  const rest=canvas('rest',foreground.width,foreground.height,overlay.texture);
  const context=rest.getContext();
  context.drawImage(foreground,0,0);
  for (const {rect} of regions) context.clearRect(...rect);
  add(rest,0,0,overlay.depth);

  for (const [region,{rect,shape,slices=1,depth}] of regions.entries()) {
    const [left,y,width,height]=rect;
    for (let i=0;i<slices;i++) {
      const offset=Math.floor(i*width/slices);
      const x=left+offset, w=Math.floor((i+1)*width/slices)-offset;
      const texture=canvas(region+'-'+i,w,height,backdrop);
      const clip=texture.getContext();
      clip.beginPath();
      shape.forEach(([px,py],j)=>j?clip.lineTo(px-x,py-y):clip.moveTo(px-x,py-y));
      clip.closePath();
      clip.clip();
      clip.drawImage(background,x,y,w,height,0,0,w,height);
      add(texture,x,y,overlay.y+(slices===1?depth:depth(x+w/2)));
    }
  }
  return {
    setVisible:visible=>objects.forEach(object=>object.setVisible(visible)),
    destroy(){
      objects.forEach(object=>object.destroy());
      keys.forEach(key=>textures.remove(key));
    },
  };
}
