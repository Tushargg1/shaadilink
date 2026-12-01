/* Fit once; hand off using compositor transforms, never per-frame layout. */
(() => {
 'use strict';
 const root=document.documentElement,opening=document.querySelector('#opening'),main=document.querySelector('main'),video=document.querySelector('#intro');
 if(!opening||!main||!video)return;
 const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches,embedded=document.querySelector('meta[name="invitation-embedded"]')?.content==='true';
 let phase='idle',generation=0,unlock,viewportWidth=root.clientWidth,artTop=0;
 const width=()=>Math.min(root.clientWidth||innerWidth,540);
 function fit(){const h=Math.min(innerHeight,window.visualViewport?.height||innerHeight),w=Math.min(width(),h*9/16);artTop=Math.max(0,(h-w*16/9)/2);return w;}
 function set(w,scale=1){for(const el of [video.parentElement,document.querySelector('main .hero-film,main .scene-hero .scene-stage')]){if(!el)continue;el.style.setProperty('--invitation-frame-width',w.toFixed(3)+'px');el.style.setProperty('--invitation-frame-scale',String(scale));el.style.setProperty('--invitation-frame-top',artTop.toFixed(3)+'px');}}
 function finish(token){if(token!==generation)return;clearTimeout(unlock);phase='open';document.body.classList.remove('intro-playing','invitation-reading');root.classList.remove('invitation-revealing');opening.hidden=true;}
 function reset(){generation++;clearTimeout(unlock);phase='idle';document.body.classList.remove('invitation-reading');root.classList.remove('invitation-revealing');opening.hidden=false;main.inert=true;viewportWidth=root.clientWidth;set(fit());}
 function freeze(){if(phase==='idle'){phase='playing';viewportWidth=root.clientWidth;set(video.getBoundingClientRect().width||fit());}}
 function reveal({hiddenClass,onReveal}){
  const token=++generation;clearTimeout(unlock);phase='revealing';
  const start=video.getBoundingClientRect().width||fit(),target=embedded?fit():start;
  root.classList.remove('invitation-revealing');set(target,embedded?1:start/target);
  video.pause();main.inert=false;scrollTo(0,0);onReveal?.();
  if(embedded||reduced){set(target);opening.classList.add(hiddenClass);finish(token);return;}
  // Read once to establish the inverted frame; only transform/opacity animate.
  void main.offsetWidth;
  requestAnimationFrame(()=>requestAnimationFrame(()=>{
   if(token!==generation)return;
   root.classList.add('invitation-revealing');document.body.classList.add('invitation-reading');set(target);opening.classList.add(hiddenClass);
   unlock=setTimeout(()=>finish(token),700);
  }));
 }
 let resizeFrame=0;
 function resize(){if(resizeFrame)return;resizeFrame=requestAnimationFrame(()=>{resizeFrame=0;const next=root.clientWidth;if(phase==='open'){if(Math.abs(next-viewportWidth)>1){set(fit());viewportWidth=next;}}else if(phase==='revealing'&&Math.abs(next-viewportWidth)>1){set(fit());viewportWidth=next;}else if(phase==='idle'||Math.abs(next-viewportWidth)>40){set(fit());viewportWidth=next;}});}
 root.classList.add('invitation-viewport');set(fit());
 addEventListener('resize',resize,{passive:true});window.visualViewport?.addEventListener('resize',resize,{passive:true});
 window.InvitationViewport={freeze,reveal,reset,get state(){return phase;}};
})();
