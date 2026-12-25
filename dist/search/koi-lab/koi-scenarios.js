export const scenarios = {
  "Straight cruise": () => ({heading:0,speed:.75}),
  "Gentle turns": (_,t) => ({heading:.53*Math.sin(t*.40),speed:.84}),
  "Quarter turn": (_,t) => ({heading:t<2?0:Math.PI/2,speed:1}),
  "U-turn": (_,t) => ({heading:t<2?0:Math.PI-.001,speed:1}),
  "S-curve": (_,t) => ({heading:1.02*Math.sin(t*.27),speed:1}),
  "Stroke and glide": (_,t) => ({heading:0,speed:t%7<2?1.35:.43}),
  "Boundary approach": null,
  "Two-fish encounter": null,
  "Complete pond": null
};
export function scenarioOptions(name,seed) {
  if(name==="Complete pond")return {seed};
  const encounter=name==="Two-fish encounter", wall=name==="Boundary approach";
  return {seed,ids:encounter?[1,3]:[1],command:scenarios[name],
    initial:id=>({u:encounter?(id===1?.24:.76):wall?.68:.28,v:encounter?(id===1?.46:.54):.42,
      heading:encounter&&id!==1?Math.PI:0})};
}
