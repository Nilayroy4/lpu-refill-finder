export const groups = {
  Movement: [
    ["density","Density",1.05,.2,3,.05], ["corner","Corner to corner",true],
    ["direction","Direction (°)",28,-180,180,1], ["speed","Speed",1.05,.1,3,.05],
    ["sway","Sway",0,0,3,.05], ["spread","Spread",0,0,2,.05],
    ["size","Size",1.25,.4,2.5,.05], ["depth","Farthest depth",.18,.05,.8,.01],
    ["bias","Far bias",1.7,.3,3,.05], ["hold","Hold course",5,.5,5,.1],
    ["separation","Separation",700,0,1000,10]
  ],
  Flight: [["flutter","Flutter",0,0,2,.05],["glide","Glide",2.75,.5,4,.05],["flap","Flap rate",1,0,3,.05]],
  Look: [
    ["hue","Hue shift (°)",0,-180,180,1],["shimmer","Shimmer",.3,0,1,.01],
    ["sparkle","Sparkle",.12,0,.5,.01],["fade","Distance fade",.75,0,1,.01],
    ["detail","ASCII detail",1.3,.4,2.2,.05]
  ]
};
export function readTweaks(saved = {}) {
  return Object.fromEntries(Object.values(groups).flat().map(([key,,fallback,min,max]) => {
    const value = saved?.[key];
    if (typeof fallback === "boolean") return [key, typeof value === "boolean" ? value : fallback];
    return [key, Number.isFinite(value) ? Math.max(min, Math.min(max,value)) : fallback];
  }));
}

export function mountTweaks(container, onChange) {
  const controls = new Map();
  let draft;
  function refresh() {
    for (const [key,{input,output,step}] of controls) {
      if (input.type === "checkbox") input.checked = draft[key];
      else {
        input.value = draft[key];
        output.value = draft[key].toFixed(step === 1 || step === 10 ? 0 : step === .001 ? 3 : 2);
      }
    }
    controls.get("direction").input.disabled = draft.corner;
  }
  for (const [section,fields] of Object.entries(groups)) {
    const fieldset = document.createElement("fieldset");
    const legend = document.createElement("legend");
    legend.textContent = section;
    fieldset.append(legend);
    for (const [key,title,initial,min,max,step] of fields) {
      const label = document.createElement("label");
      const input = document.createElement("input");
      const output = document.createElement("output");
      label.textContent = title;
      input.id = "tweak-" + key;
      label.htmlFor = input.id;
      output.setAttribute("for", input.id);
      output.setAttribute("aria-hidden","true");
      if (typeof initial === "boolean") input.type = "checkbox";
      else Object.assign(input,{type:"range",min,max,step});
      input.oninput = () => {
        draft[key] = input.type === "checkbox" ? input.checked : input.valueAsNumber;
        refresh();
        onChange(draft);
      };
      label.append(output,input);
      fieldset.append(label);
      controls.set(key,{input,output,step});
    }
    container.append(fieldset);
  }
  return {load(values){draft=readTweaks(values); refresh();}, values(){return {...draft};}};
}
