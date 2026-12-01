/* Лазерное шоу шаблона 27: звёзды, лучи проектора, бабочки из точек (так рисует настоящий лазерный проектор по дыму)
   и линии, которые «прочерчивает» лазерная точка. Всё рисуется кодом, картинок нет */
(function(){
  var TAU=Math.PI*2, still=matchMedia('(prefers-reduced-motion:reduce)').matches;
  var DPR=Math.min(1.5,window.devicePixelRatio||1);

  /* ---------- форма бабочки: правая половина, ось тела x=0, единицы около 1 ---------- */
  function bez(p0,p1,p2,p3,n,out){ for(var i=0;i<=n;i++){ var t=i/n,u=1-t; out.push([u*u*u*p0[0]+3*u*u*t*p1[0]+3*u*t*t*p2[0]+t*t*t*p3[0], u*u*u*p0[1]+3*u*u*t*p1[1]+3*u*t*t*p2[1]+t*t*t*p3[1]]); } return out; }
  function chain(segs,n){ var o=[]; segs.forEach(function(s,k){ var pts=bez(s[0],s[1],s[2],s[3],n,[]); if(k)pts.shift(); o=o.concat(pts); }); return o; }
  /* верхнее крыло вытянутое, с острым кончиком; нижнее округлое, с хвостиком */
  var FORE=[[[.03,-.06],[.18,-.42],[.55,-.86],[.92,-.84]],[[.92,-.84],[1.06,-.83],[1.02,-.62],[.9,-.42]],[[.9,-.42],[.78,-.2],[.42,-.05],[.05,-.01]]];
  var HIND=[[[.05,.02],[.36,0],[.7,.08],[.74,.32]],[[.74,.32],[.78,.56],[.56,.7],[.4,.68]],[[.4,.68],[.3,.82],[.2,.8],[.18,.66]],[[.18,.66],[.1,.48],[.08,.26],[.04,.08]]];
  function shrink(pts,k,cx,cy){ return pts.map(function(p){ return [cx+(p[0]-cx)*k, cy+(p[1]-cy)*k]; }); }
  function resample(pts,step){ var o=[pts[0]], acc=0; for(var i=1;i<pts.length;i++){ var a=pts[i-1],b=pts[i],d=Math.hypot(b[0]-a[0],b[1]-a[1]); acc+=d; while(acc>=step){ acc-=step; var t=1-acc/d; o.push([a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t]); } } return o; }
  var foreO=chain(FORE,40), hindO=chain(HIND,30);
  var foreI=shrink(foreO,.6,.52,-.5), hindI=shrink(hindO,.55,.42,.36);
  var BODY=[]; for(var i=0;i<=24;i++){ var t=i/24*TAU; BODY.push([Math.cos(t)*.035,.16+Math.sin(t)*.34]); }
  var ANT=bez([.01,-.16],[.03,-.36],[.1,-.5],[.2,-.6],14,[]);
  /* контуры: точки, яркость, есть ли зеркальная пара */
  /* только наружный контур крыльев, как у бабочек в её видео: внутри ничего не прорисовано */
  var SHAPE=[[foreO,1,1],[hindO,1,1]];
  var cache={};
  function shapeAt(step){ var k=step.toFixed(3); if(cache[k])return cache[k]; var tot=0;
    var L=SHAPE.map(function(sh){ var p=resample(sh[0],step); tot+=p.length*(sh[2]?2:1); return [p,sh[1],sh[2]]; }); return cache[k]={L:L,tot:tot}; }

  /* ---------- спрайт точки: белое ядро, цветной ореол ---------- */
  var sprites={};
  function sprite(rgb){ var k=rgb.join(); if(sprites[k])return sprites[k];
    var c=document.createElement('canvas'), s=32; c.width=c.height=s; var g=c.getContext('2d'), r=g.createRadialGradient(s/2,s/2,0,s/2,s/2,s/2);
    r.addColorStop(0,'rgba(255,255,255,1)'); r.addColorStop(.12,'rgba(255,255,255,.9)'); r.addColorStop(.22,'rgba('+rgb+',.55)'); r.addColorStop(.42,'rgba('+rgb+',.08)'); r.addColorStop(1,'rgba('+rgb+',0)');
    g.fillStyle=r; g.fillRect(0,0,s,s); return sprites[k]=c; }

  /* ---------- бабочка ----------
     o: x,y центр в px; size; rot; flap фаза взмаха; prog доля контура, которую проектор уже прочертил; a яркость; rgb цвет.
     Возвращает точку, которую проектор рисует сейчас (для луча от источника) */
  var BLUE=[118,146,255];
  function drawButterfly(g,o){
    var size=o.size, cs=Math.cos(o.rot||0), sn=Math.sin(o.rot||0), open=.2+.8*Math.abs(Math.cos(o.flap*Math.PI)), lift=Math.sin(o.flap*TAU)*.05;
    var rgb=o.rgb||BLUE, spr=sprite(rgb), dot=Math.max(2.6,size*.06), S=shapeAt(Math.max(.04,7.5/size));
    var lim=(o.prog==null?1:o.prog)*S.tot, n=0, head=null;
    g.save(); g.globalCompositeOperation='lighter'; g.strokeStyle='rgb('+rgb+')'; g.lineWidth=1;
    for(var li=0;li<S.L.length;li++){ var pts=S.L[li][0], br=S.L[li][1], sides=S.L[li][2]?[1,-1]:[0];
      for(var si=0;si<sides.length;si++){ var side=sides[si], first=null;
        g.globalAlpha=.15*br*o.a; g.beginPath();
        for(var i=0;i<pts.length;i++){ if(n++>lim)break;
          var px=side?side*pts[i][0]*open:pts[i][0], py=pts[i][1]+(side?lift*pts[i][0]:0);
          var X=o.x+(px*cs-py*sn)*size, Y=o.y+(px*sn+py*cs)*size; head=[X,Y];
          if(first)g.lineTo(X,Y); else { g.moveTo(X,Y); first=1; } }
        g.stroke();
      } }
    /* точки поверх линий */
    n=0;
    for(li=0;li<S.L.length;li++){ pts=S.L[li][0]; br=S.L[li][1]; sides=S.L[li][2]?[1,-1]:[0];
      for(si=0;si<sides.length;si++){ side=sides[si];
        for(i=0;i<pts.length;i++){ if(n++>lim)break;
          if(Math.random()<.04)continue;   /* лазер мерцает: точки иногда гаснут */
          px=side?side*pts[i][0]*open:pts[i][0]; py=pts[i][1]+(side?lift*pts[i][0]:0);
          X=o.x+(px*cs-py*sn)*size; Y=o.y+(px*sn+py*cs)*size;
          g.globalAlpha=Math.min(1,br*o.a*(.72+Math.random()*.28)); var d=dot*(.8+br*.3);
          g.drawImage(spr,X-d,Y-d,d*2,d*2); } } }
    g.restore(); return head; }

  /* ---------- холст на весь экран ---------- */
  function full(c){ var g=c.getContext('2d'), W=0,H=0;
    function size(){ W=innerWidth; H=innerHeight; c.width=Math.round(W*DPR); c.height=Math.round(H*DPR); g.setTransform(DPR,0,0,DPR,0,0); }
    size(); addEventListener('resize',size); return {g:g,W:function(){return W;},H:function(){return H;}}; }

  /* ---------- небо: звёзды и лучи проекторов ---------- */
  function sky(c){ var F=full(c), g=F.g, stars=[], haze=[], t0=performance.now();
    var star=sprite([200,214,255]);
    function seed(){ stars=[]; var n=Math.round(F.W()*F.H()/2300);
      for(var i=0;i<n;i++)stars.push({x:Math.random(),y:Math.random(),r:.35+Math.pow(Math.random(),3)*1.3,b:.25+Math.random()*.6,f:.6+Math.random()*2.6,p:Math.random()*TAU,z:.02+Math.random()*.06}); }
    seed(); addEventListener('resize',seed);
    /* два проектора под потолком, веер из лучей медленно качается */
    var PJ=[{x:.08,y:-.02,base:.5,sw:.22,sp:.11,n:4,rgb:'125,150,255'},{x:.92,y:-.02,base:Math.PI-.5,sw:.22,sp:.09,n:4,rgb:'150,130,255'}];
    for(var i=0;i<46;i++)haze.push({pj:i%2,k:Math.random(),s:Math.random(),p:Math.random()*TAU,f:1+Math.random()*3});
    function beamDir(pj,j,t){ var spread=.34, a=pj.base+Math.sin(t*pj.sp+j)*pj.sw*.4+Math.sin(t*pj.sp*.7)*pj.sw+(j-(pj.n-1)/2)*spread/pj.n*2; return a; }
    var on=true; document.addEventListener('visibilitychange',function(){ on=!document.hidden; if(on)requestAnimationFrame(f); });
    function f(now){ if(!on)return; var t=(now-t0)/1000, W=F.W(), H=F.H(), sy=window.scrollY||0; g.clearRect(0,0,W,H);
      var beams=document.documentElement.classList.contains('no-beams')?0:1;
      /* звёзды: мерцание как у настоящих, у ярких мягкий ореол, лёгкий параллакс при прокрутке */
      g.globalCompositeOperation='lighter'; var i;   /* звёзды теперь её видео под холстом, здесь только лучи */
      if(beams){
        var L=Math.hypot(W,H)*1.1;
        for(var p=0;p<PJ.length;p++){ var pj=PJ[p], ox=pj.x*W, oy=pj.y*H;
          for(var j=0;j<pj.n;j++){ var a2=beamDir(pj,j,t), ex=ox+Math.cos(a2)*L, ey=oy+Math.sin(a2)*L;
            var gr=g.createLinearGradient(ox,oy,ex,ey); gr.addColorStop(0,'rgba('+pj.rgb+',.42)'); gr.addColorStop(.3,'rgba('+pj.rgb+',.1)'); gr.addColorStop(.75,'rgba('+pj.rgb+',0)');
            g.globalAlpha=.4+.08*Math.sin(t*7+j); g.strokeStyle=gr; g.lineWidth=5; g.beginPath(); g.moveTo(ox,oy); g.lineTo(ex,ey); g.stroke();
            g.globalAlpha=.7; g.lineWidth=.8; g.stroke(); } }
        /* дым в луче: крупинки вспыхивают, когда луч их пересекает */
        for(i=0;i<haze.length;i++){ var h=haze[i], pj2=PJ[h.pj], j2=Math.floor(h.s*pj2.n), a3=beamDir(pj2,j2,t), r=h.k*Math.hypot(W,H)*.75;
          var hx=pj2.x*W+Math.cos(a3)*r, hy=pj2.y*H+Math.sin(a3)*r, fl=Math.max(0,Math.sin(t*h.f+h.p)); if(fl<.3)continue;
          g.globalAlpha=fl*(1-h.k)*.9; var dd=2+fl*2.5; g.drawImage(star,hx-dd,hy-dd,dd*2,dd*2); }
        /* точка проектора */
        for(p=0;p<PJ.length;p++){ g.globalAlpha=.85; g.drawImage(star,PJ[p].x*W-9,PJ[p].y*H-9+4,18,18); } }
      g.globalAlpha=1; g.globalCompositeOperation='source-over';
      requestAnimationFrame(f); }
    if(still){ requestAnimationFrame(function(n){ f(n); on=false; }); } else requestAnimationFrame(f); }

  /* ---------- бабочки: летают по экрану и садятся на отмеченные места ---------- */
  function flock(c){ var F=full(c), g=F.g, list=[], spots=[], t0=performance.now(), opened=false, last=0, cov=null, covSrc=null;
    function rnd(a,b){ return a+Math.random()*(b-a); }
    function spawn(){ var W=F.W(), H=F.H(), fromL=Math.random()<.5;
      var p0=[fromL?-60:W+60, rnd(H*.15,H*.85)], p3=[fromL?W+60:-60, rnd(H*.05,H*.7)];
      var p1=[rnd(W*.15,W*.5), rnd(0,H)], p2=[rnd(W*.5,W*.85), rnd(0,H)];
      list.push({kind:'fly',P:[p0,p1,p2,p3],t:0,dur:rnd(12,18),size:rnd(18,26),ph:Math.random(),fs:rnd(1.4,2),rgb:[118,146,255]}); }
    /* посадка: бабочка прилетает к элементу и сидит, медленно складывая крылья */
    function land(el){ if(still)return; var W=F.W(), H=F.H();
      spots.push({el:el,x:-80,y:H*.3,size:+(el.dataset.size||30),ph:0,fs:2.2,landed:0,rgb:[118,146,255],dx:+(el.dataset.dx||0),dy:+(el.dataset.dy||0)}); }
    function bpos(P,t){ var u=1-t; return [u*u*u*P[0][0]+3*u*u*t*P[1][0]+3*u*t*t*P[2][0]+t*t*t*P[3][0], u*u*u*P[0][1]+3*u*u*t*P[1][1]+3*u*t*t*P[2][1]+t*t*t*P[3][1]]; }
    var dirty=true;
    function f(now){ var t=(now-t0)/1000, dt=Math.min(.05,(now-(last||now))/1000); last=now; var W=F.W(), H=F.H();
      /* бабочек нет: холст не перерисовываем, телефон не тратит силы */
      if(!list.length&&!spots.length&&!cov&&!(opened&&!still)){ if(dirty){ g.clearRect(0,0,W,H); dirty=false; } requestAnimationFrame(f); return; }
      if(!list.length&&!spots.length&&!cov&&Math.random()>=dt/14){ if(dirty){ g.clearRect(0,0,W,H); dirty=false; } requestAnimationFrame(f); return; }
      dirty=true; g.clearRect(0,0,W,H);
      if(opened&&!still&&list.length<1&&Math.random()<dt/14)spawn();   /* изредка, по одной */
      for(var i=list.length-1;i>=0;i--){ var b=list[i]; b.t+=dt/b.dur; if(b.t>=1){ list.splice(i,1); continue; }
        var p=bpos(b.P,b.t), q=bpos(b.P,Math.min(1,b.t+.01)), rot=Math.atan2(q[1]-p[1],q[0]-p[0])+Math.PI/2;
        /* бабочка летит рывками: взмах, планирование */
        b.ph+=dt*b.fs*(1+.6*Math.sin(t*1.3+i));
        drawButterfly(g,{x:p[0],y:p[1]+Math.sin(t*2+i)*6,size:b.size,rot:rot*.35,flap:b.ph%1,a:.75,rgb:b.rgb}); }
      for(i=0;i<spots.length;i++){ var s=spots[i], r=s.el.getBoundingClientRect();
        if(r.bottom<-100||r.top>H+100){ continue; }
        var tx=r.left+r.width/2+s.dx, ty=r.top+r.height/2+s.dy, dx=tx-s.x, dy=ty-s.y, d=Math.hypot(dx,dy);
        if(!s.landed){ var sp=Math.min(d,dt*Math.max(140,d*1.6)); s.x+=dx/d*sp||0; s.y+=dy/d*sp||0; s.ph+=dt*2.6; if(d<2){ s.landed=1; } }
        else { s.x=tx; s.y=ty; s.ph+=dt*(.35+.25*Math.sin(t*.7)); }
        drawButterfly(g,{x:s.x,y:s.y,size:s.size,rot:s.landed?-.35:Math.atan2(dy,dx)*.3,flap:s.landed?.08+.3*(.5+.5*Math.sin(s.ph*3)):s.ph%1,a:.95,rgb:s.rgb}); }
      /* бабочка заставки и луч проектора к точке, которую он сейчас рисует */
      if(cov){ var hd=drawButterfly(g,cov);
        if(covSrc&&hd){ g.save(); g.globalCompositeOperation='lighter';
          var gr=g.createLinearGradient(covSrc[0],covSrc[1],hd[0],hd[1]); gr.addColorStop(0,'rgba(150,170,255,.9)'); gr.addColorStop(1,'rgba(150,170,255,.35)');
          g.strokeStyle=gr; g.lineWidth=4; g.globalAlpha=.35; g.beginPath(); g.moveTo(covSrc[0],covSrc[1]); g.lineTo(hd[0],hd[1]); g.stroke();
          g.lineWidth=1; g.globalAlpha=.9; g.stroke();
          var sp=sprite([150,170,255]); g.globalAlpha=1; g.drawImage(sp,hd[0]-9,hd[1]-9,18,18); g.drawImage(sp,covSrc[0]-8,covSrc[1]-8,16,16); g.restore(); } }
      requestAnimationFrame(f); }
    requestAnimationFrame(f);
    /* стая из одной точки: бабочки разлетаются в разные стороны и вверх */
    function burst(x,y,n){ if(still)return; var W=F.W(), H=F.H(), D=Math.max(W,H);
      for(var i=0;i<n;i++){ var a=-Math.PI/2+(Math.random()-.5)*Math.PI*1.6, r1=rnd(60,160), r2=D*rnd(.35,.6);
        list.push({kind:'fly',P:[[x+rnd(-20,20),y+rnd(-20,20)],[x+Math.cos(a)*r1+rnd(-40,40),y+Math.sin(a)*r1],[x+Math.cos(a)*r2,y+Math.sin(a)*r2+rnd(-80,80)],[x+Math.cos(a)*D*1.1,y+Math.sin(a)*D*1.1]],
          t:0,dur:rnd(5,8.5),size:rnd(16,30),ph:Math.random(),fs:rnd(2.2,3),rgb:[118,146,255]}); } }
    return {start:function(){ opened=true; if(!still)spawn(); },land:land,burst:burst,cover:function(b,src){ cov=b; covSrc=src||null; },g:g}; }

  /* ---------- линии, которые прочерчивает лазерная точка: svg path с классом lz ----------
     Сначала идёт голубой лазер с яркой точкой на конце, следом за ним остаётся золотая линия */
  function trace(svg,dur){ if(svg.dataset.traced)return; svg.dataset.traced=1;
    var paths=[].slice.call(svg.querySelectorAll('.lz')), ns='http://www.w3.org/2000/svg';
    if(still){ svg.classList.add('is-drawn'); return; }
    var lens=paths.map(function(p){ var L=p.getTotalLength(); p.style.strokeDasharray=L; p.style.strokeDashoffset=L; return L; });
    var tot=lens.reduce(function(a,b){return a+b;},0); if(!tot)return;
    var head=document.createElementNS(ns,'circle'); head.setAttribute('r',svg.dataset.head||2.6); head.setAttribute('class','lz-head'); svg.appendChild(head);
    var beam=paths.map(function(p){ var b=p.cloneNode(); b.setAttribute('class','lz-beam'); b.style.opacity=''; p.parentNode.insertBefore(b,p.nextSibling); return b; });
    beam.forEach(function(b,k){ b.style.strokeDasharray=lens[k]; b.style.strokeDashoffset=lens[k]; });
    var t0=performance.now(); dur=dur||+(svg.dataset.dur||1800);
    (function step(now){ var k=Math.min(1,(now-t0)/dur), e=k<.5?2*k*k:1-Math.pow(-2*k+2,2)/2, done=e*tot, acc=0, hp=null;
      for(var i=0;i<paths.length;i++){ var L=lens[i], d=Math.max(0,Math.min(L,done-acc)), lag=Math.max(0,Math.min(L,done-acc-tot*.12));
        beam[i].style.strokeDashoffset=L-d; paths[i].style.strokeDashoffset=L-lag;
        if(d>0&&d<L)hp=paths[i].getPointAtLength(d); acc+=L; }
      if(hp){ head.setAttribute('cx',hp.x); head.setAttribute('cy',hp.y); head.style.opacity=1; } else head.style.opacity=0;
      if(k<1)requestAnimationFrame(step);
      else{ paths.forEach(function(p){ p.style.strokeDashoffset=0; }); svg.classList.add('is-drawn'); head.remove(); }
    })(t0); }


  /* ---------- точки по контуру текста: так лазер «пишет» цифры и слова ---------- */
  var tc=document.createElement('canvas'), tg=tc.getContext('2d',{willReadFrequently:true});
  function edgePoints(text,font,W,H,gap){ tc.width=W; tc.height=H; tg.clearRect(0,0,W,H); tg.fillStyle='#fff'; tg.font=font; tg.textAlign='center'; tg.textBaseline='middle'; tg.fillText(text,W/2,H/2+H*.04);
    var d=tg.getImageData(0,0,W,H).data, pts=[], seen={}, cell=gap;
    function a(x,y){ return x<0||y<0||x>=W||y>=H?0:d[(y*W+x)*4+3]; }
    for(var y=1;y<H-1;y++)for(var x=1;x<W-1;x++){ if(a(x,y)<128)continue; if(a(x-1,y)>=128&&a(x+1,y)>=128&&a(x,y-1)>=128&&a(x,y+1)>=128)continue;
      var k=Math.floor(x/cell)+'_'+Math.floor(y/cell); if(seen[k])continue; seen[k]=1; pts.push([x,y]); }
    return pts; }

  /* ---------- надпись из лазерных точек: проектор сверху прочерчивает её слева направо ---------- */
  function dotText(c,o){ var g=c.getContext('2d'), pts=[], W=0,H=0, t0=0, run=false, spr=sprite(o.rgb||BLUE), done=false;
    function build(){ var r=c.getBoundingClientRect(); W=Math.round(r.width); H=Math.round(r.height); if(!W)return; c.width=W*DPR; c.height=H*DPR; g.setTransform(DPR,0,0,DPR,0,0);
      pts=edgePoints(o.text,o.font(W,H),W,H,o.gap||5).sort(function(a,b){ return a[0]-b[0]||a[1]-b[1]; }); }
    build(); addEventListener('resize',function(){ build(); });
    function f(now){ if(!t0)t0=now; var k=still?1:Math.min(1,(now-t0)/(o.dur||2600)), n=Math.floor(pts.length*k), hx=0;
      g.clearRect(0,0,W,H); g.globalCompositeOperation='lighter'; var dot=o.dot||3.2;
      for(var i=0;i<n;i++){ if(Math.random()<.03)continue; var p=pts[i]; g.globalAlpha=.75+Math.random()*.25; g.drawImage(spr,p[0]-dot,p[1]-dot,dot*2,dot*2); hx=p; }
      /* луч от проектора над надписью к точке, которую он сейчас ставит */
      if(k<1&&hx){ var sx=W/2, sy=-H*.6; var gr=g.createLinearGradient(sx,sy,hx[0],hx[1]); gr.addColorStop(0,'rgba(150,170,255,0)'); gr.addColorStop(1,'rgba(150,170,255,.85)');
        g.globalAlpha=1; g.strokeStyle=gr; g.lineWidth=1; g.beginPath(); g.moveTo(sx,sy); g.lineTo(hx[0],hx[1]); g.stroke(); g.drawImage(spr,hx[0]-8,hx[1]-8,16,16); }
      g.globalAlpha=1; g.globalCompositeOperation='source-over';
      if(k>=1&&!done){ done=true; o.onDone&&o.onDone(); }
      if(run)requestAnimationFrame(f); }
    return {play:function(){ if(run)return; run=true; requestAnimationFrame(f); },stop:function(){ run=false; },rebuild:build}; }

  /* ---------- цифры из лазерных точек, которые перелетают в новое число ---------- */
  function dotCounter(c,o){ var g=c.getContext('2d'), P=[], W=0,H=0, run=false, val='', N=o.n||150, spr=sprite(o.rgb||BLUE), last=0;
    function size(){ var r=c.getBoundingClientRect(); W=Math.round(r.width); H=Math.round(r.height); if(!W)return; c.width=W*DPR; c.height=H*DPR; g.setTransform(DPR,0,0,DPR,0,0); if(val){ var v=val; val=''; set(v); } }
    function set(v){ v=String(v); if(v===val||!W)return; val=v;
      var e=edgePoints(v,o.font(W,H),W,H,3); if(!e.length)return;
      /* равномерно выбираем N точек контура, каждая частица летит к своей */
      var T=[]; for(var i=0;i<N;i++)T.push(e[Math.floor(i*e.length/N)]);
      T.sort(function(a,b){ return a[0]-b[0]; });
      for(i=0;i<N;i++){ if(!P[i])P[i]={x:W/2+(Math.random()-.5)*W,y:H+20,tx:0,ty:0,d:Math.random()*.25};
        P[i].tx=T[i][0]; P[i].ty=T[i][1]; P[i].d=Math.random()*.18; P[i].t=0; } }
    size(); addEventListener('resize',size);
    function f(now){ var dt=Math.min(.05,(now-(last||now))/1000); last=now; g.clearRect(0,0,W,H); g.globalCompositeOperation='lighter'; var dot=o.dot||2.6;
      for(var i=0;i<P.length;i++){ var p=P[i]; p.t+=dt; var k=still?1:Math.max(0,Math.min(1,(p.t-p.d)/.55)), e=1-Math.pow(1-k,3);
        p.x+=(p.tx-p.x)*(still?1:Math.min(1,e*.35+.06)); p.y+=(p.ty-p.y)*(still?1:Math.min(1,e*.35+.06));
        if(Math.random()<.025)continue; g.globalAlpha=.7+Math.random()*.3; g.drawImage(spr,p.x-dot,p.y-dot,dot*2,dot*2); }
      g.globalAlpha=1; g.globalCompositeOperation='source-over'; if(run)requestAnimationFrame(f); }
    return {set:set,play:function(){ if(run)return; run=true; last=0; requestAnimationFrame(f); },stop:function(){ run=false; }}; }

  window.Laser={drawButterfly:drawButterfly,sprite:sprite,sky:sky,flock:flock,trace:trace,edgePoints:edgePoints,dotText:dotText,dotCounter:dotCounter,still:still};
})();
