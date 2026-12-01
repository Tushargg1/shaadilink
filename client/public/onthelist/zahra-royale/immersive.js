(() => {
 'use strict';
 const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches,garden=document.querySelector('.flower-room'),box=document.querySelector('.keepsake-box'),lid=document.querySelector('#unfoldDate');
 let frame=0,current=0;
 const clamp=v=>Math.max(0,Math.min(1,v));
 function update(){frame=0;if(garden){const r=garden.getBoundingClientRect(),target=reduced?1:clamp(-r.top/Math.max(1,r.height-innerHeight));current+=(target-current)*.15;if(Math.abs(target-current)<.001)current=target;garden.style.setProperty('--bloom-open',current.toFixed(4));garden.dataset.progress=current.toFixed(4);if(current!==target)frame=requestAnimationFrame(update);}}
 if(garden){addEventListener('scroll',()=>{if(!frame)frame=requestAnimationFrame(update);},{passive:true});addEventListener('resize',()=>{if(!frame)frame=requestAnimationFrame(update);});update();}
 if(box&&lid){const observer=new IntersectionObserver(entries=>{if(entries.some(e=>e.isIntersecting&&e.intersectionRatio>.65)&&!document.querySelector('main').inert){lid.click();observer.disconnect();}},{threshold:[.65,.8]});observer.observe(box);}
})();
