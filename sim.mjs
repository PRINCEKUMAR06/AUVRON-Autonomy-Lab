// Auvron simulation core. Distance along the road is s, rightward distance is d.
// Physics runs at 60 Hz. Graphics and DOM updates are independent.
const TAU=2*Math.PI, PI=Math.PI, RAD=PI/180;
const clamp=(n,l,h)=>Math.max(l,Math.min(h,n)), mix=(a,b,f)=>a+(b-a)*f;
const mod=(a,b)=>(a%b+b)%b, ease=(v)=>{v=clamp(v,0,1);return v*v*(3-2*v)};
const angle=a=>mod(a+PI,TAU)-PI;
function prng(seed) {return ()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296}}
const R=60, NS=364, EW=232, A=PI*R/2, L=2*(NS+EW)+TAU*R;
const Q=[0,NS,NS+A,NS+A+EW,NS+2*A+EW,2*NS+2*A+EW,2*NS+3*A+EW,2*NS+3*A+2*EW,L];
const sections=['Ocean Avenue','Marina Bend','Gallery Row','Museum Bend','Central Boulevard','Station Bend','Palm Gardens','Harbor Bend'];
const LANES=[3.05,6.75], INNER=LANES[0], OUTER=LANES[1];
const crossings=[106,268,Q[2]+115,Q[4]+88,Q[4]+257,Q[6]+119];
const stops=[
 {s:194,name:'Marina Pier'},{s:Q[2]+162,name:'Art Museum'},
 {s:Q[4]+179,name:'Central Plaza'},{s:Q[6]+179,name:'Palm Gardens'}
];
const delta=(s,r)=>mod(s-r+L/2,L)-L/2;
function road(s,d=0){
  s=mod(s,L);
  let i=0;while(i<7 && s>=Q[i+1])i++;
  let a=(i>>1)*PI/2,t=s-Q[i],x=0,z=0;
  if(i<2){z=i?-NS:-t}
  else if(i<4){x=R+(i===3?EW:t);z=-NS-R}
  else if(i<6){x=2*R+EW;z=-NS+(i===5?NS:t)}
  else{x=R+EW-(i===7?EW:t);z=R}
  let k=i%2/R;
  if(k){x+=Math.cos(a)*R;z+=Math.sin(a)*R;a+=t/R;d-=R}
  const sn=Math.sin(a),cs=Math.cos(a);
  return {x:x+d*cs,z:z+d*sn,a,sn,cs,k,i};
}
const scenarios=[
 {name:'Coastal cruise',icon:'Waves',desc:'Mixed traffic on a seaside circuit',s:46,v:10.5,env:'sun',event:'tour'},
 {name:'Pedestrian crossing',icon:'PersonStanding',desc:'Yield at a busy crosswalk',s:211,v:11.7,env:'sun',event:'walk'},
 {name:'Lane closure',icon:'TrafficCone',desc:'Plan a pass around a work zone',s:Q[2]+26,v:12.5,env:'sun',event:'cone'},
 {name:'Sudden braking',icon:'OctagonAlert',desc:'React to a hard stop ahead',s:Q[4]+135,v:12.9,env:'sun',event:'brake'},
 {name:'Red light',icon:'TrafficLights',desc:'Brake, hold, then move on green',s:45,v:12,env:'dusk',event:'light'},
 {name:'Rainy commute',icon:'CloudRain',desc:'Wet roads and a merging car',s:Q[4]+154,v:10,env:'rain',event:'cut'},
 {name:'Night drive',icon:'MoonStar',desc:'Track traffic after dark',s:Q[6]+6,v:10,env:'night',event:'cycle'},
 {name:'Low visibility',icon:'CloudFog',desc:'Find a blocked lane in the mist',s:Q[2]+40,v:8.5,env:'fog',event:'block'}
];
const climates={
 sun:{name:'Sunny',icon:'Sun',grip:1,sight:105,speed:1,temp:23},
 dusk:{name:'Sunset',icon:'Sunset',grip:1,sight:95,speed:.94,temp:20},
 rain:{name:'Rain',icon:'CloudRain',grip:.73,sight:71,speed:.77,temp:16},
 fog:{name:'Fog',icon:'CloudFog',grip:.84,sight:49,speed:.61,temp:15},
 night:{name:'Night',icon:'Moon',grip:.94,sight:78,speed:.86,temp:17}
};
const hazards={
 walk:['Pedestrian','PersonStanding'],cone:['Roadworks','TrafficCone'],block:['Stalled car','CarFront'],brake:['Hard braking','OctagonAlert'],cut:['Lane cut-in','Waypoints'],cycle:['Cyclist','Bike'],box:['Fallen cargo','Box'],light:['Red light','TrafficLights']
};
const titles={car:'Vehicle',van:'Van',ped:'Pedestrian',cone:'Roadworks',box:'Cargo',cycle:'Cyclist',block:'Stopped car'};
const isCar=o=>['car','van','block'].includes(o.type);
const vulnerable=o=>o.type==='ped'||o.type==='cycle';
const stopGap=(v,g)=>Math.sqrt(2*g*Math.max(0,v));
const approach=(d,g)=>Math.max(0,Math.sqrt(2*g*Math.max(0,d)+(g*.69)**2)-g*.69);
const stepTo=(n,target,amount)=>n+clamp(target-n,-amount,amount);
const DT=1/60;
const rayCount=1080;
const rayTable=Array.from({length:rayCount},(_,i)=>[Math.sin(i*TAU/rayCount),-Math.cos(i*TAU/rayCount)]);
// Synthetic planar ranging. A horizontal ray keeps only its first footprint hit.
// Tracks and control retain the scenario's object metadata, even through occlusion.
function lidar(sim){
 let p=road(sim.s,sim.d),distances=new Float32Array(rayCount).fill(Infinity),hits=new Array(rayCount);
 for(const tr of sim.tracks){
  let o=tr.o,pt=road(o.s,o.d),dx=p.x-pt.x,dz=p.z-pt.z;
  const a=pt.a+(o.walk?-PI/2:Math.atan2(o.vd,Math.max(1,o.v))),ca=Math.cos(a),sa=Math.sin(a);
  const x=dx*ca+dz*sa,z=dz*ca-dx*sa;
  const mid=Math.atan2(-dx,dz)*rayCount/TAU,half=Math.asin(Math.min(1,Math.hypot(o.len,o.w)*.5/tr.range))*rayCount/TAU;
  o.returns=0;
  for(let i=Math.floor(mid-half);i<=Math.ceil(mid+half);i++){
   let j=mod(i,rayCount),[u,v]=rayTable[j];
   const ix=1/(u*ca+v*sa||1e-10),iz=1/(v*ca-u*sa||1e-10);
   const d0=(-o.w/2-x)*ix,d1=(o.w/2-x)*ix,e0=(-o.len/2-z)*iz,e1=(o.len/2-z)*iz;
   const t=Math.max(Math.min(d0,d1),Math.min(e0,e1));
   if(t>0&&t<=Math.min(Math.max(d0,d1),Math.max(e0,e1))&&t<distances[j]){
    distances[j]=t;hits[j]=o
   }
  }
 }
 let returns=[];
 for(let j=0;j<rayCount;j++)if(hits[j]){
  let o=hits[j],d=distances[j],[u,v]=rayTable[j];o.returns++;
  returns.push({x:p.x+u*d,z:p.z+v*d,o})
 }
 sim.returns=returns
}
class Simulation {
 constructor(index=0){this.reset(index)}
 reset(index=this.index,config=this.config){
  this.config=index===scenarios.length?config:null;
  const sc=this.config?{s:Q[config.zone]+21,v:Math.min(config.limit/3.6,10),env:config.weather,event:'custom'}:scenarios[index];
  this.queue=this.config?config.events.map(({at,type})=>({at,type,next:at})).sort((a,b)=>a.at-b.at):[];
  this.notice='';this.flight=[];this.destination=null;this.arrived=false;this.stopAt=Infinity;
  Object.assign(this,{index,env:sc.env,limit:50,traffic:'Normal',autopilot:true,emergency:false,paused:false,collision:false,
   time:0,step:0,distance:0,routeDistance:0,lastRecord:-1,couldStop:false,s:sc.s,d:OUTER,v:sc.v,acc:0,heading:0,steer:0,goal:OUTER,plan:null,passed:0,stops:0,
   soc:84,battery:27.2,motor:39.3,energy:0,recovered:0,watts:0,rpm:0,throttle:0,brake:0,
   clockOffset:sc.event==='light'?17:0,id:0,actors:[],events:[],log:[],tracks:[],focus:null,
   action:'Cruising',emergencyCount:0,aeb:false,hold:0,signalOverride:null,signalSkip:[],redRuns:0,nextAmbient:13,serial:0,
   tripMin:Infinity,tripMax:sc.v,signals:0,camHeading:road(sc.s).a,lastChange:-10,plannerTimer:0,weatherChanged:false});
  if(this.config){
   this.traffic=config.traffic;this.limit=config.limit;this.nextAmbient=Infinity
  }
  this.rng=prng(index*11+526);
  this.add('car',sc.s+(index===0?17:65),INNER,index===0?11.3:10.9,{color:1});
  if(index===0)this.add('van',sc.s+72,OUTER,10.4,{color:4});
  for(let k=0;k<13;k++){
   this.add(k%5===2?'van':'car',sc.s+135+104*k+(k%4)*9,LANES[k%2],8.5+this.rng()*5,{color:k%6});
  }
  for(let k=0;k<19;k++){
   this.add(k%4===3?'van':'car',sc.s+33+k*82+(k%3)*12,-LANES[k%2],-11.3-this.rng()*2,{color:(k+2)%6});
  }
  for(let k=0;k<54;k++)this.add('ped',sc.s+16.5+k*29.1+this.rng()*3,(k%3===2?-1:1)*(9.45+this.rng()*1.25),(k%2?1:-1)*(.77+this.rng()*.68),{sidewalk:true,color:k%6});
  this.add('ped',sc.s+19.1,10.2,-1.15,{sidewalk:true,color:5});
  if(index===0){
   this.add('ped',sc.s+43,10.3,0,{sidewalk:true,color:3});
   this.spawnWalk(crossings[0],12.7,-1.45,2.6);
  }else if(sc.event==='walk'){
   this.spawnWalk(crossings[1],10.6,-1.22,2.9);
   this.spawnWalk(crossings[1]+1.5,11.7,-1.34,3.6);
  }else if(sc.event!=='light'&&!this.config)this.inject(sc.event,true);
  this.setTraffic(this.traffic);
  this.record('Autopilot engaged');this.sense();lidar(this);this.choose(0);this.drivePower(0);this.sample()
 }
 add(type,s,d,v=0,opt={}){
  let len=isCar({type})?4.55:type==='cone'?5:type==='box'?1.45:type==='cycle'?1.8:.58;
  let obj={type,s:mod(s,L),d,v,base:v,vd:0,id:++this.id,color:this.id%6,len,w:type==='ped'?.56:type==='cycle'?.65:type==='box'?1.3:1.94,h:type==='van'?2.05:type==='ped'||type==='cycle'?1.79:type==='cone'?1.15:type==='box'?1.1:1.49,
   born:this.time,age:0,life:Infinity,braking:false,...opt};
  this.actors.push(obj);return obj
 }
 spawnWalk(s,d,vd,wait=0){
  return this.add('ped',s,d,0,{walk:vd,wait,life:wait+18,special:true})
 }
 record(msg){
  this.events.unshift({t:this.time,msg});if(this.events.length>60)this.events.pop()
 }
 navigate(index){
  let stop=stops[index];this.arrived=false;
  if(!stop){this.destination=null;this.stopAt=Infinity;this.record('Continuous drive');return}
  let ahead=mod(stop.s-this.s,L);
  if(ahead<Math.max(12,this.v*this.v/(2*this.maxBrake)+9))ahead+=L;
  this.stopAt=this.routeDistance+ahead;this.destination=stop;
  if(!this.autopilot&&!this.emergency)this.setAuto(true);
  this.record('Destination · '+stop.name)
 }
 get remaining(){return Math.max(0,this.stopAt-this.routeDistance)}
 setAuto(v){
  if(this.collision||this.soc<=0)return;
  if(!v&&this.destination)this.navigate(-1);
  this.autopilot=v;this.plan=null;this.goal=this.d>4.9?OUTER:INNER;this.hold=0;this.emergency=false;
  this.record(v?'Autopilot engaged':'Manual control')
 }
 setEmergency(v){
  if(this.collision||this.soc<=0)return;
  this.emergency=v;this.record(v?'Emergency stop requested':'Emergency stop released')
 }
 setWeather(env){this.env=env;this.record(climates[env].name+' conditions')}
 setTraffic(level){
  this.traffic=level;
  const far=o=>Math.abs(delta(o.s,this.s))>95;
  if(level!=='Busy')this.actors=this.actors.filter(o=>!o.extra||!far(o));
  if(level==='Light')this.actors=this.actors.filter(o=>o.special||!o.base||!far(o)||o.id%3===1);
  if(level!=='Light'&&this.actors.filter(o=>o.d>0&&o.base>0&&!o.sidewalk&&!o.special&&!o.extra).length<11){
   for(let i=0;i<12;i++){
    let station=this.s+117+i*110,lane=LANES[i%2];
    if(!this.actors.some(o=>Math.abs(delta(o.s,station))<23&&Math.abs(o.d-lane)<2.2))
     this.add('car',station,lane,9+i%5,{color:i%6})
   }
  }
 }
 timedEvents(){
  if(!this.queue.length)return;
  const ev=this.queue[0];if(ev.next>this.time)return;
  let err=this.inject(ev.type);
  if(err&&this.time<ev.at+16){ev.next=this.time+.5;return}
  this.queue.shift();this.notice=hazards[ev.type][0]+(err?' skipped · area occupied':' added');
  if(err)this.record(this.notice)
 }
 get climate(){return climates[this.env]}
 get maxBrake(){return 8.1*this.climate.grip}
 get section(){return road(this.s).i}
 get nextLight(){
  let i=crossings.findIndex(c=>c>=this.s-2.7);if(i<0)i=0;
  return {s:crossings[i],gap:mod(crossings[i]-this.s+2.7,L)-2.7,i,state:this.light(i)}
 }
 light(i){
  if(this.signalOverride?.i===i && this.signalOverride.until>this.time)return 'red';
  const phase=mod(this.time+this.clockOffset+[0,13,4,18,9,22][i],30);
  return phase<16?'green':phase<19?'yellow':'red'
 }
 inject(type,initial=false){
  const lane=this.goal, adjacent=lane===INNER?OUTER:INNER;
  const reach=clamp(this.v*2.6+8,20,51);
  let gap=Math.max(reach,this.v*this.v/(2*this.maxBrake)+11);
  if(type==='light'){
   let x=this.nextLight;
   if(x.gap<Math.max(13,this.v*this.v/(2*this.maxBrake)+10)){return 'Too close to stop. Try after the crossing.'}
   this.signalOverride={i:x.i,until:this.time+x.gap/Math.max(4,this.v)+8};this.signalSkip[x.i]=false;
   this.record('Red light requested');return ''
  }
  if(type==='brake')gap=clamp(10+this.v,14,33);
  if(type==='cut')gap=Math.max(21,this.v*1.7);
  if(type==='walk')gap=Math.max(19,this.v*2.1+6);
  const obstacle=['cone','block','box'].includes(type);
  if(obstacle)gap=Math.min(this.climate.sight-3,Math.max(24,12+3.54*this.v));
  if(obstacle&&!initial&&this.actors.some(o=>['cone','block','box'].includes(o.type)&&Math.abs(delta(o.s,this.s))<21))
   return 'Still passing an obstacle. Wait for a clear gap.';
  if(!initial){
   const cleared=(g)=>!this.actors.some(o=>!o.sidewalk&&o.d>0&&
    (type==='walk'||type==='cut'||o.cut||o.walk||Math.abs(o.d-lane)<2.2)&&
    (Math.abs(delta(o.s,this.s)-g)<(o.special&&o.type!=='cycle'?18:9)||obstacle&&delta(o.s,this.s)>0&&delta(o.s,this.s)<g));
   let chosen=[gap,gap+8,gap+17,gap+25].find(g=>g<=this.climate.sight-2&&cleared(g));
   if(!chosen)return 'Area occupied. Wait for a clear gap.';
   gap=chosen
  }
  let s=this.s+gap;
  if(type==='walk')this.spawnWalk(s,10.5,-1.53);
  else if(type==='brake')this.add('car',s,lane,Math.max(5,this.v-.5),{color:2,hard:true,special:true,life:37});
  else if(type==='cut')this.add('car',s,adjacent,Math.max(4,this.v*.55),{color:3,cut:lane,startD:adjacent,special:true,life:42});
  else if(type==='cycle')this.add(type,this.s+(initial?26:gap),lane+.36,4.8,{special:true,life:75});
  else if(['box','block','cone'].includes(type))this.add(type,s,lane,0,{special:true,life:60,color:3});
  else return 'Event unavailable';
  this.record(hazards[type][0]+' ahead');return ''
 }
 updateActors(dt){
  const all=this.actors;
  for(let o of all){
   o.age+=dt;let oldD=o.d;
   if(o.walk){
    if(o.age>o.wait)o.d+=o.walk*dt;
    if(o.d<-10.5||o.d>12.9)o.life=0
   }
   if(o.cut)o.d=mix(o.startD,o.cut,ease((o.age-.55)/2));
   o.vd=(o.d-oldD)/dt;
   if(o.base>0&&!o.sidewalk){
    let des=o.base;
    if(o.hard&&o.age>.85&&o.age<7.2)des=0;
    for(let other of all){
     if(other===o||other.d<0||other.sidewalk)continue;
     let ds=delta(other.s,o.s);
     if(ds<=0||ds>50)continue;
     if(Math.abs(other.d-o.d)<(other.w+o.w)*.5+.52||(other.walk&&other.d>=o.d&&other.d<=10.8&&other.vd<0)){
      let gap=ds-(o.len+other.len)*.5;
      des=Math.min(des,Math.max(0,other.v+(gap-3-o.v*1.08)*.78),Math.sqrt(other.v**2+7.4*Math.max(0,gap-2.5)))
     }
    }
    const me=delta(this.s,o.s);
    if(me>0&&me<60&&(Math.abs(this.d-o.d)<2.32||this.goal===o.d&&this.plan))des=Math.min(des,Math.max(0,this.v+(me-8-o.v*1.15)*.82));
    for(let j=0;j<crossings.length;j++){
     const dist=delta(crossings[j],o.s)-6;
     if(dist>0&&dist<55&&this.light(j)!=='green'&&dist>o.v*o.v/12)des=Math.min(des,stopGap(dist,3),dist*.95)
    }
    o.braking=des<o.v-.25||des<.3;
    o.v=stepTo(o.v,des,(des<o.v?(o.hard?8.8:5.2):1.9)*dt)
   }
   o.s=mod(o.s+o.v*dt/(1-road(o.s).k*o.d),L);
  }
  this.actors=all.filter(o=>o.age<o.life);
  if(this.time>this.nextAmbient){
   this.nextAmbient=this.time+14+this.rng()*10;
   if(this.remaining>95&&this.traffic!=='Light'&&this.autopilot&&!this.emergency&&this.v>6&&!this.plan&&
    !this.actors.some(o=>o.special&&o.d>0&&delta(o.s,this.s)>-2&&delta(o.s,this.s)<60)){
    const ev=['cone','walk','cut','cycle','brake','box','walk'][this.serial++%7];
    if(this.nextLight.gap>65)this.inject(ev)
   }
  }
  if(this.traffic==='Busy' && !all.some(o=>o.extra)){
   for(let i=0;i<10;i++){
    let s=this.s+119+i*133,lane=i%2?OUTER:INNER;
    if(!this.actors.some(o=>Math.abs(delta(o.s,s))<18&&Math.abs(o.d-lane)<2.4))
     this.add('car',s,lane,8+this.rng()*5,{extra:true})
   }
  }
 }
 sense(){
  let tr=[],sight=this.climate.sight;
  const p=road(this.s,this.d);
  for(let o of this.actors){
   const ds=delta(o.s,this.s),dd=o.d-this.d;if(ds>sight+3||ds< -38)continue;
   const pt=road(o.s,o.d),dx=pt.x-p.x,dz=pt.z-p.z,range=Math.hypot(dx,dz);
   if(range>sight)continue;
   const arc=ds-angle(pt.a-p.a)*(this.d+o.d)*.5;
   const gap=arc-(4.76+o.len)/2,rel=this.v-o.v;
   const ttc=rel>.1&&gap>=0?gap/rel:Infinity;
   const az=angle(Math.atan2(dx,-dz)-p.a-this.heading);
   tr.push({o,ds,dd,range,gap,rel,ttc,az,alert:false})
  }
  this.tracks=tr.sort((a,b)=>a.range-b.range);
 }
 laneClear(lane,around){
  for(let t of this.tracks){
   let o=t.o;if(o.sidewalk||o===around||o.d<0)continue;
   let adj=Math.abs(o.d-lane)<2.2||o.cut===lane;
   if(o.walk&&t.ds>0&&t.ds<50)return false;
   if(!adj)continue;
   if(t.ds>=0&&t.gap<Math.max(13,this.v*1.8+Math.max(0,t.rel)*2))return false;
   if(t.ds<0&&-t.ds<9+Math.max(0,-t.rel)*3+o.v*.55)return false;
  }return true
 }
 desired(dist=0){
  if(!this.plan)return this.goal;
  let p=this.plan;return mix(p.from,p.to,ease((this.distance+dist-p.start)/p.length))
 }
 switchLane(to,forID=0){
  this.goal=to;this.plan={from:this.d,to,start:this.distance,length:clamp(this.v*2.32,14,32),forID};
  this.lastChange=this.time;this.record(to===INNER?'Moving left':'Moving right')
 }
 choose(dt,input={}){
  const climate=this.climate,auto=this.autopilot,limit=this.limit/3.6,brk=this.maxBrake;
  let target=limit*climate.speed,reason='Lane keeping',focus=null,urgent=false,force=Infinity;
  const select=(speed,msg,obj=null)=>{if(speed<target){target=Math.max(0,speed);reason=msg;focus=obj}};
  const curve=road(this.s+this.v*1.15).k||road(this.s).k;
  if(curve)select(Math.sqrt(2.45*climate.grip*(R-this.d)),'Cornering');
  if(auto&&this.destination&&this.remaining<89){
   let gap=this.remaining;
   select(Math.min(approach(gap,2.05*climate.grip),gap*1.15),'Approaching stop');
   if(gap<1.2&&this.v<.06&&!this.arrived){
    this.arrived=true;this.record('Arrived · '+this.destination.name)
   }
   if(this.arrived){target=0;reason='At '+this.destination.name}
   if(gap<this.v*this.v/(brk*.94))force=Math.min(force,-this.v*this.v/(2*Math.max(gap,.01)))
  }
  let light=this.nextLight;
  let left=light.gap-8.2;
  if(light.gap>95||light.state==='green')this.signalSkip[light.i]=undefined;
  if(light.state==='yellow'&&light.gap<94&&this.signalSkip[light.i]===undefined)
   this.signalSkip[light.i]=left<1+this.v*this.v/(brk*1.25)&&this.v>3.6;
  if(this.v<2.8)this.signalSkip[light.i]=false;
  let stop=light.state!=='green'&&!this.signalSkip[light.i]&&light.gap>3.5;
  if(stop&&left<92){
   select(Math.min(approach(left,2.26*climate.grip),left*1.12),this.v<.18?'Waiting for green':'Stopping at light');
   if(auto&&left>0&&left<this.v*this.v/(brk*1.16))force=Math.min(force,-this.v*this.v/(2*left))
  }
  if(this.plan&&this.distance>=this.plan.start+this.plan.length&&Math.abs(this.d-this.goal)<.25){this.plan=null;if(this.goal===INNER)this.passed++}
  if(auto&&!this.emergency&&!this.plan&&this.time-this.lastChange>1.25&&!this.arrived){
   const obstacle=this.tracks.find(t=>t.ds>0&&t.gap<Math.max(38,this.v*4.2)&&Math.abs(t.dd)<2.14&&
    ['box','block','cone','cycle'].includes(t.o.type));
   const dest=this.goal===OUTER?INNER:OUTER;
   if(obstacle&&this.laneClear(dest,obstacle.o)&&(!stop||light.gap>39)&&obstacle.gap>7.6&&!this.tracks.some(t=>t.ds>0&&t.ds<obstacle.ds&&Math.abs(t.dd)<2.32)){
    this.switchLane(dest,obstacle.o.id)
   }else if(!obstacle&&this.goal===INNER&&this.time-this.lastChange>3.8&&this.laneClear(OUTER)&&
    !this.tracks.some(t=>t.o.d>4.95&&t.ds> -12&&t.ds<42&&!t.o.sidewalk))this.switchLane(OUTER)
  }
  if(this.plan)select(10.5*climate.speed,this.goal===INNER?'Changing lane left':'Changing lane right');
  for(let t of this.tracks){
   let o=t.o;if(t.ds<0||o.sidewalk||o.d<0)continue;
   const lat=(o.w+1.98)*.5;
   let cross=o.walk&&o.d>=Math.min(this.d,this.goal)-lat-.65&&(o.d<=11||o.age>o.wait-2.3);
   let inlane=Math.abs(t.dd)<lat+.31;
   let future=auto?this.desired(Math.max(0,t.gap)):this.d+Math.sin(this.heading)*Math.min(12,t.ds);
   let merge=Math.abs(o.d-future)<lat+.33||o.cut&&Math.abs(o.cut-this.goal)<1.5;
   let detour=this.plan&&o.id===this.plan.forID&&!merge&&Math.abs(t.dd)>lat-.18;
   if(!cross&&!inlane&&!merge)continue;
   let gap=t.gap;
   const impediment=['box','cone','block','cycle'].includes(o.type);
   let cushion=cross?3.6:impediment&&!this.plan?14:4.15;
   let spacing=cushion+this.v*(cross?.48:1.26);
   let safe=Math.min(o.v+Math.max(-o.v,(gap-spacing)*.73),Math.sqrt(o.v**2+4.9*climate.grip*Math.max(0,gap-cushion)));
   if(impediment&&!this.plan&&o.v===0){
    safe=Math.min(safe,approach(gap-cushion,3.35*climate.grip));
    if(auto&&gap>9&&this.v>1.6&&gap<12+this.v*this.v/(6.2*climate.grip)){
     force=Math.min(force,-this.v*this.v/(2*Math.max(.9,gap-11.8)))
    }
   }
   if(detour)continue;
   if(cross){
    safe=Math.min(approach(gap-cushion,2.65*climate.grip),(gap-cushion)*1.16);
    if(gap<51)t.alert=true;
   }
   if(!merge&&this.plan&&inlane&&!cross&&this.plan.forID===o.id)safe=Math.max(safe,5);
   const danger=t.rel>0&&gap<1.7+t.rel*t.rel/(2*brk*.77);
   const hold=this.aeb&&this.brakeID===o.id&&o.v<.55&&gap<60;
   const risk=(inlane||cross)&&gap>-.2&&(danger||hold);
   if(risk){
    t.alert=true;force=-brk;urgent=true;this.brakeID=o.id;focus=t;
   }
   if(gap>-.25&&(auto||risk)){
    select(safe,cross?'Yielding to pedestrian':o.type==='cycle'?'Following cyclist':impediment?(this.plan?(this.goal===INNER?'Changing lane left':'Changing lane right'):'Waiting for clear lane'):o.hard&&o.braking?'Lead vehicle braking':o.v<.2?'Waiting for traffic':'Following vehicle',t);
    if(inlane&&t.rel>1&&gap>0&&gap<(t.rel**2)/(brk*1.12)+2.6){
     force=Math.min(force,-t.rel*t.rel/(2*Math.max(.3,gap-2.35)));t.alert=true
    }
   }
  }
  if(this.plan&&reason==='Lane keeping')reason=this.goal===INNER?'Changing lane left':'Changing lane right';
  if(!auto){reason='Manual driving';target=input.up?limit*1.5:0}
  if(this.emergency||this.soc<=0){target=0;force=-brk;reason=this.soc<=0?'Battery depleted':this.v>.1?'Emergency braking':'Emergency stop';focus=null}
  else if(urgent){reason='Automatic braking';if(!this.aeb){this.emergencyCount++;this.record('Automatic emergency braking')}}
  this.aeb=urgent;
  this.target=target;this.focus=focus;
  let cmd=auto?clamp((target-this.v)*1.58,-3.55*climate.grip,2.8*climate.grip):input.down?-brk:input.up&&this.v<target?3.85*climate.grip:-Math.min(this.v*1.26,.38+this.v*.028);
  if(auto&&target<.18&&this.v<.5)cmd=-1.6;
  if(auto&&this.v===0&&target<.45)cmd=0;
  if(auto&&this.v===0&&focus&&focus.o.v<.35&&focus.gap<6.5)cmd=0;
  cmd=clamp(Math.min(cmd,force),-brk,4);
  this.acc=(force< -3.5||input.down)?cmd:stepTo(this.acc,cmd,dt*(cmd<this.acc?8.1:5));
  if(this.v<=0&&this.acc<0)this.acc=0;
  const me=road(this.s), look=clamp(this.v*.59,4.6,11);
  const feed=me.k/(1-me.k*this.d),curv=feed+2*(this.desired(look)-this.d-Math.sin(this.heading)*look)/(look*look);
  const manual=((input.right?1:0)-(input.left?1:0))*clamp(.45-this.v*.02,.125,.42);
  const steer=auto?Math.atan(curv*2.91):manual;
  this.steer=stepTo(this.steer,clamp(steer,-.48,.48),dt*(auto?.67:1.1));
  if(focus&&focus.gap<32&&focus.rel>2.6)focus.alert=true;
  if(this.action!==reason&&dt&&this.time>(this.lastRecord||0)+.65){
   this.lastRecord=this.time;this.record(reason)
  }
  this.action=reason;
 }
 drivePower(dt){
  const v=this.v,a=this.acc,mass=2025,drag=.5*1.21*.55*v*v,rolling=mass*9.81*.0097;
  const traction=(a*mass+drag+rolling)*v;
  const aux=850+(this.env==='rain'?990:this.env==='night'?470:0);
  this.watts=aux+(traction>0?traction/.925:Math.max(-79000,traction*.76));
  this.throttle=clamp((a+.125)/3.95,0,1)*(v||a>0?1:0);
  this.brake=clamp(Math.max(-a/this.maxBrake,this.v<.05&&(this.emergency||this.autopilot)?.25:0),0,1);
  this.rpm=Math.round(v/(TAU*.36)*60*9.24);
  this.energy+=this.watts*dt/3.6e6;this.recovered+=Math.max(0,-this.watts)*dt/3.6e6;
  this.soc=clamp(84-this.energy/82*100,0,100);
  this.battery+=dt*((this.climate.temp+4-this.battery)*.004+Math.abs(this.watts)*.00000023);
  this.motor+=dt*((this.climate.temp+12-this.motor)*.012+Math.abs(traction)*.000004);
  this.voltage=330+this.soc*.84-this.watts*.000084;
  this.current=this.watts/this.voltage;
  this.range=Math.round(this.soc*.82/(.165+(1-this.climate.grip)*.12+aux/100000));
  this.torque=traction/Math.max(21,this.rpm*TAU/60);
 }
 sample(){
  const near=this.tracks.find(t=>t.ds>=0&&Math.abs(t.dd)<2.2);
  this.log.push([this.time,this.distance,this.v*3.6,this.acc,this.steer/RAD,this.d,this.s,this.target*3.6,
   this.rpm,this.torque,this.watts/1000,this.voltage,this.current,this.soc,this.range,this.battery,this.motor,this.energy,this.recovered,
   this.throttle*100,this.brake*100,this.tracks.length,near?.gap??'',near&&isFinite(near.ttc)?near.ttc:'',this.action,this.env,this.autopilot?1:0,this.collision?1:0]);
  this.flight.push(this.tracks.map(({o,range,az,ds,dd,rel,ttc,alert})=>[
   this.time,o.id,o.type,range,az/RAD,ds,dd,rel,Math.hypot(o.v,o.vd)*3.6,isFinite(ttc)&&Math.abs(dd)<2.2?ttc:'',o.returns||0,+alert
  ].map(n=>typeof n==='number'?Math.round(n*1000)/1000:n).join(',')).join('\r\n'));
  if(this.log.length>18000){this.log.splice(0,3000);this.flight.splice(0,3000)}
 }
 trackCSV(){
  return 'seconds,id,class,range_m,bearing_deg,along_route_m,lateral_m,closing_m_s,speed_kmh,in_path_ttc_s,scan_hits,alert\r\n'+this.flight.join('\r\n')
 }
 csv(){
  return 'seconds,distance_m,speed_kmh,accel_m_s2,steer_deg,lateral_m,route_m,target_kmh,rpm,torque_Nm,pack_kW,volts,amps,soc_pct,range_km,battery_C,motor_C,net_kWh,regen_kWh,throttle_pct,brake_pct,tracks,gap_m,ttc_s,decision,weather,auto,collision\r\n'+
   this.log.map(row=>row.map(n=>typeof n==='number'?Math.round(n*10000)/10000:n).join(',')).join('\r\n')
 }
 tick(input={}){
  if(this.paused||this.collision)return;
  const dt=DT;this.time+=dt;this.step++;this.timedEvents();this.updateActors(dt);this.sense();if(this.step%6===0)lidar(this);this.choose(dt,input);
  let old=this.v;
  this.v=clamp(this.v+dt*this.acc,0,24);
  if(this.v<.038&&this.acc<=0){this.v=0;this.acc=0}
  if(old>.72)this.couldStop=true;
  if(this.couldStop&&old>0&&!this.v){this.stops++;this.couldStop=false}
  const travel=dt*(old+this.v)*.5,ds=travel*Math.cos(this.heading)/(1-road(this.s).k*this.d);
  const l=this.nextLight;
  if(l.gap>5&&l.gap-ds<=5){this.signals++;if(l.state==='red'){this.redRuns++;this.record('Red signal crossed')}}
  this.distance+=travel;this.routeDistance+=ds;this.tripMax=Math.max(this.tripMax,this.v);
  this.heading=clamp(this.heading+travel*Math.tan(this.steer)/2.91-angularChange(this.s,ds),-.81,.81);
  this.d+=travel*Math.sin(this.heading);
  if(this.d<2.18||this.d>7.63){
   this.d=clamp(this.d,2.18,7.63);this.heading*=.31;
   if(!this.autopilot&&Math.abs(this.steer)>.055){this.v=Math.max(0,this.v-.065);this.action='Lane edge assist'}
  }
  this.s=mod(this.s+ds,L);
  this.drivePower(dt);
  for(let t of this.tracks){
   const o=t.o;if(o.d<0||o.sidewalk)continue;
   let sx=Math.abs(delta(o.s,this.s))*(1-road(this.s).k*this.d)-(o.len+4.68)*.5;
   const sy=Math.abs(o.d-this.d)-(o.w+1.93)*.5;
   if(sy<0&&t.ds>0)this.tripMin=Math.min(this.tripMin,Math.max(0,sx));
   if(sx<-.03&&sy<-.07){
    this.collision=true;this.paused=true;this.hit=o;this.action='Contact detected';this.record(this.action+' • '+titles[o.type]);this.sample();return
   }
  }
  if(this.step%12===0)this.sample()
 }
}
function angularChange(s,ds){return angle(road(s+ds).a-road(s).a)}
export {Simulation,scenarios,stops,hazards,climates,titles,road,delta,clamp,mix,mod,ease,angle,prng,isCar,vulnerable,sections,crossings,TAU,PI,RAD,R,L,Q,NS,EW,LANES,INNER,OUTER,DT};
