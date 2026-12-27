import {sections,hazards,climates} from './sim.mjs';
const byId=id=>document.getElementById(id);
const traffic=['Light','Normal','Busy'],starts=[0,2,4,6];
function select(name,opts,current,id){
 return '<select aria-label="'+name+'" '+(id?'id="'+id+'"':'')+'>'+opts.map(([val,label])=>'<option value="'+val+'" '+(String(val)===String(current)?'selected':'')+'>'+label+'</option>').join('')+'</select>'
}
function valid(c){
 return !!c&&starts.includes(c.zone)&&Number.isInteger(c.limit)&&c.limit>=15&&c.limit<=50&&traffic.includes(c.traffic)&&
  Object.hasOwn(climates,c.weather)&&typeof c.weather==='string'&&Array.isArray(c.events)&&c.events.length<=12&&
  c.events.every(e=>e&&typeof e.type==='string'&&Object.hasOwn(hazards,e.type)&&Number.isInteger(e.at)&&e.at>=0&&e.at<=900)
}
function editor(root,icon,config,start,download){
 const def={zone:0,weather:'sun',limit:45,traffic:'Light',events:[{at:3,type:'walk'},{at:22,type:'cone'},{at:44,type:'brake'}]};
 function add(at,type){
  if(byId('sequence').children.length>=12)return;
  const row=document.createElement('div');row.className='timed';
  row.innerHTML='<input type="number" value="'+at+'" aria-label="Seconds after start" min="0" max="900" required><span>s</span>'+
  select('Event',Object.entries(hazards).map(([v,[label]])=>[v,label]),type)+'<button type="button" title="Remove event" aria-label="Remove event">'+icon('X')+'</button>';
  row.querySelector('button').onclick=()=>{row.remove();byId('addStep').disabled=false};
  byId('sequence').append(row);byId('addStep').disabled=byId('sequence').children.length>=12
 }
 const read=()=>({
  zone:+byId('zone').value,weather:byId('envSelect').value,traffic:byId('density').value,limit:+byId('cruise').value,
  events:Array.from(root.querySelectorAll('.timed')).map(r=>({at:Number(r.querySelector('input').value),type:r.querySelector('select').value}))
 });
 function populate(c){
  root.innerHTML='<form id="lab"><div class="labGrid"><label>Starting road'+select('Starting road',starts.map(i=>[i,sections[i]]),c.zone,'zone')+
   '</label><label>Conditions'+select('Conditions',Object.entries(climates).map(([k,v])=>[k,v.name]),c.weather,'envSelect')+'</label><label>Traffic'+
   select('Traffic density',traffic.map(x=>[x,x]),c.traffic,'density')+'</label><label>Cruise target (km/h)<input id="cruise" type="number" value="'+c.limit+'" required min="15" max="50"></label></div>'+
   '<div class="pair labTitle">Event timeline<button type="button" id="addStep">+ Add event</button></div>'+
   '<div id="sequence"></div><p class="hint">Times are seconds from launch. An event waits up to 16 seconds for space. Leave the timeline empty to drive with ordinary traffic and signals.</p>'+
   '<div class="labFiles"><button type="button" id="saveRecipe">'+icon('Download')+'Save setup</button><button type="button" id="readRecipe">'+icon('Upload')+'Load setup</button></div>'+
   '<input hidden id="pickRecipe" type="file" accept=".json,application/json"><div id="labError" role="alert"></div><button type="submit" class="primary">'+icon('Play')+'Start custom drive</button></form>';
  c.events.forEach(e=>add(e.at,e.type));
  byId('addStep').onclick=()=>{
   const t=Math.max(-15,...read().events.map(e=>e.at));add(Math.min(t+15,900),'walk');
   byId('sequence').lastChild?.querySelector('input')?.focus()
  };
  byId('lab').onsubmit=e=>{e.preventDefault();let setup=read();if(valid(setup))start(setup)};
  byId('saveRecipe').onclick=()=>{
   if(!byId('lab').reportValidity())return;
   let setup=read();if(valid(setup))download('Auvron-scenario.json',JSON.stringify(setup,null,2),'application/json')
  };
  byId('readRecipe').onclick=()=>byId('pickRecipe').click();
  byId('pickRecipe').onchange=async e=>{
   let file=e.target.files[0];if(!file)return;
   try{
    if(file.size>32768)throw Error();
    let v=JSON.parse(await file.text());if(!valid(v))throw Error();
    populate(v)
   }catch{byId('labError').textContent='Choose a valid Auvron scenario JSON file.'}
  }
 }
 populate(config||def)
}
export {editor};
