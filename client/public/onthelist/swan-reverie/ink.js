(() => {
 'use strict';
 const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
 // Whole words preserve joined script glyphs and normal text selection/reading order.
 const selectors=['main h2','main h3','main .eyebrow','main .small-caps','main .blessing-text','main .section-intro','main .small-note','main .promise-intro','main .venue-card > p','main .timeline p','main .timeline time','main .signature','main .credit','main #rsvp label','main #rsvp legend'];
 const elements=[...new Set(document.querySelectorAll(selectors.join(',')))].filter(el=>!el.closest('.scene-card,#thanks')&&!el.classList.contains('ink-signature'));
 const targets=[];
 for(const el of elements){if(el.closest('.ink-text')||!el.textContent.trim())continue;
  const walker=document.createTreeWalker(el,NodeFilter.SHOW_TEXT,{acceptNode(node){return !node.textContent.trim()||node.parentElement.closest('svg,script,style,button,input,select,textarea,.ink-word,.optional')?NodeFilter.FILTER_REJECT:NodeFilter.FILTER_ACCEPT;}}),nodes=[];while(walker.nextNode())nodes.push(walker.currentNode);
  let index=0;const isScript=el.matches('.script,.signature');
  for(const node of nodes){const fragment=document.createDocumentFragment();for(const word of node.textContent.split(/(\s+)/)){if(!word)continue;if(/^\s+$/.test(word)){fragment.append(document.createTextNode(word));continue;}const span=document.createElement('span');span.className='ink-word';span.textContent=word;span.style.setProperty('--word-delay',Math.min(index*(isScript?.2:.075),1.25)+'s');span.style.setProperty('--word-duration',isScript?'.85s':'.58s');fragment.append(span);index++;}node.replaceWith(fragment);}
  if(index){el.classList.add('ink-text');targets.push(el);}
 }
 if(reduced||!('IntersectionObserver'in window)){targets.forEach(el=>el.classList.add('ink-seen'));return;}
 const observer=new IntersectionObserver(entries=>{for(const entry of entries)if(entry.isIntersecting){entry.target.classList.add('ink-seen');observer.unobserve(entry.target);}},{threshold:.25,rootMargin:'0px 0px -12px 0px'});
 targets.forEach(el=>observer.observe(el));document.documentElement.classList.add('ink-ready');
})();
