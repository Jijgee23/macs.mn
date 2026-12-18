/**
 * A faithful-enough HTML rendering of a .docx body for the contract preview: styles (with their inheritance), direct
 * formatting, automatic numbering, tables and the page size are read from the document itself, so colours, sizes,
 * alignment and indents match what Word shows.
 */

/** Marks around an editable placeholder's text: START key SEP value SEP label END (turned into <span data-key>). */
export const M = { start: "\uE000", sep: "\uE001", end: "\uE002" };

type Style = { type: string; basedOn?: string; ppr: string; rpr: string; raw: string };
type Lvl = { fmt: string; text: string; start: number; left?: number; hanging?: number; rpr: string };

export type PreviewCtx = {
  styles: Map<string, Style>;
  defaultParagraphStyle: string;
  dflt: { ppr: string; rpr: string };
  abstracts: Map<string, Map<number, Lvl>>;
  nums: Map<string, string>;
  counters: Map<string, number[]>;
};

const attr = (xml: string, name: string) => xml.match(new RegExp(`${name}="([^"]*)"`))?.[1];

export function previewContext(stylesXml: string, numberingXml: string): PreviewCtx {
  const styles = new Map<string, Style>();
  let defaultParagraphStyle = "Normal";
  for (const m of stylesXml.matchAll(/<w:style\b([^>]*)>([\s\S]*?)<\/w:style>/g)) {
    const id = attr(m[1], "w:styleId");
    if (!id) continue;
    const body = m[2];
    const ppr = body.match(/<w:pPr>[\s\S]*?<\/w:pPr>/)?.[0] ?? "";
    const rpr = body.replace(ppr, "").match(/<w:rPr>[\s\S]*?<\/w:rPr>/)?.[0] ?? "";
    const type = attr(m[1], "w:type") ?? "paragraph";
    if (type === "paragraph" && attr(m[1], "w:default") === "1") defaultParagraphStyle = id;
    styles.set(id, { type, basedOn: body.match(/<w:basedOn w:val="([^"]+)"/)?.[1], ppr, rpr, raw: body });
  }
  const dflt = {
    rpr: stylesXml.match(/<w:rPrDefault>[\s\S]*?<\/w:rPrDefault>/)?.[0] ?? "",
    ppr: stylesXml.match(/<w:pPrDefault>[\s\S]*?<\/w:pPrDefault>/)?.[0] ?? "",
  };

  const abstracts = new Map<string, Map<number, Lvl>>();
  for (const m of numberingXml.matchAll(/<w:abstractNum\b([^>]*)>([\s\S]*?)<\/w:abstractNum>/g)) {
    const levels = new Map<number, Lvl>();
    for (const l of m[2].matchAll(/<w:lvl\b([^>]*)>([\s\S]*?)<\/w:lvl>/g)) {
      const ind = l[2].match(/<w:ind [^>]*>/)?.[0] ?? "";
      levels.set(Number(attr(l[1], "w:ilvl") ?? 0), {
        fmt: l[2].match(/<w:numFmt w:val="([^"]+)"/)?.[1] ?? "decimal",
        text: l[2].match(/<w:lvlText w:val="([^"]*)"/)?.[1] ?? "",
        start: Number(l[2].match(/<w:start w:val="(\d+)"/)?.[1] ?? 1),
        left: ind ? Number(attr(ind, "w:left") ?? attr(ind, "w:start") ?? NaN) : undefined,
        hanging: ind ? Number(attr(ind, "w:hanging") ?? NaN) : undefined,
        rpr: l[2].match(/<w:rPr>[\s\S]*?<\/w:rPr>/)?.[0] ?? "",
      });
    }
    abstracts.set(attr(m[1], "w:abstractNumId") ?? "", levels);
  }
  const nums = new Map<string, string>();
  for (const m of numberingXml.matchAll(/<w:num\b([^>]*)>([\s\S]*?)<\/w:num>/g)) {
    nums.set(attr(m[1], "w:numId") ?? "", m[2].match(/<w:abstractNumId w:val="(\d+)"/)?.[1] ?? "");
  }
  return { styles, defaultParagraphStyle, dflt, abstracts, nums, counters: new Map() };
}

/* ---------- run properties ---------- */

type R = { b?: boolean; i?: boolean; u?: boolean; s?: boolean; color?: string | null; size?: number; caps?: boolean; font?: string; va?: "sup" | "sub" | null; vanish?: boolean };

const flag = (x: string, tag: string): boolean | undefined => {
  const m = x.match(new RegExp(`<w:${tag}(?: w:val="([^"]*)")?\\s*/>`));
  return m ? !["false", "0", "off", "none"].includes(m[1] ?? "true") : undefined;
};

