import { readTweaks } from "./tweaks.js";
import { drawKoiPond } from "./koi.js";
import { createKoiMotion, KOI_CONFIG } from "./koi-motion.js";
// Masks are drawn nose-left. Each color is a material that becomes a luminous glyph tile.
const animals = {
  moth: ["#2756a3 #488ff2 #9acfff #dedfff", [
    "M0 0 Q-15 -6 -18 -19 Q-5 -23 2 -7 Q6 -18 14 -14 Q20 -5 5 0 Q20 5 14 14 Q6 18 2 7 Q-5 23 -18 19 Q-15 6 0 0",
    "M-13 -16 Q-4 -16 0 -4 L-8 -10 Z M-13 16 Q-4 16 0 4 L-8 10 Z M4 -4 L12 -11 L9 -3 Z M4 4 L12 11 L9 3 Z",
    "M-14 -17 l4 1 1 3 -4 -1 Z M-14 17 l4 -1 1 -3 -4 1 Z",
    "M-7 -1 L9 -1 L12 0 L9 1 L-7 1 Z"]],
  jelly: ["#e889ee #fccefa #ae54ca #ffb6fa", [
    "M-5 -11 C-23 -10 -23 10 -5 11 Q0 7 -3 4 Q1 1 -3 -2 Q0 -6 -5 -11",
    "M-16 -5 Q-14 -9 -9 -8 L-11 -6 Z",
    "M-4 -9 Q2 -11 7 -8 T20 -8 L20 -7 Q14 -4 7 -7 T-4 -8 Z M-3 6 Q3 9 8 6 T19 7 L19 8 Q14 5 9 8 T-3 8 Z",
    "M-4 -3 Q1 -5 8 -2 T21 -2 L21 -1 Q16 2 8 -1 T-4 -2 Z M-3 2 Q4 0 8 3 T17 2 L17 3 Q13 7 7 4 T-3 3 Z"]],
  dragonfly: ["#5bb885 #a6f5c2 #49e898 #d8f2bd", [
    "M-6 0 Q-16 -20 -10 -19 Q-4 -19 0 -1 Q6 -17 10 -15 Q14 -11 2 0 Q14 11 10 15 Q6 17 0 1 Q-4 19 -10 19 Q-16 20 -6 0",
    "M-9 -15 L-4 -5 L-5 -9 Z M-9 15 L-4 5 L-5 9 Z",
    "M-10 -2 L-4 -2 L20 0 L-4 2 L-10 2 Z",
    "M-11 -3 h4 v6 h-4 Z"]],
  frog: ["#56ac44 #8adc50 #d7f7a2 #283e24", [
    "M-11 -6 Q-3 -10 6 -6 L11 -11 L15 -9 L10 -3 L18 -3 L18 0 L6 0 Q8 5 13 8 L11 11 L4 7 Q-5 9 -12 5 Z",
    "M-14 -6 Q-15 -10 -10 -10 L-6 -7 Q0 -5 0 3 L-7 6 L-11 9 L-15 7 Z",
    "M-14 -8 h4 v3 h-4 Z M-14 5 h4 v3 h-4 Z",
    "M-14 -7 h2 v2 h-2 Z M-14 5 h2 v2 h-2 Z"]],
  crane: ["#c9c8cd #fff5e8 #929aaa #f38b68", [
    "M-12 -1 L-5 -2 Q-1 -5 5 -2 L14 -1 L8 2 Q0 4 -7 1 L-14 0 Z",
    "M-4 -1 Q-3 -10 11 -19 L7 -11 L12 -13 L7 -6 L3 -1 Z M-4 1 Q-3 10 11 19 L7 11 L12 13 L7 6 L3 1 Z",
    "M6 0 L21 -2 L20 -1 L10 1 L21 3 L19 4 Z",
    "M-20 0 L-13 -2 L-11 0 Z"]],
  crab: ["#de563a #ff8052 #f7a87c #301d27", [
    "M-8 -6 L5 -7 L10 -3 L9 4 L4 7 L-7 6 L-10 2 Z M-7 -3 L-14 -8 L-17 -7 L-12 -3 Z M-7 3 L-14 8 L-17 7 L-12 3 Z",
    "M-14 -7 Q-22 -8 -20 -14 L-17 -11 L-15 -15 Q-11 -12 -14 -7 Z M-14 7 Q-22 8 -20 14 L-17 11 L-15 15 Q-11 12 -14 7 Z",
    "M-4 -5 L-6 -12 L-4 -10 L-1 -6 Z M2 -6 L5 -13 L4 -7 Z M7 -4 L14 -9 L10 -4 Z M-4 5 L-6 12 L-4 10 L-1 6 Z M2 6 L5 13 L4 7 Z M7 4 L14 9 L10 4 Z",
    "M-9 -4 h2 v2 h-2 Z M-9 2 h2 v2 h-2 Z"]],
  whale: ["#7facdf #e0f3ff #a9deff #f4fbff", [
    "M-23 -1 Q-24 -5 -18 -6 Q-11 -8 -2 -5 Q8 -3 17 -1 L20 -1 Q20 -6 26 -10 Q24 -3 22 0 Q27 6 26 11 Q20 7 18 2 Q6 2 -4 4 Q-16 7 -21 3 Q-23 2 -23 -1",
    "M-22 1 Q-16 4 -6 2 Q2 1 12 1 Q1 3 -7 4 Q-17 6 -22 1 Z",
    "M-10 -4 Q-8 -9 -2 -12 Q-4 -6 -5 -3 Z M-9 3 Q-8 9 -3 13 Q-4 6 -4 3 Z",
    "M-18 -2 h1.7 v1.3 h-1.7 Z"]]
};
const glyphs = "880X8S0@6X51:.";
function hash(a,b) {
  const n = Math.sin(a*127.1+b*311.7)*43758.5453;
  return n-Math.floor(n);
}

