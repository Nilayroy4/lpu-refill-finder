import { KOI_BODY } from "./koi-body.js";
import { KOI_CONFIG,createKoiMotion } from "./koi-motion.js";
import { drawKoiPond } from "./koi.js";
import { readTweaks } from "./tweaks.js";
import { scenarios,scenarioOptions } from "./koi-scenarios.js";

const byId=id=>document.getElementById(id);
const canvas=document.querySelector("canvas"),ctx=canvas.getContext("2d"),settings=readTweaks();
const body={...KOI_BODY};
const config={...KOI_CONFIG},scenario=byId("scenario"),play=byId("play");
for(const name of Object.keys(scenarios)) scenario.add(new Option(name,name));
scenario.value=new URLSearchParams(location.search).get("test") || "U-turn";
let pond, last=0, running=!matchMedia("(prefers-reduced-motion: reduce)").matches;
const traces=new Map();
function restart(){
  const options=scenarioOptions(scenario.value,Number(byId("seed").value));
  pond=createKoiMotion({...options,config});
  pond.bodyConfig=body;
  traces.clear(); last=0;
}
function setRunning(value){running=value; play.textContent=value?"Pause":"Play";last=0;}
function render(dt){
  const w=canvas.clientWidth,h=canvas.clientHeight;
  if(!w||!h)return;
  if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;traces.clear();}
  const cell=5;
  ctx.fillStyle="#070c11";ctx.fillRect(0,0,w,h);ctx.strokeStyle="#8197b20c";ctx.beginPath();
  for(let x=.5;x<w;x+=cell){ctx.moveTo(x,0);ctx.lineTo(x,h);}
  for(let y=.5;y<h;y+=cell){ctx.moveTo(0,y);ctx.lineTo(w,y);}
  ctx.stroke();ctx.textAlign="center";ctx.textBaseline="middle";
  const debug=byId("overlay").checked,ui={x:w*.5,y:h*.49,rx:w*.26,ry:h*.29};
  drawKoiPond(ctx,w,h,cell,1,settings,pond,dt,ui,debug);
  for(const f of pond.fish){
    let trail=traces.get(f.id);
    if(!trail){trail=[];traces.set(f.id,trail);}
    if(!trail.length||pond.time-trail.at(-1).t>.22){
      trail.push({x:f.x,y:f.y,t:pond.time});if(trail.length>180)trail.shift();
    }
    if(!debug)continue;
    ctx.strokeStyle="#92c8b577";ctx.beginPath();
    for(const p of trail)ctx.lineTo(p.x,p.y);
    ctx.stroke();
  }
}
const knobs=[
 ["bodyStiffness","Body stiffness",0,1],["bodyAmplitude","Body wave amplitude",0,.085],
 ["tailAmplitude","Tail amplitude",0,.08],["tailFrequency","Tail frequency multiplier",.3,2],
 ["waveNumber","Spatial wave number",2,7],["tailFlexibility","Tail flexibility",0,1.4]
];
for(const [key,name,min,max] of knobs){
  const label=document.createElement("label"),value=document.createElement("output"),input=document.createElement("input");
  label.append(name,value,input);Object.assign(input,{type:"range",min,max,step:.001,value:body[key]});
  value.value=input.value;input.oninput=()=>{value.value=input.value;body[key]=input.valueAsNumber;};
  byId("parameters").append(label);
}
byId("restart").onclick=restart;scenario.onchange=restart;byId("seed").onchange=restart;
play.onclick=()=>setRunning(!running);byId("step").onclick=()=>{setRunning(false);render(1/60);};
restart();setRunning(running);
function frame(now){
  const delta=running&&last?Math.min(.05,(now-last)/1000)*Number(byId("rate").value):0;
  last=now;
  if(delta>.05){render(delta/2);render(delta/2);}else render(delta);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
