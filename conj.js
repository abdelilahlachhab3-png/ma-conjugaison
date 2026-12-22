// Moteur de conjugaison FR / EN — logique pure, sans DOM (testée dans tools/test.mjs).

export const norm = s => s.toLowerCase().replace(/œ/g, 'oe').replace(/æ/g, 'ae')
  .normalize('NFD').replace(/[\u0300-\u036f\u0640\u064b-\u065f\u0670]/g, '').replace(/ى/g, 'ي').replace(/’/g, "'").trim();

/* ---------- Français ---------- */

// Ordre des temps simples dans les modèles (tools/build.mjs utilise la même constante).
export const FR_KEYS = ['P', 'I', 'J', 'F', 'C', 'S', 'T', 'Y', 'G', 'K'];
const PRON = ['je', 'tu', 'il/elle', 'nous', 'vous', 'ils/elles'];
const REFL = ['me', 'te', 'se', 'nous', 'vous', 'se'];
const VOWEL = /^[aeiouyhàâäéèêëîïôöùûüœæ]/i;

const AVOIR = {
  P: ['ai', 'as', 'a', 'avons', 'avez', 'ont'], I: ['avais', 'avais', 'avait', 'avions', 'aviez', 'avaient'],
  J: ['eus', 'eus', 'eut', 'eûmes', 'eûtes', 'eurent'], F: ['aurai', 'auras', 'aura', 'aurons', 'aurez', 'auront'],
  C: ['aurais', 'aurais', 'aurait', 'aurions', 'auriez', 'auraient'], S: ['aie', 'aies', 'ait', 'ayons', 'ayez', 'aient'],
  T: ['eusse', 'eusses', 'eût', 'eussions', 'eussiez', 'eussent'], Y: [null, 'aie', null, 'ayons', 'ayez', null], G: 'ayant', W: 'avoir',
};
const ETRE = {
  P: ['suis', 'es', 'est', 'sommes', 'êtes', 'sont'], I: ['étais', 'étais', 'était', 'étions', 'étiez', 'étaient'],
  J: ['fus', 'fus', 'fut', 'fûmes', 'fûtes', 'furent'], F: ['serai', 'seras', 'sera', 'serons', 'serez', 'seront'],
  C: ['serais', 'serais', 'serait', 'serions', 'seriez', 'seraient'], S: ['sois', 'sois', 'soit', 'soyons', 'soyez', 'soient'],
  T: ['fusse', 'fusses', 'fût', 'fussions', 'fussiez', 'fussent'], Y: [null, 'sois', null, 'soyons', 'soyez', null], G: 'étant', W: 'être',
};

const FR_LAYOUT = [
  ['Indicatif', [['Présent', 'P'], ['Passé composé', 'P', 1], ['Imparfait', 'I'], ['Plus-que-parfait', 'I', 1],
    ['Passé simple', 'J'], ['Passé antérieur', 'J', 1], ['Futur simple', 'F'], ['Futur antérieur', 'F', 1]]],
  ['Conditionnel', [['Présent', 'C'], ['Passé', 'C', 1]]],
  ['Subjonctif', [['Présent', 'S'], ['Passé', 'S', 1], ['Imparfait', 'T'], ['Plus-que-parfait', 'T', 1]]],
  ['Impératif', [['Présent', 'Y'], ['Passé', 'Y', 1]]],
];

/** Formes simples : { P:[6], …, G:[1], K:[ms,mp,fs,fp] } ; null = forme inexistante. */
export function frSimple(v, templates) {
  const stem = v.inf.slice(0, v.stem), out = {};
  templates[v.tpl].forEach((list, i) => {
    out[FR_KEYS[i]] = list.map(e => (e === null ? null : stem + e));
  });
  return out;
}

const elides = (word, aspire) => VOWEL.test(word) && !(aspire && /^h/i.test(word)) && !/^(y[aeo]|ouis|ululer)/i.test(word);

