export const KOI_CONFIG = Object.freeze({
  minSpeed: .018, maxSpeed: .105, cruiseSpeed: .058, // short viewport sides per second
  acceleration: 1.65, deceleration: 1.10, // speed response per second
  maxTurnRate: 1.0, turnRadius: 1.20, // radians per second, body lengths
  minJoints: 20, maxJoints: 32, spineStiffness: .23, // maximum bend per link in radians
  waveAmplitude: .024, waveNumber: 4.3, tailFrequency: .66,
  finIntensity: .028, wanderStrength: .40, separationDistance: .95,
  separationStrength: .92, boundaryStrength: 1.5, interfaceStrength: .64, lilyStrength: .19,
  glideDuration: [1.6, 4.2], burstDuration: [.75, 1.45], wakeIntensity: .65,
  maxDelta: .05, debug: false,
  speedScale: 1, angularAcceleration: .85, densityStrength: .44,
  commitment: 8, tightTurns: false, bodyWaves: true, tailPropulsion: true,
  wandering: true, separation: true, boundaries: true, densityAware: true, interfaceAvoidance: true
});

const C=KOI_CONFIG;
const TAU=2*Math.PI;
const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
const mix=(a,b,t)=>a+(b-a)*t;
const ease=t=>t*t*(3-2*t);
const angleDelta=(a,b)=>Math.atan2(Math.sin(a-b),Math.cos(a-b));

function random(fish) {
  fish.seed=(Math.imul(1664525,fish.seed)+1013904223)>>>0;
  return fish.seed/4294967296;
}

function noise(id,time) {
  const i=Math.floor(time);
  const sample=n=>{
    const v=Math.sin((id+1)*43.13+n*17.81)*43758.5453;
    return 2*(v-Math.floor(v))-1;
  };
  return mix(sample(i),sample(i+1),ease(time-i));
}

const behaviors={
  cruising:[1,.84,.42,3,8],
  gliding:[.74,.23,.26,...C.glideDuration],
  exploring:[.91,.73,1,3.2,7],
  turning:[.83,.65,.53,1.2,2.6],
  burst:[1.36,1.15,.33,...C.burstDuration],
  resting:[.33,.18,.21,2,4]
};

function changeBehavior(fish, state) {
  fish.state=state;
  const [speed,wave,wander,min,max]=behaviors[state];
  fish.targetSpeed=speed;
  fish.targetWave=wave;
  fish.targetWander=wander;
  fish.remaining=mix(min,max,random(fish));
}

function chooseBehavior(fish) {
  const r=random(fish);
  if(fish.state==="burst") changeBehavior(fish,"gliding");
  else if(fish.state==="resting" || fish.state==="turning") changeBehavior(fish,"cruising");
  else changeBehavior(fish,r<.37?"cruising":r<.63?"exploring":r<.80?"gliding":r<.90?"burst":"resting");
}

function scaleAt(f,i,width,height,settings) {
  const depth=Math.min(1,f.length/235);
  return Math.min(width/1672,height/896)*(i===0?1.12:1)*Math.min(1.65,settings.size/1.25)*
    (1+(1-depth)*(settings.depth-.18))*(1+(1-depth)*(1.7-settings.bias)*.13);
}

