import {T,V,color,mix,canvasMap,solid,flat,lit,group,mesh,box,oval,cyl,rod,tube,surface,interpolate,batch,shadow,panel,labelMap} from './geometry.mjs';
import {road,delta,clamp,mod,ease,angle,prng,sections,crossings,TAU,PI,RAD,R,L,Q,NS,EW} from './sim.mjs';
const rnd=prng(310);
const skyColors={
 sun:[0x4d99e1,0xb5e1f7,0xfff5df,0xe2edee,0xffedcf,2.4,1.95,.0057],
 dusk:[0x696eb4,0xf4a089,0xffdd9e,0xf0b6a3,0xff9957,2.47,1.04,.0062],
 night:[0x071128,0x102348,0x24384d,0x1d2e49,0x9dc4ff,.36,.41,.009],
 rain:[0x4c647f,0x91a2ae,0xb5c0cb,0xa0b3c1,0xcedaf4,1.08,1.55,.014],
 fog:[0x879aaa,0xc6cfcd,0xe0dfd4,0xd9e0df,0xffe2c9,1.34,1.52,.027]
};
function skyDome(scene){
 let uniforms={zen:{value:color(0)},mid:{value:color(0)},base:{value:color(0)},sun:{value:V(1,.6,-.4).normalize()},cloud:{value:1},night:{value:0}};
 let mat=new T.ShaderMaterial({uniforms,depthWrite:false,side:T.BackSide,
 vertexShader:`varying vec3 dir;void main(){dir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
 fragmentShader:`
 varying vec3 dir;
 uniform vec3 zen,mid,base,sun;
 uniform float cloud,night;
 float hash(vec2 p){vec3 p3=fract(vec3(p.xyx)*.1031);p3+=dot(p3,p3.yzx+33.33);return fract((p3.x+p3.y)*p3.z);}
 float noise(vec2 p){vec2 i=floor(p);vec2 f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.)),f.x),f.y);}
 void main(){
  vec3 d=normalize(dir);float h=max(d.y,0.);
  vec3 c=mix(base,mid,smoothstep(.0,.155,h));c=mix(c,zen,smoothstep(.06,.58,h));
  vec2 uv=d.xz/max(.021,h+.014)*vec2(1.7,2.5);
  float n=noise(uv)*.54+noise(uv*2.28)*.25+noise(uv*4.62)*.13+noise(uv*10.74)*.066+noise(uv*22.)*.035;
  float a=smoothstep(.5,.75,n)*smoothstep(.012,.15,h)*cloud;
  c=mix(c,mix(base,vec3(1.),.61),a*.69);
  float s=max(0.,dot(d,sun));
  c+=vec3(1.,.85,.63)*(pow(s,20.)*.32+pow(s,260.)*.77+smoothstep(.99965,.9999,s)*3.)*(1.-night*.9);
  float stars=step(.998,hash(floor(d.xy*700.+d.z*43.)))*night;
  c+=stars*.8*smoothstep(.01,.3,h);
  gl_FragColor=vec4(c,1.);
  #include <colorspace_fragment>
 }`});
 let sky=mesh(scene,new T.SphereGeometry(515,28,18),mat,0,0,0,false);sky.frustumCulled=false;sky.renderOrder=-100;
 return {sky,uniforms}
}
function streetTexture(){
 let random=prng(63);
 let map=canvasMap(1024,1024,(c,w,h)=>{
  let im=c.createImageData(w,h),d=im.data;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
   let i=(y*w+x)*4;
   let target=(x/w-.5)*17.6, lane=mod(Math.abs(target)-1.2,3.7);
   let line=Math.exp(-(((Math.abs(lane-1.85)-.85)*3.2)**2));
   let tone=80+random()*21+Math.sin(x*.51)*1.85+Math.sin(x*.16)*1.4+Math.sin(x*.035)*2.7+Math.sin(x*.015+y*.01)*2.9-line*8;
   d[i]=tone-6;d[i+1]=tone-1;d[i+2]=tone+7;d[i+3]=255
  }c.putImageData(im,0,0);
  for(let i=0;i<17000;i++){
   c.fillStyle=random()>.5?'rgba(35,32,31,.11)':'rgba(199,205,206,.13)';
   c.fillRect(random()*w,random()*h,.5+random()*2,random()*6)
  }
  for(let i=0;i<1800;i++){
   c.fillStyle='rgba(43,40,43,.038)';
   c.fillRect(random()*w,random()*h,1,4+random()*97)
  }
  c.globalAlpha=.57;
  for(let x of [0,1]){
   let g=c.createLinearGradient(w*x,0,w*x+(x?-52:52),0);
   g.addColorStop(0,'#15191e');g.addColorStop(1,'rgba(44,41,44,0)');c.fillStyle=g;c.fillRect(w*x,0,x?-52:52,h);
  }
 });map.wrapS=map.wrapT=T.RepeatWrapping;map.repeat.y=Math.round(L/17.6);map.anisotropy=8;
 return map
}
function pavingMap(){
 let map=canvasMap(512,512,(c,w,h)=>{
  c.fillStyle='#898e8c';c.fillRect(0,0,w,h);
  for(let j=0;j<6;j++)for(let i=0;i<3;i++){
   let g=177+rnd()*26;c.fillStyle='rgb('+(g+7)+','+(g+5)+','+g+')';c.fillRect(w*i/3+1,h*j/6+1,w/3-2,h/6-2)
  }
 });map.wrapS=map.wrapT=T.RepeatWrapping;map.repeat.y=Math.round(L/5.3);return map
}
const lampSites=[];
const pole=lit(0x34434a),metal=lit(0x809296),cream=lit(0xefece3),white=lit(0xf9f7eb),kerb=lit(0xb3b3a8),sand=lit(0xdbc5a8),yellow=lit(0xf9c454),hedge=lit(0x517939),soil=lit(0x6b7f47),wood=lit(0xb97147);
const bulb=lit(0xfdf2d8),nightWindow=lit(0xc2d2d3);
const lampWindow=lit(0xd4e7f1),signmat=lit(0x316f64);
function at(p,s,d,y=0,extra=0){
 let g=group(p),r=road(s,d);g.position.set(r.x,y,r.z);g.rotation.y=-r.a+extra;return g
}
function strip(p,m,a,b,y,y2=y,start=0,end=L,steps=Math.ceil((end-start)*.75)){
 let o=surface(p,m,1,steps,(u,v)=>{
  let r=road(mix(start,end,v),mix(a,b,u));return [r.x,mix(y,y2,u),r.z]
 },b<a);o.castShadow=false;return o
}
function street(scene,lights){
 let asphalt=solid(0xffffff,{map:streetTexture(),roughness:.91}),tile=lit(0xffffff,{map:pavingMap()});
 strip(scene,asphalt,-8.82,8.82,0);
 const marking=lit(0xf5f3df);
 strip(scene,soil,-1.048,1.048,.184);
 for(let sign of [-1,1]){
  strip(scene,tile,8.792*sign,15.48*sign,.154);
  strip(scene,kerb,8.738*sign,8.84*sign,.005,.156);
  strip(scene,white,8.811*sign,8.981*sign,.164);
  strip(scene,kerb,1.165*sign,1.038*sign,.012,.188);
  strip(scene,cream,1.15*sign,.94*sign,.19);
  strip(scene,marking,8.317*sign,8.434*sign,.012);
  strip(scene,yellow,1.385*sign,1.49*sign,.012);
 }
 let paint=group(scene);
 for(let s=0;s<L;s+=7.7){
  if(crossings.some(k=>Math.abs(s-k)<4.85))continue;
  for(let sign of [-1,1]){
   let g=at(paint,s,4.894*sign,.013);box(g,marking,.133,.012,3.28,0,0,0,false)
  }
 }
 for(let i=0;i<crossings.length;i++){
  let s=crossings[i],g=at(paint,s,0);
  for(let j=0;j<12;j++){
   for(let sign of [-1,1])box(g,marking,.382,.014,3.63,sign*(1.56+j*.591),.015,0,false)
  }
  for(let sign of [-1,1]){
   box(g,marking,7.028,.021,.367,sign*4.909,.016,sign*4.928,false);
   box(g,yellow,.479,.018,3.3,sign*9.308,.166,.001,false);
   let st=at(scene,s+sign*2.75,sign*9.217,.171,sign<0?PI:0);st.userData.station=s;
   cyl(st,pole,.088,5.85,0,2.925,0,12);cyl(st,pole,.142,.7,0,.357,0,12);
   box(st,pole,6.708,.107,.107,-3.322,5.617,0);
   rod(st,pole,.049,V(0,4.543,0),V(-1.637,5.619,0));
   let bulbs=Array.from({length:3},()=>flat(0x304040));const housing=lit(0x132028);
   for(let [x,y] of [[-2.4,5.389],[-6.19,5.389],[-.129,2.774]]){
    box(st,pole,.445,1.173,.271,x,y,.006);
    box(st,housing,.392,1.119,.263,x,y,.102);
    for(let j=0;j<3;j++){
     const b=cyl(st,bulbs[j],.139,.068,x,y+.366*(1-j),.253,18);b.rotation.x=PI/2;
    }
   }
   batch(st);lights.push({i,bulbs});
  }
 }
 batch(paint);return asphalt
}
const barks=[lit(0x846343),lit(0x795237)];
const greens=[0x6b932f,0x4e812f,0x386c32,0x82ac3d,0x548b45,0x4e732e].map(c=>lit(c,{side:T.DoubleSide}));
function palm(){
 const p=group(),h=6.8+rnd()*2.85,x=rnd()*.45;
 rod(p,barks[0],.209,V(),V(x,h,0),10,.627);
 for(let i=0;i<14;i++){
  let f=i/14;cyl(p,barks[i%2],.225-.08*f,.11,x*f,h*f+.054,0,8,.86)
 }
 for(let leaf=0;leaf<21;leaf++){
  let g=group(p);g.position.set(x,h,0);g.rotation.y=leaf*2.39;
  let l=2.39+rnd()*1.56,slope=leaf<8?1.4+rnd()*1.17:leaf<16?.63+rnd()*.57:-.146+rnd()*.47;
  let mat=greens[Math.floor(rnd()*6)];
  let fp=(t,q)=>[t*l+q*.22,t*slope*2.12-t*t*(slope+.976)-Math.abs(q)*.19,Math.sin(t*PI)**.55*.373*q];
  surface(g,mat,10,2,(u,v)=>fp(u,(v*2-1)*.39));
  for(let t=1;t<=8;t++){
   let f=t/9;
   surface(g,mat,1,2,(u,v)=>{let q=v*2-1;return fp(f+.053*(2*u-1)+Math.abs(q)*.054,q)})
  }
 }
 return batch(p)
}
function tree(){
 const p=group();cyl(p,barks[1],.163,4.25,0,2.13,0,8,.75);
 for(let i=0;i<7;i++){
  let x=Math.sin(i*2.399)*1.38,z=Math.cos(i*2.399)*1.38,y=3.56+rnd()*1.02;
  rod(p,barks[0],.109,V(0,1.89,0),V(x,y,z),6,.57);
  let a=mesh(p,new T.IcosahedronGeometry(1,1),greens[i%5],x,y+.52,z);
  a.scale.set(1.53,1.16+rnd()*.73,1.55);a.rotation.set(rnd(),rnd(),rnd())
 }
 let a=mesh(p,new T.IcosahedronGeometry(1,1),greens[0],0,5.874,0);a.scale.set(1.87,1.56,1.688);
 return batch(p)
}
function shrub(){
 let p=group();
 for(let i=0;i<11;i++){
  let a=mesh(p,new T.IcosahedronGeometry(1,0),greens[i%4],(rnd()-.5)*.824,.22+rnd()*.16,(rnd()-.5)*2.195);
  a.scale.set(.42,.21+rnd()*.38,.52)
 }return batch(p)
}
function speedBoard(){
 const sign=group();
 cyl(sign,pole,.042,2.524,0,1.26,0,8);
 let map=canvasMap(256,256,(c,w,h)=>{
  c.fillStyle='#d03d32';c.beginPath();c.arc(128,128,126,0,TAU);c.fill();
  c.fillStyle='white';c.beginPath();c.arc(128,128,104,0,TAU);c.fill();
  c.fillStyle='#17232c';c.font='bold 123px Arial';c.textAlign='center';c.fillText('50',128,171)
 });
 panel(sign,lit(0xffffff,{map,alphaTest:.3,side:T.FrontSide}),.918,.918,0,2.459,.05);cyl(sign,metal,.443,.042,0,2.459,.023,32).rotation.x=PI/2;return sign
}
function lamp(){
 let p=group();
 cyl(p,pole,.075,6.5,0,3.25,0,10,.75);
 rod(p,pole,.061,V(0,6.427,0),V(-.521,6.95,0));
 box(p,pole,1.981,.098,.139,-1.467,6.91,0);
 box(p,pole,1.143,.147,.359,-2.026,6.871,0);box(p,bulb,1.1,.067,.32,-2.026,6.787,0);return batch(p)
}
function bench(){
 let p=group();
 for(let i=0;i<5;i++)box(p,wood,.11,.094,2.078,i*.127,.487,0);
 for(let i=0;i<3;i++)box(p,wood,.11,.102,2.078,.54,.65+i*.132,0);
 for(let z of [-.846,.846])box(p,pole,.573,.421,.088,.19,.219,z);
 return batch(p)
}
function facade(id){
 const base=['#325575','#536b74','#43747e','#8e9da4','#577287'][id];
 const tex=canvasMap(512,512,(c,w,h)=>{
  for(let i=0;i<8;i++){
   let g=c.createLinearGradient(0,0,0,h);g.addColorStop(0,'#c1deed');g.addColorStop(.38,base);g.addColorStop(.82,'#1f3847');g.addColorStop(1,base);
   c.fillStyle=g;c.fillRect(64*i,0,64,h);
   c.fillStyle='rgba(17,28,40,'+rnd()*.25+')';c.fillRect(64*i,0,64,h);
   c.fillStyle='rgba(207,232,249,.23)';c.fillRect(64*i,0,2,h)
  }
  for(let j=0;j<12;j++){
   c.fillStyle='rgba(18,31,43,.39)';c.fillRect(0,j*h/12,w,5);
   c.fillStyle='rgba(215,225,226,.44)';c.fillRect(0,6+j*h/12,w,1.7);
   for(let i=0;i<8;i++){
    if(rnd()<.18){c.fillStyle='rgba(238,232,209,'+(rnd()*.51)+')';c.fillRect(i*64,j*h/12+7,62,31)}
    if(rnd()<.35){c.fillStyle='rgba(19,42,57,.3)';c.fillRect(i*64,j*h/12+22,62,16)}
   }
  }
 });return lit(0xd6ebfb,{map:tex})
}
const facades=Array.from({length:5},(_,i)=>facade(i));
const storefronts=['MARINA','ATELIER','CAFÉ  08','NORTH','FORMA','MUSEUM','PACIFIC','GALLERY'].map((s,i)=>
 lit(0xffffff,{map:labelMap(s,'#fff7df',i%3===0?'#193b45':i%3===1?'#a8532e':'#272b32',75,12)}));
function architecture(p,w,style,idx,h,depth){
 // Local storefronts face the sidewalk on the negative X side.
 let wall=[cream,sand,white,cream,kerb][style],pane=facades[style],lev=Math.floor(h/3.41),center=depth/2;
 let base=Math.min(4.39,h/2);
 box(p,pane,depth-1,base,w-.52,center+.37,base/2+.07,0);
 box(p,wall,depth+.347,.389,w+.119,center-.068,base+.144,0);
 for(let z=-w/2+.445;z<w/2;z+=4.248){
  box(p,wall,.752,base,.362,.278,base*.5,z);
  box(p,pole,.115,base,.089,.815,base*.5,z+2.045)
 }
 box(p,pole,1.979,.154,w*.72,-.144,3.216,0);
 let sign=panel(p,storefronts[idx%8],Math.min(5.78,w*.55),.989,-.541,4.15,0);sign.rotation.y=-PI/2;
 if(idx%3===0)for(let z=-w*.4;z<w*.41;z+=1.46){
  box(p,idx%2?sand:wood,2.684,.156,1.019,-.347,3.279,z).rotation.z=.17
 }
 let hi=h-base;
 if(style===1||style===3){
  box(p,pane,depth-1.57,hi,w-1.034,center+.357,base+hi/2,0);
  for(let i=1;i<=lev;i++){
   let y=base+hi*i/lev;
   box(p,wall,depth+.478,.44,w+.101,center-.29,y,0);
   if(i<5){
    box(p,nightWindow,.082,.882,w-.38,-.445,y+.481,0);
    box(p,wall,.136,.089,w,-.498,y+.963,0);
    if(i%2===0)box(p,hedge,.67,.437,w*.426,-.319,y+.887,(i%4===0?1:-1)*w*.193)
   }
  }
 }else{
  box(p,pane,depth,hi,w-.1,center,base+hi/2,0);
  for(let z=-w/2+.19;z<=w/2;z+=style===2?1.478:4.254)
   box(p,wall,.544,hi+.439,style===2?.204:.536,-.159,base+hi/2,z);
  for(let j=0;j<lev;j+=style===2?3:2)box(p,wall,depth+.44,.335,w+.22,center-.147,base+hi*j/lev,0)
 }
 box(p,wall,depth+.762,.503,w+.38,center-.221,h,0);
 box(p,wall,depth*.594,1.832,w*.527,center,h+.929,-1.061);
 for(let a=0;a<2;a++)box(p,metal,2.219,1.201,2.327,center+depth*.37,h+.681,a*3.3-2)
}
function tower(p,rng,h){
 let w=11+rng()*19,d=14+rng()*22,m=facades[Math.floor(rng()*5)];
 let b=box(p,m,d,h,w,0,h/2,0);
 const accent=rng()>.42?cream:metal;
 for(let i=0;i<4;i++)
  box(p,accent,d*(1-i*.118)+.71,.586,w*(1-i*.14)+.61,0,h*(1-i*.228),0);
 box(p,metal,d*.64,h*.078,w*.623,0,h*1.026,0);
 if(h>65){cyl(p,pole,.124,6,0,h*1.1,0,6);box(p,bulb,.365,.365,.365,0,h*1.1+3,0)}
 if(rng()>.58)for(let j of [-1,1])box(p,accent,d+.32,h+.72,.534,0,h/2,j*w*.47)
}
function instances(parent,template,poses){
 if(!poses.length)return;
 template.updateMatrixWorld(true);
 template.traverse(o=>{
  if(!o.isMesh)return;
  let inst=new T.InstancedMesh(o.geometry,o.material,poses.length);inst.castShadow=inst.receiveShadow=true;
  poses.forEach((tr,i)=>inst.setMatrixAt(i,tr.clone().multiply(o.matrixWorld)));
  parent.add(inst)
 })
}
function promenade(scene){
 let palmA=palm(),palmB=palm(),treeA=tree(),trim=shrub(),lampA=lamp(),board=speedBoard(),seat=bench();
 const pose=(s,d,h,yaw,size=1)=>{
  let r=road(s,d),mat=new T.Matrix4().makeRotationY(yaw-r.a);
  mat.scale(V(size,size,size));mat.setPosition(r.x,h,r.z);return mat
 };
 let city=group(scene),skyline=group(scene);
 for(let part=0;part<8;part++){
  let start=Q[part],stop=Q[part+1],len=stop-start;
  let district=group(scene);district.userData.station=start+len/2;district.userData.span=len*.5;
  let rail=group(district),civic=group(district);
  let plants=new Map();
  function plant(t,...args){if(!plants.has(t))plants.set(t,[]);plants.get(t).push(pose(...args))}
  const clear=(s,margin=6)=>!crossings.some(c=>Math.abs(c-s)<margin);
  for(let t=1;t<len;t+=2.65){
   let s=start+t;if(clear(s,3.8))plant(trim,s,0,.143,rnd()*.127,.69+rnd()*.37);
   if(t%21<2.65&&clear(s)){
    plant(part===0||part===6?palmA:treeA,s,-.08,.164,rnd()*TAU,part===0?.771+rnd()*.31:.62+rnd()*.139)
   }
  }
  for(let s=start+5;s<stop;s+=15.83){
   if(!clear(s,4.6))continue;
   let isCoast=part===0||part===7||part===1;
   plant(isCoast?palmB:treeA,s,-11.712,.16,rnd()*TAU,.911+rnd()*.46);
   plant((part===0||part===6)&&rnd()<.58?palmA:treeA,s,12.737,.15,rnd()*TAU,.831+rnd()*.273);
   let b=at(civic,s,12.705,.15);
   box(b,kerb,2.325,.341,4.488,0,.162,0);box(b,soil,2.123,.144,4.258,0,.351,0);
   plant(trim,s+1,12.519,.494,.09,1);
   plant(trim,s-1,12.519,.494,.09,.89);
   if(clear(s+4))plant(seat,s+4,12.29,.166,0)
  }
  for(let s=start+13;s<stop;s+=28.43)if(clear(s,7)){
   plant(lampA,s,9.256,.158,0);plant(lampA,s,-9.413,.16,PI);lampSites.push(s)
  }
  if(part%2===0)plant(board,start+34.2,9.49,.157,0);
  for(let [t,poses] of plants)instances(district,t,poses);
  if(part===0||part===1||part===7){
   for(let s=start+1;s<stop;s+=3.24){
    let a=road(s,-14.25),b=road(s+3.24,-14.25);
    cyl(rail,pole,.048,1.156,a.x,.737,a.z,6);
    for(let h of [.54,.847,1.26])rod(rail,h>1?wood:pole,h>1?.068:.025,V(a.x,h,a.z),V(b.x,h,b.z),6)
   }
  }
  if(rail.children.length)batch(rail);
  if(civic.children.length)batch(civic);
  const urban=(sign)=>{
   let t=2;
   while(t<len-8){
    let w=15.5+rnd()*15,dh=sign>0&&part===0?1:1.47;
    let s=t+start+w*.5;
    if(s+w*.5>stop+2)break;
    if(clear(s,w*.5+3)){
     let g=at(city,s,sign*(15.36+rnd()*2.11),.124,sign<0?PI:0);
     architecture(g,w,Math.floor(rnd()*5),Math.floor(rnd()*22),(9.84+rnd()*22)*dh,15+rnd()*7)
    }
    t+=w+1.74+rnd()*3.2;
   }
  };
  if(part%2===0){
   if(part!==6)urban(1);if(part!==0)urban(-1)
  }
  for(let s=start+13;s<stop;s+=23.46+rnd()*16){
   let coast=part===0||part===1||part===7;
   if(!coast&&part%2===0)tower(at(skyline,s,-51-rnd()*18),rnd,18+rnd()*59);
   if(part%2===0)tower(at(skyline,s,52+rnd()*33),rnd,27+rnd()*56);
   if(part%2){
    for(let j=0;j<4;j++){
     let t=at(district,s+4.1*j,16.105+rnd()*5.94,0);t.rotation.y+=rnd()*TAU;t.add(treeA.clone())
    }
   }
  }
 }
 for(let i=0;i<23;i++){
  let g=group(skyline);g.position.set(-34+rnd()*364,-1,-455-rnd()*72);tower(g,rnd,24+rnd()*69)
 }
 let park=group(scene);park.userData.station=Q[6]+110;park.userData.span=120;
 for(let s=Q[6]+3;s<Q[7];s+=7.448){
  let p=at(park,s,19.5+rnd()*8,.11);p.scale.setScalar(.78+rnd()*.64);p.add(treeA.clone())
 }
 batch(park);batch(city);batch(skyline);
}
function coast(scene){
 let land=mesh(scene,new T.PlaneGeometry(457,603),lit(0x91a176),210,-.123,-184,false);land.rotation.x=-PI/2;
 const waterMat=new T.ShaderMaterial({uniforms:{clock:{value:0},hue:{value:color(0x469eb5)}},vertexShader:`
  varying vec3 pp;void main(){pp=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(pp,1.);}`,
  fragmentShader:`varying vec3 pp;uniform float clock;uniform vec3 hue;
  void main(){float n=sin(pp.x*4.+sin(pp.z*.892+clock)*2.7+clock*.25)+.67*sin(pp.x*7.49+pp.z*.713+clock*.852);
  vec3 c=hue*(.847+n*.091)+vec3(.22)*smoothstep(1.5,1.645,n);
  c=mix(c,hue*1.39,smoothstep(10.,126.,length(pp-cameraPosition)));gl_FragColor=vec4(c,1.);
  #include <colorspace_fragment>
  }`});
 let water=mesh(scene,new T.PlaneGeometry(480,860),waterMat,-248,-.645,-166,false);water.rotation.x=-PI/2;
 const bay=group(scene);
 for(let i=0;i<14;i++){
  let b=group(bay);b.position.set(-29-rnd()*86,-.644,-i*27.39);b.rotation.y=rnd()*2;b.scale.setScalar(.652+rnd()*.928);
  oval(b,white,1.371,.861,3.263,0,.12,0);box(b,nightWindow,1.78,.782,2.36,0,.974,.46);
  cyl(b,pole,.053,8.664,0,4.362,-.529,8);
  let sail=lit(i%3?0xfff6df:0xf0a674,{side:T.DoubleSide});
  surface(b,sail,1,6,(u,v)=>[Math.sin(v*PI)*.271*u,1.81+6.57*v,-.4+u*3.176*(1-v)])
 }
 let bridge=group(bay);bridge.position.set(-114,-1,-193);bridge.rotation.y=-.458;
 let cable=lit(0xdf865b);
 box(bridge,cream,12,1.584,551,0,11,0);box(bridge,pole,12.24,.534,551,0,11.86,0);
 for(let z of [-185,-56,73,202]){
  for(let sign of [-1,1]){
   let a=V(sign*2,49,z);rod(bridge,cream,.93,V(sign*6,-1,z),a,8,.61);
   for(let t=0;t<2;t++)for(let j=0;j<7;j++)rod(bridge,cable,.099,V(sign*2,48-j*1.14,z),V(sign*5.861,12,z+(t?1:-1)*(62-j*7)))
  }
 }
 batch(bay);
 const peaks=group(scene);
 for(let i=0;i<74;i++){
  let a=i/74*TAU,h=25+rnd()*87,w=48+rnd()*97;
  let b=mesh(peaks,new T.IcosahedronGeometry(1,1),lit(0x7f9baa),175+Math.cos(a)*448,-8,-182+Math.sin(a)*520,false);
  b.scale.set(w,h,w);b.rotation.y=rnd()*PI
 }
 batch(peaks);
 return waterMat
}
function lighting(scene){
 const layer=group(scene);
 const map=canvasMap(128,128,(c,w,h)=>{
  let g=c.createRadialGradient(64,64,0,64,64,64);
  g.addColorStop(0,'rgba(255,255,255,1)');g.addColorStop(.31,'rgba(255,248,225,.68)');g.addColorStop(.69,'rgba(255,224,182,.16)');g.addColorStop(1,'rgba(255,219,159,0)');
  c.fillStyle=g;c.fillRect(0,0,w,h)
 });
 const pool=flat(0xffdb95,{map,blending:T.AdditiveBlending,transparent:true,depthWrite:false,opacity:.23});
 const glow=new T.SpriteMaterial({color:0xffdcae,map,opacity:.43,transparent:true,depthWrite:false,blending:T.AdditiveBlending});
 const sources=[];
 for(let s of lampSites){
  let g=group(layer);sources.push({g,s});
  for(let sign of [-1,1]){
   const p=at(g,s,sign*6.7,.043);panel(p,pool,12.4,17.4,0,0,0).rotation.x=-PI/2;
   const a=new T.Sprite(glow);a.position.set(sign*.58,6.88,0);a.scale.set(2.35,1.24,1);p.add(a)
  }
 }
 return sim=>{
  layer.visible=sim.env==='night'||sim.env==='dusk';
  if(!layer.visible)return;
  pool.opacity=sim.env==='night'?.24:.09;
  for(let {g,s} of sources)g.visible=Math.abs(delta(s,sim.s))<107
 }
}
function makeWorld(scene){
 const sky=skyDome(scene),lights=[],asphalt=street(scene,lights),water=coast(scene);
 lampSites.length=0;promenade(scene);const glow=lighting(scene);
 const hemi=new T.HemisphereLight(0xd2e7ff,0xe5d8bf,1.8);
 const sun=new T.DirectionalLight(0xfff0cf,2.34);
 sun.castShadow=true;sun.shadow.mapSize.set(1536,1536);sun.shadow.normalBias=.023;sun.shadow.bias=-.00024;sun.shadow.radius=2;
 let cam=sun.shadow.camera;
 Object.assign(cam,{near:1,far:159,left:-38,right:38,bottom:-38,top:38});cam.updateProjectionMatrix();
 scene.add(sun,sun.target,hemi);
 scene.fog=new T.FogExp2(0xfff7f1,.005);
 const dir=V(),lensColors=[0xff3721,0xffb928,0x40ffad];
 let lastEnv='';const groups=scene.children.filter(o=>o.userData.station!==undefined);
 return function update(sim,camera){
  const env=sim.env,u=sky.uniforms;glow(sim);
  for(let g of groups)g.visible=Math.abs(delta(g.userData.station,sim.s))<(g.userData.span||0)+(env==='fog'?89:env==='rain'?142:244);
  if(env!==lastEnv){
   let [top,middle,base,fog,light,intensity,fill,density]=skyColors[env];
   u.zen.value.set(top);u.mid.value.set(middle);u.base.value.set(base);u.night.value=+(env==='night');u.cloud.value=env==='night'?.06:env==='rain'?1.35:.85;
   dir.set(-.806,env==='dusk'?.355:1.19,-.609).normalize();u.sun.value.copy(dir);
   scene.fog.color.set(fog);scene.fog.density=density;
   scene.environmentIntensity=env==='night'?.169:env==='rain'?.691:env==='dusk'?.714:1;
   sun.color.set(light);sun.intensity=intensity;hemi.intensity=fill;hemi.color.set(env==='night'?0x89adf7:0xd8ebff);
   asphalt.roughness=env==='rain'?.282:.914;asphalt.color.set(env==='rain'?0x929ba7:0xffffff);
   water.uniforms.hue.value.set(env==='night'?0x152a45:env==='rain'?0x63829a:0x439fb5);
   const dim=['night','dusk'].includes(env);
   for(let m of [bulb,lampWindow,nightWindow])m.emissive.set(dim?0xffd495:0);
   for(let m of facades){m.emissiveMap=m.map;m.emissive.set(dim?0x866343:0);m.needsUpdate=true}
   lastEnv=env
  }
  sky.sky.position.copy(camera.position);water.uniforms.clock.value=sim.time;
  const target=road(sim.s+10,sim.d);
  sun.target.position.set(Math.round(target.x*5)/5,0,Math.round(target.z*5)/5);
  sun.position.copy(sun.target.position).addScaledVector(dir,89);
  for(let l of lights){
   let i=['red','yellow','green'].indexOf(sim.light(l.i));
   if(l.state!==i)l.bulbs.forEach((m,j)=>m.color.set(j%3===i?lensColors[i]:0x242f34));l.state=i
  }
 }
}
export {makeWorld};
