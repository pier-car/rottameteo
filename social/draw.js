// Fotogrammi deterministici, senza richieste a servizi grafici o cartografici.
(() => {
  const c = document.createElement('canvas'), a = c.getContext('2d', {alpha:false});
  const navy='#072440', dark='#041b32', sea='#0b3955', white='#f7faf6',
    gold='#ffb864', aqua='#51d9df', mist='#bfd8e2', W=1080, tau=Math.PI*2;
  const clamp=x=>Math.min(1,Math.max(0,x));
  function smooth(x){x=clamp(x);return x*x*(3-2*x)}
  function rect(x,y,w,h,color,r=0){
    a.beginPath();a.roundRect(x,y,w,h,r);a.fillStyle=color;a.fill();
  }
  function dot(x,y,r,color){a.fillStyle=color;a.beginPath();a.arc(x,y,r,0,tau);a.fill()}
  function line(points,color,w=2,dashes=[]){
    a.beginPath();points.forEach(([x,y],i)=>i?a.lineTo(x,y):a.moveTo(x,y));
    a.strokeStyle=color;a.lineWidth=w;a.setLineDash(dashes);a.stroke();a.setLineDash([]);
  }
  function path(s,fill){
    a.fillStyle=fill;a.fill(new Path2D(s));
  }
  function gradient(y,end,...colors){
    const g=a.createLinearGradient(0,y,0,end);
    colors.forEach((v,i)=>g.addColorStop(i/(colors.length-1),v));return g;
  }
  function text(s,x,y,size,color=white,weight=700,max=930,align='left',spacing=0,font='DM'){
    a.save();a.textAlign=align;a.fillStyle=color;a.letterSpacing=spacing+'px';
    a.font=weight+' '+size+'px '+font;
    const k=Math.min(1,max/a.measureText(s).width);
    a.font=weight+' '+(size*k)+'px '+font;
    a.fillText(s,x,y,max);a.restore();
  }
  const title=(s,x,y,sz,max=920,color=white)=>text(s,x,y,sz,color,800,max,'left',-sz*.038,'Manrope');
  const label=(s,x,y,color=aqua,max=875)=>text(s.toUpperCase(),x,y,25,color,750,max,'left',3);
  function mast(right){
    a.drawImage(logo,52,39,100,100);
    text('Bollettino di Rotta',155,103,39,white,800,550,'left',-1,'Manrope');
    text(right,1000,101,28,mist,600,300,'right');
  }
  function footer(left){
    line([[76,1214],[1004,1214]],'#335268');
    text(left,76,1278,27,mist,500,500);
    text(domain,1004,1278,32,aqua,750,430,'right');
  }

  // Traghetto originale a più ponti. Mare, scia, prua, luci e profilo della costa sono separati.
  function ship(x,y,k){
    a.save();a.translate(x,y);a.scale(k,k);
    line([[368,89],[368,2]],white,5);
    line([[340,28],[395,28]],white,4);
    line([[363,11],[275,101]],'#d2dede',2);
    line([[368,11],[490,75]],'#d2dede',2);
    dot(368,3,5,gold);
    path('M76 104L55 35H133L162 105Z',navy);
    path('M60 54H140L146 69H65Z',aqua);
    rect(444,45,17,28,white);dot(452,43,12,white);
    rect(288,63,232,34,white,5);
    path('M308 72L535 72L525 87H300Z',navy);
    for(let i=0;i<13;i++)rect(314+i*16,72,3,15,white);
    path('M22 182V115H158V96H535L579 157H634L655 211H43Z',white);
    for(let i=0;i<26;i++)rect(46+i*19,124,11,12,i%6===0?gold:navy,2);
    for(let i=0;i<5;i++){
      rect(53+i*82,149,67,22,'#eca34e',11);
      rect(56+i*82,149,61,9,gold,5);
    }
    path('M0 175H496L530 148H725Q673 187 657 232H32Z',navy);
    path('M26 220H663L654 234H34Z',aqua);
    path('M519 180L691 164L645 180Z',aqua);
    for(let i=0;i<20;i++)dot(64+i*19,195,3.8,white);
    a.restore();
  }
  function scene(t,base) {
    a.save();a.translate(0,base);
    rect(0,-95,W,433,gradient(-95,338,navy,'#155273','#e69870','#ffd18a'));
    dot(790,253,169,'#ffb05a45');dot(790,253,135,'#ffd380');
    for(let i=0;i<3;i++){
      const x=160+86*i-14*t,y=112-23*i+8*Math.sin(t*2+i);
      line([[x-22,y-8],[x-8,y-7],[x,y],[x+10,y-8],[x+22,y-10]],white,3);
    }
    path('M0 271L80 253L156 281L209 273L307 299L355 302L443 338H0Z','#456580');
    path('M730 338L856 305L884 307L970 260L1060 250L1080 257V338Z','#4d6680');
    path('M0 339V306L131 292L220 315L320 339ZM810 340L1010 301L1080 292V340Z','#244d69');
    rect(0,337,W,240,gradient(337,577,'#247793','#105471',navy));
    for(let i=0;i<22;i++){
      let x=804+39*Math.sin(i*4+t*1.7),w=80+74*Math.cos(i);
      rect(x-w/2,341+i*6,w,3,'#ffd67d88');
    }
    const bx=108+31*t,by=358+3*Math.sin(t*3);
    ship(bx,by-234*.94,.94);
    for(let i=0;i<4;i++){
      let y=by+i*5;
      line([[0,y-3],[bx/2,y+2],[bx+42,y-1],[bx+118,y+3]],i%2?aqua:white,4);
    }
    for(let i=0;i<4;i++){
      a.beginPath();a.moveTo(-20,1600);
      for(let x=-20;x<=1110;x+=6)a.lineTo(x,367+i*55+(7+5*i)*Math.sin(x*.014+t*(1+i*.36)+i*4.6)+4*Math.cos(x*.033+t*2));
      a.lineTo(1110,1600);a.lineTo(-20,1600);a.closePath();a.fillStyle=['#15738e','#0f516e','#0c3b59',navy][i];a.fill();
      a.strokeStyle=['#6edee5','#4196ae','#1d6785','#135070'][i];a.lineWidth=3;a.stroke();
    }
    a.restore();
  }
  function cover(t,reel,end=false){
    mast(reel?'PREVISIONI':number(1));
    scene(t,471);
    label(end?'IL TUO VIAGGIO':date,78,211,gold);
    title(end?'Hai già':'Che mare',72,354,141);
    title(end?'il biglietto?':'troverai?',72,488,141);
    if(reel){
      const r=routes[0];
      if(end){
        text('Scegli la rotta e inserisci gli orari.',78,1114,48,white,650,840);
        title(domain,76,1222,75,850,aqua);
      }else{
        title(r.origin+' → '+r.destination,74,1122,68,853);
        text(r.dep+'   /   '+r.timeType,78,1196,40,gold,650,850);
      }
    }else if(routes.length===1){
      const r=routes[0];
      title(r.origin+' → '+r.destination,74,1073,71);
      text(r.dep+'   /   '+r.timeType,78,1151,42,gold,650);
      footer('Scorri per la previsione  →');
    }else{
      routes.forEach((r,i)=>{
        const y=1032+i*68+(3-routes.length)*30;
        text('0'+(i+1),80,y,29,aqua,750);
        text(r.origin+' → '+r.destination,149,y,44,white,750,620);
        text(r.dep,1000,y,32,mist,600,260,'right');
      });
      footer('Scorri per le previsioni  →');
    }
  }
  function closing(){
    mast(number(routes.length+2));
    label('PRIMA DI PARTIRE',78,243,gold);
    title('Hai già',73,379,135);
    title('il biglietto?',73,512,135);
    ['Scegli i due porti.','Inserisci partenza e arrivo.', 'Controlla le onde lungo la rotta.'].forEach((line,i)=>{
      dot(108,672+i*104,33,aqua);
      text(String(i+1),108,684+i*104,34,navy,800,54,'center');
      text(line,172,688+i*104,49,white,650,816);
    });
    text('Apri il link in bio',78,1047,39,mist,500);
    title(domain,73,1143,76,932,aqua);
    footer('Previsioni indicative');
  }

  // Lo stesso tempo normalizzato governa carta e grafico, anche con tratti disuguali.
  function sample(pts,q){
    const i=pts.findIndex(p=>p.t>=q), b=pts[i], l=pts[Math.max(0,i-1)];
    const f=i ? (q-l.t)/(b.t-l.t) : 0;
    return {i,x:l.x+(b.x-l.x)*f,y:l.y+(b.y-l.y)*f,hs:l.hs+(b.hs-l.hs)*f};
  }
  function chart(r,q,reel){
    const pts=r.points, p=pts[r.peak], pos=sample(pts,q);
    const x=89,y=1101,w=reel?796:896,h=127,top=Math.max(.5,Math.ceil(p.hs*2)/2);
    const xy=(t,v)=>[x+w*t,y-h*v/top];
    const coords=pts.map(pt=>xy(pt.t,pt.hs));
    const cursor=xy(q,pos.hs);
    label('Onda significativa',77,932,mist);
    text('Scala 0 – '+String(top).replace('.',',')+' m',x+w,932,27,mist,500,265,'right');
    for(let i=0;i<3;i++)line([xy(0,i*top/2),xy(1,i*top/2)],'#3b586e',2,i?[6,8]:[]);
    const poly=[...coords.slice(0,pos.i),cursor];
    line(coords,'#52778a',5);
    a.beginPath();a.moveTo(x,y);poly.forEach(pt=>a.lineTo(...pt));a.lineTo(cursor[0],y);a.closePath();
    a.fillStyle=gradient(y-h,y,'#46d8df66','#46d8df04');a.fill();
    line(poly,aqua,7);
    coords.forEach(([px,py],i)=>dot(px,py,i===r.peak?12:6,i===r.peak?gold:white));
    if(reel){line([cursor,[cursor[0],y]],white,3);dot(...cursor,9,white)}
    text(r.dep,x,1153,30,white,650,290);
    text(r.arr,x+w,1153,30,white,650,290,'right');
    text('ORA ITALIANA',x+w/2,1150,20,mist,600,200,'center',2);
  }
  function atlas(r,q,t,reel){
    const {width,height,land}=r.map, pts=r.points, p=pts[r.peak], pos=sample(pts,q);
    const x=76,y=358,w=reel?402:441,h=506;
    a.save();rect(x,y,w,h,sea,30);a.clip();
    const k=Math.min(w/width,h/height), dx=x+(w-width*k)/2, dy=y+(h-height*k)/2;
    const project=p=>[dx+k*p.x,dy+k*p.y];
    a.save();a.translate(dx,dy);a.scale(k,k);
    a.beginPath();a.rect(0,0,width,height);a.clip();
    a.fillStyle=gradient(0,height,'#0c4967','#0a344e');a.fillRect(0,0,width,height);
    for(let i=0;i<8;i++){
      line([[0,i*100],[width,i*100]],'#2c5970',1);
      line([[i*100,0],[i*100,height]],'#2c5970',1);
    }
    const coast=new Path2D(land);
    a.fillStyle='#41738a';a.fill(coast,'evenodd');a.strokeStyle='#75a1ae';a.lineWidth=1.6;a.stroke(coast);
    a.restore();
    const locs=pts.map(project), here=project(pos);
    line(locs,navy,11);
    line(locs,mist,4,[8,10]);line([...locs.slice(0,pos.i),here],aqua,6);
    locs.forEach(([x,y],i)=>{if(!i||i===locs.length-1){dot(x,y,13,white);dot(x,y,7,navy)}else dot(x,y,5,white)});
    if (p) { dot(...project(p),23+Math.sin(4*t)*6,'#ffb86444');dot(...project(p),12,gold); }
    if(reel){
      const i=Math.max(1,pos.i);
      a.save();a.translate(...here);
      a.rotate(Math.atan2(pts[i].y-pts[i-1].y,pts[i].x-pts[i-1].x));
      a.shadowColor=navy;a.shadowBlur=6;
      path('M-16 -9H6L23 0L6 9H-16Z',white);rect(-10,-5,15,10,navy,2);a.restore();
    }
    a.restore();
  }
  function board(r,index,q,t,reel){
    const p=r.points[r.peak], x=reel?515:565, right=reel?927:1000, width=right-x;
    mast(reel?'TRAVERSATA':number(index+2));
    title(r.origin+' → '+r.destination,74,236,74,right-74);
    text(r.dep+'   /   '+r.timeType,78,304,37,mist,600,right-77);
    atlas(r,q,t,reel);
    label('Onda significativa',x,395,mist,width);
    title(r.wave,x-3,510,111,width,gold);
    text('Massimo previsto',x,559,31,white,650,width);
    text(p.name,x,611,35,gold,750,width);
    text(p.label,x,656,31,gold,600,width);
    line([[x,692],[right,692]],'#37576e');
    text('Vento max',x,749,32,mist,600,width/2);
    text(r.wind+' nodi',right,749,35,white,750,width*.47,'right');
    text('Onda ≥ 1,25 m',x,823,30,mist,600,width*.52);
    text(r.rough,right,823,34,white,750,width*.46,'right');
    chart(r,q,reel);
    if(reel)text('Percorso indicativo   ·   Dati del '+r.updated,77,1247,29,mist,550,850);
    else footer('Dati del '+r.updated);
  }
  let logo,domain,routes,date;
  const number=i=>String(i).padStart(2,'0')+'   /   '+String(routes.length+2).padStart(2,'0');
  window.start=async data=>{
    ({domain,routes,date}=data);
    for(const [name,src] of Object.entries(data.fonts)){
      const f=new FontFace(name,'url(data:font/woff2;base64,'+src+')',{weight:'100 900'});
      document.fonts.add(await f.load());
    }
    logo=new Image();logo.src='data:image/png;base64,'+data.logo;await logo.decode();
  }
  window.frame=(index,t=0,guide='')=>{
    const reel=index<0;
    c.width=W;c.height=reel?1920:1350;
    a.lineJoin='round';a.lineCap='round';
    rect(0,0,W,c.height,navy);
    if(guide){
      a.translate(0,235);
      window.drawGuide(guide,t,{a,rect,line,dot,text,title,label,mast,scene,atlas,navy,white,mist,aqua,gold,smooth,clamp,route:routes[0],domain});
    }else if(!reel){
      if(index===0)cover(1,false);
      else if(index===routes.length+1)closing();
      else board(routes[index-1],index-1,1,1,false);
    }else{
      a.translate(0,235);
      // Due passaggi con scorrimento. Il fermo finale permette di leggere il link.
      const u=smooth((t-3.1)/.48), v=smooth((t-12.1)/.48);
      function panel(shift,draw){
        if(Math.abs(shift)>=1)return;
        a.save();a.translate(shift*W,0);a.beginPath();a.rect(0,-235,W,1920);a.clip();
        draw();a.restore();
      }
      panel(-u,()=>cover(t,true));
      panel(1-u-v,()=>board(routes[0],0,clamp((t-3.65)/7.6),t,true));
      panel(1-v,()=>cover(t-12.1,true,true));
      rect(76,1326,818,5,'#34536b',2);rect(76,1326,818*t/16,5,aqua,2);
    }
    return c.toDataURL('image/jpeg',.965).split(',')[1];
  };
})();
