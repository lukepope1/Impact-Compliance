import zlib from "zlib";

/**
 * A minimal .xlsx reader: sheet names and cell text, nothing else (no styles, formulas or
 * dates beyond the raw value). Used for workbooks AMIS hands back after an upload.
 *
 * An .xlsx is a zip of XML, so this reads the zip's central directory and inflates only the
 * parts it needs — no spreadsheet dependency, matching lib/xlsx.ts on the writing side. The
 * input is an uploaded file, so every inflate is size-capped against zip bombs.
 */

export interface ReadSheet {
  name: string;
  /** Row-major cell text; missing cells are "". */
  rows: string[][];
}

const MAX_PART_BYTES = 50 * 1024 * 1024;

function unzipEntries(buf: Buffer): Map<string, () => Buffer> {
  // End of central directory: signature 0x06054b50, searched from the end (comment ≤ 64 KiB).
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 22 - 65_535); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error("This isn't an .xlsx file (no zip directory found).");
  const count = buf.readUInt16LE(eocd + 10);
  let p = buf.readUInt32LE(eocd + 16);
  const entries = new Map<string, () => Buffer>();
  for (let n = 0; n < count; n++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) throw new Error("The .xlsx file's zip directory is damaged.");
    const method = buf.readUInt16LE(p + 10);
    const compSize = buf.readUInt32LE(p + 20);
    const nameLen = buf.readUInt16LE(p + 28);
    const extraLen = buf.readUInt16LE(p + 30);
    const commentLen = buf.readUInt16LE(p + 32);
    const localOffset = buf.readUInt32LE(p + 42);
    const name = buf.toString("utf8", p + 46, p + 46 + nameLen);
    entries.set(name, () => {
      const lNameLen = buf.readUInt16LE(localOffset + 26);
      const lExtraLen = buf.readUInt16LE(localOffset + 28);
      const start = localOffset + 30 + lNameLen + lExtraLen;
      const data = buf.subarray(start, start + compSize);
      if (method === 0) return data;
      if (method === 8) return zlib.inflateRawSync(data, { maxOutputLength: MAX_PART_BYTES });
      throw new Error(`Unsupported compression in ${name}.`);
    });
    p += 46 + nameLen + extraLen + commentLen;
  }
  return entries;
}

const decode = (s: string) =>
  s
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, d) => String.fromCharCode(Number(d)))
    .replace(/&amp;/g, "&");

const textOf = (xml: string) => decode([...xml.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map((m) => m[1]).join(""));

function colIndex(ref: string) {
  const letters = ref.match(/^[A-Z]+/)?.[0] ?? "A";
  let n = 0;
  for (const ch of letters) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
}

export function readXlsx(buf: Buffer): ReadSheet[] {
  const entries = unzipEntries(buf);
  const read = (name: string) => {
    const get = entries.get(name);
    return get ? get().toString("utf8") : null;
  };
  const workbook = read("xl/workbook.xml");
  if (!workbook) throw new Error("This .xlsx file has no workbook.");
  const rels = read("xl/_rels/workbook.xml.rels") ?? "";
  const target = new Map([...rels.matchAll(/<Relationship\b[^>]*>/g)].map((m) => [m[0].match(/Id="([^"]+)"/)?.[1], m[0].match(/Target="([^"]+)"/)?.[1]]));
  const sharedXml = read("xl/sharedStrings.xml");
  const shared = sharedXml ? [...sharedXml.matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => textOf(m[1])) : [];

  return [...workbook.matchAll(/<sheet\b[^>]*>/g)].map((m, i) => {
    const name = decode(m[0].match(/name="([^"]*)"/)?.[1] ?? `Sheet${i + 1}`);
    const rid = m[0].match(/r:id="([^"]+)"/)?.[1];
    let path = (rid && target.get(rid)) || `worksheets/sheet${i + 1}.xml`;
    path = path.startsWith("/") ? path.slice(1) : `xl/${path.replace(/^\.\//, "")}`;
    const xml = read(path) ?? "";
    const rows: string[][] = [];
    for (const row of xml.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)) {
      const cells: string[] = [];
      for (const c of row[1].matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
        const attrs = c[1];
        const body = c[2] ?? "";
        const ref = attrs.match(/r="([^"]+)"/)?.[1];
        // A cell without a reference follows the previous one.
        const idx = ref ? colIndex(ref) : cells.length;
        const type = attrs.match(/t="([^"]+)"/)?.[1];
        const v = body.match(/<v>([\s\S]*?)<\/v>/)?.[1];
        const value = type === "s" ? shared[Number(v)] ?? "" : type === "inlineStr" ? textOf(body) : v !== undefined ? decode(v) : "";
        while (cells.length < idx) cells.push("");
        cells[idx] = value;
      }
      rows.push(cells);
    }
    return { name, rows };
  });
}
