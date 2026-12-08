import { delayLabel, punctualSentence, type PunctualRow, shipName, summarize } from "@/lib/forecast/punctuality";
import { fmtDay, fmtTime } from "@/lib/format";
import { comfortColor } from "@/lib/comfort";

interface Props {
  rows: PunctualRow[];
  destination: string;
}

/** Colore del ritardo: stessi colori di stato del comfort, sempre con il testo accanto. */
function delayColor(min: number | null): string | undefined {
  if (min == null) return undefined;
  if (min <= 15) return comfortColor(1);
  if (min <= 45) return comfortColor(3);
  if (min <= 90) return comfortColor(4);
  return comfortColor(5);
}

/** Partenze e arrivi reali dei giorni scorsi, dai segnali AIS delle navi. */
export default function Punctuality({ rows, destination }: Props) {
  const s = summarize(rows);
  return (
    <section aria-labelledby="puntualita" className="panel mt-8 p-5 sm:p-6">
      <h2 id="puntualita" className="text-lg font-semibold tracking-tight">
        Com&apos;è andata nei giorni scorsi
      </h2>
      {!s ? (
        <p className="mt-2 text-sm text-ink-muted">
          Partenze e arrivi reali in raccolta: compaiono qui dopo le prime traversate registrate.
        </p>
      ) : (
        <>
          <p className="mt-2 text-[15px] leading-relaxed">{punctualSentence(s, destination)}</p>
          <ul className="mt-4 divide-y divide-border">
            {rows.map((r) => (
              <li key={`${r.mmsi}-${r.departed_at}`} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-2.5">
                <span className="min-w-0">
                  <span className="text-sm font-medium capitalize">{fmtDay(r.departed_at)}</span>
                  <span className="text-sm text-ink-muted"> · {shipName(r.ship_name)}</span>
                  <span className="tabular block text-xs text-ink-muted">
                    partita {fmtTime(r.departed_at)} · arrivata {fmtTime(r.arrived_at)}
                    {r.scheduled_arrival && <> (orario {fmtTime(r.scheduled_arrival)})</>}
                  </span>
                </span>
                <span className="text-sm font-medium" style={{ color: delayColor(r.arr_delay_min) }}>
                  {r.arr_delay_min == null ? "fuori orario di linea" : delayLabel(r.arr_delay_min)}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
      <p className="mt-4 text-xs leading-relaxed text-ink-muted">
        Orari ricavati dai segnali AIS delle navi (Open Waters AIS): la partenza è l&apos;ultima posizione ferma in porto,
        l&apos;arrivo la prima posizione ferma nel porto d&apos;arrivo, entro una decina di minuti. Il confronto è con
        l&apos;orario abituale, non con quello del tuo biglietto. Non è un dato della compagnia.
      </p>
    </section>
  );
}
