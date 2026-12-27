#!/usr/bin/env node
// Tells which placeholders, tags and keys a translation lost: runs your translations of the 100 strings of the FAS
// placeholder test set (https://faslocalize.com/data/placeholder-test-set) against the marks each string must keep.
//
//   node score-placeholders.mjs my-translations.json     {"braces-1": "Chào mừng {name} trở lại!", …}
//   node score-placeholders.mjs my-translations.csv      two columns: id, translation (the first line is the heading)
//   node score-placeholders.mjs --sample                 the broken Vietnamese column of the set, to see the report
//
// Works for any target language: it compares the marks, not the words. Needs placeholder-test-set.json in the same
// folder. No dependency, no network. Ends with code 1 when a mark is broken, so a build can stop on it.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const times = (text, piece) => text.split(piece).length - 1;

/** The marks of `row.keep` that `text` does not carry as often as the source does, in plain words. */
export function broken(row, text) {
  const out = [];
  for (const mark of new Set(row.keep)) {
    const need = times(row.keep.join("\u0000"), mark), have = times(text, mark);
    // a plural message may keep fewer forms than the English, so its marks have a least number instead of an exact one
    if (row.atLeast ? have < 1 : have !== need) out.push(have < need ? `${mark} is missing` : `${mark} stands there ${have} times instead of ${need}`);
  }
  // "%s … %d" without numbers takes its values in the order they stand in
  if (!out.length && row.inOrder) {
    const at = row.keep.map((mark) => text.indexOf(mark));
    if (at.some((x, i) => i && x < at[i - 1])) out.push(`${row.keep.join(" and ")} changed places`);
  }
  return out;
}

/** What many quick checks do: count the signs { } < > [ ] % in both texts and compare the numbers. */
export const signs = (text) => ["{", "}", "<", ">", "[", "]", "%"].map((s) => times(text, s)).join(" ");

const csv = (text) => {
  const rows = [[""]];
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i], row = rows.at(-1);
    if (quoted) { if (c !== '"') row[row.length - 1] += c; else if (text[i + 1] === '"') { row[row.length - 1] += '"'; i++; } else quoted = false; }
    else if (c === '"') quoted = true;
    else if (c === ",") row.push("");
    else if (c === "\n") rows.push([""]);
    else if (c !== "\r") row[row.length - 1] += c;
  }
  return rows.filter((r) => r.length > 1);
};

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const file = process.argv[2];
  if (!file) { console.error("usage: score-placeholders.mjs <translations.json | translations.csv | --sample>"); process.exit(2); }
  const { kinds, rows } = JSON.parse(readFileSync(new URL("placeholder-test-set.json", import.meta.url), "utf8"));
  const text = file === "--sample" ? "" : readFileSync(file, "utf8").replace(/^\uFEFF/, "");
  const mine = file === "--sample" ? Object.fromEntries(rows.map((r) => [r.id, r.wrong])) : /\.csv$/i.test(file) ? Object.fromEntries(csv(text).slice(1).map(([id, t]) => [id, t])) : JSON.parse(text);
  let kept = 0, read = 0;
  const perKind = new Map(kinds.map((k) => [k.id, [0, 0]]));
  for (const row of rows) {
    if (typeof mine[row.id] !== "string") continue;
    read++;
    const faults = broken(row, mine[row.id]);
    perKind.get(row.kind)[1]++;
    if (!faults.length) { kept++; perKind.get(row.kind)[0]++; } else console.log(`${row.id}\n  ${row.source}\n  ${mine[row.id]}\n  ${faults.join("; ")}`);
  }
  console.log("");
  for (const k of kinds) { const [ok, all] = perKind.get(k.id); if (all) console.log(`${`${ok} of ${all}`.padEnd(9)} ${k.name} (${k.sample})`); }
  console.log(`\n${kept} of ${read} strings kept every mark${read < rows.length ? `; ${rows.length - read} strings of the set had no translation` : ""}`);
  process.exitCode = kept < read ? 1 : 0;
}
