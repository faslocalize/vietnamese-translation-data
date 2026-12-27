#!/usr/bin/env node
// How open-source programs say "Save", "Settings" or "Sign in" in Vietnamese. Reads the English and Vietnamese texts
// that the projects of ui-words-sources.json publish, and gives every project one vote for every word: the form it
// uses most. A form that two projects or more use comes with their names, so it can be checked at its source.
//   node count-ui-words.mjs <folder for the downloaded files> > vietnamese-interface-words.json
// Downloads a file only when the folder does not hold it yet. No dependency. Only the words of the list below, single
// labels, and counts leave this script.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { join } from "node:path";

const dir = process.argv[2];
if (!dir) { console.error("usage: count-ui-words.mjs <folder for the downloaded files>"); process.exit(2); }
mkdirSync(dir, { recursive: true });
const { projects } = JSON.parse(readFileSync(new URL("ui-words-sources.json", import.meta.url), "utf8"));

/** A word is listed when at least this many projects translate it. */
const ENOUGH = 8;

const WORDS = {
  "Buttons and actions": "Save|Save changes|Save as|Cancel|Close|OK|Yes|No|Apply|Confirm|Submit|Continue|Next|Previous|Back|Finish|Done|Skip|Edit|Add|New|Create|Delete|Remove|Clear|Undo|Redo|Cut|Copy|Paste|Select|Select all|Search|Find|Replace|Filter|Sort|Sort by|Refresh|Reload|Reset|Retry|Try again|Update|Upgrade|Install|Uninstall|Enable|Disable|Open|Print|Import|Export|Download|Upload|Share|Send|Reply|Forward|Rename|Move|Show|Hide|View|Preview|Show more|Learn more|Read more|Play|Pause|Stop|Start|Record|Restart|Shut down|Connect|Disconnect|Archive|Restore|Block|Unblock|Mute|Unmute|Follow|Unfollow|Report|Zoom in|Zoom out|Accept|Decline|Reject|Approve|Allow|Deny|Ignore|Dismiss|Exit|Quit|Leave|Join|Copy link|Expand|Collapse",
  "Account and sign-in": "Account|Profile|Username|User name|Password|New password|Confirm password|Current password|Change password|Forgot password|Sign in|Log in|Login|Sign out|Log out|Logout|Sign up|Register|Create account|Delete account|Email|Email address|Phone number|First name|Last name|Full name|Name|Address|Website|Language|Security|Privacy|Privacy policy|Terms of service|Two-factor authentication|Administrator|Administrators|User|Users|Member|Members|Group|Groups|Role|Roles|Permissions|Guest|Avatar|Profile picture",
  "Parts of an app": "Home|Menu|Settings|Preferences|Options|Tools|Help|About|Support|Feedback|Dashboard|General|Advanced|Appearance|Theme|Notifications|Messages|Inbox|Drafts|Trash|Spam|Favorites|Bookmarks|History|Recent|Library|Contacts|Calendar|Statistics|Overview|Details|Documentation|Keyboard shortcuts|Window|Tab|Tabs|Toolbar|Sidebar|Status bar|Full screen|Fullscreen|Plugins|Extensions",
  "Files and content": "File|Files|Folder|New folder|Document|Documents|Image|Images|Photo|Photos|Picture|Pictures|Video|Videos|Audio|Music|Link|Page|Pages|Title|Subject|Description|Comment|Comments|Message|Attachment|Attachments|Tag|Tags|Category|Categories|List|Table|Text|Font|Size|Color|Colour|Width|Height|Type|Content|Location|Version|Date|Time|Author|Notes|Template|Templates|License|Quality|Speed|Duration|Left|Right|Top|Bottom|Center|Format|Properties",
  "States and choices": "On|Off|Enabled|Disabled|Active|Inactive|Online|Offline|Loading|Saving|Error|Warning|Success|Failed|Unknown|None|All|Other|Default|Custom|Public|Private|Automatic|Manual|Required|Optional|Pending|Completed|In progress|Expired|Read|Unread|Available|Unavailable|Connected|Disconnected|Low|Medium|High|Normal|Dark|Light|Never|Always|Untitled|Status|State",
  "Time": "Today|Yesterday|Tomorrow|Now|Day|Week|Month|Year|Hour|Minute|Second|Days|Hours|Minutes|Seconds|Monday|Sunday|January",
};