function destination(fish,w,h,ui,pond) {
  const lead=Math.max(fish.length*2.3, Math.min(w,h)*.30);
  const margin=Math.min(fish.length*.65,Math.min(w,h)*.22);
  const minX=margin,maxX=w-margin,minY=margin,maxY=h-margin;
  const C=fish.config;
  let best=-Infinity;
  for(let i=0;i<9;i++) {
    const angle=fish.heading+(random(fish)-.5)*4.5;
    const distance=lead*(.8+.85*random(fish));
    const x=i%3===0?mix(minX,maxX,random(fish)):clamp(fish.x+Math.cos(angle)*distance,minX,maxX);
    const y=i%3===0?mix(minY,maxY,random(fish)):clamp(fish.y+Math.sin(angle)*distance,minY,maxY);
    const d=Math.hypot(x-fish.x,y-fish.y);
    const centerDist=Math.hypot((x-ui.x)/ui.rx,(y-ui.y)/ui.ry);
    const range=Math.min(w,h)*.29;
    const crowd=(px,py)=>Math.max(0,1-Math.hypot(x-px,y-py)/range)**2;
    let density=0;
    if(C.densityAware) for(const other of pond.fish) {
      if(other===fish)continue;
      density+=crowd(other.x,other.y)+.6*crowd(other.goalX,other.goalY);
    }
    let visited=0;
    for(let j=0;j<HISTORY;j+=12)visited=Math.max(visited,crowd(fish.hx[j],fish.hy[j]));
    const edge=Math.min(x,w-x,y,h-y);
    const score=Math.min(d/lead,1.25)+.52*Math.cos(angleDelta(Math.atan2(y-fish.y,x-fish.x),fish.heading))
      +.25*Math.min(1.2,centerDist)*Number(C.interfaceAvoidance)+.15*Math.min(1,edge/range)
      -.27*visited-C.densityStrength*density+.32*random(fish);
    if(score>best){best=score;fish.goalX=x;fish.goalY=y;}
  }
  fish.goalTime=C.commitment+random(fish)*12;
  fish.commitUntil=pond.time+C.commitment*.65;
}

const HISTORY=96;
function pushHistory(fish,x,y,distance,time) {
  fish.cursor=(fish.cursor+1)%HISTORY;
  fish.hd[fish.cursor]=distance;fish.ht[fish.cursor]=time;
  fish.hx[fish.cursor]=x;fish.hy[fish.cursor]=y;
}

function resizeFish(fish,scale,w,h) {
  const x=fish.x*w/fish.width,y=fish.y*h/fish.height,ratio=scale/fish.scale;
  for(let i=0;i<HISTORY;i++){
    fish.hd[i]=fish.totalDistance+(fish.hd[i]-fish.totalDistance)*ratio;
    fish.hx[i]=x+(fish.hx[i]-fish.x)*ratio;
    fish.hy[i]=y+(fish.hy[i]-fish.y)*ratio;
  }
  fish.goalX*=w/fish.width;fish.goalY*=h/fish.height;
  fish.x=x;fish.y=y;fish.width=w;fish.height=h;
  fish.scale=scale;fish.length=fish.art.length*scale;
  fish.carry*=ratio;
}

function createFish(art,id,w,h,settings,ui,pond) {
  const C=pond.config;
  const scale=scaleAt(art,id,w,h,settings),length=art.length*scale;
  const n=clamp(Math.round(C.minJoints+(C.maxJoints-C.minJoints)*Math.min(1,art.length/300)),C.minJoints,C.maxJoints);
  const heading=pond.initial?.(id)?.heading ?? (settings.corner ? art.heading : -settings.direction*Math.PI/180);
  const initial=pond.initial?.(id);
  const x=initial?initial.u*w:art.u*w+Math.cos(heading)*length*.35,y=initial?initial.v*h:art.v*h+Math.sin(heading)*length*.35;
  const fish={config:C,art,id,scale,length,width:w,height:h,x,y,heading,desiredHeading:heading,angularVel:0,
    acceleration:0,speed:0,vx:0,vy:0,
    joints:Array.from({length:n},()=>({x:0,y:0,cos:1,sin:0})),
    hx:new Float64Array(HISTORY),hy:new Float64Array(HISTORY),cursor:0,carry:0,
    ht:new Float64Array(HISTORY),hd:new Float64Array(HISTORY),totalDistance:0,risk:0,passSide:0,passUntil:0,
    seed:pond.seed+(id+1)*42771,phase:0,wave:.65,wander:.45, wakeClock:0,goalX:x,goalY:y};
  for(let j=HISTORY-1;j>=0;j--) pushHistory(fish,x-Math.cos(heading)*j*length/42,y-Math.sin(heading)*j*length/42,-j*length/42,-j/42);
  fish.phase=random(fish)*TAU;
  fish.personality=(.84+.28*random(fish))*(id===1?.86:id===0?.94:art.length<150?1.10:1);
  fish.cruiseLengthRate=(id===1?.31:id===0?.39:art.length<150?.64:.46)*fish.personality;
  fish.cadence=(art.length<150?1.48:id===1?.96:1.12)*(.92+.16*random(fish));
  changeBehavior(fish,id%3===0?"gliding":id%3===1?"cruising":"exploring");
  fish.remaining*=.45+.55*random(fish);
  fish.speed=length*fish.cruiseLengthRate*C.speedScale*fish.targetSpeed;
  fish.vx=fish.speed*Math.cos(heading);fish.vy=fish.speed*Math.sin(heading);
  destination(fish,w,h,ui,pond);
  solveBody(fish,settings);
  return fish;
}

