import {T,V,color,group,mesh,flat} from './geometry.mjs';
import {road,delta,PI,TAU,clamp,vulnerable,INNER,OUTER} from './sim.mjs';
const colors=[0x74ccff,0xffce69,0xff745c,0x70fcdf,0x164357,0x325d73,0x234d55,0x386479].map(color);
function layer(p,points,max=42000){
 let g=new T.BufferGeometry(),pos=new Float32Array(3*max),rgb=new Float32Array(3*max);
 let n=0;
 g.setAttribute('position',new T.BufferAttribute(pos,3).setUsage(T.DynamicDrawUsage));
 g.setAttribute('color',new T.BufferAttribute(rgb,3).setUsage(T.DynamicDrawUsage));
 let m=points?new T.PointsMaterial({size:.094,vertexColors:true,transparent:true,opacity:.89}):
  new T.LineBasicMaterial({vertexColors:true,transparent:true,opacity:.84});
 let o=points?new T.Points(g,m):new T.LineSegments(g,m);o.frustumCulled=false;p.add(o);
 return {put(x,y,z,c){
  pos[n]=x;pos[n+1]=y;pos[n+2]=z;rgb[n]=c.r;rgb[n+1]=c.g;rgb[n+2]=c.b;n+=3
 },finish(){
  g.setDrawRange(0,n/3);
  for(let a of [g.attributes.position,g.attributes.color]){
   a.clearUpdateRanges();if(n)a.addUpdateRange(0,n);a.needsUpdate=true
  }n=0
 }}
}
function scanner(scene){
 let p=group(scene),cloud=layer(p,true),lines=layer(p,false);
 const floor=mesh(p,new T.PlaneGeometry(660,660),flat(0x081823),0,-.03,0,false);floor.rotation.x=-PI/2;
 const fill=new T.HemisphereLight(0xb8e8ff,0xcdebf8,1.71);p.add(fill);
 function line(a,b,c){lines.put(...a,c);lines.put(...b,c)}
 function pt(b,h=.015){return [b.x,h,b.z]}
 return (s,active)=>{
  p.visible=active;if(!active)return;
  let r=road(s.s,s.d);
  floor.position.set(r.x,-.03,r.z);
  for(let d=-15;d<=15;d+=1.5){
   for(let j=-25;j<91;j+=2)line(pt(road(s.s+j,d)),pt(road(s.s+j+2,d)),colors[4])
  }
  for(let j=0;j<75;j+=1.5){
   let station=Math.floor(s.s/1.5)*1.5+j-13;
   line(pt(road(station,-15)),pt(road(station,15)),colors[4])
  }
  for(let d of [-8.69,-4.9,-1.2,1.2,4.9,8.69]){
   for(let j=-20;j<97;j++){
    let pos=Math.floor(s.s)+j;
    if(Math.abs(d)===4.9&&pos%7>2)continue;
    line(pt(road(pos,d),.025),pt(road(pos+1,d),.025),Math.abs(d)===4.9?colors[7]:colors[0])
   }
  }
  for(let j=-24;j<304;j++){
   let pos=Math.floor(s.s*3)/3+j/3;
   for(let sign of [-1,1]){
    let a=road(pos,sign*11.4),b=road(pos,sign*9.0);
    for(let k=0;k<6;k++)cloud.put(a.x,.14+k*.22,a.z,colors[6]);
    cloud.put(b.x,.163,b.z,colors[5])
   }
  }
  for(let rad of [5,10,20,40,60]){
   if(rad>s.climate.sight)continue;
   let prev;
   for(let j=0;j<=164;j++){
    let a=TAU*j/164,q=[r.x+Math.sin(a)*rad,.041,r.z-Math.cos(a)*rad];
    if(prev)line(prev,q,colors[5]);prev=q
   }
  }
  let hot=new Set(s.tracks.filter(t=>t.alert).map(t=>t.o));
  let ic=o=>hot.has(o)?colors[2]:vulnerable(o)?colors[1]:colors[0];
  let sweep=s.time*3;
  let tip=[r.x+Math.cos(sweep)*25,.049,r.z+Math.sin(sweep)*25];
  line(pt(r,.03),tip,colors[3]);
  for(let {x,z,o} of s.returns){
   const col=ic(o);
   if(Math.abs(Math.sin(Math.atan2(z-r.z,x-r.x)-sweep))<.06)line([r.x,1.31,r.z],[x,.64,z],colors[7]);
   for(let j=.108;j<o.h;j+=.123)cloud.put(x,j,z,col)
  }
  for(let t of s.tracks){
   const o=t.o,b=road(o.s,o.d);let verts=[];
   for(let y of [0,o.h])for(let [a,f] of [[-1,-1],[1,-1],[1,1],[-1,1]]){
    let x=a*o.w*.5,z=f*o.len*.5;
    verts.push([b.x+b.cs*x+b.sn*z,y+.05,b.z+b.sn*x-b.cs*z])
   }
   const col=o.returns?ic(o):colors[5];
   for(let j=0;j<4;j++){
    line(verts[j],verts[(j+1)%4],col);line(verts[j+4],verts[(j+1)%4+4],col);line(verts[j],verts[j+4],col)
   }
   if(Math.abs(o.v)+Math.abs(o.vd)>.1){
    const dest=road(o.s+o.v*1.25,o.d+o.vd*1.25);
    line(pt(b,.1),pt(dest,.1),col)
   }
  }
  cloud.finish();lines.finish()
 }
}
export {scanner};
