// Short tags for the Agents list: tell a set of names apart by the parts that differ.
// The rule's answer key is ../../tests/shorten.test.mjs (run: node --test 'agents-sidebar/tests/*.test.mjs').

// A MAC is six hex pairs joined by ":" or "-", and it must not run into a seventh pair:
// in "lab-01:23:45:67:89:AB" the "ab" of "lab" must not take the first pair's place.
const MAC = /[0-9a-fA-F]{2}(?:[:-][0-9a-fA-F]{2}){5}(?![0-9a-fA-F]|[:-][0-9a-fA-F])/g;
const replaceMacs = s => s.replace(MAC, m => m.replace(/[:-]/g, ""));

// Tokens are the runs between the separators -, _, ., /, space and :.
const tokenRuns = s => {
  const out = [];
  const re = /[^-_.\/ :]+/g;
  let m;
  while ((m = re.exec(s))) out.push(m);
  return out;
};

// A code is a token of 6+ hex characters with a digit, or of 5+ digits only. Never split.
const isCode = t => (/^[0-9a-fA-F]{6,}$/.test(t) && /[0-9]/.test(t)) || /^[0-9]{5,}$/.test(t);
const codeSpans = s => tokenRuns(s).filter(m => isCode(m[0])).map(m => [m.index, m.index + m[0].length]);

const isDigit = c => c >= "0" && c <= "9";
const isLower = c => c >= "a" && c <= "z";
const isUpper = c => c >= "A" && c <= "Z";
const isLetter = c => isLower(c) || isUpper(c);

// Cut what all names share. A cut that would end inside a code moves out of it: back to the
// code's start for a prefix, up to its end for a suffix. The cut happens only when 3+
// characters come off and every name keeps 3+; a shorter common run stays (no second try).
const sharedPrefix = names => {
  let i = 0;
  const n = Math.min(...names.map(s => s.length));
  while (i < n && names.every(s => s[i] === names[0][i])) i++;
  return i;
};
const sharedSuffix = names => {
  let i = 0;
  const n = Math.min(...names.map(s => s.length));
  while (i < n && names.every(s => s[s.length - 1 - i] === names[0][names[0].length - 1 - i])) i++;
  return i;
};

const cutPrefix = names => {
  let cut = sharedPrefix(names);
  for (const s of names) for (const [a, b] of codeSpans(s)) if (a < cut && cut < b) cut = Math.min(cut, a);
  return cut >= 3 && names.every(s => s.length - cut >= 3) ? names.map(s => s.slice(cut)) : names;
};

const cutSuffix = names => {
  let suf = sharedSuffix(names);
  for (const s of names) for (const [a, b] of codeSpans(s)) {
    const start = s.length - suf;
    if (a < start && start < b) suf = Math.min(suf, s.length - b);
  }
  return suf >= 3 && names.every(s => s.length - suf >= 3) ? names.map(s => s.slice(0, s.length - suf)) : names;
};

// Split a token at letter/digit changes and at lowercase->Uppercase changes, then glue each
// piece under 3 characters to a neighbour: the next piece, or the previous one when last.
// A token that never splits (like "nt") stays one part, however short.
const pieces = t => {
  const out = [];
  let start = 0;
  for (let i = 1; i < t.length; i++) {
    const a = t[i - 1], b = t[i];
    if ((isLetter(a) && isDigit(b)) || (isDigit(a) && isLetter(b)) || (isLower(a) && isUpper(b))) {
      out.push(t.slice(start, i));
      start = i;
    }
  }
  out.push(t.slice(start));
  return out;
};

const mergeShort = ps => {
  while (ps.length > 1) {
    const i = ps.findIndex(p => p.length < 3);
    if (i < 0) break;
    if (i === ps.length - 1) ps.splice(i - 1, 2, ps[i - 1] + ps[i]);
    else ps.splice(i, 2, ps[i] + ps[i + 1]);
  }
  return ps;
};

// A code token is one part; a plain token gives its split pieces as parts.
const partsOf = name => {
  const parts = [];
  for (const m of tokenRuns(name)) {
    const t = m[0];
    if (isCode(t)) { parts.push({ text: t, code: true }); continue; }
    for (const p of mergeShort(pieces(t))) parts.push({ text: p, code: false });
  }
  return parts;
};

// A code shows its shortest suffix of 3+ characters that no code of another name ends with.
const codeSuffix = (code, others) => {
  for (let len = 3; len <= code.length; len++) {
    const suf = code.slice(code.length - len);
    if (!others.some(o => o.endsWith(suf))) return "…" + suf;
  }
  return "…" + code; // no shorter end is unique; show all of it
};

// A long part shows its shortest prefix of 3+ characters that no part of another name starts with.
const partPrefix = (part, others) => {
  for (let len = 3; len <= part.length; len++) {
    const pre = part.slice(0, len);
    if (!others.some(o => o.startsWith(pre))) return pre;
  }
  return part;
};

// `max`: the longest whole part a tag keeps (8 for spaces, 4 for machines).
export function shorten(names, max = 8) {
  const out = new Map();
  if (names.length === 0) return out;
  if (names.length === 1) { out.set(names[0], ""); return out; } // a set of one tells nothing apart
  let work = names.map(replaceMacs); // 1. MACs become their 12 hex characters
  work = cutPrefix(work); // 0'. cut the prefix all names share
  work = cutSuffix(work); // 0'. then the suffix, on what is left
  const parts = work.map(partsOf); // 2-3. tokens, codes, split and glued parts
  const sets = parts.map(list => new Set(list.map(p => p.text)));
  const kept = parts.map(list => list.filter(p => !sets.every(s => s.has(p.text)))); // 5. drop parts every name has
  names.forEach((name, i) => {
    const otherParts = [], otherCodes = [];
    kept.forEach((list, j) => {
      if (j === i) return;
      for (const p of list) (p.code ? otherCodes : otherParts).push(p.text);
    });
    const unique = kept[i].filter(p => otherParts.indexOf(p.text) < 0 && otherCodes.indexOf(p.text) < 0);
    const code = unique.filter(p => p.code)[0];
    if (code) { out.set(name, codeSuffix(code.text, otherCodes)); return; } // 6. a unique code: its unique end
    if (unique.length) {
      const longest = unique.reduce((a, b) => (b.text.length > a.text.length ? b : a));
      if (longest.text.length <= max) { out.set(name, longest.text); return; }
      if (unique[0].text.length <= max) { out.set(name, unique[0].text); return; }
      out.set(name, partPrefix(unique[0].text, otherParts.concat(otherCodes))); // 6. a long first part: its unique start
      return;
    }
    const list = parts[i]; // no unique part: the last part from before the drop
    out.set(name, list.length ? list[list.length - 1].text : "");
  });
  return out; // 7. the input's case is kept all the way through
}