// Follow the distance-sampled route with a tapered lateral wave. The final
// placement of each link is constrained, including during a powered stroke.
function solveBody(fish,settings) {
  const C=fish.config;
  const {joints,length,heading}=fish, last=joints.length-1;
  const step=length/last;
  const spacing=length/42;
  const amp=length*C.waveAmplitude*fish.wave*Math.min(1,settings.flap)*(1+.13*settings.flutter);
  joints[0].x=fish.x;joints[0].y=fish.y;
  let back=heading+Math.PI;
  for(let j=1;j<=last;j++) {
    const distance=(j*step-fish.carry)/spacing;
    const k=Math.max(0,Math.floor(distance));
    const a=(fish.cursor+HISTORY-k)%HISTORY,b=(a+HISTORY-1)%HISTORY;
    const u=clamp((fish.hd[a]-(fish.totalDistance-j*step))/Math.max(1e-8,fish.hd[a]-fish.hd[b]),0,1);
    const sx=fish.hx[b]-fish.hx[a],sy=fish.hy[b]-fish.hy[a];
    const mag=Math.hypot(sx,sy);
    const nx=mag>1e-8?sy/mag:Math.sin(back), ny=mag>1e-8?-sx/mag:-Math.cos(back);
    const t=j/last, rear=ease(clamp((t-.60)/.40,0,1));
    const amount=(C.bodyWaves?1-rear:0)+(C.tailPropulsion?rear:0);
    const wave=amount*amp*t**1.8*Math.sin(fish.phase-C.waveNumber*t-.24*rear)/
      (1+.30*Math.abs(fish.angularVel)*length/Math.max(1,fish.speed));
    const parent=joints[j-1];
    const dx=mix(fish.hx[a],fish.hx[b],u)+nx*wave-parent.x;
    const dy=mix(fish.hy[a],fish.hy[b],u)+ny*wave-parent.y;
    if(Math.hypot(dx,dy)>1e-8) {
      const limit=C.spineStiffness*(.55+.45*t);
      back+=clamp(angleDelta(Math.atan2(dy,dx),back),-limit,limit);
    }
    joints[j].x=parent.x+step*Math.cos(back);
    joints[j].y=parent.y+step*Math.sin(back);
  }
  for(let j=0;j<=last;j++) {
    const a=joints[Math.max(0,j-1)],b=joints[Math.min(last,j+1)];
    const dx=a.x-b.x,dy=a.y-b.y, norm=Math.hypot(dx,dy);
    joints[j].cos=norm>1e-8?dx/norm:Math.cos(heading);
    joints[j].sin=norm>1e-8?dy/norm:Math.sin(heading);
  }
  joints[0].cos=Math.cos(heading);
  joints[0].sin=Math.sin(heading);
}

