import {T,V,color,mix,canvasMap,solid,flat,lit,group,mesh,box,oval,cyl,rod,tube,surface,interpolate,batch,shadow,panel,labelMap} from './geometry.mjs';
import {TAU,PI,clamp,prng,road,delta,ease} from './sim.mjs';

const rim=solid(0xced6df,{roughness:.23,metalness:.85}),tire=lit(0x12151a),rubber=solid(0x0a0d12,{roughness:.53}),satin=solid(0x232930,{metalness:.58,roughness:.39}),gloss=solid(0x0a0e14,{metalness:.43,roughness:.16});
const glass=solid(0x182531,{metalness:.53,roughness:.115,envMapIntensity:1.05,side:T.DoubleSide});
const light=flat(0xeaffff), red=flat(0xff302b),orange=flat(0xffac30),darkRed=solid(0x57040c);
function wheel(){
 let w=group();
 const disc=(mat,r,l,x)=>{let a=cyl(w,mat,r,l,x,0,0,48);a.rotation.z=PI/2;return a};
 disc(tire,.364,.256,0);disc(rubber,.343,.27,0);
 const ring=(rr,tr,mat,x)=>{let a=mesh(w,new T.TorusGeometry(rr,tr,8,48),mat,x);a.rotation.y=PI/2};
 for(let i of [-1,1]){ring(.335,.039,tire,.092*i);ring(.309,.007,rubber,.131*i)}
 disc(satin,.285,.272,0);disc(gloss,.268,.277,0);disc(rim,.095,.296,0);
 disc(satin,.078,.30,0);ring(.271,.008,rim,.139);
 for(let i=0;i<10;i++){
  let a=group(w);a.rotation.x=i*PI/5;
  let k=box(a,rim,.023,.187,.036,.14,.178,0);k.rotation.x=.24;
  k=box(a,satin,.022,.17,.041,.141,.175,.038);k.rotation.x=.24
 }
 return batch(w)
}
function makeEV(){
 const root=group(),pivot=group(root),body=group(pivot);
 const paint=solid(0xe1e8e9,{roughness:.25,metalness:.32,side:T.DoubleSide,envMapIntensity:1.15});
 const tail=flat(0xff3026),beam=flat(0xff7765);
 const profile=[
  [-2.41,.64,.625,.61,.36],[-2.35,.84,.699,.674,.304],[-2.18,.945,.78,.708,.254],
  [-1.93,1.003,.843,.791,.23],[-1.65,1.035,.895,.871,.204],[-1.45,1.037,.92,.917,.196],
  [-1.21,1.021,.948,.93,.182],[-.98,1.002,.97,.95,.18],[-.53,.987,.996,.96,.18],
  [.1,.985,1.01,.985,.18],[.62,1.015,1.044,1.025,.18],[1.1,1.052,1.084,1.053,.18],
  [1.48,1.062,1.103,1.061,.189],[1.8,1.04,1.11,1.06,.214],[2.06,1,1.097,1.026,.222],
  [2.245,.953,1.065,.997,.258],[2.357,.87,1.01,.955,.305],[2.39,.794,.976,.935,.344]
 ];
 function shell(z,t,side){
  let [,w,top,hip,lo]=interpolate(profile,z);
  let r=Math.min(Math.abs(z-1.487),Math.abs(z+1.487));
  let arch=r<.426?.366+Math.sqrt(.426**2-r**2):lo;
  let low=Math.max(lo,arch);
  let pts=[[0,.92,lo],[.06,.981,.29],[.34,.974,.545],[.59,1,.79],[.78,.993,hip-.04],[.944,.96,hip+.012],[1,.9,top]];
  let [,x,y]=interpolate(pts,t);y=Math.max(y,low+(top-low)*.1*t);
  return [side*x*w,y,z]
 }
 const canopy=[
 [-1.12,.852,.958,.943],[-1.02,.857,1.005,.952],[-.79,.838,1.16,.97],[-.54,.811,1.318,.99],
 [-.31,.777,1.431,1.003],[-.04,.75,1.487,1.013],[.28,.744,1.507,1.033],[.63,.75,1.499,1.051],[.88,.765,1.46,1.061],[1.13,.789,1.395,1.069],[1.47,.828,1.27,1.079],[1.8,.856,1.155,1.096],[2.01,.864,1.105,1.098]
 ];
 function roof(z,t,side=1){
  const [,w,top,belt]=interpolate(canopy,z);
  const wt=interpolate(profile,z)[1]*.906;
  let [,x,y]=interpolate([[0,wt,belt],[.7,w+.027,mix(belt,top,.765)],[.88,w,top-.039],[1,w-.064,top-.017]],t);
  return [side*x,y,z]
 }
 for(let sign of [-1,1]){
  surface(body,paint,160,18,(u,v)=>shell(mix(-2.41,2.39,u),v,sign),sign>0);
  surface(body,paint,96,6,(u,v)=>{
   const z=mix(-2.41,2.39,u);let [x,y]=shell(z,1,sign);
   return [x*v,y+.019*(1-v*v),z]
  },sign<0);
  surface(body,glass,56,12,(u,v)=>roof(mix(-1.12,2.01,u),v,sign),sign>0);
  surface(body,paint,45,4,(u,v)=>{
   let z=mix(-1.115,2.006,u),[x,y]=roof(z,.87+.13*v,sign);
   return [x+sign*.008,y+.008,z]
  },sign>0);
  for(let [z0,z1,width,mat] of [[-1.09,-.31,.048,paint],[.15,.2,.08,gloss],[1.735,1.17,.43,paint]]){
   surface(body,mat,6,8,(u,v)=>{
    let z=mix(z0,z1,v)+width*(u-.5);let [x,y]=roof(z,v,sign);
    return [x+sign*.012,y+.008,z]
   },sign<0)
  }
  tube(body,gloss,.016,canopy.map(([z])=>roof(z,.04,sign)));
  tube(body,rim,.007,canopy.slice(1,-1).map(([z])=>roof(z,.012,sign)));
  tube(body,gloss,.016,canopy.slice(1,12).map(([z])=>roof(z,.86,sign)));
  for(let z of [-.965,.19,1.101]){
   tube(body,satin,.005,[.11,.33,.58,.73,.89,1].map(t=>{let [x,y]=shell(z,t,sign);return [x+sign*.004,y,z]}));
  }
  for(let z of [.04,.949])box(body,gloss,.03,.029,.178,sign*interpolate(profile,z)[1]*.984,.89,z);
  box(body,gloss,.094,.102,2.22,sign*.956,.224,0);
  for(let z of [-1.487,1.487]){
   let path=[];for(let i=0;i<=30;i++){
    let zz=z+.414*Math.cos(PI*i/30),y=.36+.414*Math.sin(PI*i/30);
    path.push([sign*(interpolate(profile,zz)[1]-.014),y,zz])
   }
   tube(body,rubber,.024,path,6)
  }
  rod(body,gloss,.026,V(sign*.91,1.0,-.79),V(sign*1.076,1.091,-.752));
  oval(body,gloss,.169,.071,.092,sign*1.117,1.112,-.779);
  oval(body,paint,.168,.05,.089,sign*1.117,1.139,-.786);
  oval(body,rim,.132,.048,.016,sign*1.127,1.112,-.707)
 }
 surface(body,glass,64,24,(u,v)=>{
  let z=mix(-1.108,1.98,u),t=2*v-1,[x,y]=roof(z,1);
  return [x*t,y+.026*(1-t*t)+.008,z]
 });
 for(let z of [-.27,1.005]){
  let [x,y]=roof(z,1);tube(body,gloss,.012,[[-x,y+.01,z],[0,y+.04,z],[x,y+.01,z]]);
 }
 box(body,rubber,1.72,.21,3.95,0,.31,0);
 const exhaust=solid(0x151c23,{roughness:.4,metalness:.55,side:T.DoubleSide});
 function fascia(back,t,v){
  let a=Math.abs(t),z=back?2.39:-2.41;
  let [,w,top,,lo]=interpolate(profile,z);
  let y=mix(lo,top,v);
  let zz=back?z+.059*Math.sin(PI*v)-.02*a**2:z-.066*Math.sin(PI*v)+.028*a**2;
  return [t*w,y+.018*(1-a*a)*v,zz]
 }
 for(let back of [true,false]){
  surface(body,paint,32,12,(u,v)=>fascia(back,2*u-1,v),!back);
  for(let s of [-1,1])surface(body,paint,6,12,(u,v)=>{
   let x=fascia(back,s,v),b=shell(back?2.39:-2.41,v,s);return x.map((n,i)=>mix(n,b[i],u))
  },s<0)
 }
 // Tapered tail panel, sequential light blades, deep lower diffuser.
 function rear(x,y,offset=0){return [x,y,2.462-.068*(x/.87)**6-.17*Math.max(0,Math.abs(x)-.82)+offset]}
 surface(body,gloss,44,6,(u,v)=>{let x=(2*u-1)*mix(.848,.947,v);return rear(x,mix(.795-.026*Math.abs(x),.941+.026*x*x,v))});
 const span=(m,r,y,wide,offset,bow=0)=>tube(body,m,r,Array.from({length:25},(_,i)=>{let t=2*i/24-1;return rear(t*wide,y+bow*t*t,offset)}));
 span(darkRed,.033,.883,.914,.01,.029);
 span(tail,.015,.893,.915,.034,.02);
 span(beam,.0055,.897,.91,.046,.02);
 span(gloss,.029,.998,.887,-.053,.009);
 for(let s of [-1,1]){
  tube(body,tail,.018,[rear(s*.92,.906,.012),rear(s*.878,.855,.027),rear(s*.77,.842,.022),rear(s*.544,.84,.012)]);
  tube(body,tail,.016,[rear(s*.912,.911,.02),[s*.948,.921,2.27],[s*.983,.927,2.13],[s*1.002,.94,2.025]]);
  for(let i=0;i<8;i++){
   let x=.586+i*.037;let [xx,y,z]=rear(s*x,.857+.016*i/8,.016);
   let a=box(body,tail,.014,.032,.018,xx,y,z);a.rotation.z=-s*.42
  }
  let a=box(body,gloss,.129,.187,.118,s*.757,.46,2.356);a.rotation.z=-s*.44;
  box(body,red,.115,.019,.04,s*.763,.469,2.428);
  const blade=[[0,.614,-2.446],[s*.325,.61,-2.437],[s*.604,.598,-2.44],[s*.784,.622,-2.381],[s*.914,.684,-2.23],[s*.967,.769,-2.026]];
  tube(body,gloss,.041,blade);
  tube(body,light,.01,blade.map(([x,y,z])=>[x,y+.009,z-.038]));
  tube(body,light,.009,[[s*.519,.586,-2.477],[s*.677,.577,-2.46],[s*.766,.582,-2.428],[s*.809,.546,-2.402],[s*.819,.411,-2.37]]);
  box(body,gloss,.153,.131,.119,s*.777,.426,-2.34).rotation.z=-s*.32
 }
 surface(body,exhaust,36,8,(u,v)=>{
  let t=2*u-1;return [t*mix(.797,.886,v),mix(.216+.075*Math.abs(t),.408+.065*t*t,v),2.41+.051*Math.sin(PI*v)-.117*t**4]
 });
 for(let x of [-.684,-.563,.563,.684])box(body,satin,.038,.087,.132,x,.31,2.354);
 box(body,gloss,1.3,.143,.114,0,.36,-2.416);
 box(body,gloss,1.657,.038,.24,0,.256,-2.279);
 const badge=flat(0xffffff,{map:labelMap('AUVRON','#141c25',null,107,34),transparent:true,depthWrite:false});
 panel(body,badge,.802,.143,0,.702,2.467);
 box(body,rubber,.464,.133,.027,0,.497,2.464);
 panel(body,flat(0xffffff,{map:labelMap('AV  01','#d2e5ee','#15202b',120,10)}),.432,.104,0,.498,2.479);
 panel(body,flat(0xffffff,{map:labelMap('AUVRON','#effaff','#142030',96,24)}),.45,.108,0,.371,-2.48).rotation.y=PI;
 batch(body);
 shadow(root,3.38,6.38,0,.026,0,.93);shadow(root,2.55,5.65,0,.028,0,.81);
 let wh=wheel(),wheels=[];
 for(let sign of [-1,1])for(let z of [-1.487,1.487]){
  let g=group(root);g.position.set(sign*.925,.365,z);
  let w=wh.clone();w.rotation.y=sign<0?PI:0;g.add(w);wheels.push({g,w,sign,z})
 }
 let blink=[-1,1].map(sign=>box(pivot,orange,.191,.029,.037,sign*.733,.836,2.472));
 const brakes=box(pivot,red,.758,.018,.048,0,1.461,.944);
 const glare=canvasMap(128,128,c=>{
  const g=c.createRadialGradient(64,64,0,64,64,64);
  g.addColorStop(0,'rgba(255,255,255,.95)');g.addColorStop(.21,'rgba(255,255,255,.29)');g.addColorStop(1,'rgba(255,255,255,0)');c.fillStyle=g;c.fillRect(0,0,128,128)
 });
 const glow=flat(0xff2034,{map:glare,transparent:true,blending:T.AdditiveBlending,depthWrite:false});
 const frontLight=flat(0xb2e4ff,{map:glare,transparent:true,blending:T.AdditiveBlending,depthWrite:false});
 for(let s of [-1,1]){
  panel(pivot,glow,1.638,.327,s*.44,.888,2.544);
  panel(pivot,frontLight,.853,.486,s*.681,.591,-2.512).rotation.y=PI;
  const spill=panel(root,glow,1.3,2.962,s*.631,.068,2.31);spill.rotation.x=-PI/2
 }
 return {root,paint,update(sim){
  pivot.rotation.x=-sim.acc*.0036;
  pivot.rotation.z=-Math.sin(sim.steer)*sim.v*.031;
  for(let {g,w,sign,z} of wheels){
   if(z<0)g.rotation.y=-sim.steer;
   w.rotation.x=-sign*sim.distance/.364
  }
  let brake=sim.brake>.08||sim.emergency;
  tail.color.set(brake?0xff1705:0xff2936);beam.color.set(brake?0xffdeab:0xff6459);
  brakes.visible=brake;
  const dim=sim.env==='night'||sim.env==='dusk'||sim.env==='rain';
  glow.opacity=dim?(brake?.59:.27):(brake?.13:.043);
  frontLight.opacity=dim?.78:.157;
  blink.forEach((o,i)=>o.visible=sim.time%1<.5&&(sim.emergency||!!sim.plan&&((sim.goal<4)===(i===0))));
 }}
}
const autoColors=[0xe7edf0,0x245b85,0xb52524,0xe7a048,0x9aabb9,0x333840];
const materials=new Map();
function actorCar(o){
 let truck=o.type==='van',c=autoColors[o.color],k=c+(truck?'.van':'');
 if(!materials.has(k)){
  const p=group(),b=solid(c,{roughness:.31,metalness:.3,side:T.DoubleSide});
  const profile=[[-2.27,.681,.65],[-2.05,.9,.791],[-1.59,.966,.88],[-.98,.95,.944],[.41,.949,.954],[1.71,.958,.999],[2.15,.93,1.009],[2.264,.846,.91]];
  for(let s of [1,-1]){
   surface(p,b,26,9,(u,v)=>{
    let [z,w,top]=interpolate(profile,mix(-2.27,2.264,u));
    let [,x,y]=interpolate([[0,.865,.21],[.15,.994,.37],[.8,1,top-.084],[1,.89,top]],v);
    return [s*x*w,y,z]
   },s===1);
   for(let z of [-1.42,1.42]){
    let w=cyl(p,tire,.357,.266,s*.855,.35,z,18);w.rotation.z=PI/2;
    let r=cyl(p,rim,.236,.028,s*.98,.35,z,16);r.rotation.z=PI/2;
    cyl(p,satin,.115,.028,s*.99,.35,z,10).rotation.z=PI/2
   }
   box(p,b,.171,.123,.183,s*1.009,1.063,-.71);
   box(p,light,.395,.068,.136,s*.627,.655,-2.199).rotation.y=-s*.28;
   box(p,gloss,.551,.141,.09,s*.589,.778,2.289);
   box(p,red,.503,.051,.064,s*.584,.792,2.322);
   box(p,red,.065,.092,.071,s*.789,.756,2.318);
   box(p,gloss,.03,.055,2.14,s*.949,.267,0)
  }
  for(let [z,w,top] of [profile[0],profile[profile.length-1]])box(p,b,1.89*w,top-.212,.07,0,(top+.212)/2,z);
  box(p,b,1.756,.29,3.832,0,.591,0);
  surface(p,b,26,6,(u,v)=>{
   let [z,w,y]=interpolate(profile,mix(-2.27,2.264,u));return [(v*2-1)*w*.91,y+.025*Math.sin(v*PI),z]
  });
  const cab=truck?[[-1.36,.84,.91],[-.76,.819,1.966],[1.97,.84,1.99],[2.1,.857,1.012]]:[[-1.26,.84,.947],[-.34,.76,1.45],[.15,.756,1.501],[.647,.771,1.48],[1.79,.86,.98]];
  surface(p,glass,18,4,(u,v)=>{
   let [z,w,h]=interpolate(cab,mix(cab[0][0],cab.at(-1)[0],u));return [w*(2*v-1),h+.031*Math.sin(v*PI),z]
  });
  for(let sign of [1,-1]){
   surface(p,glass,24,3,(u,v)=>{
    let [z,w,h]=interpolate(cab,mix(cab[0][0],cab.at(-1)[0],u));return [sign*mix(.886,w,v),mix(.901,h,v),z]
   },sign===1);
   for(let i=0;i<cab.length-1;i++)rod(p,b,.049,V(sign*cab[i][1],cab[i][2],cab[i][0]),V(sign*cab[i+1][1],cab[i+1][2],cab[i+1][0]));
   rod(p,gloss,.048,V(sign*.888,.91,.14),V(sign*.777,truck?1.975:1.481,.127));
  }
  if(truck){box(p,b,1.8,1.31,2.21,0,1.366,.94);box(p,glass,1.63,.634,.032,0,1.533,2.06)}
  else oval(p,b,.78,.056,.706,0,1.468,.171);
  box(p,gloss,1.52,.143,.074,0,.356,-2.27);box(p,gloss,1.6,.127,.071,0,.318,2.25);
  box(p,lit(0xe4e4df),.402,.102,.036,0,.521,2.31);box(p,gloss,1.343,.078,.07,0,.81,2.272);
  box(p,red,.938,.021,.026,0,.804,2.313);
  materials.set(k,batch(p))
 }
 let root=group();root.add(materials.get(k).clone());shadow(root,3.24,5.78);
 const brake=box(root,red,1.45,.046,.017,0,.785,2.356);
 return {root,update:o=>{brake.visible=o.braking||(o.type==='block'&&o.age%1<.5)}}
}
function person(o){
 let root=group(),cycle=o.type==='cycle',rider=group(root);
 const p=group(rider),c=o.color,skin=lit([0xc88253,0x88573f,0xe7ac83,0xd09675,0x86523e,0xf9c69e][c]);
 const shirt=lit([0x2789bc,0xffab2d,0x49a48c,0xca4238,0xf4e7d6,0x2b3e5e][c]);
 const pants=lit(c===5?0xb29473:0x253248),shoes=lit(c%2?0xf4f4f0:0x201d23);
 if(cycle){
  let frame=group(root);
  for(let sign of [-1,1]){
   let wheel=mesh(frame,new T.TorusGeometry(.331,.028,4,18),rubber,0,.337,sign*.59);wheel.rotation.y=PI/2;
   rod(frame,satin,.027,V(0,.34,.59*sign),V(0,.82,.19*sign));
   rod(frame,rim,.017,V(0,.34,.59*sign),V(0,.33,0))
  }
  rod(frame,orange,.032,V(0,.33,0),V(0,.91,.226));
  rod(frame,orange,.031,V(0,.33,0),V(0,.883,-.392));
  rod(frame,rubber,.026,V(0,.34,-.59),V(0,1.04,-.44));box(frame,rubber,.48,.045,.042,0,1.031,-.44);
  batch(frame);rider.position.set(0,.112,.137);p.position.z=-.18
 }
 cyl(p,shirt,.158,.542,0,1.182,0,10,1.18).scale.z=.117;
 oval(p,shirt,.225,.117,.139,0,1.414,0);
 cyl(p,skin,.075,.155,0,1.528,-.014,8);oval(p,skin,.115,.151,.119,0,1.649,-.017);
 oval(p,cycle?orange:rubber,.125,.115,.13,0,1.719,-.003);
 if(c===1||c===4)box(p,shirt,.15,.039,.125,0,1.726,-.132);
 if(c%2)oval(p,satin,.155,.223,.101,0,1.24,.122);
 batch(p);let limbs=[];
 for(let sign of [-1,1]){
  let leg=group(rider);leg.position.set(sign*.097,.94,0);
  let arm=group(rider);arm.position.set(sign*.215,1.422,cycle?-.171:0);
  cyl(leg,pants,.073,.465,0,-.218,0,8,1.18);
  let shin=group(leg);shin.position.y=-.438;
  cyl(shin,pants,.055,.426,0,-.208,0,8,1.28);
  box(shin,shoes,.125,.106,.241,0,-.436,-.038);batch(shin);
  cyl(arm,shirt,.058,.301,0,-.115,0,8,1.25);
  rod(arm,skin,.047,V(0,-.241,0),V(0,-.528,-.126));oval(arm,skin,.053,.081,.055,0,-.53,-.128);batch(arm);
  limbs.push({arm,leg,shin,sign})
 }
 shadow(root,cycle?1.17:.83,cycle?2.26:.89,0,.02,0,.72);
 return {root,update:o=>{
  let step=Math.sin(o.age*(cycle?6.2:5.77)+o.id)*Math.min(1,Math.abs(o.v)+Math.abs(o.vd));
  rider.position.y=(cycle?.083:0)+Math.abs(step)*.038;
  for(let {arm,leg,shin,sign} of limbs){
   arm.rotation.x=cycle?.56:-step*sign*.439;
   leg.rotation.x=cycle?.929+step*sign*.495:step*sign*.538;
   shin.rotation.x=cycle?-1.14-step*sign*.59:-Math.max(0,-step*sign)*.54
  }
 }}
}
function obstacle(o){
 const root=group(),p=group(root),amber=lit(0xff6b12),white=lit(0xfff5e1);
 if(o.type==='cone'){
  for(let sign of [-1,1]){
   for(let k=0;k<3;k++){
    let z=-1.6+k*1.72,x=.88*sign;
    box(p,rubber,.381,.082,.381,x,.041,z);cyl(p,amber,.171,.66,x,.38,z,9,.12);cyl(p,white,.106,.124,x,.427,z,9,.76)
   }
   box(p,satin,.067,.92,.064,.638*sign,.46,.77);
   box(p,rubber,.282,.056,.56,.638*sign,.028,.77)
  }
  box(p,white,1.71,.389,.132,0,.77,.77);
  for(let x=-.66;x<.79;x+=.343)box(p,amber,.158,.442,.14,x,.77,.77).rotation.z=-.52;
  for(let sign of [-1,1])oval(p,orange,.094,.094,.059,.661*sign,1.052,.77)
 }else{
  for(let [x,y,z] of [[-.26,.312,.15],[.28,.354,-.403],[.139,.754,.092]]){
   box(p,lit(0xc89351),.736,.618,.73,x,y,z);box(p,lit(0x78512e),.084,.622,.747,x,y,z);
   box(p,white,.176,.097,.012,x-.173,y+.15,z+.369)
  }
 }
 batch(p);shadow(root,2.8,o.type==='cone'?5.431:2.4);return {root,update:()=>{}}
}
class MovingWorld{
 constructor(scene){
  this.group=group(scene);this.cars=new Map();this.pool=new Map();this.ego=makeEV();scene.add(this.ego.root)
 }
 recycle(id,m){
  if(!this.pool.has(m.key))this.pool.set(m.key,[]);
  this.pool.get(m.key).push(m);this.group.remove(m.root);this.cars.delete(id)
 }
 clear(){for(let [id,m] of this.cars)this.recycle(id,m)}
 update(sim,mode){
  const main=road(sim.s,sim.d),ego=this.ego;
  ego.root.position.set(main.x,0,main.z);ego.root.rotation.y=-main.a-sim.heading;ego.update(sim);
  ego.root.visible=mode!==2;
  const visible=new Set();
  for(let o of sim.actors){
   let range=delta(o.s,sim.s);
   if(Math.abs(range)>(o.sidewalk?52:118)||((mode===0||mode===2)&&range< -15)||mode===4&&range>22)continue;
   let m=this.cars.get(o.id);
   if(!m){
    let key=o.type+'-'+o.color;
    m=this.pool.get(key)?.pop()||(o.type==='ped'||o.type==='cycle'?person(o):o.type==='cone'||o.type==='box'?obstacle(o):actorCar(o));m.key=key;
    this.cars.set(o.id,m);this.group.add(m.root)
   }
   let po=road(o.s,o.d);
   m.root.position.set(po.x,o.sidewalk||o.walk&&Math.abs(o.d)>8.87?.162:0,po.z);
   m.root.rotation.y=-po.a-(o.walk?-PI/2:o.v<0?PI:Math.atan2(o.vd,Math.max(1,o.v)));
   m.update(o);visible.add(o.id);
  }
  for(let [id,m] of this.cars)if(!visible.has(id))this.recycle(id,m)
 }
}
export {MovingWorld};
