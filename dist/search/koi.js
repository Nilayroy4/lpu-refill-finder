import { koiBodyPose } from "./koi-body.js";
import { KOI_CONFIG, updateKoiMotion } from "./koi-motion.js";
import { ink, koiArt } from "./koi-art.js";

const glyphs = "o+8%Sx:.";
// Trace each painted backbone from nose to tail fork in reference coordinates.
const backbones = [
  [[1338,409],[1374,367],[1429,311],[1455,267],[1443,226],[1409,181]],
  [[374,476],[339,432],[300,376],[284,316],[308,265],[362,232],[415,224],[467,231]],
  [[1231,566],[1275,593],[1320,641],[1340,691],[1324,738],[1285,765],[1230,776]],
  [[460,790],[419,766],[374,733],[351,697],[358,659],[385,625],[414,592]],
  [[727,200],[763,181],[804,161],[852,155],[879,152],[898,142]],
  [[1490,514],[1520,495],[1552,474],[1582,459],[1597,443]],
  [[197,598],[176,585],[155,564],[144,548],[134,539]]
];

// Sample by distance along the original curve so a painted cross-section
// keeps its width when the backbone straightens or bends the other way.
function traceBackbone(points) {
  const samples=[];
  let distance=0;
  for(let i=0;i<points.length-1;i++) {
    const a=points[Math.max(0,i-1)], b=points[i], c=points[i+1], d=points[Math.min(points.length-1,i+2)];
    for(let j=i?1:0;j<=24;j++) {
      const t=j/24;
      const coord=k=>b[k]+.5*t*((c[k]-a[k])+t*((2*a[k]-5*b[k]+4*c[k]-d[k])+t*(3*b[k]-a[k]-3*c[k]+d[k])));
      const x=coord(0), y=coord(1), prev=samples.at(-1);
      if(prev) distance+=Math.hypot(x-prev.x,y-prev.y);
      samples.push({x,y,distance});
    }
  }
  const frames=[];
  let i=1;
  for(let n=0;n<=Math.ceil(distance);n++) {
    while(i<samples.length-1 && samples[i].distance<n) i++;
    const a=samples[i-1], b=samples[i], ds=b.distance-a.distance;
    const tx=(b.x-a.x)/ds, ty=(b.y-a.y)/ds;
    frames.push({x:a.x+(n-a.distance)*tx,y:a.y+(n-a.distance)*ty,tx,ty});
  }
  return {frames,length:distance};
}
// Normalize the overhead reference outlines from nose to tail tip. The
// existing paint is reprojected into this silhouette in spine coordinates.
const koiOutline = [
  [[0,0],[.021,.035],[.079,.064],[.16,.083],[.26,.087],[.37,.082],
    [.51,.065],[.62,.043],[.71,.023],[.765,.016],[.778,0],
    [.765,-.016],[.71,-.023],[.62,-.043],[.51,-.065],[.37,-.082],
    [.26,-.087],[.16,-.083],[.079,-.064],[.021,-.035]],
  [[.196,.073],[.205,.107],[.236,.144],[.277,.172],[.327,.185],
    [.323,.156],[.307,.121],[.288,.094],[.267,.075]],
  [[.218,-.076],[.232,-.117],[.260,-.150],[.300,-.174],[.343,-.180],
    [.333,-.145],[.311,-.113],[.280,-.085],[.255,-.074]],
  [[.477,.066],[.511,.090],[.558,.108],[.598,.104],[.581,.079],[.548,.054]],
  [[.490,-.061],[.522,-.086],[.564,-.102],[.598,-.101],[.582,-.078],[.546,-.052]],
  [[.738,0],[.772,.022],[.812,.060],[.857,.094],[.912,.116],[.990,.121],
    [.967,.100],[.944,.073],[.920,.045],[.890,.017],[.859,0],
    [.892,-.018],[.924,-.046],[.950,-.072],[.978,-.100],[1,-.121],
    [.942,-.119],[.890,-.104],[.850,-.083],[.810,-.054],[.772,-.022]]
];

