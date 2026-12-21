"use client";

import { useEffect, useRef, useState } from "react";
import { fmtDayTime } from "@/lib/format";
import { connection, crossingPath } from "@/lib/forecast/board";
import { Icon } from "./Icons";

type Clip = {
  title: string; caption: string; src: string; image: string;
  description: string; href: string; action: string; expires?: number;
};

const trip: Clip = {
  title: "Hai già il biglietto?", caption: "Come leggere la tua traversata",
  src: "/reel/viaggio.mp4", image: "/reel/viaggio.webp",
  description: "Scegli i porti e inserisci gli orari del biglietto. Segui la nave sulla carta e cerca il picco nel grafico delle onde. La Livorno–Olbia nel video è un esempio.",
  href: "/rotte", action: "Scegli una rotta",
};
const waves: Clip = {
  title: "Onde di 2 metri", caption: "Come si calcola l’altezza significativa",
  src: "/reel/onde.mp4", image: "/reel/onde.webp",
  description: "L’altezza significativa corrisponde alla media del terzo di onde più alte. Nell’esempio la media di 1,8, 2,4 e 1,8 metri è 2 metri. Singole onde possono superare quel valore.",
  href: "/glossario#altezza", action: "Approfondisci nel glossario",
};

function Player({ clip, hero = false }: { clip: Clip; hero?: boolean }) {
  const box = useRef<HTMLDialogElement>(null);
  const player = useRef<HTMLVideoElement>(null);
  const [open, setOpen] = useState(false);
  const [failed, setFailed] = useState(false);
  function show() {
    if (clip.expires && Date.now() >= clip.expires) return;
    box.current?.showModal();
    setFailed(false);
    setOpen(true);
  }
  function close() {
    player.current?.pause();
    box.current?.close();
    setOpen(false);
  }
  const play = <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true">
    <path d="M6 4.8a1.5 1.5 0 0 1 2.3-1.3l12 7.2a1.5 1.5 0 0 1 0 2.6l-12 7.2A1.5 1.5 0 0 1 6 19.2Z" />
  </svg>;
  return <>
    <button className={hero ? "reel-open" : "reel-card"} type="button" onClick={show} aria-haspopup="dialog">
      {hero ? <>{play} Come funziona <span>16 s</span></> : <>
        <span className={clip.expires ? "reel-thumb" : "reel-thumb reel-art"} style={{ backgroundImage: "url(" + clip.image + ")" }} aria-hidden="true"/>
        <span className="reel-copy">
          <span className="reel-length">{clip.expires ? "Previsione" : "Guida"} · 16 s</span>
          <strong>{clip.title}</strong>
          <span>{clip.caption}</span>
        </span>
        <span className="reel-play">{play}</span>
      </>}
    </button>
    <dialog ref={box} className="reel-modal" aria-label={clip.title}
      onClose={e => {
        // L'evento nativo può arrivare dopo una riapertura immediata dello stesso dialogo.
        if (!e.currentTarget.open) setOpen(false);
      }}
      onClick={e => { if (e.target === e.currentTarget) close(); }}>
      {open && <div>
        <button type="button" className="reel-close" aria-label="Chiudi video" onClick={close}>
          <Icon name="close" size={24}/>
        </button>
        {!failed ? <video ref={player} src={clip.src} poster={clip.image} width={720} height={1280}
          playsInline autoPlay controls aria-label={clip.title} aria-description={clip.description}
          onError={() => setFailed(true)} /> :
          <div className="reel-fallback" role="status">Video non disponibile. {clip.description}</div>}
        <a href={clip.href} className="reel-action" onClick={close}>{clip.action} <Icon name="arrow" size={19}/></a>
      </div>}
    </dialog>
  </>;
}

export function GuideButton() {
  return <Player clip={trip} hero />;
}

export default function Reels({ slug }: { slug?: string }) {
  const [daily, setDaily] = useState<Clip | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    async function read() {
      const res = await fetch("/api/reel", { signal: controller.signal, credentials: "omit" });
      if (res.status !== 200) return;
      const item = await res.json();
      const route = connection(item.slug);
      const expires = Date.parse(item.expires);
      if (!route || (slug && route.slug !== slug) || !(expires > Date.now()) || controller.signal.aborted) return;
      const url = "/api/reel/" + item.id;
      setDaily({
        title: route.origin + " → " + route.destination,
        caption: fmtDayTime(item.departure),
        src: url + "/Bollettino_di_Rotta.mp4", image: "/traversata.webp", expires,
        description: item.description,
        href: crossingPath(route.slug, item.departure), action: "Apri la traversata",
      });
      timer = setTimeout(() => setDaily(null), expires - Date.now());
    }
    void read().catch(() => { /* La pagina mantiene le guide anche in assenza del bollettino. */ });
    return () => { controller.abort(); clearTimeout(timer); };
  }, [slug]);
  return (
    <section className="reel-section" aria-label="Video di Bollettino di Rotta">
      <div className="board-heading"><h2>Il mare in 16 secondi</h2></div>
      <div className="reel-grid">
        {daily && <Player key={daily.src} clip={daily}/>}
        <Player clip={trip}/><Player clip={waves}/>
      </div>
    </section>
  );
}