function makeSprite(name, samples) {
  const [colors, paths] = animals[name];
  const palette = colors.split(" ");
  const stamp = document.createElement("canvas");
  stamp.width = 60 * samples;
  stamp.height = 48 * samples;
  const ink=stamp.getContext("2d");
  ink.setTransform(samples, 0, 0, samples, 30 * samples, 24 * samples);
  const tiles=[];
  paths.forEach((path,index)=>{
    ink.clearRect(-30,-24,60,48);
    ink.fillStyle="#fff";
    ink.fill(new Path2D(path));
    const pixels = ink.getImageData(0, 0, stamp.width, stamp.height).data;
    for (let y = 0; y < stamp.height; y++) for (let x = 0; x < stamp.width; x++) {
      if (pixels[(y * stamp.width + x) * 4 + 3] > 80) {
        const localX = (x + .5) / samples - 30;
        const localY = (y + .5) / samples - 24;
        tiles.push({x:localX, y:localY, color:palette[index], seed:hash(Math.floor(localX), Math.floor(localY))});
      }
    }
  });
  if (name === "moth") {
    // Sparse character strokes leave the grid visible along each antenna.
    for (const side of [-1, 1]) {
      for (let step = 0; step <= 6; step++) {
        const reach = step / 6;
        tiles.push({
          x: -7 - 16 * reach,
          y: side * (1 + 9 * reach),
          color: "#cedfff",
          seed: .87,
          feelerGlyph: step === 6 ? "o" : "/"
        });
      }
    }
  }
  return tiles;
}

// Forward speed (px/s), pulse frequency (rad/s), lateral drift (px), and body tilt.
const movement = {
  moth:      { speed: 32, rate: 1.9, pulse: .30, sway: 15, bank: .32 },
  jelly:     { speed: 16, rate: 1.4, pulse: .70, sway: 7, bank: .12 },
  dragonfly: { speed: 53, rate: 2.2, pulse: .94, sway: 9, bank: .25 },
  frog:      { speed: 29, rate: 3, pulse: .92, sway: 2, bank: .07 },
  crane:     { speed: 39, rate: .65, pulse: .08, sway: 5, bank: .08 },
  crab:      { speed: 25, rate: 4, pulse: .40, sway: 2, bank: .06 },
  whale:     { speed: 18 }
};