function insideOutline(x,y,points) {
  let inside=false;
  for(let i=0,j=points.length-1;i<points.length;j=i++) {
    const [ax,ay]=points[i], [bx,by]=points[j];
    if((ay>y)!==(by>y)&&x<(bx-ax)*(y-ay)/(by-ay)+ax)inside=!inside;
  }
  return inside;
}

function reshapeKoi(mask,paintCodes,grain,width,half,step,length,blue) {
  let first=width,last=0;
  const top=new Int16Array(width).fill(width),bottom=new Int16Array(width).fill(-1);
  for(let i=0;i<mask.length;i++){
    if(!mask[i])continue;
    const x=i%width,y=Math.floor(i/width);
    first=Math.min(x,first);last=Math.max(x,last);
    top[x]=Math.min(top[x],y);bottom[x]=Math.max(bottom[x],y);
  }
  const span=last-first;
  const colors=new Uint8Array(mask.length), details=new Float32Array(mask.length);
  let reach=0;
  for(let x=first;x<=last;x++){
    const t=(last-x)/span;
    let sourceX=x;
    if(bottom[x]<0){
      let delta=1;
      while(!(bottom[x-delta]>=0)&&!(bottom[x+delta]>=0))delta++;
      sourceX=bottom[x-delta]>=0?x-delta:x+delta;
    }
    const sourceCenter=Math.max(top[sourceX],Math.min(bottom[sourceX],half));
    const extent=Math.ceil(span*.187);
    for(let y=Math.max(0,half-extent);y<=Math.min(width-1,half+extent);y++){
      const lateral=(y-half)/span;
      const region=koiOutline.findIndex(points=>insideOutline(t,lateral,points));
      if(region<0)continue;
      const edge=y<half?top[sourceX]:bottom[sourceX];
      const raw=Math.round(sourceCenter+(edge-sourceCenter)*Math.min(1,Math.abs(lateral)/(t>.76?.12:.18)));
      let sourceY=raw;
      for(let delta=1;!mask[sourceY*width+sourceX];delta++){
        const above=raw-delta,below=raw+delta;
        if(above>=top[sourceX]&&mask[above*width+sourceX])sourceY=above;
        else if(below<=bottom[sourceX]&&mask[below*width+sourceX])sourceY=below;
      }
      const key=y*width+x, source=sourceY*width+sourceX;
      colors[key]=paintCodes[source];details[key]=grain[source];
      // Work in anatomical coordinates so small details travel with the skin.
      const flank=Math.abs(lateral);
      if(region>0){
        const tail=region===5;
        const root=tail?.755:region<=2?.21:.49;
        const angle=Math.atan2(flank-(tail?0:region<=2?.073:.055),t-root);
        const ray=Math.cos(angle*(tail?28:18));
        const pigment=colors[key]-1;
        const warmFin=!blue && pigment>=7 && pigment<=10;
        const base=blue?16:warmFin?9:4;
        colors[key]=1+base+(ray>.52?1:ray<-.65?-1:0);
      }else{
        const eye=Math.hypot((t-.082)/.012,(flank-.054)/.009);
        if(eye<1)colors[key]=1;
        else if(eye<1.45)colors[key]=blue?17:5;
        else if(flank>.030 && flank<.069 &&
          Math.abs(t-(.15-.023*Math.pow((flank-.045)/.026,2)))<.0035){
          if(colors[key]>=5 && colors[key]<=7)colors[key]--;
        }
      }
      const extra=Math.max(0,Math.abs((x-half)*step)-length*.5);
      reach=Math.max(reach,Math.hypot(extra,(y-half)*step));
    }
  }
  const tailEnd=.5+(half-first)*step/length;
  const tailRoot=.5+(half-(last-span*.76))*step/length;
  return {paintCodes:colors,grain:details,width,half,step,reach,tailEnd,tailRoot};
}

