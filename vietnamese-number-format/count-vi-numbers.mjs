#!/usr/bin/env node
// How published translations from English into Vietnamese write a number: "3,5 triệu" as Vietnamese does, or "3.5 triệu"
// as it stood in English; "12.000" or "12,000"; "5%" or "5 %"; "5 đô la", "5 USD" or "$5".
// Counts on both sides of public parallel corpora (OPUS, moses format: line n of <corpus>.en-vi.en and line n of
// <corpus>.en-vi.vi are one pair).
//   node count-vi-numbers.mjs <dir with one folder per corpus> > vietnamese-numbers.json
// No dependency, no network. Only counts leave this script: no line of a corpus is written out.
import { createHash } from "node:crypto";
import { createReadStream, readdirSync, statSync } from "node:fs";
import { createInterface } from "node:readline";
import { join } from "node:path";

const root = process.argv[2];
if (!root) { console.error("usage: count-vi-numbers.mjs <corpora dir>"); process.exit(2); }

/** Labels and messages of programs (hardly a number in them, and "$1" is a placeholder there, not a dollar), and a
    corpus in which two lines of three are the same in both languages: references and names nobody translated. */
const LEFT_OUT = new Set(["GNOME", "KDE4", "translatewiki", "Wikipedia"]);

// A decimal counts only when what follows (or a currency sign before it) says it is an amount: "3.5 million", "3.5%",
// "3.5 km", "$3.50". A version, a section or a time ("iOS 14.2", "section 4.1", "at 7.30") is none.
const DECIMAL = /(?<![\p{L}\d.,:/_-])([$€£])?(\d{1,3}(?:,\d{3})+|\d+)\.(\d{1,3})(?![\d,:/_]|\.\d|\p{L})/gu;
const SCALE = /^\s?-?(?:thousand|million|billion|trillion)\b/u;
const PERCENT = /^\s?-?(?:%|percent\b|per cent\b)/u;
const MEASURE = /^\s?-?(?:kilomet(?:er|re)s?|met(?:er|re)s?|centimet(?:er|re)s?|millimet(?:er|re)s?|miles?|feet|foot|inch(?:es)?|km|cm|mm|m|kg|kilograms?|grams?|g|mg|tons?|tonnes?|pounds?|lit(?:er|re)s?|gallons?|degrees?|hours?|minutes?|seconds?|years?|months?|weeks?|days?|times|points?|acres?|hectares?|square|cubic|GB|MB|TB|GHz|MHz|MW|GW|kW|volts?|watts?)\b/u;
const THOUSANDS = /(?<![\p{L}\d.,:/_-])[$€£]?(\d{1,3}(?:,\d{3})+)(?![\d:/_-]|[.,]\d|\p{L})/gu;
const DOLLARS = /(?<![\p{L}\d$])(?:US)?\$\s?\d[\d.,]*/gu;

/** What kind of amount a decimal is, by the sign before it and the word after it; null: perhaps no amount at all. */
const kindOf = (sign, after) => (SCALE.test(after) ? "scale" : PERCENT.test(after) ? "percent" : sign ? "money" : MEASURE.test(after) ? "measure" : null);

/** The number `s` standing alone, not as a part of a longer one. */
const alone = (s) => new RegExp(`(?<![\\d.,])${s.replaceAll(".", "\\.")}(?!\\d|[.,]\\d)`, "u");

/** "5 nghìn" for 5,000, "2 triệu" for 2,000,000, "1,5 triệu" for 1,500,000. */
const WORDS = [[1e3, "nghìn|ngàn"], [1e6, "triệu"], [1e9, "tỷ|tỉ"]];
const inWords = (plain, vi) => WORDS.some(([unit, word]) => {
  const n = String(Number(plain) / unit);
  return !/^0|\.\d{3}/.test(n) && new RegExp(`(?<![\\d.,])${n.replace(".", "[.,]")}\\s?(?:${word})`, "u").test(vi);
});