function steer(fish,pond,w,h,ui,pads,settings) {
  const C=fish.config;
  const {x,y,heading,length,id}=fish;
  const lead=length*.55+fish.turnRadius*.70+fish.speed*.65;
  const fx=Math.cos(heading),fy=Math.sin(heading);
  const aheadX=x+fx*lead,aheadY=y+fy*lead;
  const goalAngle=Math.atan2(fish.goalY-y,fish.goalX-x);
  const wander=Number(C.wandering)*C.wanderStrength*fish.wander*(1+settings.sway*.22)*
    noise(id,pond.time*(.19+.009*id));
  let dx=Math.cos(goalAngle+wander),dy=Math.sin(goalAngle+wander);
  if(!settings.corner){
    const course=-settings.direction*Math.PI/180;
    dx+=.18*Math.cos(course);dy+=.18*Math.sin(course);
  }
  const wall=Math.min(Math.min(w,h)*.38,Math.max(34,length*.95));
  const weight=d=>clamp(1-d/wall,0,2)**2;
  const wallX=weight(aheadX)-weight(w-aheadX),wallY=weight(aheadY)-weight(h-aheadY);
  if(C.boundaries) {
    dx+=C.boundaryStrength*wallX;
    dy+=C.boundaryStrength*wallY;
  }
  const ux=(aheadX-ui.x)/(ui.rx+length*.21),uy=(aheadY-ui.y)/(ui.ry+length*.16);
  const ud=Math.hypot(ux,uy);
  if(C.interfaceAvoidance&&ud<1.35) {
    const side=fx*uy-fy*ux;
    const bias=C.interfaceStrength*(1-ud/1.35)*Math.tanh(4*side+(id%2?.55:-.55));
    dx-=fy*bias;dy+=fx*bias;
  }
  for(let j=0;j<pads.length;j++){
    const pad=pads[j];
    const px=aheadX-pad.x,py=aheadY-pad.y,d=Math.hypot(px,py);
    const radius=pad.r+length*.22;
    if(d>1e-8&&d<radius){
      const push=C.lilyStrength*(1-d/radius)/d;
      dx+=px*push;dy+=py*push;
    }
  }
  let risk=0;
  if(C.separation) for(const other of pond.neighbors) {
    if(other.id===id) continue;
    const radius=(length+other.length)*.5*C.separationDistance*(.65+.55*settings.separation/1000+.07*settings.spread);
    const vx=fish.vx-other.vx,vy=fish.vy-other.vy;
    let closest=radius,side=0;
    for(const p of other.points) {
      const rx=x-p.x,ry=y-p.y;
      const horizon=clamp(-(rx*vx+ry*vy)/Math.max(1,vx*vx+vy*vy),0,2.8);
      const sx=rx+horizon*vx,sy=ry+horizon*vy,d=Math.hypot(sx,sy);
      if(d<closest){closest=d;side=fx*sy-fy*sx;}
    }
    if(closest>=radius)continue;
    const danger=(1-closest/radius)**1.5;
    if(danger>risk){
      risk=danger;
      if(pond.time>=fish.passUntil){
        fish.passSide=Math.abs(side)>radius*.12?Math.sign(side):1;
        fish.passUntil=pond.time+2.6;
      }
    }
  }
  const push=C.separationStrength*risk*fish.passSide*2.3;
  dx-=fy*push;dy+=fx*push;
  fish.risk=Math.max(risk,C.boundaries?clamp((Math.hypot(wallX,wallY)-.5)*.38,0,1):0);
  let desired=Math.hypot(dx,dy)>1e-8?Math.atan2(dy,dx):heading;
  if(C.boundaries){
    // Compare feasible swept arcs before committing to a turn. Looking past
    // the first tangent prevents a safe-looking corner entry ending at a wall.
    const radius=fish.turnRadius, clearance=Math.min(length*.22,Math.min(w,h)*.13);
    if(Math.min(x,w-x,y,h-y)<2.7*radius+clearance){
      const target=clamp(angleDelta(desired,heading)*1.8,-fish.speed/radius,fish.speed/radius);
      const horizon=Math.min(14,2.55*radius/Math.max(fish.speed,1)+.65);
      const step=horizon/16;
      let best=Infinity, selected=target;
      for(const steer of [target,-1,-.60,0,.60,1]){
        const candidate=steer===target?target:steer*fish.speed/radius;
        let px=x,py=y,a=heading,av=fish.angularVel,penalty=0;
        for(let j=1;j<=16;j++){
          av+=clamp((candidate-av)*(1-Math.exp(-3*step)),-C.angularAcceleration*step,C.angularAcceleration*step);
          px+=Math.cos(a+av*step*.5)*fish.speed*step;
          py+=Math.sin(a+av*step*.5)*fish.speed*step;
          a+=av*step;
          const gap=Math.min(px,w-px,py,h-py);
          penalty+=Math.max(0,(clearance-gap)/Math.max(10,clearance))**2*(1-.35*j/16);
        }
        const delta=(candidate-target)*radius/Math.max(fish.speed,1);
        const reversal=(candidate-fish.angularVel)*radius/Math.max(fish.speed,1);
        const cost=penalty*C.boundaryStrength+.035*delta*delta+.018*reversal*reversal;
        if(cost<best){best=cost;selected=candidate;}
      }
      if(selected!==target)desired=heading+selected/1.8;
    }
  }
  fish.desiredHeading=desired;
}

