export const KOI_BODY = Object.freeze({
  bodyStiffness: .78,
  bodyAmplitude: .042,
  tailAmplitude: .038,
  tailFrequency: 1,
  waveNumber: 4.45,
  tailFlexibility: .85
});

const TAU=2*Math.PI;
const poses=new WeakMap();
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const smooth=t=>t*t*(3-2*t);

// The motion controller samples the head path every 1/42 body length.
// Read its ring buffer without touching positions, velocity or wake state.
function trail(fish,distance,out) {
  const spacing=fish.length/42;
  const offset=(distance-fish.carry)/spacing;
  if(offset<=0){
    const t=fish.carry>1e-8?clamp(distance/fish.carry,0,1):0;
    out.x=fish.x+(fish.hx[fish.cursor]-fish.x)*t;
    out.y=fish.y+(fish.hy[fish.cursor]-fish.y)*t;
    if(distance<0){
      out.x-=Math.cos(fish.heading)*distance;
      out.y-=Math.sin(fish.heading)*distance;
    }
    return;
  }
  const size=fish.hx.length, index=Math.min(size-2,Math.floor(offset));
  const a=(fish.cursor+size-index)%size,b=(a+size-1)%size;
  const target=fish.totalDistance-distance;
  const t=fish.hd ? clamp((fish.hd[a]-target)/Math.max(1e-8,fish.hd[a]-fish.hd[b]),0,1) : offset-index;
  out.x=fish.hx[a]+(fish.hx[b]-fish.hx[a])*t;
  out.y=fish.hy[a]+(fish.hy[b]-fish.hy[a])*t;
}

function displacedPoint(fish,pose,config,settings,distance,out) {
  const length=fish.length;
  const spread=length*(.018+.039*config.bodyStiffness);
  trail(fish,distance,out);
  if(distance<=0)return;
  const {ahead,behind}=pose;
  trail(fish,distance-spread,ahead);
  trail(fish,distance+spread,behind);
  const dx=ahead.x-behind.x,dy=ahead.y-behind.y;
  const magnitude=Math.hypot(dx,dy);
  if(magnitude<1e-8)return;
  const t=clamp(distance/(length*pose.total),0,1);
  const fin=smooth(clamp((t-pose.root)/(1-pose.root),0,1))*config.tailFlexibility;
  const envelope=(config.bodyAmplitude+config.tailAmplitude*fin)*t**1.8;
  const wave=length*pose.effort*Math.min(1,settings.flap)*envelope*
    Math.sin(pose.phase-config.waveNumber*t-.56*fin);
  out.x-=dy/magnitude*wave;
  out.y+=dx/magnitude*wave;
}

export function koiBodyPose(fish,settings,time,config=KOI_BODY) {
  let pose=poses.get(fish);
  if(!pose){
    const total=Math.max(1,fish.art.body.tailEnd??1);
    const root=clamp((fish.art.body.tailRoot??.84)/total,.62,.92);
    const count=clamp(fish.joints.length+Math.round((total-1)*10),20,32);
    pose={total,root,phase:fish.phase,effort:fish.wave,time,ahead:{},behind:{},a:{},b:{},
      joints:Array.from({length:count},()=>({x:0,y:0,cos:1,sin:0})),rootIndex:Math.round(root*(count-1))};
    poses.set(fish,pose);
  }
  const dt=clamp(time-pose.time,0,.12);
  pose.time=time;
  if(config.tailFrequency===1)pose.phase=fish.phase;
  else {
    const cadence=fish.frequency??(.66*fish.cadence);
    pose.phase=(pose.phase+dt*TAU*cadence*settings.flap*config.tailFrequency)%TAU;
  }
  const turn=Math.abs(fish.angularVel)*fish.length/Math.max(1,fish.speed);
  const effort=clamp((.24+.90*fish.wave)/(1+.48*turn),.14,1.22);
  pose.effort+=(effort-pose.effort)*(1-Math.exp(-3*dt));
  const {joints,a,b,total}=pose,last=joints.length-1;
  const step=fish.length*total/last;
  joints[0].x=fish.x;joints[0].y=fish.y;
  let angle=fish.heading+Math.PI;
  for(let i=1;i<=last;i++){
    const distance=(i-.5)*step;
    const spread=Math.max(step*.6,fish.length*(.022+.022*config.bodyStiffness));
    displacedPoint(fish,pose,config,settings,distance-spread,a);
    displacedPoint(fish,pose,config,settings,distance+spread,b);
    const dx=b.x-a.x,dy=b.y-a.y;
    if(Math.hypot(dx,dy)>1e-8){
      const goal=Math.atan2(dy,dx);
      const turn=Math.atan2(Math.sin(goal-angle),Math.cos(goal-angle));
      const limit=(.10+.13*(i/last)**1.4)*(1.3-.4*config.bodyStiffness);
      angle+=clamp(turn,-limit,limit);
    }
    joints[i].x=joints[i-1].x+Math.cos(angle)*step;
    joints[i].y=joints[i-1].y+Math.sin(angle)*step;
  }
  for(let i=0;i<=last;i++){
    const front=joints[Math.max(0,i-1)],rear=joints[Math.min(last,i+1)];
    const dx=front.x-rear.x,dy=front.y-rear.y,norm=Math.hypot(dx,dy)||1;
    joints[i].cos=dx/norm;joints[i].sin=dy/norm;
  }
  joints[0].cos=Math.cos(fish.heading);joints[0].sin=Math.sin(fish.heading);
  return pose;
}