function applyRpr(base: R, rpr: string): R {
  if (!rpr) return base;
  const out: R = { ...base };
  const set = <K extends keyof R>(k: K, v: R[K] | undefined) => {
    if (v !== undefined) out[k] = v;
  };
  set("b", flag(rpr, "b"));
  set("i", flag(rpr, "i"));
  set("u", flag(rpr, "u"));
  set("s", flag(rpr, "strike"));
  set("caps", flag(rpr, "caps"));
  set("vanish", flag(rpr, "vanish"));
  const color = rpr.match(/<w:color w:val="([0-9A-Fa-f]{6}|auto)"/)?.[1];
  if (color) out.color = color === "auto" ? null : color;
  const size = rpr.match(/<w:sz w:val="(\d+)"/)?.[1];
  if (size) out.size = Number(size) / 2;
  const font = rpr.match(/<w:rFonts [^>]*w:ascii="([^"]+)"/)?.[1];
  if (font) out.font = font;
  const va = rpr.match(/<w:vertAlign w:val="(\w+)"/)?.[1];
  if (va) out.va = va === "superscript" ? "sup" : va === "subscript" ? "sub" : null;
  return out;
}

function rCss(r: R): string {
  return [
    r.font ? `font-family:'${r.font}',serif` : "",
    r.size ? `font-size:${r.size}pt` : "",
    r.b ? "font-weight:700" : "",
    r.i ? "font-style:italic" : "",
    r.u || r.s ? `text-decoration:${[r.u ? "underline" : "", r.s ? "line-through" : ""].filter(Boolean).join(" ")}` : "",
    r.color ? `color:#${r.color}` : "",
    r.caps ? "text-transform:uppercase" : "",
    r.va === "sup" ? "vertical-align:super;font-size:smaller" : r.va === "sub" ? "vertical-align:sub;font-size:smaller" : "",
  ].filter(Boolean).join(";");
}

/** The style ids of a style and everything it is based on, root first. */
function chain(ctx: PreviewCtx, id: string | undefined): Style[] {
  const out: Style[] = [];
  const seen = new Set<string>();
  for (let cur = id; cur && !seen.has(cur) && ctx.styles.has(cur); cur = ctx.styles.get(cur)!.basedOn) {
    seen.add(cur);
    out.unshift(ctx.styles.get(cur)!);
  }
  return out;
}

/* ---------- paragraph properties ---------- */

type P = { jc?: string; left?: number; right?: number; first?: number; hanging?: number; before?: number; after?: number; line?: number; rule?: string; numId?: string; ilvl?: number };

function applyPpr(base: P, ppr: string): P {
  if (!ppr) return base;
  const out: P = { ...base };
  const jc = ppr.match(/<w:jc w:val="(\w+)"/)?.[1];
  if (jc) out.jc = jc;
  const ind = ppr.match(/<w:ind [^>]*>/)?.[0];
  if (ind) {
    const n = (name: string) => {
      const v = attr(ind, name);
      return v == null ? undefined : Number(v);
    };
    const left = n("w:left") ?? n("w:start");
    const right = n("w:right") ?? n("w:end");
    if (left !== undefined) out.left = left;
    if (right !== undefined) out.right = right;
    if (n("w:hanging") !== undefined) {
      out.hanging = n("w:hanging");
      out.first = undefined;
    }
    if (n("w:firstLine") !== undefined) {
      out.first = n("w:firstLine");
      out.hanging = undefined;
    }
  }
  const sp = ppr.match(/<w:spacing [^>]*>/)?.[0];
  if (sp) {
    const n = (name: string) => (attr(sp, name) == null ? undefined : Number(attr(sp, name)));
    if (n("w:before") !== undefined) out.before = n("w:before");
    if (n("w:after") !== undefined) out.after = n("w:after");
    if (n("w:line") !== undefined) out.line = n("w:line");
    if (attr(sp, "w:lineRule")) out.rule = attr(sp, "w:lineRule");
  }
  const numId = ppr.match(/<w:numId w:val="(\d+)"/)?.[1];
  if (numId) out.numId = numId;
  const ilvl = ppr.match(/<w:ilvl w:val="(\d+)"/)?.[1];
  if (ilvl) out.ilvl = Number(ilvl);
  return out;
}

const px = (twips: number) => Math.round(twips / 15);