// Straightening a curved painting can project a distant fin a second time.
// Label the body in pose-independent coordinates so detached projections
// stay excluded throughout a stroke, including at the edge of the canvas.
function bodyMask(art,frames,length,radius,blue) {
  const step=2, half=Math.ceil((radius+length*.65)/step)+2;
  const width=half*2+1, mask=new Uint8Array(width*width);
  const paintCodes=new Uint8Array(mask.length), grain=new Float32Array(mask.length);
  for(let col=1;col<width-1;col++) {
    const distance=length*.5-(col-half)*step;
    const index=Math.max(0,Math.min(frames.length-1,Math.round(distance)));
    const frame=frames[index], offset=distance-index;
    for(let row=1;row<width-1;row++) {
      const cross=(row-half)*step;
      const u=Math.floor((frame.x+offset*frame.tx+cross*frame.ty-art.x)/4);
      const v=Math.floor((frame.y+offset*frame.ty-cross*frame.tx-art.y)/4);
      const paint=art.rows[v]?.[u];
      if(paint && paint!==" ") {
        const key=row*width+col;
        mask[key]=1;
        paintCodes[key]=parseInt(paint,36)+1;
        grain[key]=hash(u,v);
      }
    }
  }
  const neighbors=[-width-1,-width,-width+1,-1,1,width-1,width,width+1];
  let largest=[];
  for(let seed=0;seed<mask.length;seed++) {
    if(mask[seed]!==1) continue;
    const component=[seed];
    mask[seed]=2;
    for(let j=0;j<component.length;j++) {
      for(const offset of neighbors) {
        const key=component[j]+offset;
        if(mask[key]===1) {mask[key]=2; component.push(key);}
      }
    }
    if(component.length>largest.length) largest=component;
  }
  mask.fill(0);
  for(const key of largest) mask[key]=1;
  return reshapeKoi(mask,paintCodes,grain,width,half,step,length,blue);
}
export const school = [...koiArt, koiArt[4], koiArt[6]].map((art,i) => {
  const points=backbones[i<7?i:i===7?4:6];
  const [hx,hy]=points[0], [tx,ty]=points.at(-1);
  const {frames,length}=traceBackbone(points);
  const heading = Math.atan2(hy-ty,hx-tx);
  const cx=(hx+tx)/2, cy=(hy+ty)/2;
  const width=Math.max(...art.rows.map(row=>row.length))*4;
  const radius=Math.max(...[art.x,art.x+width].flatMap(x=>
    [art.y,art.y+art.rows.length*4].map(y=>Math.hypot(x-cx,y-cy))));
  return {length,heading,body:bodyMask(art,frames,length,radius,i===0), u:i===7?.57:i===8?.37:cx/1672,
    v:i===7?.9:i===8?.80:(cy-45)/896};
});

const pads = [
  [.084,.15,1,false], [.645,.215,.98,true], [.724,.098,.90,false], [.09,.80,.98,false],
  [.137,.855,.44,false], [.92,.80,.82,false]
];

function hash(x, y) {
  const value = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return value - Math.floor(value);
}

