import { ImageResponse } from "next/og";

import { dataOrNull, fetchRoute, fetchTraversata } from "@/lib/api";
import { comfortColor } from "@/lib/comfort";

// Un'immagine per rotta: un link condiviso su WhatsApp mostra la traversata e il mare
// previsto, non una card generica (seo-rotte SKILL.md §6).
export const alt = "Previsione del mare sulla rotta del traghetto";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const revalidate = 3600;

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const route = dataOrNull(await fetchRoute(slug));

  const departure = new Date();
  departure.setUTCMinutes(0, 0, 0);
  departure.setUTCHours(departure.getUTCHours() + 2);
  const crossing = route ? dataOrNull(await fetchTraversata(slug, departure.toISOString())) : null;
  const worst = crossing?.complete ? crossing.worst_leg : null;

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
          background: "#0f1620",
          color: "#e7ecef",
        }}
      >
        <div style={{ display: "flex", fontSize: 34, color: "#9fb0bb" }}>Bollettino di Rotta</div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ display: "flex", fontSize: 40, color: "#9fb0bb" }}>Meteo traghetto</div>
          <div style={{ display: "flex", fontSize: 84, fontWeight: 700, marginTop: 8 }}>
            {route ? route.origin_name : "Rotte per la Sardegna"}
          </div>
          {route && (
            <div style={{ display: "flex", fontSize: 84, fontWeight: 700 }}>
              verso {route.dest_name}
            </div>
          )}
        </div>
        <div style={{ display: "flex", alignItems: "center", fontSize: 42 }}>
          {worst ? (
            <>
              <div
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: 18,
                  background: comfortColor(worst.comfort_level ?? 1),
                  marginRight: 20,
                }}
              />
              <div style={{ display: "flex" }}>Ora: traversata {worst.comfort_label?.toLowerCase()}</div>
            </>
          ) : (
            <div style={{ display: "flex", color: "#9fb0bb" }}>
              Onde, vento e temperatura lungo la rotta reale
            </div>
          )}
        </div>
      </div>
    ),
    { ...size },
  );
}