function formatNumber(fmt: string, n: number): string {
  const letters = (k: number) => {
    let s = "";
    for (let x = k; x > 0; x = Math.floor((x - 1) / 26)) s = String.fromCharCode(97 + ((x - 1) % 26)) + s;
    return s;
  };
  const roman = (k: number) => {
    const table: [number, string][] = [[1000, "m"], [900, "cm"], [500, "d"], [400, "cd"], [100, "c"], [90, "xc"], [50, "l"], [40, "xl"], [10, "x"], [9, "ix"], [5, "v"], [4, "iv"], [1, "i"]];
    let s = "";
    for (const [v, r] of table) while (k >= v) { s += r; k -= v; }
    return s;
  };
  switch (fmt) {
    case "lowerLetter": return letters(n);
    case "upperLetter": return letters(n).toUpperCase();
    case "lowerRoman": return roman(n);
    case "upperRoman": return roman(n).toUpperCase();
    case "decimalZero": return String(n).padStart(2, "0");
    default: return String(n);
  }
}

/** The label of a numbered paragraph ("1.1.", "•") and the indent its level asks for; advances the list counters. */
function numberLabel(ctx: PreviewCtx, p: P): { text: string; lvl: Lvl } | null {
  if (!p.numId || p.numId === "0") return null;
  const levels = ctx.abstracts.get(ctx.nums.get(p.numId) ?? "");
  const lvl = levels?.get(p.ilvl ?? 0);
  if (!levels || !lvl) return null;
  const ilvl = p.ilvl ?? 0;
  const counters = ctx.counters.get(p.numId) ?? [];
  counters.length = ilvl + 1;
  counters[ilvl] = (counters[ilvl] ?? lvl.start - 1) + 1;
  ctx.counters.set(p.numId, counters);
  if (lvl.fmt === "none") return { text: "", lvl };
  if (lvl.fmt === "bullet") return { text: /^[\u0020-\u00FF\u2000-\u2BFF]$/.test(lvl.text) && lvl.text !== "o" ? lvl.text : "•", lvl };
  const text = lvl.text.replace(/%(\d)/g, (_m, d: string) => {
    const k = Number(d) - 1;
    const l = levels.get(k);
    return formatNumber(l?.fmt ?? "decimal", counters[k] ?? l?.start ?? 1);
  });
  return { text, lvl };
}

/* ---------- rendering ---------- */

