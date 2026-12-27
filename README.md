# Vietnamese translation data

Counts and test sets about Vietnamese in translated text, and the list prices of translation APIs, published by [FAS Localize](https://faslocalize.com).
Each set has a page that explains the question, the numbers, the method and what the set does not show.
Everything here was made on public corpora, on rows written for the purpose, or read from public price pages. Nothing comes from a customer's text.

| Set | What it is | Page |
|---|---|---|
| [`scale-word-pairs`](scale-word-pairs/) | 654 scale-word forms (thousand, million, lakh, 万, 억 …) in 50 source languages, each with a right and a wrong Vietnamese amount, plus 102 look-alike words | https://faslocalize.com/data/scale-word-pairs |
| [`vietnamese-dates`](vietnamese-dates/) | How published Vietnamese writes the day and the month of a date: with or without a leading zero. Counts on ten public English–Vietnamese corpora, and the script that made them | https://faslocalize.com/data/vietnamese-date-leading-zero |
| [`term-check-public-documents`](term-check-public-documents/) | A terminology check on 270 rows of three public US documents translated into Vietnamese: the 27 places where an agreed term was missing from the row, what stood there instead, and the one row that changed | https://faslocalize.com/data/term-check-public-documents |
| [`translation-api-prices`](translation-api-prices/) | List prices of six translation APIs (Google, DeepL, Microsoft, Amazon, Lara, FAS) in one unit, what a file costs, what each API sends back, and the page every line was read on | https://faslocalize.com/data/translation-api-prices |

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

## term-check-public-documents

Three public documents of the US government (bankruptcy law, patent applications, patient information; seven pages, 270 rows, 12,817 English words) were translated into Vietnamese by the FAS Vietnamese API on 2026-12-25. After translation, a check looked at every term the translation had settled on a Vietnamese name for and used at least twice, 136 terms, and listed the places where the English term stands in a row and its Vietnamese name does not.

- `term-check-public-documents.csv`: one row per place, 27 rows. Columns: `document`, `row` (row number in the document, from 1), `english_term`, `settled_vietnamese_name`, `in_the_row` (what the Vietnamese row has instead), `kind`, `sent_to_review` (`yes` or `no`), `outcome` (`changed` or `kept`), `source_row`, `vietnamese_row`, `vietnamese_row_before_the_change`.
- `term-check-public-documents.json`: the same places with the counts per document, the source pages and the date they were fetched.

`kind` is our reading of each place, by one reader:

- `short` (15): the row carries the agreed name in a shorter form, such as "bằng sáng chế" for "bằng độc quyền sáng chế".
- `other-name` (4): the row uses another Vietnamese name for the same thing.
- `reworded` (6): the sentence was rebuilt and the term is carried by other words.
- `other-sense` (2): the English words are used in another sense in that row.

Result: 27 places in 24 rows. 5 places went to a second review, 1 row was changed ("kế hoạch thanh toán" became "kế hoạch trả nợ" for "payment plan"). Three rows keep "huyết áp cao" where the agreed name is "tăng huyết áp": the review left them, and the file shows them as they are.

Limits: three documents, one run, one reader for the `kind` column. The count says what this check found in these rows, not how often translations change a term in general, and not whether the agreed name itself is the best one. The check only sees terms used at least twice.

Source pages (works of the US government, public domain in the United States): uscourts.gov "Chapter 7 - Bankruptcy Basics" and "Chapter 13 - Bankruptcy Basics"; uspto.gov "How to apply for a patent" and "Nonprovisional (Utility) Patent Application Filing Guide"; cancer.gov "Are Clinical Trials Safe?"; nhlbi.nih.gov "What Is Atrial Fibrillation?" and "High Blood Pressure: Treatment". The addresses are in the JSON file. Fetched on 2026-12-24. The Vietnamese rows are machine translations made for this count, not official translations of those agencies.

## translation-api-prices

List prices in US dollars before tax, read on each vendor's own page on 2026-12-27. 1,000 words are counted as 6,000 characters, spaces included.

- `translation-api-prices.csv`: one row per plan, 10 rows. Columns: `company`, `product`, `plan`, `usd_per_million_characters` (empty where a plan has no price per character), `monthly_fee_usd`, `characters_in_the_fee`, `free`, `usd_per_1000_words`, `source`, `read_on`.
- `translation-api-prices.json`: the same plans, plus `documents` (what each vendor asks for a whole file), `answers` (what each API sends back with a translation, and whether it says which lines need a person) and `counting` (what counts as a character). Every entry has the address it was read on.

`usd_per_1000_words`: where the monthly fee includes characters (DeepL, FAS) it is the fee divided by those characters, so it holds when they are used up, and a month with less text costs more per word. Everywhere else it is the price per character. Lara's monthly fee includes none and comes on top of it.

Limits: list prices only, without volume discounts, taxes or regional prices. DeepL shows different prices by country: these are the ones for the United States. Vendors change prices without notice, so follow the source before you decide. FAS is one of the six and sells the most expensive of them per word: its price includes the check of every line.

## Licence

The data files are under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/): reuse them with a link to the page of the set. The script is under the MIT licence. See [LICENSE.md](LICENSE.md).

Questions or a mistake in a row: open an issue, or write to business@faslocalize.com.
