import { ImageResponse } from "next/og";

import { connection } from "@/lib/forecast/board";

// La pagina è statica. L’anteprima non deve attribuire a un link personalizzato
// l’orario o le condizioni della prossima corsa.
export const alt = "Previsione del mare sulla rotta del traghetto";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const revalidate = 1800;

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const route = connection(slug);

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: 72,
          background: "#062340",
          color: "#e7ecef",
        }}
      >
        <div style={{ display: "flex", fontSize: 34, color: "#9fb0bb" }}>Bollettino di Rotta</div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ display: "flex", fontSize: 40, color: "#9fb0bb" }}>Meteo traghetto</div>
          <div style={{ display: "flex", fontSize: 84, fontWeight: 700, marginTop: 8 }}>
            {route ? route.origin : "Rotte per la Sardegna"}
          </div>
          {route && (
            <div style={{ display: "flex", fontSize: 84, fontWeight: 700 }}>
              verso {route.destination}
            </div>
          )}
        </div>
        <div style={{ display: "flex", alignItems: "center", fontSize: 36 }}>
          Onde, vento e comfort lungo la traversata
        </div>
      </div>
    ),
    { ...size },
  );
}