function whaleStroke(elapsed, index, depth, settings) {
  // A repeatable variation per whale keeps the strokes smooth across frames.
  const phase = 2 * Math.PI * hash(index + 1, 19);
  const cadence = .23 + .04 * Math.max(0, 1 - depth) + (hash(index + 1, 23) - .5) * .045;
  const rate = 2 * Math.PI * cadence * settings.flap;
  const tempo = elapsed * rate;
  const drift = .22 * (Math.sin(tempo * .13 + phase) - Math.sin(phase));
  const beat = tempo + phase + drift;
  const glideLength = 2.6 + .8 * hash(index + 1, 29);
  const cycle = (1 + Math.cos(tempo * 2.75 / (glideLength * settings.glide) +
    2 * Math.PI * hash(index + 1, 37))) / 2;
  const effort = Math.min(1, cycle * 2);
  const stroke = effort * effort * (3 - 2 * effort) * Math.min(1, settings.flap);
  const heave = Math.sin(beat) * stroke;
  const pitch = Math.cos(beat) * stroke;
  const speed = movement.whale.speed;
  const surge = .12 * (Math.sin(beat) - Math.sin(phase)) / Math.max(rate, .1);
  const strength = .88 + .24 * hash(index + 1, 41);
  return {
    distance: speed * (elapsed + surge),
    lift: -heave * .38,
    trim: -.024 * pitch,
    tailBend: heave * strength * (6.4 + settings.flutter * .6),
    flukePitch: -.24 * strength * pitch
  };
}

function separateAnimals(animals, gap) {
  // Several passes let a group settle after one animal is pushed toward another.
  for (let pass = 0; pass < 6; pass++) {
    for (let i = 0; i < animals.length; i++) {
      const a = animals[i];
      for (let j = 0; j < i; j++) {
        const b = animals[j];
        const dx = a.x - b.x;
        const dy = a.y - b.y;
        const minimum = a.radius + b.radius + gap;
        if (Math.abs(dx) >= minimum || Math.abs(dy) >= minimum) continue;

        const distance = Math.hypot(dx, dy);
        if (distance >= minimum) continue;
        const amount = minimum - distance;
        const ux = distance ? dx / distance : 0;
        const uy = distance ? dy / distance : 1;
        const share = b.radius / (a.radius + b.radius);
        a.x += ux * amount * share;
        a.y += uy * amount * share;
        b.x -= ux * amount * (1 - share);
        b.y -= uy * amount * (1 - share);
      }
    }
  }
}

function easeWhaleSteering(previous, target, seconds) {
  const x = previous?.x ?? 0;
  const y = previous?.y ?? 0;
  const dx = target.x - x;
  const dy = target.y - y;
  const distance = Math.hypot(dx, dy) || 1;
  const blend = Math.min(1 - Math.exp(-seconds / .65), 32 * seconds / distance);
  return {x: x + dx * blend, y: y + dy * blend};
}

