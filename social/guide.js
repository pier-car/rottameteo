// Due clip senza scadenza. I dati illustrativi sono sempre dichiarati come esempi.
window.drawGuide = function(mode, t, kit) {
  const {a,rect,line,dot,text,title,label,mast,scene,atlas,navy,white,mist,aqua,gold,smooth,clamp,route,domain}=kit;
  const step = (i,h1,h2) => {
    label(i,78,228,gold);
    title(h1,74,350,100,885); title(h2,74,460,100,885);
  };
  function note(l1,l2) {
    text(l1,78,1120,47,white,650,855);
    text(l2,78,1193,47,white,650,855);
  }
  function ticket(s) {
    step("01   /   LA TUA CORSA","Scegli i porti","e l’orario.");
    const entries=[['PARTENZA','Livorno','10:00'],['ARRIVO','Olbia','18:30']];
    rect(76,541,858,460,white,36);
    entries.forEach(([tag,port,time],i)=>{
      const y=623+207*i,amount=smooth((s-.42*i)/.65);
      text(tag,136,y,26,'#1c5e70',800,510,'left',3);
      a.save();a.globalAlpha=amount;
      title(port,132,y+86+(1-amount)*24,70,480,navy);
      text(time,862,y+86,61,navy,750,250,'right');a.restore();
    });
    line([[126,752],[877,752]],'#b2cdd5',3,[9,15]);
    dot(76,752,21,navy);dot(934,752,21,navy);
    note("Se la corsa è diversa, inserisci","gli orari del biglietto.");
    label("Esempio",136,971,'#137186',300);
  }
  function map(s) {
    step("02   /   LA CARTA","Segui la nave","sulla rotta.");
    a.save();a.translate(-5,127);a.scale(1.06,1.06);
    atlas(route,clamp(s/4.35),s,true);a.restore();
    text("Livorno",621,610,47,white,750,293);
    text("10:00",621,671,44,mist,500);
    line([[632,708],[632,904]],aqua,4,[9,11]);dot(632,708,8,white);dot(632,904,8,white);
    text("Olbia",621,987,47,white,750);
    text("18:30",621,1046,44,mist,500);
    note("Leggi le onde previste","all’ora di ogni passaggio.");
  }
  function sea(s) {
    for(let i=0;i<4;i++){
      const pts=[];
      for(let x=-10;x<1100;x+=5){
        const y=735+90*i+Math.sin(x*.009+s*1.35+i*1.1)*(90-12*i)+Math.sin(x*.017+s-i*2)*16;
        pts.push([x,y]);
      }
      a.beginPath();a.moveTo(-20,1100);pts.forEach(p=>a.lineTo(...p));a.lineTo(1100,1100);
      a.fillStyle=['#115c7d','#197986','#105171',navy][i];a.fill();
      line(pts,[aqua,'#60c3d4','#3985a3','#216680'][i],4);
    }
  }
  function bars(s) {
    step('UN ESEMPIO CON 9 ONDE','Prendi le tre','più alte.');
    [0.8,1.8,1.1,.9,2.4,.7,1.4,1.8,1.0].forEach((v,i)=>{
      const x=89+94*i,h=171*v*smooth((s-i*.07)/.7);
      const selected=v>=1.8 && s>1.3;
      rect(x,1000-h,64,h,selected?gold:aqua,16);
      if(selected)text(v.toFixed(1).replace('.',','),x+32,971-h,36,gold,750,86,'center');
    });
    line([[78,1010],[930,1010]],mist,2);
    note("Nell’esempio misurano","1,8 m, 2,4 m e 1,8 m.");
  }
  function mean(s) {
    step("ALTEZZA SIGNIFICATIVA","Fai la media","di queste tre.");
    text("(1,8 + 2,4 + 1,8) ÷ 3",78,636,67,mist,600,850);
    const q=smooth(s/.7);
    a.save();a.globalAlpha=q;title("2,0 m",70,884+55*(1-q),238,852,gold);a.restore();
    text("Onde più alte del valore indicato",78,1098,47,white,650,860);
    text("sono possibili.",78,1167,47,white,650);
  }
  function outro(s) {
    const how=mode==='viaggio';
    if(how){
      const points=[.5,.76,1.12,1.6,1.88,1.64,1.1,.83,.66].map((h,i)=>[88+i*102,900-h*160]);
      rect(76,549,854,421,'#0c3956',33);
      label('Esempio',117,621,mist,221);
      line([[92,901],[901,901]],mist,2);
      line(points,'#47758b',5);
      a.save();a.beginPath();a.rect(0,480,100+810*clamp(s/2.5),425);a.clip();
      line(points,aqua,8);
      points.forEach(([x,y],i)=>dot(x,y,i===4?15:7,i===4?gold:white));a.restore();
      text("10:00",111,950,32,mist);text("18:30",884,950,32,mist,600,166,'right');
      if(s>1.2)text('14:15',500,560,39,gold,750,250,'center');
    }else scene(s,470);
    label(how?'03   /   IL GRAFICO':'PRIMA DI PARTIRE',78,228,gold);
    title(how?'Quando sale':'Leggi anche',74,357,110,885);
    title(how?'l’onda?':'il periodo.',74,471,110,885);
    text(how?'Nel grafico il picco è alle 14:15.':'È il tempo tra due creste.',78,1115,51,white,650,870);
    title(domain,74,1225,72,862,aqua);
  }
  const clips = mode==='viaggio' ? [
    s=>{scene(s,477);step('TRAGHETTI PER LA SARDEGNA','Hai già','il biglietto?');note('Scopri che mare troverai','durante la traversata.');},
    ticket,map,outro
  ] : [
    s=>{step('METEO IN 16 SECONDI','Onde di 2 m.','Cosa vuol dire?');dot(773,682,114,gold);sea(s);
        note('Il bollettino indica l’altezza','significativa delle onde.');},
    bars,mean,outro
  ];
  mast(mode==='viaggio'?'LA GUIDA':'LE ONDE');
  const times=[0,3.3,7.5,12.25,17];
  clips.forEach((draw,i)=>{
    const fade=smooth((t-times[i]+.16)/.32)*(1-smooth((t-times[i+1]+.16)/.32));
    if(!fade)return;
    a.save();a.globalAlpha=i?fade:1-smooth((t-3.14)/.32);
    a.translate(0,(1-fade)*24);draw(Math.max(0,t-times[i]));a.restore();
  });
  rect(76,1326,818,5,'#34536b',2);rect(76,1326,818*t/16,5,aqua,2);
};