function advanceFish(fish,pond,w,h,ui,pads,settings,dt) {
  const C=fish.config;
  fish.turnRadius=Math.min(fish.length*C.turnRadius*(fish.id===1?1.25:1)*(C.tightTurns?.52:1),Math.min(w,h)*.205);
  fish.goalTime-=dt*(1.18-.035*settings.hold);
  if(pond.time>=fish.commitUntil && (fish.goalTime<=0 || fish.risk>.64 || fish.remaining<=0 || Math.hypot(fish.x-fish.goalX,fish.y-fish.goalY)<fish.length*.55)) destination(fish,w,h,ui,pond);
  steer(fish,pond,w,h,ui,pads,settings);
  fish.remaining-=dt;
  const command=pond.command?.(fish,pond.time);
  if(command?.heading!==undefined)fish.desiredHeading=command.heading;
  const turn=angleDelta(fish.desiredHeading,fish.heading);
  if(fish.remaining<=0) {
    if(Math.abs(turn)>.9 && fish.state!=="turning") changeBehavior(fish,"turning");
    else chooseBehavior(fish);
    if(fish.state==="gliding") fish.remaining=clamp(fish.remaining*settings.glide/2.75,...C.glideDuration);
  }
  const cruise=fish.length*fish.cruiseLengthRate*C.speedScale;
  const ideal=cruise*(command?.speed ?? fish.targetSpeed)*(1-.50*fish.risk);
  fish.avoiding=fish.risk>.45;
  const speed=fish.speed;
  fish.speed=mix(speed,ideal,1-Math.exp(-dt*(ideal>speed?C.acceleration:C.deceleration)));
  fish.acceleration=(fish.speed-speed)/dt;
  const limit=Math.min(C.maxTurnRate,fish.speed/fish.turnRadius);
    const target=clamp(turn*1.8,-limit,limit);
  const change=(target-fish.angularVel)*(1-Math.exp(-3*dt));
  fish.angularVel=clamp(fish.angularVel+clamp(change,-C.angularAcceleration*dt,C.angularAcceleration*dt),-limit,limit);
  // Move along an arc and orient the nose along its final tangent.
  const mid=fish.heading+fish.angularVel*dt*.5;
  const dx=Math.cos(mid)*fish.speed*dt, dy=Math.sin(mid)*fish.speed*dt;
  const distance=Math.hypot(dx,dy);
  const spacing=fish.length/42;
  for(let next=spacing-fish.carry;next<=distance;next+=spacing) {
    pushHistory(fish,fish.x+dx*next/distance,fish.y+dy*next/distance,fish.totalDistance+next,pond.time-dt+dt*next/distance);
  }
  fish.totalDistance+=distance;
  fish.carry=(fish.carry+distance)%spacing;
  fish.x+=dx;fish.y+=dy;
  fish.heading=angleDelta(mid+fish.angularVel*dt*.5,0);
  fish.vx=Math.cos(fish.heading)*fish.speed;fish.vy=Math.sin(fish.heading)*fish.speed;
  const pace=fish.speed/Math.max(1,cruise);
  const energy=clamp(fish.targetWave*(.58+.42*pace)+.20*Math.max(0,fish.acceleration)/Math.max(1,cruise)+.24*Math.abs(fish.angularVel),.08,1.30);
  fish.wave=mix(fish.wave,energy,1-Math.exp(-2*dt));
  fish.wander=mix(fish.wander,fish.targetWander,1-Math.exp(-1.2*dt));
  const previousBeat=Math.floor(fish.phase/Math.PI);
  const frequency=C.tailFrequency*fish.cadence*(.70+.30*pace+.20*Math.abs(fish.angularVel));
  fish.frequency=mix(fish.frequency??frequency,frequency,1-Math.exp(-2*dt));
  fish.phase=(fish.phase+dt*TAU*fish.frequency*settings.flap)%TAU;
  solveBody(fish,settings);
  fish.wakeClock+=dt;
  const stroke=Math.floor(fish.phase/Math.PI)!==previousBeat && fish.wave>.66;
  if(fish.wakeClock>.55 || (stroke&&fish.wakeClock>.23)){
    fish.wakeClock=0;
    const tail=fish.joints.at(-1);
    pond.wakes.push({x:tail.x,y:tail.y,cos:tail.cos,sin:tail.sin,time:pond.time,
      strength:C.wakeIntensity*clamp(.26*pace+(stroke?.24:0),.06,.76),length:fish.length});
  }
}

