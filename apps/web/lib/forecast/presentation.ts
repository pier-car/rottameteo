import type { Connection } from "./board.ts";

export const operators = [
  { slug: "tirrenia", name: "Tirrenia", description: "Meteo per Genova–Porto Torres e Civitavecchia–Olbia. Verifica onda e vento durante la traversata e consulta gli orari Tirrenia." },
  { slug: "grimaldi-lines", name: "Grimaldi Lines", description: "Previsioni del mare per cinque collegamenti Grimaldi Lines da e per la Sardegna. Confronta vento e onde per data e direzione." },
] as const;

export const operatorPath = (slug: string) => "/meteo-traghetti/" + slug;

const descriptions: Record<string, string> = {
  "porto-torres-genova": "Mare mosso a ovest della Corsica? Controlla onde, vento, posizione e arrivo stimato della nave.",
  "olbia-civitavecchia": "Simula la traversata del Tirreno con gli orari del biglietto. Le ore proposte sono esempi.",
  "olbia-livorno": "Controlla onde e vento tra Capo Figari, il Canale di Corsica e la costa toscana all’ora di passaggio.",
  "cagliari-napoli": "Scopri dove e a che ora si prevede mare mosso fra Capo Carbonara e il Golfo di Napoli.",
  "cagliari-palermo": "Segui le previsioni tra il Canale di Sardegna e la Sicilia nord-occidentale all’ora di passaggio.",
  "cagliari-civitavecchia": "Verifica onde e vento sul Tirreno per le corse dirette. Sono escluse le partenze con scalo ad Arbatax.",
  "porto-torres-barcellona": "Consulta il meteo tra l’Asinara e la Catalogna e la durata stimata del tratto con mare mosso.",
  "olbia-genova": "Collegamento stagionale. Simula le condizioni del mare a est della Corsica con gli orari del biglietto.",
};

export function routeSummary(line: Connection) { return descriptions[line.corridor]; }

export function routeMetadata(line: Connection) {
  const pair = line.origin + " – " + line.destination;
  return {
    title: (pair.length > 22 ? "Meteo mare " : "Meteo traghetto ") + pair,
    description: pair + " · " + line.company + ". " + routeSummary(line),
  };
}
