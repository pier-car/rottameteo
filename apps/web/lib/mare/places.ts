/** Porti e approdi del Mediterraneo occidentale per scegliere il punto senza GPS.
 * Le coordinate stanno poco al largo: il modello d'onda non vede l'interno dei porti. */

export interface Place {
  id: string;
  name: string;
  lat: number;
  lon: number;
}

export const PLACE_GROUPS: { label: string; places: Place[] }[] = [
  {
    label: "Sardegna",
    places: [
      { id: "porto-torres", name: "Porto Torres", lat: 40.88, lon: 8.38 },
      { id: "stintino", name: "Stintino", lat: 40.96, lon: 8.22 },
      { id: "alghero", name: "Alghero", lat: 40.55, lon: 8.28 },
      { id: "castelsardo", name: "Castelsardo", lat: 40.97, lon: 8.72 },
      { id: "santa-teresa", name: "Santa Teresa Gallura", lat: 41.28, lon: 9.2 },
      { id: "la-maddalena", name: "La Maddalena", lat: 41.24, lon: 9.41 },
      { id: "palau", name: "Palau", lat: 41.2, lon: 9.4 },
      { id: "porto-cervo", name: "Porto Cervo", lat: 41.15, lon: 9.55 },
      { id: "olbia", name: "Olbia", lat: 40.95, lon: 9.58 },
      { id: "arbatax", name: "Arbatax", lat: 39.93, lon: 9.74 },
      { id: "cagliari", name: "Cagliari", lat: 39.15, lon: 9.15 },
      { id: "villasimius", name: "Villasimius", lat: 39.13, lon: 9.55 },
      { id: "carloforte", name: "Carloforte", lat: 39.13, lon: 8.3 },
      { id: "oristano", name: "Oristano", lat: 39.85, lon: 8.4 },
    ],
  },
  {
    label: "Liguria",
    places: [
      { id: "genova", name: "Genova", lat: 44.35, lon: 8.92 },
      { id: "portofino", name: "Portofino", lat: 44.3, lon: 9.25 },
      { id: "la-spezia", name: "La Spezia", lat: 44.02, lon: 9.83 },
      { id: "savona", name: "Savona", lat: 44.27, lon: 8.5 },
      { id: "imperia", name: "Imperia", lat: 43.83, lon: 8.02 },
      { id: "sanremo", name: "Sanremo", lat: 43.78, lon: 7.78 },
    ],
  },
  {
    label: "Toscana e Lazio",
    places: [
      { id: "livorno", name: "Livorno", lat: 43.52, lon: 10.25 },
      { id: "piombino", name: "Piombino", lat: 42.92, lon: 10.5 },
      { id: "portoferraio", name: "Portoferraio", lat: 42.85, lon: 10.33 },
      { id: "santo-stefano", name: "Porto Santo Stefano", lat: 42.4, lon: 11.12 },
      { id: "civitavecchia", name: "Civitavecchia", lat: 42.06, lon: 11.77 },
    ],
  },
  {
    label: "Corsica",
    places: [
      { id: "bonifacio", name: "Bonifacio", lat: 41.35, lon: 9.17 },
      { id: "porto-vecchio", name: "Porto-Vecchio", lat: 41.55, lon: 9.33 },
      { id: "ajaccio", name: "Ajaccio", lat: 41.88, lon: 8.72 },
      { id: "calvi", name: "Calvi", lat: 42.6, lon: 8.75 },
      { id: "bastia", name: "Bastia", lat: 42.7, lon: 9.5 },
    ],
  },
  {
    label: "Altri porti",
    places: [
      { id: "napoli", name: "Napoli", lat: 40.78, lon: 14.2 },
      { id: "palermo", name: "Palermo", lat: 38.17, lon: 13.37 },
      { id: "barcellona", name: "Barcellona", lat: 41.3, lon: 2.22 },
    ],
  },
];

export const ALL_PLACES = PLACE_GROUPS.flatMap((g) => g.places);
