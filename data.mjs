import {road,clamp,mod,delta,prng,sections,crossings,stops,TAU,PI,RAD,L,NS,EW,Q,INNER,OUTER,titles,vulnerable} from './sim.mjs';
const get=id=>document.getElementById(id);
function timeLabel(t){
 const pad=n=>Math.floor(n).toString().padStart(2,'0');
 return (t>=3600?pad(t/3600)+':':'')+pad(t%3600/60)+':'+pad(t%60)
}
function formatDist(d){return d<1000?Math.round(d)+' m':(d/1000).toFixed(2)+' km'}
function canvasSize(el){
 let w=el.clientWidth,h=el.clientHeight,k=Math.min(2,Math.max(devicePixelRatio,1.45));
 if(el.width!==Math.round(w*k)||el.height!==Math.round(h*k)){el.width=Math.round(w*k);el.height=Math.round(h*k)}
 let c=el.getContext('2d');c.setTransform(k,0,0,k,0,0);c.clearRect(0,0,w,h);
 return {w,h,c}
}
const mint='#50ffdc',gold='#ffcb72',blue='#81bfff';
const dot=(c,x,y,r,col)=>{c.fillStyle=col;c.beginPath();c.arc(x,y,r,0,TAU);c.fill()};
const route=Array.from({length:505},(_,i)=>road(L*i/504,5.2));
function drawMap(sim,full=false){
 let el=get(full?'bigmap':'map');if(!el||!el.clientWidth)return;
 let {w,h,c}=canvasSize(el),r=road(sim.s,sim.d);
 let scale=full?Math.min(w/459,h/568):Math.min(1.94,w/144);
 let x=full?w*.5:w*.535,y=full?h*.5:h*.672;
 let yaw=full?0:-r.a-.278;
 c.save();c.fillStyle='#16232e';c.fillRect(0,0,w,h);
 c.translate(x,y);c.rotate(yaw);c.scale(scale,scale);c.translate(full?-175:-r.x,full?182:-r.z);
 c.fillStyle='#183d4e';c.fillRect(-505,-621,490,1117);
 c.strokeStyle='#2b5660';c.lineWidth=1.65;c.beginPath();c.moveTo(-16,-601);c.lineTo(-16,180);c.stroke();
 c.fillStyle='#253641';
 for(let j=-8;j<6;j++)for(let i=0;i<14;i++){
  let tx=-13+i*39,tz=8+66*j;
  c.fillStyle=i>1&&i<10&&j===0||i===5&&j> -5&&j< -2?'#203d38':'#21303b';
  c.fillRect(tx,tz,36,63);
  if(i%3||j%2){c.fillStyle='#2b3943';for(let k=0;k<3;k++)c.fillRect(tx+4,tz+3+k*20,14+i%3*6,16)}
 }
 c.fillStyle='#32444e';
 for(let j=-8;j<=5;j++)c.fillRect(-13,5+66*j,512,3.4);
 for(let i=0;i<14;i++)c.fillRect(-16+39*i,-520,2.656,690);
 const stroke=(points,col,width)=>{
  c.beginPath();for(let p of points)c.lineTo(p.x,p.z);
  c.strokeStyle=col;c.lineWidth=width;c.lineCap='round';c.stroke()
 };
 stroke(route,'#111e28',full?14:18);
 stroke(route,'#435461',full?10:14);stroke(route,'#233744',full?7:10);
 stroke(route,'#2cbca9',full?3.6:3);
 if(full&&sim.destination){
  let progress=[];for(let j=0;j<=sim.remaining;j+=2)progress.push(road(sim.s+j,5.2));
  stroke(progress,'#60fedc',5.7)
 }
 let ahead=[];
 for(let j=-3;j<=120;j+=2)ahead.push(road(sim.s+j,5.2));
 stroke(ahead,mint,full?4.8:3.8);
 if(full&&!sim.destination){
  let progress=[];
  for(let j=-Math.min(sim.distance,L);j<0;j+=2)progress.push(road(sim.s+j,5.2));
  if(progress.length)stroke(progress,'#b7fff0',2.5);
  for(let i=0;i<8;i+=2){
   let b=road((Q[i]+Q[i+1])*.5,33);c.save();c.translate(b.x,b.z);c.rotate(i%4===0?-PI/2:0);
   c.font='500 '+(11/scale)+'px Inter';c.textAlign='center';c.fillStyle='#d9e8ed';c.fillText(sections[i],0,0);c.restore()
  }
 }
 for(let i=0;i<crossings.length;i++){
  const p=road(crossings[i],5.208);
  dot(c,p.x,p.z,4.5/scale,'#112330');dot(c,p.x,p.z,2.96/scale,{red:'#ff6a64',green:mint,yellow:gold}[sim.light(i)])
 }
 for(let t of sim.tracks){
  if(t.o.sidewalk||t.range<5)continue;
  let po=road(t.o.s,t.o.d);dot(c,po.x,po.z,(t.alert?3.9:2.22)/scale,t.alert||t.o.walk?gold:'#c2dfeb')
 }
 for(let [i,stop] of stops.entries()){
  const selected=sim.destination===stop;
  if(!full&&!selected)continue;
  let b=road(stop.s,5.2);
  dot(c,b.x,b.z,10/scale,'#0d2025');dot(c,b.x,b.z,8.3/scale,selected?gold:mint);
  c.textAlign='center';c.fillStyle='#092129';c.font='700 '+(10/scale)+'px Inter';c.fillText(String(i+1),b.x,b.z+3.5/scale)
 }
 c.translate(r.x,r.z);c.rotate(r.a+sim.heading);c.scale(1/scale,1/scale);
 dot(c,0,0,17,'#55fada34');dot(c,0,0,12,'#0b242f');
 c.fillStyle=mint;c.beginPath();c.moveTo(0,-10);c.lineTo(7,7.5);c.lineTo(0,4.6);c.lineTo(-7,7.5);c.closePath();c.fill();
 c.restore();
 if(!full){
  let g=c.createLinearGradient(0,0,0,h*.57);g.addColorStop(0,'#07131ff7');g.addColorStop(1,'#07131f00');c.fillStyle=g;c.fillRect(0,0,w,h*.58);
 }else{
  c.fillStyle='#cbe7e6';c.font='600 11px Inter';c.textAlign='center';c.fillText('N',w-22,29)
 }
}
function graph(sim){
 let {w,h,c}=canvasSize(get('graph')),d=sim.log.slice(-151),n=d.length;
 c.font='10px Inter';c.fillStyle='#90a4b3';
 for(let label of [0,25,50,75]){
  let y=h-11-(h-25)*label/75;
  c.fillText(label,6,y+3);c.fillStyle='#ffffff16';c.fillRect(27,y,w-34,1);c.fillStyle='#90a4b3'
 }
 for(let [k,col] of [[7,'#aac4dc70'],[2,mint]]){
  c.beginPath();
  for(let i=0;i<n;i++)c.lineTo(w-7-(n-1-i)*(w-34)/150,h-11-(h-25)*d[i][k]/75);
  c.strokeStyle=col;c.lineWidth=k===2?2:1.2;c.stroke()
 }
}
function radar(sim){
 const {w,h,c}=canvasSize(get('radar'));
 let scale=h/100,ox=w/2,oy=h*.76;
 c.fillStyle='#0b2027';c.fillRect(0,0,w,h);
 c.translate(ox,oy);c.font='9px Inter';
 for(let rad of [10,25,50,75]){
  c.beginPath();c.arc(0,0,rad*scale,0,TAU);c.strokeStyle='#4a878e6b';c.lineWidth=1;c.stroke();
  c.fillStyle='#65919d';if(rad>10)c.fillText(rad+' m',5,-rad*scale+10)
 }
 let start=road(sim.s,sim.d),cs=start.cs,sn=start.sn;
 const px=(x,z)=>(x-start.x)*cs*scale+(z-start.z)*sn*scale;
 const py=(x,z)=>-(x-start.x)*sn*scale+(z-start.z)*cs*scale;
 for(let d of [-8.66,-4.9,-1.2,1.2,4.9,8.66]){
  c.beginPath();for(let s=-30;s<98;s+=1){let p=road(sim.s+s,d);c.lineTo(px(p.x,p.z),py(p.x,p.z))}
  c.setLineDash(Math.abs(d)===4.9?[4,6]:[]);c.strokeStyle='#4f707c';c.stroke()
 }
 c.setLineDash([]);dot(c,0,0,7,'#5affdc44');c.fillStyle=mint;c.fillRect(-2.2,-5,4.4,10);
 for(let t of sim.tracks){
  let p=road(t.o.s,t.o.d),x=px(p.x,p.z),y=py(p.x,p.z);
  dot(c,x,y,t===sim.focus?4:2.65,t.alert?'#ff8e56':vulnerable(t.o)?gold:blue)
 }
}
function renderSection(tab){
 const fields=(title,names)=>'<div class="caption">'+title+'</div>'+names.map(([txt,key])=>'<div class="pair"><span>'+txt+'</span><b id="v-'+key+'">—</b></div>').join('');
 const html=[
  fields('Motion',[['Speed','speed']])+'<canvas id="graph" class="graph"></canvas><div class="pair hint">Last 30 seconds<span>Speed / target · km/h</span></div>'+
  fields('Drive',[['Target speed','target'],['Acceleration','accel'],['Steering angle','steer'],['Throttle','throttle'],['Brake','brake'],['Motor speed','rpm'],['Motor torque','torque']])+
  fields('Battery · 82 kWh',[['Charge','charge'],['Estimated range','range'],['Battery power','power'],['Pack voltage','voltage'],['Pack current','current'],['Battery temperature','battery'],['Motor temperature','motor']]),
  '<canvas id="radar"></canvas>'+fields('Object tracking',[['Range / rear range','sight'],['Tracked objects','count'],['LiDAR hits','rays'],['Nearest in path','gap'],['Time to contact','ttc'],['Next signal','light'],['Decision','action']])+
  '<p class="hint">Blue marks vehicles and objects. Yellow marks vulnerable road users. Orange marks potential conflicts.</p><table><thead><tr><th>Track</th><th>Range</th><th>Speed</th><th>Hits</th></tr></thead><tbody id="tracks"></tbody></table><p class="hint">Simulated LiDAR casts 1,080 planar rays at 10 Hz. Occluded objects can remain in the scenario tracks. CSV exports the track history.</p>',
  fields('Circuit',[['Current road','section'],['Elapsed','time'],['Trip distance','dist'],['Laps','laps'],['Queued events','queue'],['Mean speed','avg'],['Top speed','max'],['Full stops','stops'],['Emergency braking','aeb'],['Signal violations','red'],['Contacts','contacts']])+
  fields('Energy',[['Net consumption','energy'],['Regenerated','regen'],['Average use','use']])+
  '<div class="caption">Recent actions</div><div id="history"></div><p class="hint">CSV includes up to one hour of samples from this run. Restarting clears the log.</p>'
 ];
 get('stats').innerHTML=html[tab];get('stats').scrollTop=0
}
function drawSection(s,tab){
 const put=(id,t)=>{let el=get('v-'+id);if(el)el.textContent=t};
 get('clock').textContent=timeLabel(s.time);get('running').innerHTML='<em></em>'+(s.paused?'Paused':'Simulated');
 if(tab===0){
  graph(s);put('speed',(s.v*3.6).toFixed(1)+' km/h');put('target',(s.target*3.6).toFixed(0)+' km/h');
  put('accel',s.acc.toFixed(2)+' m/s²');put('steer',(s.steer/RAD).toFixed(1)+'°');
  put('throttle',Math.round(s.throttle*100)+'%');put('brake',Math.round(s.brake*100)+'%');
  put('rpm',s.rpm+' rpm');put('torque',Math.round(s.torque)+' N·m');
  put('charge',s.soc.toFixed(2)+'%');put('range',s.range+' km');
  put('power',(s.watts/1000).toFixed(2)+' kW');put('voltage',s.voltage.toFixed(1)+' V');put('current',s.current.toFixed(1)+' A');
  put('battery',s.battery.toFixed(1)+' °C');put('motor',s.motor.toFixed(1)+' °C')
 }else if(tab===1){
  radar(s);
  let f=s.tracks.find(t=>t.ds>0&&Math.abs(t.dd)<2.21);
  put('sight',s.climate.sight+' m / 38 m');put('count',s.tracks.length);put('rays',s.returns.length+' / 1,080');put('gap',f?Math.max(0,f.gap).toFixed(1)+' m':'Clear');
  put('ttc',f&&isFinite(f.ttc)?f.ttc.toFixed(1)+' s':'—');
  const l=s.nextLight;put('light',l.state.toUpperCase()+' · '+Math.max(0,Math.round(l.gap))+' m');put('action',s.action);
  get('tracks').innerHTML=s.tracks.slice(0,24).map(t=>'<tr style="color:'+(t.alert?'#ff956b':vulnerable(t.o)?gold:blue)+'"><td>'+titles[t.o.type]+' '+t.o.id+'</td><td>'+t.range.toFixed(1)+' m</td><td>'+Math.round(Math.hypot(t.o.v,t.o.vd)*3.6)+' km/h</td><td>'+(t.o.returns||0)+'</td></tr>').join('')
 }else{
  put('section',sections[s.section]);put('time',timeLabel(s.time));put('dist',formatDist(s.distance));put('laps',Math.floor(s.routeDistance/L));put('queue',s.config?s.queue.length:'—');
  put('avg',(s.distance/Math.max(s.time,.001)*3.6).toFixed(1)+' km/h');put('max',(s.tripMax*3.6).toFixed(1)+' km/h');
  put('stops',s.stops);put('aeb',s.emergencyCount);put('contacts',+s.collision);put('red',s.redRuns);
  put('energy',(s.energy*1000).toFixed(1)+' Wh');put('regen',(s.recovered*1000).toFixed(1)+' Wh');
  put('use',s.distance>120?(s.energy*100000/s.distance).toFixed(1)+' kWh/100 km':'—');
  get('history').innerHTML=s.events.slice(0,12).map(e=>'<div class="pair"><span>'+timeLabel(e.t)+'</span><b>'+e.msg+'</b></div>').join('')
 }
}
export {drawMap,drawSection,renderSection,timeLabel,formatDist};