export function drawKoiPond(ctx, width, height, cell, pixel, settings, pond, seconds, ui, debug) {
  const field = Math.min(width,height);
  const floating=pads.map(([u,v,size,flower],index)=>{
    const r=Math.max(cell*2.3,field*.073*size);
    return {x:width*u+Math.sin(pond.time*.21+index)*r*.11,
      y:height*v+Math.cos(pond.time*.17+index)*r*.10,r,flower};
  });
  updateKoiMotion(pond,school,width,height,settings,seconds,ui,floating);
  const time=pond.time;
  const tiles = new Map();
  function put(x,y,color,glyph,alpha) {
    const col = Math.floor(x / cell), row = Math.floor(y / cell);
    if (col < 0 || row < 0 || col * cell >= width || row * cell >= height) return;
    tiles.set(col + "," + row, {col,row,color,glyph,alpha});
  }
  function ripples(x,y,r,t,rotation,color) {
    for (let ring=0;ring<2;ring++) {
      const wave = (t * .25 + ring * .5) % 1;
      const radius = r * (.87 + wave*.32);
      for (let step=0;step<=16;step++) {
        const angle = rotation + step*.079 + ring*.20;
        put(x + Math.cos(angle)*radius,y + Math.sin(angle)*radius*.76,color,step%3 ? "." : ":",.39*(1-wave));
      }
    }
  }
  for(const wake of pond.wakes) {
    const age=time-wake.time, radius=wake.length*(.048+.088*age);
    const opacity=wake.strength*(1-age/3.15)*Math.min(1,age*5);
    const segments=Math.max(6,Math.ceil(radius*1.4/cell));
    for(let j=1;j<segments;j++) {
      const angle=-1.25+2.5*j/segments;
      const along=-radius*Math.cos(angle), across=radius*Math.sin(angle);
      put(wake.x+along*wake.cos-across*wake.sin,wake.y+along*wake.sin+across*wake.cos,
        "#b4d0d2",":",opacity*Math.sin(Math.PI*j/segments));
    }
  }
  for(const fish of pond.fish) {
    const {art,scale,phase}=fish;
    const {joints,total}=koiBodyPose(fish,settings,time,pond.bodyConfig);
    const skin=art.body;
    const pad=(skin.reach+skin.step)*scale;
    let left=width,right=0,top=height,bottom=0;
    for(const j of joints){
      left=Math.min(left,j.x-pad);right=Math.max(right,j.x+pad);
      top=Math.min(top,j.y-pad);bottom=Math.max(bottom,j.y+pad);
    }
    const last=joints.length-1, linkLength=art.length*total/last;
    for(let row=Math.max(0,Math.floor(top/cell));row<Math.min(height,bottom)/cell;row++){
      for(let col=Math.max(0,Math.floor(left/cell));col<Math.min(width,right)/cell;col++){
        const x=(col+.5)*cell,y=(row+.5)*cell;
        let lo=0,hi=last;
        // Find the pair of spine cross-sections that bracket this grid cell.
        while(lo<hi){
          const mid=(lo+hi+1)>>1,j=joints[mid];
          if((j.x-x)*j.cos+(j.y-y)*j.sin>=0)lo=mid;
          else hi=mid-1;
        }
        const a=joints[lo];
        const d=((a.x-x)*a.cos+(a.y-y)*a.sin)/scale;
        let distance=lo*linkLength+d;
        let cross=((a.x-x)*a.sin-(a.y-y)*a.cos)/scale;
        if(lo<last&&d>0){
          const b=joints[lo+1];
          const end=((b.x-x)*b.cos+(b.y-y)*b.sin)/scale;
          const weight=d-end>1e-8?Math.max(0,Math.min(1,d/(d-end))):0;
          distance=(lo+weight)*linkLength;
          cross+=weight*(((b.x-x)*b.sin-(b.y-y)*b.cos)/scale-cross);
        }
        // Subtle independent paddling for the painted pectoral patch.
        const side=Math.sign(cross);
        const fin=Math.max(0,1-Math.abs(distance/art.length-.29)/.15)*
          Math.max(0,Math.min(1,(Math.abs(cross)/art.length-.09)/.12));
        if(fin>0){
          const paddle=Math.sin(time*3.1+fish.id*1.9+side*.95)*Math.min(1,settings.flap);
          const flare=Math.max(0,side*fish.angularVel)*Math.min(1,settings.flap);
          const bend=KOI_CONFIG.finIntensity*fin;
          distance-=art.length*bend*(1-fish.wave+.35*paddle);
          cross*=1-bend*(flare*2+.7*paddle);
        }
        const atlasX=skin.half+(art.length*.5-distance)/skin.step;
        const atlasY=skin.half+cross/skin.step;
        const u=Math.round(atlasX),v=Math.round(atlasY);
        if(u<1||u>=skin.width-1||v<1||v>=skin.width-1)continue;
        let key=v*skin.width+u,color=skin.paintCodes[key],coverage=1;
        // Sample the grid cell's footprint in texture space. Narrow markings
        // fade in or out at cell edges instead of blinking as the fish moves.
        const tap=Math.min(4,cell/(scale*skin.step)*.34);
        const left=v*skin.width+Math.max(0,Math.round(atlasX-tap));
        const right=v*skin.width+Math.min(skin.width-1,Math.round(atlasX+tap));
        const top=Math.max(0,Math.round(atlasY-tap))*skin.width+u;
        const bottom=Math.min(skin.width-1,Math.round(atlasY+tap))*skin.width+u;
        const neighbors=Number(Boolean(skin.paintCodes[left]))+Number(Boolean(skin.paintCodes[right]))+
          Number(Boolean(skin.paintCodes[top]))+Number(Boolean(skin.paintCodes[bottom]));
        if(color) coverage=.72+.07*neighbors;
        else {
          if(neighbors<2)continue;
          key=skin.paintCodes[left]?left:skin.paintCodes[right]?right:skin.paintCodes[top]?top:bottom;
          color=skin.paintCodes[key];
          coverage=.13*neighbors;
        }
        const grain=skin.grain[key];
        const tone=.98-settings.fade*.09*(1-Math.min(1,art.length/235))
          -settings.shimmer*.06*(1+Math.sin(phase+grain));
        put(x,y,ink[color-1],grain>1-settings.sparkle*.25?"+":glyphs[Math.floor(grain*6)],tone*coverage);
      }
    }
  }

  floating.forEach(({x,y,r,flower},index) => {
    const cut=index*1.67+Math.sin(time*.14)*.09;
    ripples(x,y,r*1.53,time+index,cut+1.6,"#7d9b9c");
    for (let row=Math.floor((y-r)/cell);row<=Math.floor((y+r)/cell);row++) {
      for (let col=Math.floor((x-r)/cell);col<=Math.floor((x+r)/cell);col++) {
        const px=(col+.5)*cell,py=(row+.5)*cell;
        const dx=(px-x)/r,dy=(py-y)/(r*.82);
        const a=Math.atan2(dy,dx),distance=Math.hypot(dx,dy);
        const gap=Math.atan2(Math.sin(a-cut),Math.cos(a-cut));
        const vein=Math.cos(a*9+distance*1.6);
        const grain=hash(col,row);
        if (distance<.98+Math.sin(a*9)*.025 && !(Math.abs(gap)<.19 && distance>.14)) {
          const color=vein>.90?"#3c662f":distance>.84?"#a0ac46":grain>.59?"#829e42":"#5f853c";
          put(px,py,color,vein>.9?"/":glyphs[Math.floor(grain*glyphs.length)],.8);
        }
      }
    }
    if (flower) {
      const f=r*.81, fy=y-r*.48, fx=x+r*.12;
      for (let row=Math.floor((fy-f)/cell);row<=Math.floor((fy+f)/cell);row++) {
        for (let col=Math.floor((fx-f)/cell);col<=Math.floor((fx+f)/cell);col++) {
          const px=(col+.5)*cell,py=(row+.5)*cell;
          const a=Math.atan2(py-fy,px-fx);
          const distance=Math.hypot(px-fx,py-fy)/f;
          if (distance>.67+.28*Math.cos(a*6+index)) continue;
          put(px,py,distance<.28?"#edbb49":distance<.54?"#f1c1c2":"#fff6ed",distance<.28?"*":"+",.98);
        }
      }
      put(fx,fy,"#fdd86a","*",1);
    }
  });

  ctx.font=cell*.79+"px monospace";
  for (const {col,row,color,glyph,alpha} of tiles.values()) {
    const x=col*cell,y=row*cell;
    ctx.fillStyle=color;
    ctx.globalAlpha=alpha*(glyph==="." || glyph===":" ? .62 : .95);
    ctx.fillRect(x+pixel,y+pixel,cell-1.5*pixel,cell-1.5*pixel);
    ctx.globalAlpha=Math.min(1,alpha*.42);
    ctx.fillStyle=glyph==="." || glyph===":" ? "#cadad6" : "#111e26";
    ctx.fillText(glyph,x+cell/2,y+cell/2,cell*.80);
  }
  ctx.globalAlpha=1;
  if(debug) drawMotionDebug(ctx,pond,ui,settings);
}