const three = () => ({ found: 0, comma: 0, point: 0, other: 0 });
const blank = () => ({
  pairs: 0,
  decimals: { ...three(), pointAndThreeDigits: 0, kinds: { scale: three(), percent: three(), money: three(), measure: three() } },
  thousands: { found: 0, dot: 0, comma: 0, noMark: 0, space: 0, word: 0, other: 0 },
  percent: { found: 0, closed: 0, spaced: 0 },
  dollars: { found: 0, dongla: 0, usd: 0, signBefore: 0, signAfter: 0, other: 0 },
});

function tally(c, en, vi) {
  c.pairs++;
  for (const m of en.matchAll(DECIMAL)) {
    const [whole, sign, int, frac] = m;
    const kind = kindOf(sign, en.slice(m.index + whole.length));
    if (!kind) continue;
    const plain = int.replaceAll(",", "");
    const way = [`${plain},${frac}`, `${int.replaceAll(",", ".")},${frac}`].some((x) => alone(x).test(vi)) ? "comma"
      : [`${plain}.${frac}`, `${int}.${frac}`].some((x) => alone(x).test(vi)) ? "point" : "other";
    for (const d of [c.decimals, c.decimals.kinds[kind]]) { d.found++; d[way]++; }
    if (way === "point" && frac.length === 3) c.decimals.pointAndThreeDigits++;
  }
  for (const [, int] of en.matchAll(THOUSANDS)) {
    const t = c.thousands;
    t.found++;
    const plain = int.replaceAll(",", "");
    if (alone(int.replaceAll(",", ".")).test(vi)) t.dot++;
    else if (alone(int).test(vi)) t.comma++;
    else if (alone(plain).test(vi)) t.noMark++;
    else if (alone(int.replaceAll(",", " ")).test(vi)) t.space++;
    else if (inWords(plain, vi)) t.word++;
    else t.other++;
  }
  for (const m of vi.matchAll(/\d(\s?)%/gu)) {
    c.percent.found++;
    c.percent[m[1] ? "spaced" : "closed"]++;
  }
  if ((en.match(DOLLARS) ?? []).length === 1) {
    const d = c.dollars;
    d.found++;
    if (/đô[ -]?la|đô(?!\p{L})/iu.test(vi)) d.dongla++;
    else if (/USD|US\$(?!\s?\d)/u.test(vi)) d.usd++;
    else if (/\$\s?\d/u.test(vi)) d.signBefore++;
    else if (/\d\s?\$/u.test(vi)) d.signAfter++;
    else d.other++;
  }
}

async function* lines(file) {
  for await (const raw of createInterface({ input: createReadStream(file, "utf8"), crlfDelay: Infinity })) yield raw;
}
const clean = (s) => s.normalize("NFC").replace(/[\s\u00a0]+/g, " ").trim();

const everywhere = new Set(); // a pair that two corpora share counts once in the total
const total = blank();
const corpora = {};
for (const name of readdirSync(root).sort()) {
  const dir = join(root, name);
  if (LEFT_OUT.has(name) || !statSync(dir).isDirectory()) continue;
  const files = readdirSync(dir);
  const [enFile, viFile] = [".en", ".vi"].map((x) => files.find((f) => f.endsWith(x)));
  if (!enFile || !viFile) continue;
  const c = blank();
  const seen = new Set();
  const other = lines(join(dir, viFile));
  for await (const rawEn of lines(join(dir, enFile))) {
    const en = clean(rawEn), vi = clean((await other.next()).value ?? "");
    if (!en || !vi || en === vi) continue; // the same on both sides: nobody translated it
    const key = createHash("sha1").update(`${en}\n${vi}`).digest("base64");
    if (seen.has(key)) continue;
    seen.add(key);
    tally(c, en, vi);
    if (!everywhere.has(key)) { everywhere.add(key); tally(total, en, vi); }
  }
  corpora[name] = c;
}
console.log(JSON.stringify({ measured: new Date().toISOString().slice(0, 10), unit: "amounts in the English line, by how the Vietnamese line of the same pair writes them; distinct pairs, once per corpus in `corpora`, once over all corpora in `total`", corpora, total }, null, 1));
