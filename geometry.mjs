import * as T from 'three';
import {prng,TAU,PI,clamp,mix,RAD} from './sim.mjs';
const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
const color=c=>new T.Color(c);
function canvasMap(w,h,draw) {
 const c=document.createElement('canvas');c.width=w;c.height=h;
 draw(c.getContext('2d'),w,h);
 let t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;return t
}
const solid=(c,opt={})=>new T.MeshStandardMaterial({color:c,roughness:.63,...opt});
const flat=(c,opt={})=>new T.MeshBasicMaterial({color:c,...opt});
const lit=(c,opt={})=>new T.MeshLambertMaterial({color:c,...opt});
const group=parent=>{let g=new T.Group();if(parent)parent.add(g);return g};
const boxGeom=new T.BoxGeometry(),cylinders=new Map(),sphereGeom=new T.SphereGeometry(1,18,12);
function mesh(p,geo,m,x=0,y=0,z=0,cast=true){
 let o=new T.Mesh(geo,m);o.position.set(x,y,z);o.castShadow=cast;o.receiveShadow=true;if(p)p.add(o);return o
}
function box(p,m,w,h,d,x=0,y=0,z=0,cast=true){let o=mesh(p,boxGeom,m,x,y,z,cast);o.scale.set(w,h,d);return o}
function oval(p,m,w,h,d,x,y,z){let o=mesh(p,sphereGeom,m,x,y,z);o.scale.set(w,h,d);return o}
function cyl(p,m,r,h,x,y,z,n=16,ratio=1){
 const k=n+'-'+ratio;
 if(!cylinders.has(k))cylinders.set(k,new T.CylinderGeometry(ratio,1,1,n));
 let o=mesh(p,cylinders.get(k),m,x,y,z);o.scale.set(r,h,r);return o
}
function rod(p,m,r,a,b,n=8,ratio=1){
 const dir=b.clone().sub(a),v=b.clone().add(a).multiplyScalar(.5);
 let c=cyl(p,m,r,dir.length(),v.x,v.y,v.z,n,ratio);
 c.quaternion.setFromUnitVectors(V(0,1,0),dir.normalize());return c
}
function tube(p,m,r,points,n=6,smooth=true){
 const pts=points.map(v=>Array.isArray(v)?V(...v):v);
 let path=new T.CatmullRomCurve3(pts);
 if(!smooth){path=new T.CurvePath();for(let i=0;i<pts.length-1;i++)path.add(new T.LineCurve3(pts[i],pts[i+1]))}
 return mesh(p,new T.TubeGeometry(path,Math.max(6,pts.length*3),r,n,false),m)
}
function surface(p,m,nu,nv,fn,rev=false){
 let pos=[],uv=[],idx=[];
 for(let j=0;j<=nv;j++)for(let i=0;i<=nu;i++){
  let u=i/nu,v=j/nv;pos.push(...fn(u,v));uv.push(u,v);
  if(j<nv&&i<nu){let a=j*(nu+1)+i,b=a+1,c=a+nu+1,d=c+1;
   if(rev)idx.push(a,c,b,b,c,d);else idx.push(a,b,c,b,d,c)
  }
 }
 let g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();
 return mesh(p,g,m)
}
function interpolate(profile,v){
 let i=1;while(i<profile.length-1&&profile[i][0]<v)i++;
 let a=profile[i-1],b=profile[i],t=clamp((v-a[0])/(b[0]-a[0]),0,1);
 return a.map((x,k)=>mix(x,b[k],t))
}
// Batch static parts that share a material. Keep articulation on separate nodes.
function batch(root){
 root.updateWorldMatrix(true,true);let inverse=root.matrixWorld.clone().invert();
 let sets=new Map();
 root.traverse(o=>{
  if(!o.isMesh)return;
  let key=o.material.uuid+o.castShadow,mat=o.material;
  if(!sets.has(key))sets.set(key,{mat,cast:o.castShadow,ps:[],ns:[],us:[],idx:[]});
  let {ps,ns,us,idx}=sets.get(key);
  let g=o.geometry,at=g.attributes,off=ps.length/3;
  let mx=inverse.clone().multiply(o.matrixWorld),nm=new T.Matrix3().getNormalMatrix(mx);
  let v=V();
  for(let i=0;i<at.position.count;i++){
   v.fromBufferAttribute(at.position,i).applyMatrix4(mx);ps.push(v.x,v.y,v.z);
   v.fromBufferAttribute(at.normal,i).applyNormalMatrix(nm);ns.push(v.x,v.y,v.z);
   if(at.uv)us.push(at.uv.getX(i),at.uv.getY(i));else us.push(0,0)
  }
  if(g.index)for(let i of g.index.array)idx.push(off+i);
  else for(let i=0;i<at.position.count;i++)idx.push(off+i)
 });
 root.clear();
 sets.forEach(({mat,cast,ps,ns,us,idx})=>{
  let g=new T.BufferGeometry();
  for(let [k,a,n] of [['position',ps,3],['normal',ns,3],['uv',us,2]])g.setAttribute(k,new T.Float32BufferAttribute(a,n));
  g.setIndex(idx);mesh(root,g,mat,0,0,0,cast);
 });
 return root
}
function makeEnvironment(){
 let map=canvasMap(1024,512,(c,w,h)=>{
  let grad=c.createLinearGradient(0,0,0,h);
  for(let [t,col] of [[0,'#6989ad'],[.32,'#c0e5ff'],[.458,'#f7f9fb'],[.56,'#83929b'],[.62,'#4c535c'],[1,'#333842']])grad.addColorStop(t,col);
  c.fillStyle=grad;c.fillRect(0,0,w,h);
  let rng=prng(41);
  for(let i=0;i<55;i++){
   let x=rng()*w,y=170+rng()*64,b=13+rng()*50;
   c.fillStyle=['#32485c','#627884','#b4bcc0','#f5f5ef','#465c75'][i%5];
   c.fillRect(x,y,b,276-y);
   c.fillStyle=i%3?'#425267':'#ccdce4';
   for(let q=y+4;q<248;q+=6)c.fillRect(x,q,b,3)
  }
  c.fillStyle='#ffffff';c.fillRect(105,123,96,80);c.fillRect(735,126,180,46)
 });map.mapping=T.EquirectangularReflectionMapping;return map
}
const shadowMap=canvasMap(128,128,c=>{
 let g=c.createRadialGradient(64,64,0,64,64,64);
 g.addColorStop(0,'rgba(9,13,22,.92)');g.addColorStop(.48,'rgba(9,13,22,.76)');g.addColorStop(.78,'rgba(9,13,22,.32)');g.addColorStop(1,'rgba(9,13,22,0)');c.fillStyle=g;c.fillRect(0,0,128,128)
});
const planeGeom=new T.PlaneGeometry();
function shadow(p,w,h,x=0,y=.018,z=0,opacity=.82){
 let o=mesh(p,planeGeom,flat(0xffffff,{map:shadowMap,transparent:true,depthWrite:false,opacity}),x,y,z,false);o.rotation.x=-PI/2;o.scale.set(w,h,1);o.renderOrder=1;return o
}
function panel(p,m,w,h,x,y,z){let o=mesh(p,planeGeom,m,x,y,z,false);o.scale.set(w,h,1);return o}
function labelMap(text,col,bg,sz=88,tracking=0){
 return canvasMap(768,160,(c,w,h)=>{
  if(bg){c.fillStyle=bg;c.fillRect(0,0,w,h)}
  c.fillStyle=col;c.font='bold '+sz+'px Arial';c.textAlign='center';c.textBaseline='middle';
  if(tracking)c.letterSpacing=tracking+'px';c.fillText(text,w/2+tracking/2,h*.54,w*.95)
 })
}
export {T,V,color,mix,canvasMap,solid,flat,lit,group,mesh,box,oval,cyl,rod,tube,surface,interpolate,batch,makeEnvironment,shadow,panel,labelMap};