function drawMotionDebug(ctx,pond,ui,settings) {
  ctx.save();
  ctx.lineWidth=1;
  ctx.strokeStyle="#7aabba";
  ctx.setLineDash([5,5]);
  ctx.beginPath();
  ctx.ellipse(ui.x,ui.y,ui.rx,ui.ry,0,0,Math.PI*2);
  ctx.stroke();
  ctx.setLineDash([]);
  for(const f of pond.fish){
    const {joints,rootIndex}=koiBodyPose(f,settings,pond.time,pond.bodyConfig);
    ctx.strokeStyle="#6cdad2";
    ctx.beginPath();
    ctx.moveTo(f.x,f.y);
    for(const j of joints) ctx.lineTo(j.x,j.y);
    ctx.stroke();
    for(let i=0;i<joints.length;i++){
      const j=joints[i];
      const prev=joints[Math.max(0,i-1)];
      const curvature=Math.abs(j.cos*prev.sin-j.sin*prev.cos);
      ctx.fillStyle=curvature>.09?"#edb78c":"#b8fff2";
      ctx.fillRect(j.x-1,j.y-1,3,3);
    }
    const root=joints[rootIndex];
    ctx.strokeStyle="#edb78c";
    ctx.strokeRect(root.x-4,root.y-4,8,8);
    ctx.strokeStyle="#e6d083";
    ctx.beginPath();
    ctx.moveTo(f.x,f.y);ctx.lineTo(f.x+f.vx,f.y+f.vy);
    ctx.moveTo(f.x,f.y);ctx.lineTo(f.x+Math.cos(f.heading)*24,f.y+Math.sin(f.heading)*24);
    ctx.stroke();
    ctx.strokeStyle="#699bc3";
    ctx.setLineDash([4,4]);ctx.beginPath();
    ctx.moveTo(f.x,f.y);ctx.lineTo(f.goalX,f.goalY);
    ctx.stroke();ctx.setLineDash([]);
    ctx.fillStyle="#9edafa";ctx.fillRect(f.goalX-3,f.goalY-3,6,6);
    ctx.beginPath();
    ctx.moveTo(f.x,f.y);
    let x=f.x,y=f.y;
    for(let i=1;i<=14;i++){
      const angle=f.heading+f.angularVel*(i-.5)*.10;
      x+=Math.cos(angle)*f.speed*.10;
      y+=Math.sin(angle)*f.speed*.10;
      ctx.lineTo(x,y);
    }
    ctx.stroke();
    for(const j of [f.joints[0],f.joints[Math.floor(f.joints.length/2)],f.joints.at(-1)]){
      ctx.beginPath();ctx.arc(j.x,j.y,f.length*KOI_CONFIG.separationDistance/3,0,Math.PI*2);ctx.stroke();
    }
    ctx.strokeStyle="#a2b17d";
    const wall=Math.min(Math.min(pond.width,pond.height)*.33,Math.max(34,f.length*.90));
    ctx.strokeRect(wall,wall,pond.width-2*wall,pond.height-2*wall);
  }
  ctx.restore();
}

