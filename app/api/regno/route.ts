import { NextResponse } from "next/server";
import { lookupNameByRegno } from "@/lib/ebarimt";

/**
 * GET /api/regno?regno=1234567 (organization) or ?regno=УБ12345678 (individual) → { name }.
 * Public, so it is throttled per IP to keep it from being used as an open proxy to ebarimt.
 */
const WINDOW_MS = 60_000;
const MAX = 20;
const hits = new Map<string, number[]>();

export async function GET(req: Request) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < WINDOW_MS);
  if (recent.length >= MAX) return NextResponse.json({ error: "rateLimited" }, { status: 429 });
  hits.set(ip, [...recent, now]);
  if (hits.size > 5000) for (const [k, v] of hits) if (v.every((t) => now - t >= WINDOW_MS)) hits.delete(k);

  const regno = (new URL(req.url).searchParams.get("regno") ?? "").replace(/\s+/g, "").toUpperCase();
  if (!/^\d{7}$/.test(regno) && !/^\p{L}{2}\d{8}$/u.test(regno)) return NextResponse.json({ error: "invalid" }, { status: 400 });

  try {
    return NextResponse.json({ name: await lookupNameByRegno(regno) });
  } catch (err) {
    console.error("[regno] lookup failed", err);
    return NextResponse.json({ error: "unavailable" }, { status: 502 });
  }
}
