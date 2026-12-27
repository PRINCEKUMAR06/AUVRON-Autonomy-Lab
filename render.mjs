import {T,V,color,mix,canvasMap,solid,flat,lit,group,mesh,box,surface,makeEnvironment,shadow,panel} from './geometry.mjs';
import {road,clamp,delta,mod,ease,angle,prng,titles,vulnerable,TAU,PI,RAD,OUTER,INNER} from './sim.mjs';
import {MovingWorld} from './vehicle.mjs';
import {scanner} from './scan.mjs';
import {makeWorld} from './world.mjs';
const CAMS=['Chase','Orbit','Hood','Overhead','Front','LiDAR'];
function guidePath(scene){
 const root=group(scene);
 const segs=63;
 function path(color,opacity,a,b){
  const m=flat(color,{transparent:true,opacity,depthWrite:false,side:T.DoubleSide});
  let o=surface(root,m,1,segs,(u,v)=>[u,0,v]);o.castShadow=false;o.frustumCulled=false;
  o.renderOrder=2;
  return {pos:o.geometry.attributes.position,m,a,b}
 }
 let curves=[path(0x12dfc4,.193,-1.17,1.17),path(0x4affdb,.82,-1.19,-1.131),path(0x4affdb,.82,1.131,1.19)];
 let destMark=group(scene);
 const cross=flat(0x68ffdb,{transparent:true,opacity:.88,depthWrite:false});
 const halo=flat(0x6be9d1,{transparent:true,opacity:.184,depthWrite:false});
 for(let d of [3.05,6.75]){
  box(destMark,halo,3.27,.023,4.906,d,.058,0,false);
  for(let x of [-1,1])box(destMark,cross,3.27,.023,.079,d,.063,x*2.42,false)
 }
 let mat=flat(0x7dffed,{transparent:true,opacity:.83,depthWrite:false});
 let arrows=[];
 for(let j=0;j<12;j++){
  let g=group(root);arrows.push(g);
  for(let sign of [-1,1])box(g,mat,.74,.008,.191,.311*sign,0,0,false).rotation.y=-sign*.507
 }
 return function(sim,on){
  destMark.visible=!!sim.destination&&sim.remaining<92&&on;
  if(destMark.visible){
   let s=road(sim.destination.s);destMark.position.set(s.x,0,s.z);destMark.rotation.y=-s.a
  }
  root.visible=sim.autopilot&&on&&!sim.collision;
  if(!root.visible)return;
  let dist=clamp(sim.focus&&sim.focus.alert?sim.focus.gap+1.8:sim.action.includes('light')||sim.action.includes('green')?sim.nextLight.gap-4:sim.climate.sight*.58,3,62);
  dist=Math.min(dist,sim.remaining+2.2);
  let alert=sim.aeb||sim.emergency||sim.focus?.alert;
  curves.forEach(({m},idx)=>m.color.set(alert?0xffab43:idx?0x46ffdb:0x0ddbc0));mat.color.set(alert?0xffde9f:0xb3fff3);
  function loc(d,x=0){
   let adj=d/(1-road(sim.s+d*.5).k*sim.d);
   return road(sim.s+adj,mix(sim.d,sim.desired(d),ease(d/5))+x)
  }
  for(let j=0;j<=segs;j++){
   let d=dist*j/segs;
   let p=loc(d);
   for(let curve of curves){
    for(let f=0;f<2;f++){
     let x=f?curve.b:curve.a;
     curve.pos.setXYZ(j*2+f,p.x+p.cs*x,.049,p.z+p.sn*x)
    }
   }
  }
  curves.forEach(c=>c.pos.needsUpdate=true);
  arrows.forEach((g,j)=>{
   let d=j*5.19+3.36+mod(sim.time*1.55,5.19);
   let p=loc(d);g.visible=d<dist;
   g.position.set(p.x,.058,p.z);g.rotation.y=-p.a-Math.atan2(sim.desired(d+.5)-sim.desired(d-.5),1);
  })
 }
}
function rain(scene){
 let buf=new Float32Array(2*3*1500),geo=new T.BufferGeometry(),rng=prng(5443);
 geo.setAttribute('position',new T.BufferAttribute(buf,3));
 let lines=new T.LineSegments(geo,new T.LineBasicMaterial({transparent:true,opacity:.244,color:0xcde7ff,depthWrite:false}));
 lines.frustumCulled=false;scene.add(lines);
 let drops=Array.from({length:1500},()=>[rng()*28-14,rng()*16,rng()*34-17,rng()+.4]);
 return (sim,cam,scan)=>{
  lines.visible=!scan&&sim.env==='rain';if(!lines.visible)return;
  lines.position.copy(cam.position);
  for(let j=0;j<drops.length;j++){
   let [x,y,z,f]=drops[j];y=mod(y-sim.time*12*f,16)-6;
   buf.set([x,y,z,x+.077,y-.52*f,z+.041],j*6)
  }
  geo.attributes.position.needsUpdate=true
 }
}
function createRender(canvas,overlay){
 T.ColorManagement.enabled=true;
 const renderer=new T.WebGLRenderer({canvas,alpha:false,antialias:true,powerPreference:'high-performance',preserveDrawingBuffer:false});
 renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
 renderer.outputColorSpace=T.SRGBColorSpace;
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(46,1,.093,539);
 scene.environment=makeEnvironment();
 let world=makeWorld(scene);
 const town=group();town.add(...scene.children.slice());scene.add(town);
 const lidar=scanner(scene),moving=new MovingWorld(scene),guides=guidePath(scene),weather=rain(scene);
 renderer.setClearColor(0x06111c);const scanFog=new T.FogExp2(0x06111c,.011);
 const headlamps=new T.SpotLight(0xe2f4ff,0,58,.52,.52,1.13);
 scene.add(headlamps,headlamps.target);
 const state={mode:0,orbit:-.79,pitch:.29,zoom:1,sensors:true,path:true,quality:1};
 const ctx=overlay.getContext('2d');let w,h;
 function resize(){
  w=canvas.clientWidth;h=canvas.clientHeight;
  let factor=Math.min(devicePixelRatio,1.61,Math.sqrt(2870000/(w*h)));
  renderer.setPixelRatio(factor*state.quality);renderer.setSize(w,h,false);
  overlay.width=Math.round(w*factor);overlay.height=Math.round(h*factor);ctx.setTransform(factor,0,0,factor,0,0);
  camera.aspect=w/h;camera.updateProjectionMatrix()
 }
 resize();
 function pose(sim){
  let r=road(sim.s,sim.d),a=r.a+sim.heading*.72,fov=46,back=8.41*state.zoom,loft=2.971*state.zoom,tilt=.184;
  let offset=-1.077;
  if(state.mode===1){a+=state.orbit;back=Math.cos(state.pitch)*8.07*state.zoom;loft=.77+Math.sin(state.pitch)*8.07*state.zoom;tilt=state.pitch-.074;offset=0}
  if(state.mode===2){back=-.62;loft=1.426;tilt=.066;fov=66;offset=0;a=r.a+sim.heading}
  if(state.mode===5){back=11.43*state.zoom;loft=8.65*state.zoom;tilt=.41;fov=60;offset=0}
  if(state.mode===3){back=8.2;loft=24.2*state.zoom;tilt=1.026;fov=53;offset=0}
  if(state.mode===4){back=8.84*state.zoom;loft=2.01;tilt=.098;a+=PI;offset=.375}
  if(state.mode===0||state.mode===4){
   if(w/h<1.06){back*=1.24;loft*=1.25;fov=53;tilt=.165;offset*=.58}
   tilt=Math.atan2(loft-.803,back)-.105
  }
  let sn=Math.sin(a),cs=Math.cos(a);
  camera.position.set(r.x-sn*back+cs*offset,loft,r.z+cs*back+sn*offset);
  camera.rotation.order='YXZ';camera.rotation.y=-a+Math.atan2(offset,back||1);camera.rotation.x=-tilt;
  if(state.mode===2)camera.rotation.y=-a;
  if(camera.fov!==fov){camera.fov=fov;camera.updateProjectionMatrix()}
  camera.updateMatrixWorld();
  headlamps.intensity=sim.env==='night'?125:sim.env==='rain'?32:0;
  headlamps.position.set(r.x+2.49*r.sn,.868,r.z-2.49*r.cs);
  let goal=road(sim.s+14,sim.d);headlamps.target.position.set(goal.x,.04,goal.z);
 }
 const scratch=V();
 function screen(x,y,z){
  scratch.set(x,y,z);scratch.project(camera);
  return [(scratch.x+1)*w*.5,(1-scratch.y)*h*.5,scratch.z]
 }
 function outline(o){
  let r=road(o.s,o.d);
  if(o.vd&&!o.walk){let a=r.a+Math.atan2(o.vd,Math.max(1,o.v));r.cs=Math.cos(a);r.sn=Math.sin(a)}
  let x0=1e6,y0=1e6,x1=-1e6,y1=-1e6;
  for(let ix of [-1,1])for(let iz of [-1,1])for(let iy of [0,1]){
   const dx=ix*o.w*.5,dz=iz*o.len*.5;
   let [x,y,z]=screen(r.x+r.cs*dx+r.sn*dz,o.h*iy+(o.sidewalk?.166:.012),r.z+r.sn*dx-r.cs*dz);
   if(z>1||z<0)return null;
   x0=Math.min(x0,x);y0=Math.min(y0,y);x1=Math.max(x1,x);y1=Math.max(y1,y)
  }
  if(x1<18||x0>w-18||y1<86||y0>h*.84||x1-x0>w*.4)return null;
  return [x0-4,y0-4,x1+4,y1+3]
 }
 function tracks(sim){
  ctx.clearRect(0,0,w,h);if(!state.sensors)return;
  let labels=[],tally=0;
  let arr=sim.tracks.slice().sort((a,b)=>((b===sim.focus)*250+b.alert*100-b.range)-((a===sim.focus)*250+a.alert*100-a.range));
  for(let tr of arr){
   let o=tr.o;
   if(tr.range>(o.special?64:47)||tr.ds< -2&&state.mode===0||o.d<0&&tr.range>26||state.mode!==3&&tr.range<3.1)continue;
   let rect=outline(o);if(!rect)continue;
   let [x0,y0,x1,y1]=rect;
   if(o.sidewalk&&(tr.range>29||labels.some(l=>l[5]==='ped'&&Math.abs(l[4]-(x0+x1)/2)<74)))continue;
   if(tally>=5)break;
   let col=tr.alert||vulnerable(o)||['box','cone','block'].includes(o.type)?'#ffce74':'#5df8e4';
   let l=clamp(Math.min(x1-x0,y1-y0)*.24,4,12);
   let center=(x0+x1)/2;
   if(labels.some(([x,y,b,v,q])=>q&&Math.abs(center-q)<22&&Math.abs(y0-(v+6))<24))continue;
   ctx.strokeStyle=col;ctx.lineWidth=1;ctx.globalAlpha=.41;
   ctx.strokeRect(x0,y0,x1-x0,y1-y0);ctx.globalAlpha=1;
   ctx.beginPath();
   for(let x of [x0,x1])for(let y of [y0,y1]){
    ctx.moveTo(x+(x===x0?l:-l),y);ctx.lineTo(x,y);ctx.lineTo(x,y+(y===y0?l:-l))
   }
   ctx.lineWidth=1.95;ctx.stroke();
   tally++;
   let name=titles[o.type],dist=Math.round(tr.range)+' m';
   let size=w<730?10:11.5,short=tr.range>38&&o!==sim.focus?.o&&!o.special||w<630;
   ctx.font='600 '+size+'px Inter, Arial';
   let width=short?ctx.measureText(dist).width+24:ctx.measureText(name+'  '+dist).width+29;
   let x=clamp(center-width/2,8,w-width-8),y=y0-32;
   const overlap=()=>labels.some(([ax,ay,b,v])=>ax<x+width+3&&b>x-3&&ay<y+25&&v>y-4);
   for(let k=0;k<3&&overlap();k++)y-=27;
   if(y<(w<640?101:78)||overlap()||labels.length>3||w<700&&labels.length>=2)continue;
   if(y<y0-34){
    ctx.globalAlpha=.63;ctx.beginPath();ctx.moveTo(center,y0);ctx.lineTo(center,y+22);ctx.stroke();ctx.globalAlpha=1
   }
   ctx.fillStyle='rgba(9,21,26,.86)';ctx.beginPath();ctx.roundRect(x,y,width,23,6);ctx.fill();
   ctx.fillStyle=col;ctx.beginPath();ctx.arc(x+10,y+11.5,2.55,0,TAU);ctx.fill();
   ctx.textBaseline='middle';ctx.textAlign='left';
   if(!short)ctx.fillText(name,x+18,y+12);
   ctx.textAlign='right';ctx.fillStyle='#ffffff';ctx.fillText(dist,x+width-8,y+12);
   labels.push([x,y,x+width,y+23,center,o.type])
  }
 }
 function draw(sim){
  pose(sim);const scan=state.mode===5;town.visible=!scan;
  moving.update(sim,state.mode);moving.group.visible=!scan;
  world(sim,camera);lidar(sim,scan);weather(sim,camera,scan);guides(sim,state.path);
  if(scan)headlamps.intensity=0;
  const fog=scene.fog;if(scan)scene.fog=scanFog;
  renderer.render(scene,camera);scene.fog=fog;tracks(sim)
 }
 return {draw,resize,state,renderer,scene,camera,moving,reset:()=>moving.clear()}
}
export {createRender,CAMS};