export function createScene(canvas) {
  const display=canvas.getContext("2d");
  const layer=document.createElement("canvas");
  const ctx=layer.getContext("2d");
  let settings=readTweaks();
  if(!ctx || !display) return {show(){},configure(){}};
  const grid=document.createElement("canvas");
  const sprites=new Map();
  const offsets = new Map();
  const pond=createKoiMotion();
  const koiDebug=KOI_CONFIG.debug || new URLSearchParams(location.search).get("koiDebug")==="1";
  const workspace=document.querySelector(".workspace");
  let koiCost=0;
  let name="moth", moving=false, width=0,height=0,frame=0,elapsed=0,last=0;
  let ratio = 1;
  let cellSize = 10;
  function rebuildGrid() {
    cellSize = Math.round((name === "koi" ? 6.8 : 13) / settings.detail * ratio) / ratio;
    grid.width = canvas.width;
    grid.height = canvas.height;
    const g = grid.getContext("2d");
    g.setTransform(ratio, 0, 0, ratio, 0, 0);
    const halfPixel = .5 / ratio;
    g.lineWidth = 1 / ratio;
    g.strokeStyle = "#8197b20c";
    g.beginPath();
    for (let col = 0; col * cellSize < width; col++) {
      const x = col * cellSize + halfPixel;
      g.moveTo(x, 0);
      g.lineTo(x, height);
    }
    for (let row = 0; row * cellSize < height; row++) {
      const y = row * cellSize + halfPixel;
      g.moveTo(0, y);
      g.lineTo(width, y);
    }
    g.stroke();
  }

  function resize(){
    width=canvas.clientWidth; height=canvas.clientHeight;
    ratio=Math.min(devicePixelRatio||1,2);
    canvas.width=Math.round(width*ratio); canvas.height=Math.round(height*ratio);
    layer.width=canvas.width; layer.height=canvas.height;
    display.setTransform(ratio,0,0,ratio,0,0);
    ctx.setTransform(ratio,0,0,ratio,0,0);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    rebuildGrid();
    draw();
  }

  function draw(seconds = 0){
    if(!width||!height) return;
    ctx.clearRect(0,0,width,height);
    display.clearRect(0,0,width,height);
    display.drawImage(grid,0,0,width,height);
    const block = cellSize;
    if (name === "koi") {
      const start=performance.now();
      const rect=workspace?.getBoundingClientRect();
      const ui=rect?.width&&rect.height
        ? {x:rect.left+rect.width/2,y:rect.top+rect.height/2,rx:rect.width*.54,ry:rect.height*.53}
        : {x:width*.5,y:height*.49,rx:width*.28,ry:height*.29};
      drawKoiPond(ctx,width,height,block,1/ratio,settings,pond,seconds,ui,koiDebug);
      koiCost+=(performance.now()-start-koiCost)*.12;
      display.drawImage(layer, 0, 0, width, height);
      return;
    }
    const whale=name==="whale";
    const pod = [{lane:.13, depth:1}, {lane:.02, depth:.65}, {lane:.22, depth:.49},
      {lane:-.15, depth:.72}, {lane:-.08, depth:.49}];
    const baseCount = whale ? pod.length : Math.max(9, Math.min(24, Math.round(width * height / 65000)));
    const wing = ["moth", "crane", "dragonfly"].includes(name);
    const whaleScale = Math.min(width * .52, height * .59, 600) / 50;
    const baseScale = whale ? whaleScale : Math.min(4.5, Math.max(2.5, width / 350));
    const gap = 3 + settings.separation * .025;
    const maxDepth = whale ? 1 : settings.depth + (1 - settings.depth) * ((1.28 - .18) / .82) ** (settings.bias / 1.7);
    const margin = Math.max(60, 43 * baseScale * maxDepth * settings.size / 1.25 + gap);
    const angle = settings.corner ? Math.atan2(height * .72, width) : settings.direction * Math.PI / 180;
    const heading = Math.PI - angle;
    const vx = Math.cos(angle);
    const vy = -Math.sin(angle);
    const horizontal = Math.abs(vx) * height >= Math.abs(vy) * width;
    const mainLength = horizontal ? width : height;
    const crossLength = horizontal ? height : width;
    const mainVelocity = horizontal ? vx : vy;
    const crossSlope = (horizontal ? vy : vx) / mainVelocity;
    const span = mainLength + 2 * margin;
    const requested = Math.round(baseCount * settings.density / 1.05);
    const centerCount = Math.max(Math.ceil(span / (mainLength * .32)), requested);
    const routes = [{offset:0, from:-margin, span, count:centerCount, start:span / (2 * centerCount)}];
    const sideCount = requested < 5 ? 2 : 3;
    const crossTravel = Math.min(1, Math.abs(crossSlope) * mainLength / crossLength);
    for (const side of [-1, 1]) {
      const offset = side * crossLength * (.28 + crossTravel / 3);
      const crossMargin = margin + crossLength * .10;
      let from = -margin;
      let to = mainLength + margin;
      if (crossTravel > .001) {
        const edgeA = mainLength / 2 + (-crossMargin - crossLength / 2 - offset) / crossSlope;
        const edgeB = mainLength / 2 + (crossLength + crossMargin - crossLength / 2 - offset) / crossSlope;
        from = Math.max(from, Math.min(edgeA, edgeB));
        to = Math.min(to, Math.max(edgeA, edgeB));
      }
      const lowEnd = crossTravel > .001 ? offset * crossSlope > 0 : side < 0;
      const corner = mainLength * (lowEnd ? .16 : .84);
      const start = mainVelocity > 0 ? corner - from : to - corner;
      routes.push({offset, from, span:to-from, count:sideCount, start});
    }
    const animals = [];
    const count = centerCount + 2 * sideCount;
    for (let i = 0; i < count; i++) {
      const side = i - centerCount;
      const route = i < centerCount ? routes[0] : routes[1 + Math.floor(side / sideCount)];
      const rankOnRoute = i < centerCount ? i : side % sideCount;
      const slot = route.span / route.count;
      const podMember = pod[i % pod.length];
      const originalDepth = whale ? podMember.depth : .43 + .85 * hash(i,4);
      const depth = settings.depth + (1 - settings.depth) * Math.pow(Math.max(.01,(originalDepth-.18)/.82), settings.bias/1.7);
      const scale = baseScale * depth * settings.size / 1.25;
      const phase = elapsed * settings.flap * (name === "dragonfly" ? 10 : 3) + i * 1.8;
      const hop = name === "frog" ? Math.max(0, Math.sin(phase)) : 0;
      const motion = movement[name];
      const swim = whale ? whaleStroke(elapsed, i, depth, settings) : null;
      const beat = swim ? 0 : elapsed * motion.rate * 2.75/settings.glide + i * .71;
      // Integrating the pulse keeps forward travel continuous even during a glide or hover.
      const distance = swim ? swim.distance : motion.speed * (elapsed - motion.pulse * Math.sin(beat) * settings.glide / (2.75 * motion.rate));
      let lane = (hash(i + 1, 3) - .5) * .84;
      if (whale) {
        lane = podMember.lane;
      } else if (name === "crane") {
        const group = Math.floor(i / 4);
        const rank = i % 4;
        lane = (hash(group + 4, 3) - .5) * .48 + (rank % 2 ? 1 : -1) * rank * .033;
      }
      lane *= 1 + settings.spread * .55;
      const cruise = motion.speed * elapsed;
      const pulse = (distance - cruise) * Math.abs(mainVelocity);
      const position = route.start + rankOnRoute * slot + cruise * Math.abs(mainVelocity) +
        Math.max(-slot * .18, Math.min(slot * .18, pulse));
      const progress = ((position % route.span) + route.span) % route.span;
      const drift = (5-settings.hold)*8*Math.sin(elapsed/settings.hold+i);
      const sway = swim
        ? swim.lift * scale + settings.sway * 8 * Math.sin(elapsed * .28 + i) + drift
        : (motion.sway+settings.sway*12) * Math.sin(beat) + motion.sway * .35 * Math.sin(beat * .61 + i) + drift;
      const main = route.from + (mainVelocity > 0 ? progress : route.span - progress);
      const excursion = lane * crossLength + sway - hop * scale * 3;
      const driftLimit = crossLength * (route.offset ? .08 : .22);
      const cross = crossLength / 2 + route.offset + (main - mainLength / 2) * crossSlope +
        driftLimit * Math.tanh(excursion / driftLimit);
      const cx = horizontal ? main : cross;
      const cy = horizontal ? cross : main;
      const turn = swim ? heading + swim.trim : settings.flutter*.14*Math.sin(phase*2) + heading + motion.bank * Math.cos(beat) + (name === "crab" ? .95 : 0);
      const radius = (whale ? 28 : 25) * scale + block / 2;
      // Ease steering out before wrapping so the next pass always starts offscreen.
      const nudge = Math.min(radius + gap, Math.min(width, height) * .09, progress, route.span - progress);
      const drawRadius = 36 * scale + block + nudge;
      if (cx + drawRadius < 0 || cx - drawRadius > width ||
          cy + drawRadius < 0 || cy - drawRadius > height) {
        offsets.delete(i);
        continue;
      }
      const offset = offsets.get(i);
      animals.push({
        i, cx, cy, x: cx + (offset?.x ?? 0) * .88, y: cy + (offset?.y ?? 0) * .88,
        radius, nudge, depth, scale, block, phase, hop, turn, swim
      });
    }
    separateAnimals(animals, gap);
    const occupied = new Set();
    for (const animal of animals) {
      const {i, depth, scale, block, phase, hop, turn, swim} = animal;
      const dx = animal.x - animal.cx;
      const dy = animal.y - animal.cy;
      const limit = Math.min(1, animal.nudge / (Math.hypot(dx, dy) || 1));
      const target = {x: dx * limit, y: dy * limit};
      // The next frame can produce a very different collision target. Ease
      // toward it so a whale steers around its neighbor over several strokes.
      const offset = whale ? easeWhaleSteering(offsets.get(i), target, seconds) : target;
      const cx = animal.cx + offset.x;
      const cy = animal.cy + offset.y;
      offsets.set(i, offset);
      const cos=Math.cos(turn),sin=Math.sin(turn);
      if(whale){
        const glowRadius = scale * 19;
        const glow=ctx.createRadialGradient(cx,cy,0,cx,cy,glowRadius);
        glow.addColorStop(0,"#4088cd16");glow.addColorStop(1,"#4088cd00");
        ctx.fillStyle=glow;ctx.fillRect(cx-glowRadius,cy-glowRadius,glowRadius*2,glowRadius*2);
      }
      ctx.font=block*.83+"px monospace";
      const flukeCos = swim ? Math.cos(swim.flukePitch) : 1;
      const flukeSin = swim ? Math.sin(swim.flukePitch) : 0;
      // Quantize AFTER rotation so the individual tiles always follow the screen grid.
      const cells=new Map();
      const samples = Math.max(1, Math.ceil(1.5 * scale / block));
      const spriteKey = name + ":" + samples;
      if (!sprites.has(spriteKey)) sprites.set(spriteKey, makeSprite(name, samples));
      for(const tile of sprites.get(spriteKey)){
        let x=tile.x,y=tile.y;
        const tail=Math.max(0,(x+4)/29);
        if (swim) {
          // Flex the rear body up and down, then pitch both flukes about the tail joint.
          const flex = Math.min(1, Math.max(0, (x - 1) / 17));
          if (x >= 18) {
            const tip = x - 18;
            x = 18 + tip * flukeCos - y * flukeSin;
            y = tip * flukeSin + y * flukeCos;
          }
          y += swim.tailBend * flex * flex;
        }
        else if(wing) {
          if (!tile.feelerGlyph) y*=.27+.73*Math.abs(Math.sin(phase+settings.flutter*.55*Math.sin(phase*2)));
        }
        else if(name==="frog") x+=Math.max(0,x)*hop*.55;
        else if(name==="crab") x+=Math.sin(phase*2+y)*Math.max(0,Math.abs(y)-5)*.35;
        else {
          y+=Math.sin(phase-x*.14)*tail*3.8;
          if(name==="jelly"){y*=1+.14*Math.sin(phase);x+=Math.sin(phase)*1.5;}
        }
        const gx=Math.floor((cx+(x*cos-y*sin)*scale)/block);
        const gy=Math.floor((cy+(x*sin+y*cos)*scale)/block);
        cells.set(gx+","+gy,{gx,gy,tile});
      }
      for(const {gx,gy,tile} of cells.values()){
        const key = gx + "," + gy;
        if (occupied.has(key)) continue;
        occupied.add(key);
        const x=gx*block,y=gy*block;
        const centerX = x + block / 2;
        const centerY = y + block / 2;
        const visibility = 1 - settings.fade * Math.max(0,1-depth);
        const shimmer = 1 - settings.shimmer * (.5+.5*Math.sin(phase+tile.seed*12));
        if (tile.feelerGlyph) {
          const dy = Math.sign(tile.y) * 9;
          const strokeX = -16 * cos - dy * sin;
          const strokeY = -16 * sin + dy * cos;
          let glyph = tile.feelerGlyph;
          if (glyph !== "o") {
            if (Math.abs(strokeY) < Math.abs(strokeX) * .35) glyph = "-";
            else glyph = strokeX * strokeY < 0 ? "/" : "\\";
          }
          ctx.globalAlpha = visibility * shimmer;
          ctx.fillStyle = tile.color;
          ctx.fillText(glyph,centerX,centerY,block*.8);
          continue;
        }
        ctx.globalAlpha=(.23+.55*tile.seed)*visibility*shimmer;
        ctx.fillStyle=tile.color;ctx.fillRect(x+1/ratio,y+1/ratio,block-1.5/ratio,block-1.5/ratio);
        ctx.globalAlpha=(.45+.52*tile.seed)*visibility*shimmer;
        ctx.fillStyle=tile.seed>.63 || Math.sin(phase+tile.seed*300)>1-settings.sparkle*.2 ? "#eaf5ff" : tile.color;
        ctx.fillText(glyphs[Math.floor(tile.seed*glyphs.length)],centerX,centerY,block*.8);
      }
      ctx.globalAlpha=1;
    }
    display.filter=settings.hue ? "hue-rotate("+settings.hue+"deg)" : "none";
    display.drawImage(layer,0,0,width,height);
    display.filter="none";
  }
  function tick(now){
    const interval=name==="koi"?(koiCost>14?30:koiCost>8?23:15):42;
    if(now-last>=interval){
      const seconds = Math.min(.1, (now - last) / 1000);
      elapsed += seconds * settings.speed / 1.05;
      last = now;
      draw(seconds);
    }
    frame=requestAnimationFrame(tick);
  }
  function resume(){
    cancelAnimationFrame(frame);
    if(moving&&!document.hidden){last=performance.now();frame=requestAnimationFrame(tick);}
  }
  document.addEventListener("visibilitychange",resume);
  window.addEventListener("resize",resize);
  return {configure(values){
    offsets.clear();
    const detailChanged = settings.detail !== values.detail;
    settings = {...values};
    if (detailChanged && width && height) rebuildGrid();
    draw();
  },show(next,motion){
    if(next!==name) {
      elapsed=0;
      offsets.clear();
    }
    name=next; moving=motion;
    resize(); resume();
  }};
}
