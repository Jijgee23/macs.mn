import "server-only";

/**
 * Looks up the registered name of an organization or individual by register number in two
 * steps on api.ebarimt.mn: register → TIN (getTinInfo), TIN → name (getInfo). Public data.
 * EBARIMT_BASE_URL overrides the host.
 */

const base = () => (process.env.EBARIMT_BASE_URL ?? "https://api.ebarimt.mn").replace(/\/$/, "");

async function getJson(url: string): Promise<{ data?: unknown } | null> {
  const res = await fetch(url, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(5000), cache: "no-store" });
  if (!res.ok) throw new Error(`ebarimt ${res.status}`);
  return (await res.json()) as { data?: unknown } | null;
}

/** The registered name, or null when the register number is unknown. Throws when ebarimt is unreachable. */
export async function lookupNameByRegno(regno: string): Promise<string | null> {
  const tinData = (await getJson(`${base()}/api/info/check/getTinInfo?regNo=${encodeURIComponent(regno)}`))?.data;
  const tin = typeof tinData === "string" ? tinData.trim() : typeof tinData === "number" ? String(tinData) : "";
  if (!tin) return null;
  const info = (await getJson(`${base()}/api/info/check/getInfo?tin=${encodeURIComponent(tin)}`))?.data;
  if (!info || typeof info !== "object") return null;
  const { name, found } = info as { name?: unknown; found?: unknown };
  const text = typeof name === "string" ? name.trim() : "";
  if (!text || text === "0" || found === false) return null;
  return text;
}
