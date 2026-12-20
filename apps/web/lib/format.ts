/** Orari sempre in ora italiana, con fuso esplicito: lo stesso testo sul server (UTC) e
 * nel browser, così l'idratazione non diverge. */
const TZ = "Europe/Rome";

const timeFmt = new Intl.DateTimeFormat("it-IT", {
  hour: "2-digit",
  minute: "2-digit",
  timeZone: TZ,
});
const dayTimeFmt = new Intl.DateTimeFormat("it-IT", {
  weekday: "short",
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: TZ,
});
const dayFmt = new Intl.DateTimeFormat("it-IT", {
  weekday: "short",
  day: "numeric",
  timeZone: TZ,
});
const partsFmt = new Intl.DateTimeFormat("en-GB", {
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
  timeZone: TZ,
});

export const fmtTime = (iso: string) => timeFmt.format(new Date(iso));
export const fmtDayTime = (iso: string) => dayTimeFmt.format(new Date(iso));
export const fmtDay = (iso: string) => dayFmt.format(new Date(iso));
/** Chiave di giorno (ora italiana) per raggruppare le partenze. */
export const dayKey = (iso: string) => {
  const p = romeParts(new Date(iso));
  return `${p.year}-${p.month}-${p.day}`;
};

function romeParts(date: Date) {
  const out: Record<string, string> = {};
  for (const part of partsFmt.formatToParts(date)) out[part.type] = part.value;
  return out as Record<"year" | "month" | "day" | "hour" | "minute" | "second", string>;
}

/** ISO UTC → valore per <input type="datetime-local"> in ora italiana. */
export function toRomeInputValue(iso: string): string {
  const p = romeParts(new Date(iso));
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}

/** Valore di <input type="datetime-local"> interpretato come ora italiana → ISO UTC. */
export function romeInputToIso(value: string): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value);
  if (!m) return null;
  const [y, mo, d, h, mi] = m.slice(1).map(Number);
  const asUtc = Date.UTC(y, mo - 1, d, h, mi);
  // Due passaggi: l'offset dipende dall'istante, che dipende dall'offset (ora legale).
  let guess = asUtc - offsetMs(asUtc);
  guess = asUtc - offsetMs(guess);
  const date = new Date(guess);
  if (Number.isNaN(date.getTime()) || toRomeInputValue(date.toISOString()) !== value) return null;
  // Nell'ora ripetuta di ottobre il campo senza offset è ambiguo.
  if ([-1, 1].some(h => toRomeInputValue(new Date(guess + h * 3_600_000).toISOString()) === value)) return null;
  return date.toISOString();
}

function offsetMs(utcMs: number): number {
  const p = romeParts(new Date(utcMs));
  const asIfUtc = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second);
  return asIfUtc - Math.floor(utcMs / 1000) * 1000;
}

export const fmt1 = (n: number | null | undefined) =>
  n == null ? "—" : n.toLocaleString("it-IT", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

export const fmt0 = (n: number | null | undefined) =>
  n == null ? "—" : Math.round(n).toLocaleString("it-IT");

const COMPASS = ["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE", "S", "SSO", "SO", "OSO", "O", "ONO", "NO", "NNO"];
/** Direzione di provenienza (gradi) → punto cardinale italiano. */
export const compass = (deg: number | null | undefined) =>
  deg == null ? "—" : COMPASS[Math.round((((deg % 360) + 360) % 360) / 22.5) % 16];

export const fmtDuration = (minutes: number) => {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m ? `${h} h ${m} min` : `${h} h`;
};

/** Un istante assoluto, senza le normalizzazioni permissive di Date.parse. */
export function parseDeparture(value: string | null): number | null {
  const match = value?.match(/^(\d{4}-\d{2}-\d{2})T([01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d{1,3})?)?(?:Z|[+-](?:0\d|1[0-4]):[0-5]\d)$/);
  if (!value || !match) return null;
  const ms = Date.parse(value);
  if (!Number.isFinite(ms) || new Date(match[1]).toISOString().slice(0, 10) !== match[1]) return null;
  return ms;
}
