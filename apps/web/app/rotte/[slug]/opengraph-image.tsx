import { ImageResponse } from "next/og";

import { mapColor } from "@/lib/comfort";
import { getRouteForecast } from "@/lib/server/forecast";
import { fmtDayTime } from "@/lib/format";
import { worstLeg } from "@/lib/verdict";

// Un'immagine per rotta: un link condiviso su WhatsApp mostra la traversata e il mare
// previsto, non una card generica (seo-rotte SKILL.md §6).
export const alt = "Previsione del mare sulla rotta del traghetto";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const revalidate = 1800;

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const forecast = await getRouteForecast(slug).catch(() => null);
  const route = forecast?.route ?? null;
  const next = forecast?.sailings.find((s) => new Date(s.crossing.departure).getTime() > Date.now());
  const worst = next?.crossing.complete ? worstLeg(next.crossing) : null;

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
        <div style={{ display: "flex", alignItems: "center", fontSize: 42 }}>
          {worst ? (
            <>
              <div
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: 18,
                  background: mapColor(worst.comfort_level ?? 1),
                  marginRight: 20,
                }}
              />
              <div style={{ display: "flex" }}>{next && fmtDayTime(next.crossing.departure)} · {worst.comfort_label?.toLowerCase()}</div>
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