/** Rendering state for one document: the contexts plus the page. */
export function renderBody(ctx: PreviewCtx, body: string): { html: string; open: string[]; page: { width: number; top: number; right: number; bottom: number; left: number } } {
  const clean = body.replace(/<mc:Fallback[\s\S]*?<\/mc:Fallback>/g, "");
  const sect = [...clean.matchAll(/<w:sectPr\b[\s\S]*?<\/w:sectPr>/g)].pop()?.[0] ?? "";
  const pgMar = sect.match(/<w:pgMar [^>]*>/)?.[0] ?? "";
  const mar = (name: string, fallback: number) => px(Number(attr(pgMar, name) ?? fallback));
  const page = { width: px(Number(sect.match(/<w:pgSz [^>]*w:w="(\d+)"/)?.[1] ?? 11906)), top: mar("w:top", 1134), right: mar("w:right", 1134), bottom: mar("w:bottom", 1134), left: mar("w:left", 1134) };

  const paragraph = (p: string): string => {
    const ppr = p.match(/<w:pPr>[\s\S]*?<\/w:pPr>/)?.[0] ?? "";
    const styleId = ppr.match(/<w:pStyle w:val="([^"]+)"/)?.[1] ?? ctx.defaultParagraphStyle;
    const styleChain = chain(ctx, styleId);
    // Direct numbering needs its level indent applied before the paragraph's own indent.
    let props: P = applyPpr({}, ctx.dflt.ppr);
    for (const st of styleChain) props = applyPpr(props, st.ppr);
    const direct = applyPpr({}, ppr);
    const numbering = numberLabel(ctx, { ...props, ...(direct.numId !== undefined ? { numId: direct.numId } : {}), ...(direct.ilvl !== undefined ? { ilvl: direct.ilvl } : {}) });
    if (numbering) {
      if (numbering.lvl.left !== undefined && !Number.isNaN(numbering.lvl.left)) props.left = numbering.lvl.left;
      if (numbering.lvl.hanging !== undefined && !Number.isNaN(numbering.lvl.hanging)) {
        props.hanging = numbering.lvl.hanging;
        props.first = undefined;
      }
    }
    props = applyPpr(props, ppr);

    let base: R = applyRpr({}, ctx.dflt.rpr);
    for (const st of styleChain) base = applyRpr(base, st.rpr);
    const markRpr = ppr.match(/<w:rPr>[\s\S]*?<\/w:rPr>/)?.[0] ?? "";

    let text = "";
    for (const m of p.matchAll(/<w:r(?: [^>]*)?>([\s\S]*?)<\/w:r>/g)) {
      const r = m[1];
      const pic = r.match(/<wp:docPr [^>]*descr="([^"]*)"/);
      if (pic) {
        const [, cx, cy] = r.match(/<wp:extent cx="(\d+)" cy="(\d+)"/) ?? [];
        text += `<img src="${pic[1]}" alt="" style="width:${Math.round(Number(cx) / 9525)}px;height:${Math.round(Number(cy) / 9525)}px;display:inline-block;object-fit:contain">`;
        continue;
      }
      const rpr = r.match(/<w:rPr>[\s\S]*?<\/w:rPr>/)?.[0] ?? "";
      let run = base;
      const rStyle = rpr.match(/<w:rStyle w:val="([^"]+)"/)?.[1];
      for (const st of chain(ctx, rStyle)) run = applyRpr(run, st.rpr);
      run = applyRpr(run, rpr);
      if (run.vanish) continue;
      const raw = [...r.matchAll(/<w:t(?: [^>]*)?>([^<]*)<\/w:t>|<w:tab\/>|<w:br\/>/g)].map((t) => (t[0] === "<w:tab/>" ? "\t" : t[0] === "<w:br/>" ? "\n" : t[1])).join("");
      if (!raw) continue;
      const css = rCss(run);
      const piece = (part: string) => {
        let h = part.replace(/\n/g, "<br>");
        const editable = h.includes(M.start);
        if (editable) {
          h = h.replace(/\uE000([^\uE001]*)\uE001([^\uE001]*)\uE001([^\uE002]*)\uE002/g, (_m, key: string, value: string, ph: string) =>
            `<span data-key="${key}"${ph ? ` data-ph="${ph}" title="${ph}" contenteditable="plaintext-only" spellcheck="false"` : " data-auto"}>${value}</span>`);
        }
        if (/<w:highlight /.test(rpr) && !editable) h = `<mark style="background:#fde047;padding:0 2px">${h}</mark>`;
        return h && css ? `<span style="${css}">${h}</span>` : h;
      };
      // A tab stays outside the run's span (as \u0001) so the paragraph can lay out around it.
      text += raw.split("\t").map(piece).join("\u0001");
    }

    const lineHeight = props.line ? (props.rule === "exact" || props.rule === "atLeast" ? `${px(props.line)}px` : String((props.line / 240).toFixed(2))) : "";
    const style = [
      props.jc === "center" ? "text-align:center" : props.jc === "right" || props.jc === "end" ? "text-align:right" : props.jc === "both" || props.jc === "distribute" ? "text-align:justify" : "text-align:left",
      props.left ? `padding-left:${px(props.left)}px` : "",
      props.right && props.right > 0 ? `padding-right:${px(props.right)}px` : "",
      props.hanging ? `text-indent:-${px(props.hanging)}px` : props.first ? `text-indent:${px(props.first)}px` : "",
      `margin:${px(props.before ?? 0)}px 0 ${px(props.after ?? 0)}px`,
      lineHeight ? `line-height:${lineHeight}` : "",
      "min-height:1.15em",
      rCss(base),
    ].filter(Boolean).join(";");

    let label = "";
    if (numbering && numbering.text) {
      const lr = applyRpr(applyRpr(base, markRpr), numbering.lvl.rpr);
      const w = props.hanging ? `display:inline-block;min-width:${px(props.hanging)}px;text-indent:0;` : "margin-right:.5em;";
      label = `<span style="${w}${rCss(lr)}">${numbering.text}</span>`;
    }
    const rightTab = /<w:tab w:val="right"/.test(ppr);
    if (rightTab && text.includes("\u0001")) {
      const [a, ...rest] = text.split("\u0001");
      return `<p style="${style};display:flex;justify-content:space-between"><span>${label}${a}</span><span>${rest.join(" ")}</span></p>`;
    }
    // A left tab stop: the text after the first tab starts at the stop (measured from the paragraph's indent).
    const leftTab = Number(ppr.match(/<w:tab w:val="left" w:pos="(\d+)"/)?.[1] ?? 0);
    if (leftTab && text.includes("\u0001")) {
      const at = text.indexOf("\u0001");
      const first = text.slice(0, at);
      const rest = text.slice(at + 1);
      const width = Math.max(0, px(leftTab - (props.left ?? 0)) - (props.hanging ? 0 : 0));
      return `<p style="${style}">${label}<span style="display:inline-block;min-width:${width}px;text-indent:0">${first}</span>${rest.replace(/\u0001/g, "&emsp;")}</p>`;
    }
    return `<p style="${style}">${label}${text.replace(/\u0001/g, "&emsp;")}</p>`;
  };

  const table = (tbl: string): string => {
    const tblPr = tbl.match(/<w:tblPr>[\s\S]*?<\/w:tblPr>/)?.[0] ?? "";
    const tblStyle = tblPr.match(/<w:tblStyle w:val="([^"]+)"/)?.[1];
    const styled = tblStyle ? chain(ctx, tblStyle).map((s) => s.raw).join("") : "";
    const borders = (tblPr + styled).match(/<w:tblBorders>[\s\S]*?<\/w:tblBorders>/g)?.pop() ?? "";
    const bordered = /<w:(?:top|left|insideH|insideV)\b[^>]*w:val="(?!nil|none)/.test(borders);
    const grid = [...(tbl.match(/<w:tblGrid>[\s\S]*?<\/w:tblGrid>/)?.[0] ?? "").matchAll(/w:w="(\d+)"/g)].map((g) => Number(g[1]));
    const gridTotal = grid.reduce((x, y) => x + y, 0) || 1;
    const tblW = Number(tblPr.match(/<w:tblW w:w="(\d+)" w:type="dxa"/)?.[1] ?? 0) || gridTotal;
    const ind = Number(tblPr.match(/<w:tblInd w:w="(-?\d+)"/)?.[1] ?? 0);
    const mar = (side: string) => Number((tblPr + styled).match(new RegExp(`<w:tblCellMar>[\\s\\S]*?<w:${side} w:w="(\\d+)"`))?.[1] ?? 108);
    const padL = px(mar("left"));
    const padR = px(mar("right"));
    const rows = [...tbl.matchAll(/<w:tr[ >][\s\S]*?<\/w:tr>/g)].map(([tr]) => {
      const height = Number(tr.match(/<w:trHeight w:val="(\d+)"/)?.[1] ?? 0);
      let col = 0;
      const cells = [...tr.matchAll(/<w:tc>([\s\S]*?)<\/w:tc>/g)].map(([, tc]) => {
        const span = Number(attr(tc.match(/<w:gridSpan [^>]*>/)?.[0] ?? "", "w:val") ?? 1);
        const width = grid.slice(col, col + span).reduce((x, y) => x + y, 0) || gridTotal / 2;
        col += span;
        const tcPr = tc.match(/<w:tcPr>[\s\S]*?<\/w:tcPr>/)?.[0] ?? "";
        const fill = tcPr.match(/<w:shd [^>]*w:fill="([0-9A-Fa-f]{6})"/)?.[1];
        const valign = tcPr.match(/<w:vAlign w:val="(\w+)"/)?.[1];
        const side = (name: string) => {
          const m = tcPr.match(new RegExp(`<w:tcBorders>[\\s\\S]*?<w:${name}\\b[^>]*w:val="(\\w+)"`));
          return m ? (m[1] === "nil" || m[1] === "none" ? "none" : "1px solid #000") : bordered ? "1px solid #000" : "none";
        };
        const css = [
          `vertical-align:${valign === "center" ? "middle" : valign === "bottom" ? "bottom" : "top"}`,
          `padding:0 ${padR}px 0 ${padL}px`,
          `width:${((width / gridTotal) * 100).toFixed(1)}%`,
          `border-top:${side("top")};border-left:${side("left")};border-bottom:${side("bottom")};border-right:${side("right")}`,
          fill && fill.toLowerCase() !== "ffffff" ? `background:#${fill}` : "",
        ].filter(Boolean).join(";");
        const inner = [...tc.matchAll(/<w:p[ >][\s\S]*?<\/w:p>/g)].map(([p]) => paragraph(p)).join("");
        return `<td colspan="${span}" style="${css}">${inner}</td>`;
      });
      return `<tr${height ? ` style="height:${px(height)}px"` : ""}>${cells.join("")}</tr>`;
    });
    return `<table style="width:${px(tblW)}px;margin:6px 0 6px ${px(ind)}px;border-collapse:collapse;table-layout:fixed"><colgroup>${grid.map((g) => `<col style="width:${px(g)}px">`).join("")}</colgroup>${rows.join("")}</table>`;
  };

  const html = [...clean.matchAll(/<w:tbl>[\s\S]*?<\/w:tbl>|<w:p[ >][\s\S]*?<\/w:p>/g)].map(([block]) => (block.startsWith("<w:tbl>") ? table(block) : paragraph(block))).join("");
  const open = [...new Set([...clean.matchAll(/\uE000([^\uE001]*)\uE001\uE001([^\uE002]+)\uE002/g)].map((m) => m[2]))];
  return { html, open, page };
}
