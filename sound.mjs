// The recorded-style road layer is blended with continuous shaft order tones.
import {clamp,TAU} from './sim.mjs';
const sample='__ROAD__';
class DriveSound{
 constructor(){this.enabled=false;this.volume=.64}
 async toggle(){
  if(!this.ctx)await this.init(new AudioContext());
  if(this.ctx.state==='suspended')await this.ctx.resume();
  this.enabled=!this.enabled;
  if(!this.enabled)this.change(this.master.gain,0,.032);
  return this.enabled
 }
 async init(ctx){
  this.ctx=ctx;
  this.master=ctx.createGain();this.master.gain.value=0;
  const limiter=ctx.createDynamicsCompressor();limiter.threshold.value=-17;limiter.ratio.value=4;
  this.master.connect(limiter);limiter.connect(ctx.destination);
  this.layers=[];
  let layer=(node,filter)=>{
   let g=ctx.createGain();g.gain.value=0;
   if(filter){node.connect(filter);filter.connect(g)}else node.connect(g);
   g.connect(this.master);node.start();return {node,g:g.gain,filter}
  };
  this.tones=[1,4,8,12,24].map((order,i)=>{
   const o=ctx.createOscillator();o.type='sine';o.frequency.value=64;return {...layer(o),order}
  });
  let raw=atob(sample),data=new Int16Array(Uint8Array.from(raw,c=>c.charCodeAt(0)).buffer);
  const n=data.length,xf=11480,buf=ctx.createBuffer(1,n-xf,24000),arr=buf.getChannelData(0);
  // Crossfade the tail back into the head to avoid clicks at all drive speeds.
  for(let j=0;j<arr.length;j++){
   let t=clamp((j-arr.length+xf)/xf,0,1);
   arr[j]=(data[j+xf]*Math.cos(t*TAU*.25)+(t?data[j-arr.length+xf]*Math.sin(t*TAU*.25):0))/4620
  }
  const road=ctx.createBufferSource();road.buffer=buf;road.loop=true;
  this.road=layer(road);
  const air=ctx.createBuffer(1,ctx.sampleRate*3,ctx.sampleRate);let w=air.getChannelData(0);
  for(let i=0;i<w.length;i++)w[i]=Math.random()*2-1;
  this.noise=['lowpass','bandpass','highpass'].map((type,i)=>{
   let o=ctx.createBufferSource(),f=ctx.createBiquadFilter();o.buffer=air;o.loop=true;f.type=type;f.frequency.value=[563,1552,2813][i];f.Q.value=.46;return layer(o,f)
  });
 }
 change(param,value,time=.07){param.setTargetAtTime(value,this.ctx.currentTime,time)}
 update(sim,quiet=false){
  if(!this.ctx||!this.enabled)return;
  const {v,rpm,throttle,brake,watts,env}=sim,wet=env==='rain',load=clamp(Math.abs(watts)/81000,0,1);
  this.change(this.master.gain,(quiet||sim.paused||sim.collision)?0:this.volume,.035);
  const spin=rpm/60,motion=clamp(v*.68,0,1);
  this.tones.forEach(({node,g,order},i)=>{
   const freq=(i===0?42:64)+spin*order;
   this.change(node.frequency,freq,.043);
   const volume=[.048,.018,.029,.012,.005][i]*motion*(.38+load*1.7+throttle*.89+brake*(i===2?1.62:.26));
   this.change(g,volume,.05)
  });
  this.change(this.road.node.playbackRate,.58+Math.min(1.27,v*.039),.075);
  this.change(this.road.g,.064+clamp(v*.039,0,.55)+load*.21);
  this.change(this.noise[0].g,.013+v*.008);
  this.change(this.noise[0].filter.frequency,144+v*27);
  this.change(this.noise[1].g,v*.00124+(wet?.038:0)+motion*brake*brake*.085);
  this.change(this.noise[2].g,wet?.015+.0017*v:.00028*v)
 }
}
export {DriveSound};
