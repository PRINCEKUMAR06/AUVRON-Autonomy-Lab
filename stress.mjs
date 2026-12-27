import {Simulation,climates,scenarios,road,DT,hazards,prng,delta,PI} from './src/sim.mjs';
import fs from 'node:fs';
const cases=+process.argv[2]||25,duration=+process.argv[3]||160,run=+process.argv[4]||0;
let report=[];
for(let j=run;j<run+cases;j++){
 let s=new Simulation(0);
 let r=prng(883+j*7922);
 let config={zone:[0,2,4,6][j%4],weather:Object.keys(climates)[j%5],traffic:['Normal','Light','Busy'][j%3],limit:[50,45,40,35,30][(j*7)%5],events:[]};
 for(let at=1;at<duration-14;at+=10+Math.floor(r()*17))config.events.push({at,type:Object.keys(hazards)[Math.floor(r()*8)]});
 s.reset(scenarios.length,config);
 let maxWait=0,still=0,skipped=0,stat=null;
 for(let i=0;i<duration*60&&!s.collision;i++){
  s.tick();
  if(s.notice){if(s.notice.includes('skipped'))skipped++;s.notice=''}
  still=s.v<.2?still+DT:0;maxWait=Math.max(still,maxWait);
  if(still>23&&stat===null)stat=[Math.round(s.time),s.action,s.nextLight.state,s.plan,s.tracks.filter(t=>t.o.d>0&&!t.o.sidewalk&&t.range<30).map(t=>[t.o.id,t.o.type,Math.round(t.ds),t.o.d.toFixed(1),t.o.v.toFixed(1)])]
 }
 const entry={j,config,skipped,steps:s.step,meters:Math.round(s.distance),red:s.redRuns,contact:s.collision?{time:s.time,who:s.hit.id,type:s.hit.type,ds:delta(s.hit.s,s.s),dd:s.hit.d-s.d,v:s.v,h:s.heading,plan:s.plan,history:s.events.slice(0,4)}:false,wait:+maxWait.toFixed(1),stat,aeb:s.emergencyCount,stops:s.stops};
 console.log(j,s.collision?'collision':'-',entry.red,entry.wait,entry.meters,skipped);
 report.push(entry);fs.writeFileSync('custom-results-'+run+'.json',JSON.stringify(report,null,2))
}
