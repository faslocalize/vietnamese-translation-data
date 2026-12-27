#!/usr/bin/env node
// Lists the numbers of a Vietnamese text that still look English: 3.5 triệu, 2.75%, $4.20, 1,250,000.
//   node find-english-numbers.mjs <file>
// Reads any text file (JSON, PO, CSV, plain text) and prints line, number and the Vietnamese way to write it.
// It asks, it does not decide: "1,234 kg" is also a right Vietnamese decimal, a little over one kilogram.
// No dependency. Exit code 1 when it found something.
import { readFileSync } from "node:fs";

// What makes a number with a point an amount: a unit, a currency or a scale word behind it, or a currency before it.
// Without one it may be a version, a chapter or an address, so "14.2" alone is left out.
const BEHIND = String.raw`(?:\s?(?:%|°[CF]|USD|EUR|VND|đô la|đồng|euro|nghìn|ngàn|triệu|tỷ|tỉ|kg|km|cm|mm|m²|m|gam|g|mg|lít|ml|l|inch|mét|kilômét|dặm|giờ|phút|giây|ngày|năm|điểm|sao|lần|độ|GB|MB|TB|mAh|kWh)(?![\p{L}\d])|/\d)`;
const BEFORE = String.raw`(?:US\$|\$|€|£|₫|USD |EUR )`;
// 1,250,000 and 1,234.56; 3.5 and 0.001; 98.765.40, where only one of the two marks was changed
const THOUSANDS = String.raw`[1-9]\d{0,2}(?:,\d{3})+(?:\.\d+)?`, DECIMAL = String.raw`(?:0\.\d+|\d+\.\d{1,2})`, HALF = String.raw`\d{1,3}(?:\.\d{3})+\.\d{1,2}`;
const FIND = new RegExp(String.raw`(?<![\d.,\p{L}])(?:${BEFORE}(?<a>${THOUSANDS}|${DECIMAL})|(?<b>${THOUSANDS})|(?<half>${HALF})|(?<c>${DECIMAL})(?=${BEHIND}|\s?(?:đến|–|-|và)\s?${DECIMAL}${BEHIND}))(?!\d|[.,]\d)`, "gu");

/** 1,234.5 -> 1.234,5 */
export const vietnamese = (number) => number.replace(/[.,]/g, (c) => (c === "." ? "," : "."));

/** The numbers of a text that look English: [{ at, number, instead }]. */
export const englishNumbers = (text) =>
  [...text.matchAll(FIND)].map((m) => {
    const { a, b, c, half } = m.groups;
    return { at: m.index, number: m[0], instead: half ? half.replace(/\.(\d+)$/, ",$1") : vietnamese(a ?? b ?? c) };
  });

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].replaceAll("\\", "/").split("/").pop())) {
  const file = process.argv[2];
  if (!file) { console.error("usage: node find-english-numbers.mjs <file>"); process.exit(2); }
  let found = 0;
  readFileSync(file, "utf8").split(/\r?\n/).forEach((line, i) => {
    for (const x of englishNumbers(line)) { found++; console.log(`${file}:${i + 1}: ${x.number} -> ${x.instead}`); }
  });
  console.log(`${found} ${found === 1 ? "number" : "numbers"} to look at`);
  process.exitCode = found ? 1 : 0;
}
