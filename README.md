# Vietnamese translation data

Counts and test sets about Vietnamese in translated text, published by [FAS Localize](https://faslocalize.com).
Each set has a page that explains the question, the numbers, the method and what the set does not show.
Everything here was made on public corpora or on rows written for the purpose. Nothing comes from a customer's text.

| Set | What it is | Page |
|---|---|---|
| [`scale-word-pairs`](scale-word-pairs/) | 654 scale-word forms (thousand, million, lakh, 万, 억 …) in 50 source languages, each with a right and a wrong Vietnamese amount, plus 102 look-alike words | https://faslocalize.com/data/scale-word-pairs |
| [`vietnamese-dates`](vietnamese-dates/) | How published Vietnamese writes the day and the month of a date: with or without a leading zero. Counts on ten public English–Vietnamese corpora, and the script that made them | https://faslocalize.com/data/vietnamese-date-leading-zero |

## scale-word-pairs

A test set for checks that compare the numbers of a source text and its translation.

- `scale-word-pairs.csv`: one row per word form. Columns: `lang`, `word`, `power` (power of ten), `source` (the numeral 5 with the word), `right` (a right Vietnamese amount), `wrong` (a wrong one that keeps the digit), and the verdict columns described below.
- `scale-word-pairs.json`: the same rows with the counts per language and per power of ten, and the look-alike words (words that begin like a scale word and are none, such as "millionnaires").

Why it exists: every wrong amount in the set keeps the digits of the source, so a check that compares digits passes all 654 of them. The same check reports 73 right amounts as errors, because amounts in lakh, crore, 万 or 억 must change their digits in Vietnamese.

Verdict columns:

- `digit_check_on_right`, `digit_check_on_wrong` (in the JSON: `digitCheckOnRight`, `digitCheckOnWrong`): what a comparison of digit runs says (`pass` or `flag`).
- `fas_check_on_right`, `fas_check_on_wrong` (in the JSON: `fasCheckOnRight`, `fasCheckOnWrong`): what the amount check of the FAS Vietnamese API said on 2026-12-26 (`flag` = reported as an error, `silent` = nothing reported). It flags 591 of the wrong amounts and none of the right ones, and is silent on 63 short forms that also mean something else, such as "5 M". A later release may differ.

Limits: the rows are single word forms behind the numeral 5, not sentences. The set says what a check can and cannot see, not how often translations get a scale word wrong. Each row gives one right Vietnamese amount; others are right too ("5.000" for "5 nghìn", "ngàn" for "nghìn", "tỉ" for "tỷ").

The word forms come from the compact number formats of the Unicode CLDR locale data, with inflected forms and usual abbreviations added by hand.

## vietnamese-dates

- `vietnamese-dates.json`: the counts, corpus by corpus and in total (a line that two corpora share is counted once in the total).
- `count-vi-dates.mjs`: the counting script. Node.js 20 or later, no dependency, no network.

Result on 2026-12-25: 1,137,712 distinct Vietnamese lines hold 62,030 dates written out with "ngày" and "tháng". 18,769 of 19,026 days under 10 and 46,451 of 46,663 months under 10 carry no leading zero.

To run the count again, download the Vietnamese side of the corpora from [OPUS](https://opus.nlpl.eu/) (moses format), one folder per corpus, and run:

```
node vietnamese-dates/count-vi-dates.mjs <folder with one folder per corpus> > vietnamese-dates.json
```

Corpora and versions used: ALT v20191206, ELRC-wikipedia_health v1, ELRC_2922 v1, GNOME v1, KDE4 v2, TED2020 v1, Tatoeba v2026-07-08, Wikipedia v1.0, translatewiki v2026-07-01, wikimedia v20260327. The corpora themselves are not in this repository; each keeps its own licence.

Limits: one corpus (wikimedia, translated encyclopedia articles) holds 60,507 of the dates, and all ten corpora are translations from English. The count says what writers do, not what a style guide asks for: a document that follows Decree 30/2020/NĐ-CP writes the zero in its date line.

## Licence

The data files are under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/): reuse them with a link to the page of the set. The script is under the MIT licence. See [LICENSE.md](LICENSE.md).

Questions or a mistake in a row: open an issue, or write to business@faslocalize.com.
