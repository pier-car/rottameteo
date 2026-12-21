import { mediaRange } from "@/lib/media";
import { db } from "@/lib/server/db";

type Params = { params: Promise<{id:string; name:string}> };

export async function GET(request: Request, { params }: Params) {
  const { id, name } = await params;
  const notFound = () => new Response(null, {status:404, headers:{"Cache-Control":"no-store"}});
  if (!/^[a-f0-9]{24}$/.test(id) || !/^(Bollettino_di_Rotta\.mp4|Rotta_0[1-5]\.jpg)$/.test(name)) return notFound();
  const inputs = [id, name];
  const where = "FROM bdr_daily_reel WHERE edition = $1 AND name = $2 AND expires > now()";
  try {
    const { rows } = await db().query("SELECT octet_length(media) AS size, expires " + where, inputs);
    if (!rows.length) return notFound();
    const {size,expires} = rows[0];
    const range = request.headers.get("Range");
    const span = mediaRange(range, size);
    if (!span) return new Response(null, {status:416, headers:{"Content-Range":"bytes */"+size}});
    const { start, end } = span;
    const length = end - start + 1;
    const ttl = Math.max(0, Math.min(900, Math.floor((expires.getTime() - Date.now()) / 1000)));
    const headers = new Headers({
      "Content-Type": name.endsWith(".mp4") ? "video/mp4" : "image/jpeg",
      "Content-Length": String(length), "Accept-Ranges":"bytes", "X-Robots-Tag":"noindex",
      // Una risposta MP4 completa nella cache condivisa può nascondere le successive
      // richieste Range del lettore. Riserviamo la cache CDN alle immagini.
      "Cache-Control": range || name.endsWith(".mp4") ? "private, no-store" : "public, max-age=0, s-maxage=" + ttl,
    });
    if (range) headers.set("Content-Range", "bytes " + start + "-" + end + "/" + size);
    const init = {headers, status: range ? 206 : 200};
    if (request.method === "HEAD") return new Response(null, init);
    const data = await db().query("SELECT substring(media FROM $3 FOR $4) AS part " + where,
      [...inputs, start + 1, length]);
    if (!data.rows.length) return notFound();
    return new Response(data.rows[0].part, init);
  } catch {
    return notFound();
  }
}

export const HEAD = GET;