/**
 * Conjugaison complète. opts : { refl: forme pronominale, aux: 'avoir' | 'être' }
 * Renvoie [{ mood, tenses: [{ name, rows: [{ pre, form }] }] }]
 */
export function conjugateFr(v, templates, opts = {}) {
  const f = frSimple(v, templates), refl = !!opts.refl;
  const useEtre = refl || (opts.aux || (v.aux === 'e' ? 'être' : 'avoir')) === 'être';
  const aux = useEtre ? ETRE : AVOIR;
  const [ms, mp, fs, fp] = f.K;
  const pp = i => {
    if (!ms) return null;
    if (!useEtre || v.ppInv) return ms;
    const plural = i > 2;
    const a = plural ? (mp || ms) : ms, b = plural ? (fp || fs) : fs;
    return b && b !== a ? `${a}/${b}` : a;
  };
  const el = w => elides(w, v.asp);
  const moods = FR_LAYOUT.map(([mood, tenses]) => ({
    mood,
    tenses: tenses.map(([name, key, comp]) => {
      const rows = [];
      for (let i = 0; i < 6; i++) {
        const simple = f[key][i];
        let form = simple, first = simple;
        if (comp) {
          const p = pp(i);
          // Un verbe impersonnel ou défectif garde les personnes attestées au temps simple de l'indicatif.
          const ok = p && aux[key][i] && (key === 'Y' ? f.Y[i] : (f.P[i] || f.I[i] || f.F[i] || noSimple(f)));
          form = ok ? `${aux[key][i]} ${p}` : null;
          first = ok ? aux[key][i] : null;
        }
        if (key === 'Y') {
          if (![1, 3, 4].includes(i)) continue;
          if (refl && form) { if (comp) form = null; else form += ['', '-toi', '', '-nous', '-vous'][i]; }
          rows.push({ pre: '', form });
          continue;
        }
        if (!form) { rows.push({ pre: PRON[i] + ' ', form: null }); continue; }
        // L'auxiliaire commence par a/e/ê : jamais de h aspiré.
        const e = comp ? VOWEL.test(first) : el(first);
        let pre = PRON[i];
        if (refl) {
          pre += ' ' + (e && [0, 1, 2, 5].includes(i) ? REFL[i][0] + "'" : REFL[i] + ' ');
        } else pre = i === 0 && e ? "j'" : pre + ' ';
        if (mood === 'Subjonctif') pre = (/^[ie]/.test(pre) ? "qu'" : 'que ') + pre;
        rows.push({ pre, form });
      }
      return { name, rows: rows.every(r => !r.form) ? [] : rows };
    }).filter(t => t.rows.length),
  })).filter(m => m.tenses.length);

  const se = w => (refl ? (el(w) ? "s'" : 'se ') : '');
  const first = pp(0);
  const imp = [
    { name: 'Infinitif présent', rows: [{ pre: se(v.inf), form: v.inf }] },
    first && { name: 'Infinitif passé', rows: [{ pre: refl ? "s'" : '', form: `${aux.W} ${first}` }] },
    f.G[0] && { name: 'Participe présent', rows: [{ pre: se(f.G[0]), form: f.G[0] }] },
    f.G[0] && { name: 'Gérondif', rows: [{ pre: 'en ' + se(f.G[0]), form: f.G[0] }] },
    ms && { name: 'Participe passé', rows: [{ pre: '', form: [...new Set([ms, fs, mp, fp].filter(Boolean))].join(', ') }] },
  ].filter(Boolean);
  moods.push({ mood: 'Formes impersonnelles', tenses: imp });
  return moods;
}
const noSimple = f => ['P', 'I', 'F'].every(k => f[k].every(x => !x));

export function frInfinitive(v, refl) {
  return (refl ? (elides(v.inf, v.asp) ? "s'" : 'se ') : '') + v.inf;
}

export function frGroup(v, templates) {
  if (v.inf === 'aller') return 3;
  if (/er$/.test(v.inf)) return 1;
  const g = frSimple(v, templates).G[0];
  return /[iï]r$/.test(v.inf) && g && /[iï]ssant$/.test(g) ? 2 : 3;
}

