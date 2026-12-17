/** A whole number written out in Mongolian words: 25 000 → "хорин таван мянга". */
const UNITS = ["", "нэг", "хоёр", "гурав", "дөрөв", "тав", "зургаа", "долоо", "найм", "ес"];
const TENS = ["", "арав", "хорь", "гуч", "дөч", "тавь", "жар", "дал", "ная", "ер"];
/** The form a number word takes in front of another number word (таван мянга, хорин нэг). */
const ATTRIBUTIVE: Record<string, string> = {
  нэг: "нэг", хоёр: "хоёр", гурав: "гурван", дөрөв: "дөрвөн", тав: "таван", зургаа: "зургаан", долоо: "долоон", найм: "найман", ес: "есөн",
  арав: "арван", хорь: "хорин", гуч: "гучин", дөч: "дөчин", тавь: "тавин", жар: "жаран", дал: "далан", ная: "наян", ер: "ерэн",
};
const attr = (w: string) => ATTRIBUTIVE[w] ?? w;

/** 1–999 as a list of words. */
function below1000(n: number): string[] {
  const out: string[] = [];
  const h = Math.floor(n / 100);
  const rest = n % 100;
  if (h) {
    out.push(attr(UNITS[h]), rest ? "зуун" : "зуу");
  }
  if (rest >= 10) {
    const t = TENS[Math.floor(rest / 10)];
    const u = rest % 10;
    out.push(u ? attr(t) : t);
    if (u) out.push(UNITS[u]);
  } else if (rest) {
    out.push(UNITS[rest]);
  }
  return out;
}

export function mnWords(value: number): string {
  let n = Math.floor(Math.abs(value));
  if (n === 0) return "тэг";
  const scales: [number, string][] = [[1e9, "тэрбум"], [1e6, "сая"], [1e3, "мянга"]];
  const out: string[] = [];
  for (const [size, name] of scales) {
    const group = Math.floor(n / size);
    n %= size;
    if (group) {
      const words = below1000(group);
      words[words.length - 1] = attr(words[words.length - 1]);
      out.push(...words, name);
    }
  }
  if (n) out.push(...below1000(n));
  return out.join(" ");
}
