(() => {
 const panel=document.getElementById('locations-sidebar'), open=document.getElementById('open-locations'), close=document.getElementById('close-locations'), backdrop=document.getElementById('sidebar-backdrop');
 const header=document.querySelector('.topbar');
 let scrollFrame=0;
 function syncSidebarTop(){
  scrollFrame=0;
  const top=mobile.matches?0:Math.max(0,header.getBoundingClientRect().bottom);
  panel.style.top=`${top}px`;
 }
 function scheduleTop(){if(!scrollFrame)scrollFrame=requestAnimationFrame(syncSidebarTop);}
 window.addEventListener('scroll',scheduleTop,{passive:true});
 window.addEventListener('resize',scheduleTop);
 const mobile=matchMedia('(max-width: 1000px)');
 function setOpen(value, focus=false){
  panel.hidden=false;
  backdrop.hidden=false;
  panel.inert=!value;
  panel.setAttribute('aria-hidden',String(!value));
  const showBackdrop=Boolean(value&&mobile.matches);
  backdrop.inert=!showBackdrop;
  backdrop.setAttribute('aria-hidden',String(!showBackdrop));
  document.body.classList.toggle('locations-open',value);
  open.setAttribute('aria-expanded',String(value));
  if(focus)(value?close:open).focus();
 }
 open.onclick=()=>setOpen(!document.body.classList.contains('locations-open'),true);
 close.onclick=()=>setOpen(false,true);backdrop.onclick=()=>setOpen(false,true);
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&document.body.classList.contains('locations-open'))setOpen(false,true);if(e.key==='Tab'&&mobile.matches&&document.body.classList.contains('locations-open')){const items=[...panel.querySelectorAll('button,input,select,a')].filter(x=>!x.disabled&&x.getClientRects().length);const first=items[0],last=items.at(-1);if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}}});
 panel.querySelector('#location-list').addEventListener('click',e=>{if(mobile.matches&&e.target.closest('button'))setOpen(false,true);});
 mobile.addEventListener('change',()=>{setOpen(false);syncSidebarTop();});setOpen(false);syncSidebarTop();
 new ResizeObserver(scheduleTop).observe(header);
})();