/* ---------- Anglais ---------- */

const EPRON = ['I', 'you', 'he/she/it', 'we', 'you', 'they'];
const same = x => Array(6).fill(x);
const HAVE = ['have', 'have', 'has', 'have', 'have', 'have'];
const AM = ['am', 'are', 'is', 'are', 'are', 'are'];
const WAS = ['was', 'were', 'was', 'were', 'were', 'were'];

/** Consonne finale doublée, e muet, y → i : formes régulières. `dbl` force le doublement. */
export function enRegular(base, dbl) {
  const sp = base.split(' '), w = sp[0], rest = sp.length > 1 ? ' ' + sp.slice(1).join(' ') : '';
  const s3 = /(s|x|z|ch|sh|[^aeiou]o)$/.test(w) ? w + 'es' : /[^aeiou]y$/.test(w) ? w.slice(0, -1) + 'ies' : w + 's';
  const d = dbl ? w + (w.endsWith('c') ? 'k' : w.slice(-1)) : w;
  const past = dbl ? d + 'ed' : /e$/.test(w) ? w + 'd' : /[^aeiou]y$/.test(w) ? w.slice(0, -1) + 'ied' : w + 'ed';
  const ger = dbl ? d + 'ing' : /ie$/.test(w) ? w.slice(0, -2) + 'ying'
    : /[^eoy]e$/.test(w) && w.length > 2 ? w.slice(0, -1) + 'ing' : w + 'ing';
  return [past, past, ger, s3].map(x => x + rest);
}

export function conjugateEn(v) {
  const { inf, past, pp, ger, s3 } = v;
  const be = inf === 'be';
  const T = (name, forms) => ({ name, rows: forms.map((form, i) => ({ pre: EPRON[i] + ' ', form })) });
  const pastRow = be ? WAS : same(past);
  if (v.modal) {
    const t = [T('Present', same(inf))];
    if (past) t.push(T('Past / Conditional', same(past)));
    return [{ mood: 'Modal verb', tenses: t }];
  }
  return [
    { mood: 'Present', tenses: [
      T('Simple present', be ? AM : [inf, inf, s3, inf, inf, inf]),
      T('Present continuous', AM.map(a => `${a} ${ger}`)),
      T('Present perfect', HAVE.map(a => `${a} ${pp}`)),
      T('Present perfect continuous', HAVE.map(a => `${a} been ${ger}`)) ] },
    { mood: 'Past', tenses: [
      T('Simple past', pastRow),
      T('Past continuous', WAS.map(a => `${a} ${ger}`)),
      T('Past perfect', same(`had ${pp}`)),
      T('Past perfect continuous', same(`had been ${ger}`)) ] },
    { mood: 'Future', tenses: [
      T('Simple future', same(`will ${inf}`)),
      T('Future continuous', same(`will be ${ger}`)),
      T('Future perfect', same(`will have ${pp}`)),
      T('Future perfect continuous', same(`will have been ${ger}`)) ] },
    { mood: 'Conditional', tenses: [
      T('Present conditional', same(`would ${inf}`)),
      T('Conditional continuous', same(`would be ${ger}`)),
      T('Past conditional', same(`would have ${pp}`)),
      T('Past conditional continuous', same(`would have been ${ger}`)) ] },
    { mood: 'Imperative & Subjunctive', tenses: [
      { name: 'Imperative', rows: [{ pre: '', form: inf }, { pre: "let's ", form: inf }, { pre: "don't ", form: inf }] },
      T('Present subjunctive', same(inf)) ] },
    { mood: 'Non-finite forms', tenses: [
      { name: 'Infinitive', rows: [{ pre: 'to ', form: inf }] },
      { name: 'Perfect infinitive', rows: [{ pre: 'to ', form: `have ${pp}` }] },
      { name: 'Gerund / Present participle', rows: [{ pre: '', form: ger }] },
      { name: 'Past participle', rows: [{ pre: '', form: pp }] } ] },
  ];
}
