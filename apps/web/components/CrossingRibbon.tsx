import type { CrossingLeg } from "@/lib/api";
import { comfortColor } from "@/lib/comfort";
import { fmt1, fmtTime } from "@/lib/format";

interface CrossingRibbonProps {
  legs: CrossingLeg[];
  /** Versione bassa, senza orari: per le schede della home. */
  compact?: boolean;
}

/** La traversata come un nastro: un segmento per tratto, largo quanto le miglia che copre,
 * colorato dal livello di comfort di quel tratto. Si legge a colpo d'occhio dove il mare è
 * dolce e dove no. Il colore non è mai solo: ogni segmento ha il nome del livello e i
 * valori nel testo alternativo, e il tratto peggiore è segnato con un triangolo. */
export default function CrossingRibbon({ legs, compact = false }: CrossingRibbonProps) {
  if (legs.length < 2) return null;
  const total = legs[legs.length - 1].cumulative_nm || 1;
  const segments = legs.slice(0, -1).map((leg, i) => ({
    leg,
    next: legs[i + 1],
    width: ((legs[i + 1].cumulative_nm - leg.cumulative_nm) / total) * 100,
  }));
  const worst = segments.reduce<(typeof segments)[number] | null>(
    (acc, s) => (s.leg.hs_eff != null && (acc == null || s.leg.hs_eff > (acc.leg.hs_eff ?? 0)) ? s : acc),
    null,
  );
  const first = legs[0];
  const last = legs[legs.length - 1];

  return (
    <div className="w-full">
      <div
        role="list"
        aria-label="Tratti della traversata, dal porto di partenza a quello di arrivo"
        className="flex items-stretch gap-0.5"
        style={{ height: compact ? 10 : 18 }}
      >
        {segments.map(({ leg, next, width }) => {
          const known = leg.comfort_level != null;
          const label = known
            ? `${leg.name} → ${next.name}: ${leg.comfort_label}, onda equivalente ${fmt1(leg.hs_eff)} m`
            : `${leg.name} → ${next.name}: nessun dato`;
          const isWorst = worst?.leg.seq === leg.seq;
          return (
            <div
              key={leg.seq}
              role="listitem"
              aria-label={label}
              title={label}
              className="relative first:rounded-l-full last:rounded-r-full"
              style={{
                flex: `${width} 0 0`,
                background: known ? comfortColor(leg.comfort_level!) : "transparent",
                border: known ? undefined : "1px dashed var(--border-strong)",
                boxShadow: isWorst && !compact ? `0 0 18px ${comfortColor(leg.comfort_level!)}88` : undefined,
              }}
            >
              {isWorst && !compact && (
                <span
                  aria-hidden
                  className="absolute left-1/2 top-full mt-1 -translate-x-1/2 text-[10px] leading-none text-ink"
                >
                  ▲
                </span>
              )}
            </div>
          );
        })}
      </div>
      {!compact && (
        <div className="mt-5 flex items-start justify-between gap-4 text-xs text-ink-muted">
          <div>
            <p className="font-medium text-ink">{first.name}</p>
            <p className="tabular">{fmtTime(first.eta)}</p>
          </div>
          {worst && (
            <p className="hidden max-w-[16rem] text-center sm:block">
              ▲ tratto più impegnativo: {worst.leg.name}, passaggio {fmtTime(worst.leg.eta)}
            </p>
          )}
          <div className="text-right">
            <p className="font-medium text-ink">{last.name}</p>
            <p className="tabular">{fmtTime(last.eta)}</p>
          </div>
        </div>
      )}
    </div>
  );
}