// ── the seven file formats ──────────────────────────────────────────────────────────────────────────────────────────
const entities = (s) => s.replace(/&(?:#(\d+)|#x([0-9a-f]+)|(lt|gt|amp|quot|apos|nbsp));/gi, (_, d, x, n) => (d ? String.fromCodePoint(+d) : x ? String.fromCodePoint(parseInt(x, 16)) : { lt: "<", gt: ">", amp: "&", quot: '"', apos: "'", nbsp: "\u00a0" }[n.toLowerCase()]));

/** PO: [English, Vietnamese] of every translated entry; fuzzy, obsolete and plural entries are left out. */
function po(text) {
  const out = [], plain = (s) => s.replace(/\\n/g, "\n").replace(/\\(.)/g, "$1");
  let e = {}, field = "";
  const whole = () => Object.keys(e).some((k) => k.startsWith("msgstr"));
  const push = () => { if (e.msgid && e.msgstr && !e.skip) out.push([plain(e.msgid), plain(e.msgstr)]); e = {}; field = ""; };
  for (const line of text.split(/\r?\n/)) {
    if (line.startsWith("#")) { if (whole()) push(); if (/^#,.*\bfuzzy\b/.test(line)) e.skip = true; continue; }
    const m = line.match(/^(msgctxt|msgid_plural|msgid|msgstr(?:\[\d+\])?) "(.*)"$/), more = line.match(/^"(.*)"$/);
    if (m) {
      if (/^msg(ctxt|id)$/.test(m[1]) && whole()) push();
      if (m[1] === "msgid_plural") e.skip = true;
      e[(field = m[1])] = m[2];
    } else if (more && field) e[field] += more[1];
  }
  push();
  return out;
}
const android = (text) => new Map([...text.matchAll(/<string\s[^>]*?name="([^"]+)"[^>]*>([\s\S]*?)<\/string>/g)].map(([, k, v]) => [k, entities(v.replace(/<[^>]+>/g, "")).replace(/\\n/g, " ").replace(/\\(['"@?\\])/g, "$1").replace(/^"([\s\S]*)"$/, "$1")]));
function fluent(text) {
  const out = new Map();
  let id = "";
  for (const line of text.split(/\r?\n/)) {
    const top = line.match(/^(-?[\w-]+)\s*=\s*(.*)$/), part = line.match(/^\s+\.([\w-]+)\s*=\s*(.*)$/);
    if (top) { id = top[1]; if (top[2]) out.set(id, top[2]); } else if (part && id) out.set(`${id}.${part[1]}`, part[2]);
  }
  return out;
}
function json(text) {
  const out = new Map();
  const walk = (x, path) => {
    for (const [k, value] of Object.entries(x)) {
      const v = value?.defaultMessage ?? value;
      if (typeof v === "string") out.set(`${path}.${k}`, v); else if (v && typeof v === "object") walk(v, `${path}.${k}`);
    }
  };
  walk(JSON.parse(text), "");
  return out;
}
/** Language files of Rails: "key: value" by indentation; the first level is the name of the language. */
function yaml(text) {
  const out = new Map(), path = [];
  for (const line of text.split(/\r?\n/)) {
    const m = line.match(/^( *)(?:"([^"]+)"|'([^']+)'|([\w.?!-]+)):(?: +(.*))?$/);
    if (!m) continue;
    const depth = m[1].length / 2, key = m[2] ?? m[3] ?? m[4];
    path.length = depth;
    path[depth] = key;
    const v = (m[5] ?? "").trim();
    if (v && !/^[|>&*]/.test(v)) out.set(path.slice(1).join("."), /^"/.test(v) ? v.replace(/^"|"$/g, "").replace(/\\(.)/g, "$1") : v.replace(/^'|'$/g, "").replace(/''/g, "'"));
  }
  return out;
}
const ini = (text) => new Map([...text.matchAll(/^([\w.]+)="(.*)"\r?$/gm)].map(([, k, v]) => [k, v]));
const qt = (text) => [...text.matchAll(/<message[^>]*>([\s\S]*?)<\/message>/g)].flatMap(([, m]) => {
  const s = m.match(/<source>([\s\S]*?)<\/source>/), t = m.match(/<translation>([\s\S]*?)<\/translation>/);
  return s && t && !t[1].includes("<numerusform") ? [[entities(s[1]), entities(t[1])]] : [];
});
const byKey = (read) => (en, vi) => { const a = read(en), b = read(vi); return [...b].flatMap(([k, v]) => (a.has(k) ? [[a.get(k), v]] : [])); };
const READ = {
  po: (x) => po(x), qt: (x) => qt(x),
  nextcloud: (x) => Object.entries(JSON.parse(x).translations), map: (x) => Object.entries(JSON.parse(x)),
  android: byKey(android), fluent: byKey(fluent), json: byKey(json), yaml: byKey(yaml), ini: byKey(ini),
};

// ── labels ──────────────────────────────────────────────────────────────────────────────────────────────────────────
/** A label without its keyboard mark ("&Save", "Lưu (&S)"), its dots or its colon. */
const label = (s) => s.normalize("NFC").replace(/\s*\([_&~]\p{L}\)/gu, "").replace(/[_&~](?=\p{L})/gu, "").replace(/[\s\u00a0]+/g, " ").replace(/\s*(?:…|\.{3}|[:?.!])$/u, "").trim();
/** "xoá" and "xóa" are one word: the mark on the first vowel, as most dictionaries print it. */
const NEW_MARKS = { oá: "óa", oà: "òa", oả: "ỏa", oã: "õa", oạ: "ọa", oé: "óe", oè: "òe", oẻ: "ỏe", oẽ: "õe", oẹ: "ọe", uý: "úy", uỳ: "ùy", uỷ: "ủy", uỹ: "ũy", uỵ: "ụy" };
const NEW = new RegExp(`(?<!q)(${Object.keys(NEW_MARKS).join("|")})(?!\\p{L})`, "giu");
const OLD = new RegExp(`(?<!q)(${Object.values(NEW_MARKS).join("|")})(?!\\p{L})`, "giu");
const keyOf = (vi) => vi.toLowerCase().replace(NEW, (m) => NEW_MARKS[m]);
const most = (map) => [...map].sort((a, b) => b[1] - a[1])[0][0];
const add = (map, k, by = 1) => map.set(k, (map.get(k) ?? 0) + by);

async function text(path) {
  const url = /^https:/.test(path) ? path : `https://raw.githubusercontent.com/${path}`;
  const file = join(dir, `${createHash("sha1").update(url).digest("hex").slice(0, 16)}.txt`);
  if (!existsSync(file)) {
    const r = await fetch(url, { headers: { "user-agent": "Mozilla/5.0 (word count)" } });
    if (!r.ok) throw new Error(`${r.status} ${url}`);
    writeFileSync(file, await r.text());
  }
  return readFileSync(file, "utf8");
}

const read = new Map(); // project -> its pairs
for (const p of projects) for (const files of p.files) {
  try {
    const texts = [];
    for (const f of files) texts.push(await text(f));
    read.set(p.name, [...(read.get(p.name) ?? []), ...READ[p.kind](...texts)]);
  } catch (e) { console.error(`${p.name}: ${e.message}`); }
}

const wanted = new Map(Object.entries(WORDS).flatMap(([group, list]) => list.split("|").map((en) => [en.toLowerCase(), { en, group }])));
const votes = new Map([...wanted.keys()].map((k) => [k, new Map()])); // word -> form -> { spelled, by }
const about = [];
for (const [name, pairs] of read) {
  const forms = new Map(); // word -> form -> { n, spelled }
  const marks = { first: 0, second: 0 }, capitals = { sentence: 0, title: 0 };
  let strings = 0;
  for (const [rawEn, rawVi] of pairs) {
    if (!rawEn || typeof rawVi !== "string" || !rawVi) continue;
    const en = label(rawEn), vi = label(rawVi);
    if (!en || !vi) continue;
    if (en.toLowerCase() !== vi.toLowerCase()) strings++;
    marks.first += (vi.match(OLD) ?? []).length;
    marks.second += (vi.match(NEW) ?? []).length;
    const parts = vi.split(" ");
    if (parts.length >= 2 && parts.length <= 4 && parts.every((x) => /^\p{L}+$/u.test(x)) && /^\p{Lu}/u.test(vi) && en.toLowerCase() !== vi.toLowerCase()) capitals[parts.every((x) => /^\p{Lu}/u.test(x)) ? "title" : "sentence"]++;
    const k = en.toLowerCase();
    // a comma the English does not have: a list of search words, not a label
    if (!wanted.has(k) || /[%{}<>$\n,]/.test(vi) || vi.length > 40) continue;
    const mine = forms.get(k) ?? forms.set(k, new Map()).get(k);
    const f = mine.get(keyOf(vi)) ?? mine.set(keyOf(vi), { n: 0, spelled: new Map() }).get(keyOf(vi));
    f.n++;
    add(f.spelled, vi[0].toUpperCase() + vi.slice(1));
  }
  for (const [k, mine] of forms) {
    const [form, { spelled }] = [...mine].sort((a, b) => b[1].n - a[1].n)[0];
    const all = votes.get(k);
    const f = all.get(form) ?? all.set(form, { spelled: new Map(), by: [] }).get(form);
    f.by.push(name);
    add(f.spelled, most(spelled));
  }
  const p = projects.find((x) => x.name === name);
  about.push({ name, url: p.url, licence: p.licence, strings, toneMark: marks, capitals });
}

const words = [...votes].flatMap(([k, forms]) => {
  const n = [...forms.values()].reduce((s, f) => s + f.by.length, 0);
  if (n < ENOUGH) return [];
  const list = [...forms.entries()]
    .map(([form, f]) => ({ vi: most(f.spelled), projects: f.by.length, ...(form === k ? { sameAsEnglish: true } : {}), ...(f.by.length > 1 ? { by: f.by.sort((a, b) => a.localeCompare(b)) } : {}) }))
    .sort((a, b) => b.projects - a.projects || a.vi.localeCompare(b.vi, "vi"));
  return [{ en: wanted.get(k).en, group: wanted.get(k).group, projects: n, forms: list }];
});
console.log(JSON.stringify({ measured: new Date().toISOString().slice(0, 10), unit: `words that at least ${ENOUGH} projects translate; one vote per project and word, for the form it uses most`, projects: about.sort((a, b) => a.name.localeCompare(b.name)), words }, null, 1));
