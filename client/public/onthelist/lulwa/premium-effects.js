(() => {
 'use strict';
 const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches,root=document.documentElement,card=document.querySelector('.reply-keepsake');
 let x=0,y=0,tx=0,ty=0,frame=0;
 function paint(){frame=0;x+=(tx-x)*.15;y+=(ty-y)*.15;root.style.setProperty('--jewel-x',x.toFixed(3));root.style.setProperty('--jewel-y',y.toFixed(3));root.style.setProperty('--jewel-light-x',(50+x*32).toFixed(2)+'%');root.style.setProperty('--jewel-light-y',(40+y*24).toFixed(2)+'%');if(Math.abs(tx-x)+Math.abs(ty-y)>.005)frame=requestAnimationFrame(paint);}
 function move(a,b){if(reduced||document.hidden)return;tx=Math.max(-1,Math.min(1,a));ty=Math.max(-1,Math.min(1,b));if(!frame)frame=requestAnimationFrame(paint);}
 if(!reduced){addEventListener('pointermove',e=>move(e.clientX/innerWidth*2-1,e.clientY/innerHeight*2-1),{passive:true});addEventListener('scroll',()=>move(Math.sin(scrollY/460),Math.cos(scrollY/610)*.5),{passive:true});if(window.DeviceOrientationEvent&&typeof DeviceOrientationEvent.requestPermission!=='function')addEventListener('deviceorientation',e=>{if(Number.isFinite(e.gamma)&&Number.isFinite(e.beta))move(e.gamma/25,(e.beta-35)/35);},{passive:true});}
 let soundTimer=0;
 addEventListener('lulwa:reply-saved',e=>{if(!card)return;clearTimeout(soundTimer);document.querySelector('#replyGuest').textContent=e.detail.name;document.querySelector('#thanks h3').textContent=e.detail.live?'Sealed with love':'Your sample reply';card.classList.remove('is-sealed');void card.offsetWidth;card.classList.add('is-sealed');requestAnimationFrame(()=>card.scrollIntoView({block:'center',behavior:reduced?'auto':'smooth'}));if(!reduced)soundTimer=setTimeout(()=>{if(!document.querySelector('#thanks').hidden)window.InvitationAudio?.play('shell-close');},1450);});
 document.querySelector('#editReply')?.addEventListener('click',()=>{clearTimeout(soundTimer);card?.classList.remove('is-sealed');});
})();
