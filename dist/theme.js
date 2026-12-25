(() => {
 const system = matchMedia('(prefers-color-scheme: dark)');
 let saved; try { saved=localStorage.getItem('lpu-theme'); } catch {}
 function apply(theme) {
  document.documentElement.dataset.theme=theme;
  const button=document.getElementById('theme-toggle');
  if(button) {button.title=theme==='dark'?'Switch to light mode':'Switch to dark mode';button.setAttribute('aria-label',`Switch to ${theme==='dark'?'light':'dark'} mode`);button.setAttribute('aria-pressed',String(theme==='dark'));}
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content',theme==='dark'?'#101218':'#f5f7fb');
 }
 const android = document.documentElement.classList.contains('android-app');
 apply(saved || (android || system.matches?'dark':'light'));
 document.addEventListener('DOMContentLoaded',()=>{apply(document.documentElement.dataset.theme);document.getElementById('theme-toggle').onclick=()=>{saved=document.documentElement.dataset.theme==='dark'?'light':'dark';try{localStorage.setItem('lpu-theme',saved);}catch{}apply(saved);};});
 system.addEventListener('change',event=>{if(!saved)apply(event.matches?'dark':'light');});
})();
