/* Playback feedback and critical-card decoding, independent of sound/form code. */
(() => {
 'use strict';
 const video=document.querySelector('#intro'),opening=document.querySelector('#opening');if(!video||!opening)return;
 const embedded=document.querySelector('meta[name="invitation-embedded"]')?.content==='true';
 let readyState='preparing';window.InvitationReadiness={get state(){return readyState;}};
 const styles=[...document.querySelectorAll('link[rel=stylesheet]')].map(link=>link.dataset.failed==='true'?Promise.reject(Error('Styles unavailable')):link.dataset.loaded==='true'?Promise.resolve():new Promise((resolve,reject)=>{link.addEventListener('load',resolve,{once:true});link.addEventListener('error',reject,{once:true});}));
 const poster=new Image();poster.src=video.poster;
 const hero=document.querySelector('main .hero-film img,main .scene-stage img,main .hero img');if(hero){hero.loading='eager';hero.decoding='async';}
 const heroReady=hero?.decode?.()||Promise.resolve();
 const criticalMedia=Promise.all([poster.decode(),heroReady]);criticalMedia.catch(()=>{});
 let readyDeadline;
 window.InvitationReady=Promise.race([Promise.all([Promise.all(styles).then(()=>document.fonts.ready),criticalMedia]),new Promise((_,reject)=>{readyDeadline=setTimeout(()=>reject(Error('Critical assets unavailable')),15000);})]).then(()=>{clearTimeout(readyDeadline);clearTimeout(window.invitationReadyWatchdog);readyState='ready';document.documentElement.classList.remove('invitation-preparing');if(embedded)parent.postMessage({type:'otl-invitation-ready',id:document.querySelector('meta[name=invitation-preview-id]')?.content},parent.location.origin);}).catch(()=>{clearTimeout(readyDeadline);clearTimeout(window.invitationReadyWatchdog);readyState='failed';const loader=document.querySelector('#opening-preparer');if(loader){loader.querySelector('p').textContent='Your invitation is taking a little longer.';const retry=loader.querySelector('button');retry.hidden=false;retry.onclick=()=>location.reload();}throw Error('Critical invitation assets unavailable');});
 // Keep a handled rejection for designs without their own loader consumer.
 window.InvitationReady.catch(()=>{});
 let timer;const status=document.createElement('p');status.className='opening-buffer-state';status.setAttribute('role','status');status.hidden=true;status.textContent='Preparing your opening…';opening.append(status);
 const clear=()=>{clearTimeout(timer);status.hidden=true;opening.classList.remove('video-buffering');};
 video.addEventListener('waiting',()=>{clearTimeout(timer);timer=setTimeout(()=>{if(video.paused||video.ended||opening.hidden)return;status.hidden=false;opening.classList.add('video-buffering');},250);});
 for(const n of ['playing','ended','error','pause'])video.addEventListener(n,clear);
 const img=document.querySelector('main .hero-film img,main .scene-stage img,main .hero img');if(img){img.loading='eager';img.decoding='async';img.decode?.().catch(()=>{});}
 // This is a single requested film, not a catalogue full of auto-playing movies.
 video.preload=embedded||navigator.connection?.saveData?'none':'auto';
})();
