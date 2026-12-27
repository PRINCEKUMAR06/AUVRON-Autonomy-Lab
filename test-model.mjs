// Run with Node 20+ from the source directory. No browser or packages required.
import {Simulation,scenarios,climates,stops,road,DT,hazards,prng,delta,PI,Q,L,INNER,OUTER} from './src/sim.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const report={runs:[],routes:[],controls:[]};
const spin=(s,t,fn=()=>{},input={})=>{for(let i=0;i<Math.round(t*60);i++){s.tick(input);fn(s,i);if(s.collision)break}}
function healthy(s){
 assert(Number.isFinite(s.v+s.s+s.d+s.acc+s.rpm+s.voltage+s.current+s.energy+s.motor+s.battery+s.heading+s.steer));
 assert(s.v>=0&&s.v<=24&&s.d>=2.18&&s.d<=7.63&&s.soc<=100&&s.soc>=0);
 assert(Math.abs(s.voltage*s.current-s.watts)<.001);
 assert(s.returns.length<=1080);
 assert(!s.collision,'contact with '+s.hit?.id+' at '+s.time);
 assert(!s.redRuns,'red signal violation at '+s.time)
}
for(let i=0;i<Q.length;i++){
 let a=road(Q[i]-.001,OUTER),b=road(Q[i]+.001,OUTER);
 assert(Math.hypot(a.x-b.x,a.z-b.z)<.0021)
}
for(let i=0;i<scenarios.length;i++){
 const s=new Simulation(i),actions=new Set();let waiting=0,maxWait=0,closest=Infinity,minimum=Infinity,minLane=10;
 let checks=(s,i)=>{
  if(i<12*60){
   actions.add(s.action);minLane=Math.min(minLane,s.d);minimum=Math.min(minimum,s.v);
   for(let t of s.tracks)if(t.ds>0&&Math.abs(t.dd)<1.2)closest=Math.min(closest,t.gap)
  }
  waiting=s.v<.2?waiting+DT:0;maxWait=Math.max(maxWait,waiting);
  if((s.step%60)===0)healthy(s)
 };
 spin(s,Math.max(16,+(process.argv[2]||600)),checks);healthy(s);
 const a=[...actions];
 console.log(scenarios[i].name,Math.round(s.distance),'m, max wait',maxWait.toFixed(1),a);
 const expected=['Yielding to pedestrian','Yielding to pedestrian','Changing lane left','Lead vehicle braking','Waiting for green','Following vehicle','Changing lane left','Changing lane left'];
 assert(actions.has(expected[i]),'did not see '+expected[i]);
 if([0,1,3,4].includes(i))assert(minimum<.12,'stop not observed');
 if([2,6,7].includes(i))assert(minLane<3.4,'did not reach passing lane');
 assert(s.csv().split('\r\n')[1].split(',').length===28);assert(s.trackCSV().split('\r\n')[2].split(',').length===12);
 report.runs.push({scenario:scenarios[i].name,seconds:Math.round(s.time),meters:Math.round(s.distance),contacts:+s.collision,redLightsCrossed:s.redRuns,stops:s.stops,passes:s.passed,maxWait:+maxWait.toFixed(1),minGap:+s.tripMin.toFixed(2),response:a,netWh:Math.round(s.energy*1000),recoveredWh:Math.round(s.recovered*1000)})
}
for(let i=0;i<stops.length;i++){
 let s=new Simulation(i===0?0:i===1?2:i===2?5:6);s.navigate(i);
 for(let n=0;n<4800&&!s.arrived;n++)s.tick();
 healthy(s);
 console.log('Arrival',stops[i].name,s.time,s.v,s.remaining);
 assert(s.arrived);let x=s.s;spin(s,2);assert(Math.abs(s.s-x)<.03);
 let gap=Math.abs(delta(stops[i].s,s.s));assert(gap<1.2);
 report.routes.push({destination:stops[i].name,time:+s.time.toFixed(2),error:+gap.toFixed(2),velocity:s.v});
 s.navigate(-1);spin(s,5);assert(s.v>1)
}
{
 const s=new Simulation(2);s.setAuto(false);spin(s,1,()=>{},{up:true,left:true});assert(s.v>13&&s.d<6.5);
 s.setEmergency(true);spin(s,4);assert.equal(s.v,0);assert(s.recovered>0);
 s.setEmergency(false);s.setAuto(true);spin(s,3);assert(s.v>0);healthy(s);
 let pause=s.time;s.paused=true;spin(s,1);assert.equal(s.time,pause);s.reset(2);assert.equal(s.time,0);
 report.controls.push('Manual steering','Throttle','Emergency stop and release','Regeneration','Pause','Restart')
}
{
 const s=new Simulation();s.reset(8,{weather:'sun',limit:45,zone:0,traffic:'Light',events:[]});s.setAuto(false);
 s.add('box',s.s+23,s.d);spin(s,4,()=>{},{up:true});console.log('Manual emergency braking',s.emergencyCount,s.v,s.collision);
 assert(!s.collision&&s.emergencyCount===1&&s.v===0);report.controls.push('Automatic braking in manual mode')
}
console.log('All checks passed.');
if(process.argv[3])fs.writeFileSync(process.argv[3],JSON.stringify(report,null,2))
