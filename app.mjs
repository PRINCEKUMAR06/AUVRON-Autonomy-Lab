import {Simulation,scenarios,stops,climates,hazards,titles,road,delta,mod,sections,L,Q,PI,DT,clamp} from './sim.mjs';
import {createRender,CAMS} from './render.mjs';
import {editor} from './lab.mjs';
import {DriveSound} from './sound.mjs';
import {drawMap,drawSection,renderSection,timeLabel,formatDist} from './data.mjs';
const icons=__ICONS__;
const icon=name=>'<i>'+icons[name]+'</i>';
const $=s=>document.querySelector(s),all=s=>Array.from(document.querySelectorAll(s)),id=s=>document.getElementById(s);
for(let i of all('[data-i]'))i.innerHTML=icons[i.dataset.i];
const setText=(key,txt)=>{const el=id(key);if(el.textContent!==String(txt))el.textContent=txt};
const view=createRender(id('scene'),id('sensors')),sim=new Simulation(),audio=new DriveSound();
let setup=null;
let input={},speed=1,tab=0,modal='',menu='',timer=0,dirty=true,previous=0,elapsed=0,lastUpdate=-1,drag=null;
const st=view.state;
const active=()=>!sim.paused&&!modal&&!sim.collision&&!document.hidden;
function toast(text,n=2200){
 clearTimeout(timer);setText('toast',text);id('toast').hidden=false;
 timer=setTimeout(()=>id('toast').hidden=true,n)
}
function setIcon(k,name,title){
 let b=id(k);
 if(b.dataset.icon!==name){b.innerHTML=icon(name);b.dataset.icon=name}
 b.title=title;b.setAttribute('aria-label',title)
}
function interfaceUpdate(){
 const e=climates[sim.env],ct=sim.index;
 setIcon('play',sim.paused?'Play':'Pause',sim.paused?'Resume (Space)':'Pause (Space)');
 setIcon('sound',audio.enabled?'Volume2':'VolumeX',audio.enabled?'Mute (M)':'Enable sound (M)');
 id('sound').classList.toggle('active',audio.enabled);
 setIcon('full',document.fullscreenElement?'Minimize':'Maximize',document.fullscreenElement?'Exit fullscreen (F)':'Fullscreen (F)');
 setText('scenarioName',scenarios[ct]?.name||'Custom drive');setText('weatherName',e.name);id('weatherIcon').innerHTML=icons[e.icon];
 setText('camName',CAMS[st.mode]);id('auto').setAttribute('aria-pressed',String(sim.autopilot));
 id('auto').title=sim.autopilot?'Take manual control (P)':'Engage autopilot (P)';
 id('paused').hidden=!sim.paused||sim.collision;
 $('.manual').hidden=sim.autopilot;
 id('release').hidden=!sim.emergency;
 id('estop').querySelector('span').textContent=sim.emergency?'Release stop':'Emergency stop';
 id('telemetry').classList.toggle('active',!id('panel').hidden);
 sync();dirty=true
}
function sync(){
 let v=Math.round(sim.v*3.6),kw=sim.watts/1000,re=kw<-.01;
 setText('speed',v);setText('gear',sim.v<.1&&sim.emergency?'H':'D');
 setText('decision',sim.action);id('action').className=sim.emergency||sim.aeb||sim.collision?'danger':sim.focus?.alert||sim.action.includes('light')?'warn':'';
 setText('kw',(kw>0?'+':'')+Math.round(kw)+' kW');
 id('kw').style.color=re?'var(--a)':'';
 id('powerBar').style.cssText='background:'+(re?'var(--a)':'#fff')+';left:'+(re?clamp(27+kw*.339,0,27):27)+'%;width:'+clamp(Math.abs(kw)*(re?.339:.45),0,re?27:73)+'%';
 setText('soc',Math.round(sim.soc)+'%');id('socFill').style.width=sim.soc+'%';setText('range',sim.range+' km');
 let seg=sim.section,rem=Q[seg+1]-sim.s;setText('turnDist',seg%2?'Follow bend':formatDist(rem));
 setText('street',sim.destination?.name||sections[seg]);
 if(sim.destination)setText('turnDist',sim.arrived?'Arrived':formatDist(sim.remaining));
 if(id('turn').dataset.nav!==String(!!sim.destination)){id('turn').dataset.nav=String(!!sim.destination);id('turn').innerHTML=icons[sim.destination?'MapPin':'CornerUpRight']}
 id('continueDrive').hidden=!sim.arrived||sim.emergency;
 drawMap(sim);
 if(!id('panel').hidden)drawSection(sim,tab);
 if(modal==='map')drawMap(sim,true)
}
function pause(){
 if(sim.collision)return;
 sim.paused=!sim.paused;elapsed=0;previous=performance.now();interfaceUpdate()
}
function restart(index=sim.index,preserve=true){
 const old={env:sim.env,limit:sim.limit,traffic:sim.traffic};
 sim.reset(index,setup);
 if(preserve){Object.assign(sim,old);sim.sense();sim.choose(0);sim.drivePower(0)}
 input={};view.reset();elapsed=0;previous=performance.now();
 st.mode=0;st.zoom=1;st.pitch=.29;st.orbit=-.79;
 closeDialog();closeMenu();interfaceUpdate();id('toast').hidden=true
}
function toggleAuto(){
 if(sim.emergency){sim.setEmergency(false)}
 sim.setAuto(!sim.autopilot);input={};
 if(!sim.autopilot)toast('Manual control  ·  WASD or arrow keys  ·  P to re-engage',3200);
 interfaceUpdate()
}
function emergency(){
 sim.setEmergency(!sim.emergency);if(sim.emergency&&sim.paused)sim.paused=false;
 closeMenu();interfaceUpdate()
}
async function sound(){
 try{await audio.toggle();interfaceUpdate();if(audio.enabled)toast('Drive sound enabled',1500)}
 catch{toast('Audio is unavailable in this browser.')}
}
function mode(n){
 st.mode=n;st.zoom=1;closeMenu();interfaceUpdate();
 if(n===1)toast('Drag to orbit  ·  Scroll to zoom');
 if(n===5)toast('Simulated LiDAR  ·  1,080 rays  ·  10 Hz')
}
function toggleData(yes=id('panel').hidden){
 closeMenu();id('panel').hidden=!yes;
 if(yes)selectTab(tab);resize();interfaceUpdate()
}
function selectTab(n){
 tab=n;id('export').title=tab===1?'Download object tracks CSV':'Download vehicle CSV';all('[data-tab]').forEach(b=>b.classList.toggle('selected',+b.dataset.tab===n));
 renderSection(n);drawSection(sim,n)
}
async function fullscreen(){
 try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}
 catch{toast('Fullscreen is unavailable in this window.')}
}
function download(){
 const prefix='Auvron-'+(scenarios[sim.index]?.name||'Custom').replaceAll(' ','-')+'-'+Math.floor(sim.time)+'s';
 const objects=tab===1&&!id('panel').hidden&&!sim.collision;
 downloadFile(prefix+(objects?'-tracks':'')+'.csv',objects?sim.trackCSV():sim.csv(),'text/csv;charset=utf-8;')
}
function downloadFile(name,content,type){
 let url=URL.createObjectURL(new Blob([content],{type}));
 let a=document.createElement('a');a.href=url;a.download=name;
 document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),5000)
}
function opt(action,value,name,ic,selected=false,info='',suffix=''){
 return '<button class="option '+(selected?'selected':'')+'" data-act="'+action+'" data-val="'+value+'">'+icon(ic)+'<span class="details">'+name+(info?'<small>'+info+'</small>':'')+'</span>'+(selected?'<span class="end">'+icon('Check')+'</span>':suffix)+'</button>'
}
function setting(name,field,options,current,labels=options){
 return '<div class="setting">'+name+'<div class="seg">'+options.map((op,i)=>'<button data-act="'+field+'" data-val="'+op+'" class="'+(current===op?'selected':'')+'">'+labels[i]+'</button>').join('')+'</div></div>'
}
function toggle(name,ic,key,checked){
 return '<button class="option" aria-pressed="'+checked+'" data-act="toggle" data-val="'+key+'">'+icon(ic)+name+'<span class="toggle"></span></button>'
}
function slide(label,key,val,unit,lo,hi,step){
 return '<div class="setting"><div class="pair"><b>'+label+'</b><span id="'+key+'Output">'+val+unit+'</span></div><input type="range" aria-label="'+label+'" data-slider="'+key+'" data-unit="'+unit+'" value="'+val+'" min="'+lo+'" max="'+hi+'" step="'+step+'"></div>'
}
function content(kind){
 switch(kind){
  case 'scenario':return '<h3>Driving scenarios</h3>'+opt('lab','','Build a scenario','SlidersHorizontal',!!sim.config,'Choose a route and time your events')+'<hr>'+scenarios.map((s,i)=>opt('scenario',i,s.name,s.icon,i===sim.index,s.desc)).join('')+'<div class="foot">Choosing a scenario starts a new run.</div>';
  case 'weather':return '<h3>Conditions</h3>'+Object.entries(climates).map(([k,e])=>opt('weather',k,e.name,e.icon,k===sim.env)).join('');
  case 'camera':return '<h3>Camera view</h3>'+CAMS.map((s,i)=>opt('camera',i,s,['CarFront','Orbit','ScanLine','Bird','Video','Radar'][i],i===st.mode)).join('')+'<hr>'+toggle('Object labels','Scan', 'sensors',st.sensors)+toggle('Planned path','Route','path',st.path);
  case 'events':return '<h3>Add ahead</h3>'+Object.entries(hazards).map(([k,[label,ic]])=>opt('event',k,label,ic)).join('')+'<hr>'+opt('stop','',sim.emergency?'Release stop':'Emergency stop','OctagonAlert',false,'','<kbd>E</kbd>');
  case 'tune':return '<h3>Drive settings</h3>'+slide('Cruise target','limit',sim.limit,' km/h',15,50,5)+setting('Simulation speed','speed',[.5,1,1.5,2],speed,['0.5×','1×','1.5×','2×'])+
    setting('Traffic','traffic',['Light','Normal','Busy'],sim.traffic)+
    slide('Drive volume','volume',Math.round(audio.volume*100),'%',0,100,1)+'<hr>'+
    toggle('Object labels','Scan','sensors',st.sensors)+toggle('Planned path','Route','path',st.path)+
    setting('Render resolution','quality',[.67,.84,1],st.quality,['Low','Medium','High'])+
    '<hr>'+opt('help','','Controls & model notes','CircleHelp',false,'','<kbd>?</kbd>')+
    opt('hide','','Hide controls','Eye',false,'','<kbd>H</kbd>');
 }
}
function closeMenu(){
 menu='';id('menu').hidden=true;
 all('[data-menu]').forEach(b=>b.setAttribute('aria-expanded','false'))
}
function positionMenu(){
 if(!menu)return;
 const el=id('menu'),a=id(menu).getBoundingClientRect(),rect=id('drive').getBoundingClientRect();
 const up=['camera','events'].includes(menu);
 el.style.left=clamp(a.left+a.width/2-el.offsetWidth/2,10,rect.width-el.offsetWidth-10)+'px';
 el.style.top=clamp(up?a.top-el.offsetHeight-16:a.bottom+15,9,rect.height-el.offsetHeight-9)+'px'
}
function showMenu(kind,refresh=false){
 if(menu===kind&&!refresh){closeMenu();return}
 const el=id('menu'),scroll=el.scrollTop;
 closeMenu();menu=kind;el.className='glass '+kind;el.innerHTML=content(kind);el.hidden=false;
 el.scrollTop=refresh?scroll:0;id(kind).setAttribute('aria-expanded','true');positionMenu()
}
function perform(a,v){
 if(a==='scenario')restart(+v,false);
 if(a==='camera')mode(+v);
 if(a==='weather'){sim.setWeather(v);sim.sense();sim.choose(0)}
 if(a==='event'){
  let err=sim.inject(v);sim.sense();toast(err||hazards[v][0]+' added'+(sim.paused?' · Resume to run':''))
 }
 if(a==='stop')emergency();
 if(a==='toggle')st[v]=!st[v];
 if(a==='traffic'){
  sim.setTraffic(v);
 }
 if(a==='speed')speed=+v;
 if(a==='quality'){st.quality=+v;resize()}
 if(a==='hide')hide();
 if(a==='help'||a==='lab')dialog(a);
 if(['toggle','speed','traffic','quality'].includes(a))showMenu(menu,true);else closeMenu();interfaceUpdate()
}
function hide(){
 closeMenu();if(!id('panel').hidden)toggleData(false);
 id('hud').hidden=!id('hud').hidden;
 if(id('hud').hidden)toast('Press H or tap the road to restore controls')
}
function closeDialog(){
 modal='';id('modalWrap').hidden=true;previous=performance.now();dirty=true
}
function dialog(type){
 closeMenu();modal=type;input={};
 let title='',body='';
 if(type==='lab'){
  title='Build a scenario';body='<div id="editor"></div>'
 }else if(type==='map'){
  title='Circuit map';body='<canvas id="bigmap"></canvas><div class="pair"><span>'+sections[sim.section]+'</span><span>'+formatDist(L)+' loop</span></div>'+
  '<p>Choose a stop for autopilot. Auvron follows the circuit, then holds at your destination.</p><div id="places">'+stops.map((stop,i)=>{
   let next=mod(stop.s-sim.s,L);
   if(next<Math.max(12,sim.v*sim.v/(2*sim.maxBrake)+9))next+=L;
   let selected=sim.destination===stop;
   return '<button class="'+(selected?'selected':'')+'" data-place="'+i+'"><span>'+(i+1)+'</span><div>'+stop.name+'<small>'+formatDist(selected?sim.remaining:next)+'</small></div></button>'
  }).join('')+'</div>'+(sim.destination?'<button class="primary" data-place="-1">Return to continuous drive</button>':'')
 }else if(type==='help'){
  title='Controls & model notes';
  let keys=[['Drive manually','W A S D / arrows'],['Toggle autopilot','P'],['Pause / resume','Space'],['Emergency stop / release','E'],['Restart scenario','R'],['Cycle camera','C'],['Toggle labels & path','L'],['Live data','T'],['Sound','M'],['Fullscreen / hide controls','F / H'],['Help / close','? / Esc']];
  body='<div class="keys">'+keys.map(([a,b])=>'<div>'+a+'</div><span><kbd>'+b+'</kbd></span>').join('')+'</div>'+
  '<p>Drag on the scene to orbit and scroll to zoom. Use Events to introduce a hazard. Drive manually with the arrow buttons or keyboard. Lane-edge assistance and automatic emergency braking stay on.</p>'+
  '<p>This offline prototype drives a closed, two-lane route. Object tracks use the simulated world state within a weather-dependent range. It does not run camera recognition or control a physical vehicle.</p>'+
  '<p>All readings are estimates from the model, including the 82 kWh pack, temperatures and range. Negative power indicates regeneration. CSV logs use metric units at 5 Hz. The Perception tab exports object tracks. LiDAR uses a 10 Hz planar scan of virtual object footprints, with hits drawn up to the object height.</p>'
 }else{
  title='Contact detected';body='<p>The simulation stopped after contact with a '+titles[sim.hit.type].toLowerCase()+'.</p><p>'+formatDist(sim.distance)+' driven · '+timeLabel(sim.time)+' elapsed</p><button class="primary" id="retry">Restart scenario</button><button class="primary" id="saveContact">Export run CSV</button>'
 }
 const m=id('modal');m.innerHTML='<div class="bar"><span>'+title+'</span><button id="dismiss" class="square" aria-label="Close">'+icon('X')+'</button></div>'+body;
 id('modalWrap').hidden=false;id('dismiss').onclick=closeDialog;id('dismiss').focus();
 if(type==='lab')editor(id('editor'),icon,setup,value=>{setup=value;restart(scenarios.length,false)},downloadFile);
 if(type==='map'){
  drawMap(sim,true);all('[data-place]').forEach(b=>b.onclick=()=>{
   let place=+b.dataset.place;
   if(stops[place]!==sim.destination)sim.navigate(place);
   closeDialog();interfaceUpdate();toast(sim.destination?'Heading to '+sim.destination.name:'Continuous drive')
  })
 }
 if(type==='collision'){id('retry').onclick=()=>restart();id('saveContact').onclick=download}
}
function resize(){
 view.resize();dirty=true;positionMenu();if(modal==='map')drawMap(sim,true)
}
const actions={release:emergency,continueDrive:()=>{sim.navigate(-1);interfaceUpdate()},sound,play:pause,reset:()=>restart(),telemetry:()=>toggleData(),estop:emergency,closeData:()=>toggleData(false),export:download,full:fullscreen,auto:toggleAuto,minimap:()=>dialog('map')};
Object.entries(actions).forEach(([key,fn])=>id(key).addEventListener('click',fn));
all('[data-menu]').forEach(b=>b.onclick=()=>showMenu(b.dataset.menu));
all('[data-tab]').forEach(b=>b.onclick=()=>selectTab(+b.dataset.tab));
id('modalWrap').onclick=e=>{if(e.target===id('modalWrap'))closeDialog()};
id('menu').onclick=e=>{let a=e.target.closest('[data-act]');if(a)perform(a.dataset.act,a.dataset.val)};
id('menu').oninput=e=>{
 const t=e.target,key=t.dataset.slider;if(!key)return;
 if(key==='limit')sim.limit=+t.value;else audio.volume=t.value/100;
 setText(key+'Output',t.value+t.dataset.unit)
};
document.addEventListener('pointerdown',e=>{
 if(!e.target.closest('#menu,[data-menu]'))closeMenu()
});
function manual(control){
 if(sim.collision)return;
 if(sim.autopilot&&!sim.emergency){sim.setAuto(false);interfaceUpdate()}
 input[control]=true
}
for(let b of all('[data-hold]')){
 const key=b.dataset.hold;
 b.onpointerdown=e=>{e.preventDefault();b.setPointerCapture(e.pointerId);manual(key);b.classList.add('held')};
 b.onlostpointercapture=()=>{input[key]=false;b.classList.remove('held')}
}
let keys={KeyW:'up',KeyS:'down',KeyA:'left',KeyD:'right',ArrowLeft:'left',ArrowRight:'right',ArrowUp:'up',ArrowDown:'down'};
const shortcuts={Space:pause,KeyC:()=>mode((st.mode+1)%CAMS.length),KeyP:toggleAuto,KeyM:sound,KeyR:()=>restart(),KeyT:()=>toggleData(),KeyH:hide,KeyF:fullscreen,Slash:()=>dialog('help'),KeyL:()=>{st.path=st.sensors=!st.sensors;dirty=true},KeyE:emergency};
window.addEventListener('keydown',e=>{
 if(e.ctrlKey||e.altKey||e.metaKey)return;
 if(e.code==='Escape'){
  if(modal)closeDialog();else if(menu)closeMenu();else if(!id('panel').hidden)toggleData(false);else if(id('hud').hidden)hide();
  return
 }
 if(modal)return;
 if(e.target.matches('input')&&e.code.startsWith('Arrow'))return;
 let cb=shortcuts[e.code],k=keys[e.code];
 if(k||cb){e.preventDefault();if(e.repeat)return;
  closeMenu();if(k)manual(k);else cb()
 }
});
window.addEventListener('keyup',e=>{if(keys[e.code])input[keys[e.code]]=false});
window.addEventListener('blur',()=>input={});
document.addEventListener('fullscreenchange',()=>{resize();interfaceUpdate()});
document.addEventListener('visibilitychange',()=>{previous=performance.now();audio.update(sim,!active());input={}});
const scene=id('scene');
scene.onpointerdown=e=>{
 if(e.button!==0)return;
 scene.setPointerCapture(e.pointerId);
 drag={x:e.clientX,y:e.clientY,yaw:st.mode===1?st.orbit:.066,pitch:st.mode===1?st.pitch:.263,moved:false}
};
scene.onpointermove=e=>{
 if(!drag)return;
 let dx=e.clientX-drag.x,dy=e.clientY-drag.y;
 if(!drag.moved&&Math.hypot(dx,dy)<5)return;
 drag.moved=true;
 st.orbit=drag.yaw-dx*.008;st.pitch=clamp(drag.pitch+dy*.005,.07,1.43);
 if(st.mode!==1){st.mode=1;interfaceUpdate()}dirty=true
};
scene.onpointerup=()=>{if(drag&&!drag.moved&&id('hud').hidden)hide();drag=null};
scene.onlostpointercapture=()=>drag=null;
scene.onwheel=e=>{e.preventDefault();st.zoom=clamp(st.zoom+e.deltaY*.00086,.67,1.51);dirty=true};
const obs=new ResizeObserver(resize);obs.observe(id('drive'));
function frame(now){
 const dt=clamp((now-previous)/1000,0,.16);previous=now;
 if(active()){
  elapsed+=dt*speed;
  while(elapsed>=DT&&!sim.collision){sim.tick(input);elapsed-=DT;dirty=true}
  if(sim.notice){toast(sim.notice);sim.notice=''}
  if(sim.collision){interfaceUpdate();dialog('collision')}
 }
 if(dirty){
  if(now-lastUpdate>65||!active()){sync();lastUpdate=now}
  audio.update(sim,!active());view.draw(sim);dirty=false
 }else if(!active())audio.update(sim,true);
 requestAnimationFrame(frame)
}
interfaceUpdate();view.draw(sim);
window.game={sim,view,audio,restart,sync,interfaceUpdate,drawSection,selectTab};
document.fonts.ready.then(()=>{
 id('loader').hidden=true;previous=performance.now();dirty=true;
 requestAnimationFrame(frame)
});