export function createKoiMotion(options={}) {
  return {config:{...KOI_CONFIG,...options.config},seed:options.seed??938207,ids:options.ids,initial:options.initial,command:options.command,fish:[],neighbors:[],wakes:[],time:0};
}

export function updateKoiMotion(pond,school,w,h,settings,seconds,ui,pads) {
  const n=pond.ids?.length ?? Math.min(school.length,Math.max(3,Math.round(7*settings.density/1.05)));
  const dt=clamp(seconds,0,C.maxDelta)*settings.speed/1.05;
  const sizeChanged=pond.width!==w || pond.height!==h;
  if(sizeChanged) pond.wakes.length=0;
  pond.width=w;pond.height=h;
  pond.fish.length=Math.min(pond.fish.length,n);
  while(pond.fish.length<n){
    const id=pond.ids?.[pond.fish.length]??pond.fish.length;
    pond.fish.push(createFish(school[id],id,w,h,settings,ui,pond));
  }
  for(const f of pond.fish){
    const scale=scaleAt(f.art,f.id,w,h,settings);
    if(f.width!==w||f.height!==h||scale!==f.scale) {
      resizeFish(f,scale,w,h);
      solveBody(f,settings);
    }
  }
  let remaining=dt;
  while(remaining>1e-8) {
    const step=Math.min(remaining,1/60);
    remaining-=step;
    pond.time+=step;
    pond.neighbors.length=n;
    for(let index=0;index<n;index++) {
      const f=pond.fish[index];
      const entry=pond.neighbors[index] ?? {points:Array.from({length:5},()=>({x:0,y:0}))};
      entry.id=f.id;entry.length=f.length;entry.vx=f.vx;entry.vy=f.vy;
      for(let i=0;i<entry.points.length;i++){
        const j=f.joints[Math.round(i*(f.joints.length-1)/(entry.points.length-1))];
        entry.points[i].x=j.x;entry.points[i].y=j.y;
      }
      pond.neighbors[index]=entry;
    }
    for(const f of pond.fish) advanceFish(f,pond,w,h,ui,pads,settings,step);
  }
  while(pond.wakes.length && pond.time-pond.wakes[0].time>3.15) pond.wakes.shift();
}
