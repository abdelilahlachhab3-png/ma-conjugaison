import { norm, conjugateFr, conjugateEn, enRegular, frGroup, frInfinitive } from './conj.js';
import { RULES, RULE_OF } from './rules.js';

const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem('conj.' + k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem('conj.' + k, JSON.stringify(v)); } catch { /* stockage indisponible */ } },
};
const ICON = {
  say: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9zM16.5 9a4 4 0 010 6M19 6.5a8 8 0 010 11"/></svg>',
  star: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4l2.5 5.2 5.7.8-4.1 4 1 5.7-5.1-2.7-5.1 2.7 1-5.7-4.1-4 5.7-.8z"/></svg>',
};

let lang = store.get('lang', 'fr'), order = store.get('order', 'freq'), favs = new Set(store.get('favs', [])), hist = store.get('hist', []);
let shown = 80, templates, examples;
const verbs = { fr: [], en: [] }, byId = { fr: new Map(), en: new Map() }, tplNorm = [];

/* ---------- Données ---------- */
async function load() {
  const [f, e, x] = await Promise.all(['fr', 'en', 'ex'].map(async n => {
    const r = await fetch(`data/${n}.json`); if (!r.ok) throw new Error(n + ' ' + r.status); return r.json();
  }));
  templates = f.templates; examples = x;
  templates.forEach((t, i) => { tplNorm[i] = new Set(t.flat().filter(z => z !== null).map(norm)); });
  verbs.fr = f.verbs.map(([inf, stem, tpl, fl, n, tr, ex, ar, rare]) => ({ rare, def: rare?.[0].join(' / '), ar, ark: ar.map(norm), id: inf, inf, stem, tpl, n, tr, ex, key: norm(inf), sk: norm(inf.slice(0, stem)),
    aux: fl.includes('e') ? 'e' : 'a', both: fl.includes('b'), refl: fl.includes('r'), asp: fl.includes('h'), trans: fl.includes('t') }));
  verbs.en = e.verbs.map(([inf, fm, alt, n, tr, ex, def, fl, ar]) => {
    const [past, pp, ger, s3] = Array.isArray(fm) ? fm : enRegular(inf, fm === 1), modal = fl.includes('m');
    return { ar, ark: ar.map(norm), id: modal ? inf + '*' : inf, inf, past, pp, ger, s3, alt: alt || [], n, tr, ex, def, key: norm(inf), modal, irr: fl.includes('i'), trans: fl.includes('t') };
  });
  for (const l of ['fr', 'en']) {
    for (const v of verbs[l]) byId[l].set(v.id, v);
    verbs[l + 'Freq'] = [...verbs[l]].sort((a, b) => b.n - a.n || (a.key < b.key ? -1 : 1));
  }
}
const label = (v, l = lang) => (l === 'en' ? (v.modal ? '' : 'to ') + v.inf : frInfinitive(v, v.refl));
const link = (v, l = lang) => `#/${l}/${encodeURIComponent(v.id)}`;

/* ---------- Liste et recherche ---------- */
const enFormsOf = v => [v.past, v.pp, v.ger, v.s3, ...v.alt.flat(), ...(v.inf === 'be' ? ['am', 'are', 'were'] : [])].filter(Boolean);
// Doubles formes admises : retrouvées par la recherche et signalées dans la fiche.
const ayForm = q => q.replace(/ai(e|es|ent|er[a-z]+)$/, 'ay$1');
const variantOf = (v, q) => (v.key === 'pouvoir' ? q === 'puis' : /^r?asseoir$/.test(v.key) ? /^r?asso[iy]/.test(q) && q[0] === v.key[0]
  : /ayer$/.test(v.key) && ayForm(q) !== q && ayForm(q).startsWith(v.sk) && tplNorm[v.tpl].has(ayForm(q).slice(v.sk.length)));
function variantNote(v) {
  if (v.inf === 'pouvoir') return 'Dans un style soigné, « je <b>puis</b> » peut remplacer « je peux ». Dans une question avec le sujet inversé, seule cette forme convient : « <b>puis-je</b> ? ».';
  if (/^r?asseoir$/.test(v.inf)) { const p = v.inf.slice(0, -4); return `Autre conjugaison admise : <b>j’${p}ois, il ${p}oit, nous ${p}oyons, ils ${p}oient, j’${p}oirai</b>.`.replace(/j’r/g, 'je r'); }
  if (/ayer$/.test(v.inf)) { const p = v.inf.slice(0, -3), je = /^[aeiouéèê]/.test(p) ? 'j’' : 'je '; return `Deux écritures admises devant un e muet : <b>${je}${p}ye</b> ou <b>${je}${p}ie</b>, <b>${je}${p}yerai</b> ou <b>${je}${p}ierai</b>.`; }
  return '';
}
function search(raw) {
  const all = order === 'az' ? verbs[lang] : verbs[lang + 'Freq'];
  const q = norm(raw).replace(/^(se |s'|to )(?=.)/, '');
  if (!q) return all.map(v => [v]);
  if (/[\u0600-\u06ff]/.test(q)) {
    const vs = verbs[lang + 'Freq'];
    return [...vs.filter(v => v.ark.includes(q)), ...vs.filter(v => !v.ark.includes(q) && v.ark.some(x => x.startsWith(q)))].map(v => [v]);
  }
  const buckets = [[], [], [], [], [], []];
  for (const v of verbs[lang + 'Freq']) {
    if (v.key === q) buckets[0].push([v]);
    else if (lang === 'fr' ? q.startsWith(v.sk) && tplNorm[v.tpl].has(q.slice(v.sk.length)) || variantOf(v, q) : enFormsOf(v).includes(q)) buckets[1].push([v, `« ${raw.trim()} » est une forme de ce verbe`]);
    else if (v.key.startsWith(q)) buckets[2].push([v]);
    else {
      const t = v.tr.find(x => norm(x).replace(/^(se |s')/, '') === q);
      if (t) buckets[3].push([v]);
      else if (q.length > 2 && v.key.includes(q)) buckets[4].push([v]);
      else if (q.length > 2 && v.tr.some(x => norm(x).startsWith(q))) buckets[5].push([v]);
    }
  }
  return buckets.flat();
}
// Aperçu du présent sous le verbe (option des paramètres).
function presentLine(v) {
  const t = lang === 'fr' ? conjugateFr(v, templates, { refl: v.refl }).find(m => m.mood === 'Indicatif')?.tenses.find(x => x.name === 'Présent')
    : conjugateEn(v).find(m => m.mood === 'Present')?.tenses[0];
  let rows = (t?.rows || []).filter(r => r.form);
  if (lang === 'en') rows = rows.filter((r, i) => i === 0 || i === 2 || (v.inf === 'be' && i === 1));
  return rows.map(r => (r.pre.replace('il/elle', 'il').replace('ils/elles', 'ils').replace('he/she/it', 'he') + r.form).replace(/ /g, '\u00a0')).join(' – ');
}
function renderList() {
  const route = parse(), favOnly = route.tab === 'favs', histOnly = route.tab === 'hist', pres = store.get('pres', 'off') === 'on', q = $('#q').value;
  let res = search(q);
  if (favOnly) res = res.filter(([v]) => favs.has(lang + ':' + v.id));
  if (histOnly) {
    const rank = new Map(hist.map((k, i) => [k, i])), at = ([v]) => rank.get(lang + ':' + v.id);
    res = res.filter(x => at(x) !== undefined).sort((a, b) => at(a) - at(b));
  }
  $('#order').hidden = histOnly; $('#clear').hidden = !histOnly || !hist.length;
  $('#q').placeholder = lang === 'fr' ? 'manger, vais, eat, أكل…' : 'eat, went, manger, أكل…';
  $('#count').textContent = histOnly ? `Historique : ${res.length} verbe${res.length > 1 ? 's' : ''} ${lang === 'fr' ? 'français' : 'anglais'}`
    : favOnly ? `${res.length} favori${res.length > 1 ? 's' : ''}`
    : `${res.length.toLocaleString('fr-FR')} verbe${res.length > 1 ? 's' : ''} ${lang === 'fr' ? 'français' : 'anglais'}`;
  $('#list').innerHTML = res.slice(0, shown).map(([v, why]) =>
    `<li><a href="${link(v)}"${v.id === route.id && lang === route.lang ? ' aria-current="page"' : ''}><b lang="${lang}">${esc(label(v))}</b><small>${esc(why || v.tr.slice(0, 3).join(', ') || v.def || '')}</small>${pres ? `<small class="pres" lang="${lang}">${esc(presentLine(v))}</small>` : ''}${v.ar.length ? `<small class="ar" lang="ar" dir="rtl">${esc(v.ar.slice(0, 2).join('، '))}</small>` : ''}</a></li>`).join('')
    + (res.length > shown ? '<li><button class="btn" type="button" id="more">Afficher la suite</button></li>' : '')
    || `<li class="empty" style="padding:16px">${histOnly ? (q ? 'Aucun verbe trouvé dans l’historique.' : 'Aucun verbe consulté dans cette langue. Les verbes que vous ouvrez apparaîtront ici.') : favOnly ? 'Aucun favori ici. Ouvrez un verbe et touchez l’étoile pour l’ajouter.' : `Aucun verbe trouvé. Vérifiez l’orthographe, ou changez de langue en haut.`}</li>`;
  $$('[data-lang]').forEach(b => b.setAttribute('aria-pressed', b.dataset.lang === lang));
  $$('[data-order]').forEach(b => b.setAttribute('aria-pressed', b.dataset.order === order));
}

/* ---------- Fiche d'un verbe ---------- */
let view = null; // { v, l, refl, aux }
function formHtml(v, l, form) {
  if (!form) return '—';
  // Terminaison en rouge pour les temps simples dont le radical est stable.
  if (l === 'fr' && v.stem >= 2 && form.startsWith(v.inf.slice(0, v.stem)) && !form.includes(',')) return `<b>${esc(form.slice(0, v.stem))}<em>${esc(form.slice(v.stem))}</em></b>`;
  return `<b>${esc(form)}</b>`;
}
function highlight(text, forms) {
  return esc(text).replace(/[a-zà-ÿœæ]+/gi, w => (forms.has(w.toLowerCase()) ? `<mark>${w}</mark>` : w));
}
function allForms(v, l) {
  if (l === 'fr') return new Set([v.inf, ...templates[v.tpl].flat().filter(e => e !== null).map(e => v.inf.slice(0, v.stem) + e)]);
  const s = new Set([v.inf, ...enFormsOf(v)].map(x => x.split(' ')[0]));
  return s;
}
// Phrases modèles pour les verbes rares sans exemple traduit : toujours signalées comme telles.
function modelExamples(v, l) {
  const other = v.tr.find(t => (l === 'fr' ? byId.en.has(t) : byId.fr.has(t.replace(/^(se |s')/, ''))));
  if (!other && l === 'en') return [[null, `They decided to ${v.inf}${v.trans ? ' something' : ''}.`]];
  const f = l === 'fr' ? v : byId.fr.get(other.replace(/^(se |s')/, '')), e = l === 'en' ? v : byId.en.get(other);
  const refl = l === 'fr' ? v.refl : /^(se |s')/.test(other), inf = frInfinitive(f, refl);
  const obj = v.trans && !refl, q = obj ? ' quelque chose' : '', s = obj ? ' something' : '';
  const m = conjugateFr(f, templates, { refl }), P = m.find(x => x.mood === 'Indicatif')?.tenses.find(t => t.name === 'Présent');
  if (P && !P.rows[0].form) return P.rows[2].form ? [[`Il va ${inf}.`, e ? `It is going to ${e.inf}.` : null]] : [];
  const de = /^[aeiouyhàâéèêîôû]/i.test(inf) && !(f.asp && !refl) ? "d'" : 'de ';
  const out = [[`Ils ont décidé ${de}${inf}${q}.`, e ? `They decided to ${e.inf}${s}.` : null], [`Je vais ${inf.replace(/^se /, 'me ').replace(/^s'/, "m'")}${q} demain.`, e ? `I am going to ${e.inf}${s} tomorrow.` : null]];
  if (P?.rows[3].form) out.push([`Parfois, ${P.rows[3].pre}${P.rows[3].form}${q}.`, e ? `Sometimes, we ${e.inf === 'be' ? 'are' : e.inf}${s}.` : null]);
  return out;
}
function exampleHtml(v, l) {
  const real = v.ex.map(i => examples[i]), forms = allForms(v, l), i = l === 'fr' ? 0 : 1;
  const translated = real.some(e => e[0] && e[1]), model = translated ? [] : modelExamples(v, l);
  const li = e => `<li><div><p class="o" lang="${l}">${highlight(e[i], forms)}</p>${e[1 - i] ? `<p class="t" lang="${l === 'fr' ? 'en' : 'fr'}">${esc(e[1 - i])}</p>` : ''}${e[2] ? `<p class="ar" lang="ar" dir="rtl">${esc(e[2])}${e[3] ? ' <span class="auto" lang="fr" dir="ltr" title="Traduction automatique, peut contenir des erreurs">auto</span>' : ''}</p>` : ''}</div>
    <button class="say" type="button" data-say="${esc(e[i])}" data-l="${l}" aria-label="Écouter la phrase">${ICON.say}</button></li>`;
  return `<h2 id="s-ex">Exemples</h2>${real.length ? `<ul class="exs">${real.map(li).join('')}</ul>` : ''}
    ${real.some(e => e[3]) ? '<p class="note aronly"><span class="auto">auto</span> : arabe traduit automatiquement, une erreur est possible.</p>' : ''}
    ${model.length ? `${real.length ? '<p class="note" style="margin:16px 0 8px">Phrases modèles avec traduction :</p>' : ''}<ul class="exs">${model.map(li).join('')}</ul>
    <p class="note">Verbe rare : ces phrases modèles sont composées automatiquement, faute d’exemple traduit dans la base.</p>` : ''}`;
}
function renderVerb() {
  const { v, l } = view, fr = l === 'fr';
  const moods = fr ? conjugateFr(v, templates, { refl: view.refl, aux: view.aux }) : conjugateEn(v);
  const fav = favs.has(l + ':' + v.id), title = fr ? frInfinitive(v, view.refl) : label(v, 'en');
  const other = l === 'fr' ? 'en' : 'fr';
  const tr = v.tr.map(t => { let id = t.replace(/^(se |s')/, ''); if (!byId[other].has(id)) id += '*'; return byId[other].has(id) ? `<a href="${link(byId[other].get(id), other)}">${esc(t)}</a>` : esc(t); }).join(', ');
  const tags = fr
    ? [`<span><b>${['', '1ᵉʳ', '2ᵉ', '3ᵉ'][frGroup(v, templates)]} groupe</b></span>`, `<span>Auxiliaire <b>${view.refl ? 'être' : view.aux}</b></span>`, v.rare ? `<span><b>Verbe rare</b>${v.rare[1] ? ` (${v.rare[1] === 'Régionalisme' ? 'régional' : v.rare[1]})` : ''}</span>` : '']
    : [v.modal ? '<span><b>Modal verb</b></span>' : `<span><b>${v.irr ? 'Irregular' : 'Regular'}</b></span><span><b lang="en">${esc([v.inf, v.inf === 'be' ? 'was/were' : v.past, v.pp].join(' – '))}</b></span>`,
      v.alt.length && v.inf !== 'be' ? `<span>Variante : <b>${esc(v.alt.map(a => [...new Set(a)].join(' / ')).join(' ; '))}</b></span>` : ''];
  const impers = fr && !templates[v.tpl][0][0];
  $('#main').innerHTML = `<a class="btn back" href="${view.from}">← Liste</a>
  <section class="head"><h1 lang="${l}">${esc(title)}</h1>
    ${tr ? `<p class="tr" lang="${other}">${tr}</p>` : ''}${v.ar.length ? `<p class="tr ar" lang="ar" dir="rtl">${esc(v.ar.join('، '))}</p>` : ''}${v.def && !v.modal ? `<p class="def" lang="${l}">${esc(v.def)}</p>` : ''}
    <div class="tags">${tags.join('')}</div>
    <div class="acts">
      <button class="btn" type="button" data-say="${esc(fr ? title : v.inf)}" data-l="${l}">${ICON.say}Écouter</button>
      <button class="btn fav" type="button" id="fav" aria-pressed="${fav}">${ICON.star}Favori</button>
      ${fr && !impers ? `<button class="btn" type="button" id="refl" aria-pressed="${view.refl}">Forme pronominale</button>` : ''}
      ${fr && v.both && !view.refl ? `<button class="btn" type="button" id="aux">Conjuguer avec ${view.aux === 'être' ? 'avoir' : 'être'}</button>` : ''}
    </div></section>
  <div class="jump"><button type="button" data-jump="s-ex">Exemples</button>${moods.map((m, i) => `<button type="button" data-jump="s-${i}">${m.mood}</button>`).join('')}</div>
  ${exampleHtml(v, l)}
  ${fr && variantNote(v) ? `<p class="variant">${variantNote(v)}</p>` : ''}
  ${moods.map((m, i) => `<h2 id="s-${i}">${m.mood}</h2><div class="tenses">${m.tenses.map(t => `<section class="tense"><h3>${RULE_OF[l][m.mood + '|' + t.name] ? `<a href="#/regles/${l}/${RULE_OF[l][m.mood + '|' + t.name]}" title="Voir la règle">${t.name}</a>` : t.name}
      <button class="say" type="button" data-l="${l}" data-say="${esc(t.rows.filter(r => r.form).map(r => (r.pre.replace('il/elle', 'il').replace('ils/elles', 'ils').replace('he/she/it', 'he') + r.form).replace(/(\S+)\/\S+$/, '$1')).join(', '))}" aria-label="Écouter : ${t.name}">${ICON.say}</button></h3>
      ${t.rows.map(r => `<p lang="${l}"><i>${esc(r.pre)}</i>${formHtml(v, l, r.form)}</p>`).join('')}</section>`).join('')}</div>`).join('')}`;
}

/* ---------- Quiz ---------- */
const QT = {
  fr: [['Indicatif', 'Présent'], ['Indicatif', 'Passé composé'], ['Indicatif', 'Imparfait'], ['Indicatif', 'Futur simple'], ['Indicatif', 'Passé simple'], ['Conditionnel', 'Présent'], ['Subjonctif', 'Présent']],
  en: [['Present', 'Simple present'], ['Past', 'Simple past'], ['Present', 'Present perfect'], ['Present', 'Present continuous'], ['Future', 'Simple future'], ['Conditional', 'Present conditional']],
};
const tname = ([m, t], l) => (l === 'fr' && m !== 'Indicatif' ? `${m} ${t.toLowerCase()}` : t);
let quiz = null;
function renderQuizSetup() {
  const s = store.get('quiz.' + lang, { t: [0, 1], pool: 'top' }), best = store.get('best.' + lang, null);
  $('#main').innerHTML = `<h1>Quiz ${lang === 'fr' ? 'français' : 'anglais'}</h1><form class="panel" id="qs">
    <fieldset><legend>Temps à réviser</legend><div class="opts">${QT[lang].map((t, i) => `<label><input type="checkbox" name="t" value="${i}"${s.t.includes(i) ? ' checked' : ''}>${tname(t, lang)}</label>`).join('')}</div></fieldset>
    <fieldset><legend>Verbes</legend><div class="opts">${[['top', '100 plus courants'], ['mid', '1 000 plus courants'], ['fav', 'Mes favoris']].map(([k, n]) => `<label><input type="radio" name="p" value="${k}"${s.pool === k ? ' checked' : ''}>${n}</label>`).join('')}</div></fieldset>
    <button class="btn main">Commencer (10 questions)</button><p class="res ko" id="qe" role="alert"></p>${best !== null ? `<p class="note">Meilleur score : ${best} / 10</p>` : ''}</form>`;
}
function startQuiz(form) {
  const d = new FormData(form), t = d.getAll('t').map(Number), pool = d.get('p');
  let vs = verbs[lang + 'Freq'].filter(v => !v.modal);
  vs = pool === 'fav' ? vs.filter(v => favs.has(lang + ':' + v.id)) : vs.slice(0, pool === 'top' ? 100 : 1000);
  if (!t.length) { $('#qe').textContent = 'Choisissez au moins un temps.'; return; }
  if (!vs.length) { $('#qe').textContent = 'Ajoutez d’abord des verbes à vos favoris avec l’étoile.'; return; }
  store.set('quiz.' + lang, { t, pool });
  quiz = { l: lang, t, vs, n: 0, ok: 0, miss: [] }; nextQ();
}
const rnd = a => a[Math.floor(Math.random() * a.length)];
function nextQ() {
  if (quiz.n === 10) return endQuiz();
  for (let k = 0; k < 200; k++) {
    const v = rnd(quiz.vs), T = QT[quiz.l][rnd(quiz.t)];
    const m = quiz.l === 'fr' ? conjugateFr(v, templates, { refl: v.refl }) : conjugateEn(v);
    const rows = m.find(x => x.mood === T[0])?.tenses.find(x => x.name === T[1])?.rows.filter(r => r.form);
    if (!rows?.length) continue;
    const r = rnd(rows); quiz.n++; quiz.cur = { v, T, r, done: false };
    $('#main').innerHTML = `<h1>Question ${quiz.n} sur 10</h1><form class="panel" id="qa"><p class="ask" lang="${quiz.l}">${esc(label(v, quiz.l))}</p>
      <p>${tname(T, quiz.l)}${v.tr[0] ? ` · ${esc(v.tr[0])}` : ''}${v.ar[0] ? `<span class="aronly"> · <bdi class="ar" lang="ar">${esc(v.ar[0])}</bdi></span>` : ''}</p>
      <label class="answer"><span lang="${quiz.l}">${esc(r.pre)}</span><input type="text" id="ans" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false" aria-label="Votre réponse"></label>
      ${quiz.l === 'fr' ? `<div class="keys">${[...'éèêëàâçîïôûùœ'].map(c => `<button type="button" data-key="${c}">${c}</button>`).join('')}</div>` : ''}
      <p class="res" id="qr" role="status"></p><button class="btn main" id="qb">Vérifier</button></form><p class="note">Score : ${quiz.ok}</p>`;
    $('#ans').focus(); return;
  }
  quiz = null; renderQuizSetup(); $('#qe').textContent = 'Ces verbes n’existent pas aux temps choisis.';
}
function checkQ() {
  const c = quiz.cur; if (c.done) return nextQ();
  const val = $('#ans').value.trim().toLowerCase().replace(/’/g, "'").replace(/\s+/g, ' '); if (!val) return;
  // « allé/allée » : les deux accords sont acceptés ; en anglais, les variantes (learnt / learned) aussi.
  const [a, b] = c.r.form.split('/'), okf = [a]; if (b) okf.push(a.replace(/\S+$/, '') + b);
  if (quiz.l === 'en' && c.v.inf !== 'be') for (const [p, pp] of c.v.alt) { if (c.T[1] === 'Simple past') okf.push(p); if (c.T[1] === 'Present perfect') okf.push(a.replace(/^(have|has) .*/, '$1 ') + pp); }
  const ok = okf.includes(val), near = !ok && okf.some(x => norm(x) === norm(val));
  c.done = true; if (ok) quiz.ok++; else quiz.miss.push([c, quiz.l]);
  const r = $('#qr'); r.className = 'res ' + (ok ? 'ok' : 'ko');
  r.textContent = ok ? 'Exact !' : `${near ? 'Presque : attention aux accents.' : 'Non.'} La réponse est « ${c.r.pre}${c.r.form} ».`;
  $('#ans').readOnly = true; $('#qb').textContent = quiz.n === 10 ? 'Voir le résultat' : 'Question suivante'; $('#qb').focus();
}
function endQuiz() {
  const best = store.get('best.' + quiz.l, 0); if (quiz.ok >= best) store.set('best.' + quiz.l, quiz.ok);
  $('#main').innerHTML = `<h1>${quiz.ok} / 10</h1><div class="panel">${quiz.miss.length ? `<p>À revoir :</p><ul>${quiz.miss.map(([c, l]) => `<li><a href="${link(c.v, l)}">${esc(label(c.v, l))}</a>, ${tname(c.T, l)} : <b>${esc(c.r.pre + c.r.form)}</b></li>`).join('')}</ul>` : '<p>Aucune erreur, bravo !</p>'}
    <button class="btn main" type="button" id="again">Refaire un quiz</button></div>`;
  quiz = null;
}

/* ---------- Règles ---------- */
const readKey = id => lang + ':' + id;
function markRead(id) {
  const s = new Set(store.get('lus', [])); s.add(readKey(id)); store.set('lus', [...s]);
  document.getElementById('r-' + id)?.classList.add('lu');
}
function renderRules(open) {
  const read = new Set(store.get('lus', [])); 
  const table = t => `<div class="tw"><table><thead><tr>${t.head.map(h => `<th scope="col">${h}</th>`).join('')}</tr></thead><tbody>${t.rows.map(r => `<tr>${r.map(c => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  $('#main').innerHTML = `<h1>Règles de conjugaison ${lang === 'fr' ? 'française' : 'anglaise'}</h1>
    <p class="note">${RULES[lang].flatMap(x => x[1]).length} règles. Touchez une règle pour l’ouvrir ; les règles déjà ouvertes portent une coche. Pour l’autre langue, utilisez le bouton Français / English en haut.</p>
    <input id="rq" type="search" autocomplete="off" aria-label="Chercher une règle" placeholder="Chercher une règle : accord, imparfait, ou / où…"><p class="note" id="rn" role="status"></p>
    <div class="jump">${RULES[lang].map(([sec], i) => `<button type="button" data-jump="rs-${i}">${sec}</button>`).join('')}</div>
    ${RULES[lang].map(([sec, rs], i) => `<h2 id="rs-${i}">${sec}</h2><div class="rules">${rs.map(r => `<details id="r-${r.id}"${read.has(readKey(r.id)) ? ' class="lu"' : ''}${r.id === open ? ' open' : ''}><summary><span class="rt">${r.title}</span><span class="ar" lang="ar" dir="rtl">${r.ar[0]}</span></summary><div class="rule">
      ${r.use ? `<p>${r.use}</p>` : ''}${r.form ? `<p class="form"><strong>Formation</strong><br>${r.form}</p>` : ''}${r.table ? table(r.table) : ''}
      ${r.ex ? `<ul class="rex">${r.ex.map(e => `<li>${e}</li>`).join('')}</ul>` : ''}
      ${r.tips ? `<p><strong>À retenir</strong></p><ul>${r.tips.map(e => `<li>${e}</li>`).join('')}</ul>` : ''}
      <p class="ar" lang="ar" dir="rtl">${r.ar[1]}</p></div></details>`).join('')}</div>`).join('')}`;
  const el = open && document.getElementById('r-' + open); if (el) { markRead(open); el.scrollIntoView(); }
}
let closed = [];
addEventListener('beforeprint', () => { closed = $$('#main details:not([open])'); if (!$('#main details[open]')) closed.forEach(d => { d.open = true; }); else closed = []; });
addEventListener('afterprint', () => { closed.forEach(d => { d.open = false; }); closed = []; });

/* ---------- Paramètres ---------- */
const THEMES = [['cahier', 'Cahier'], ['foret', 'Forêt'], ['ocean', 'Océan'], ['violette', 'Violette'], ['coucher', 'Coucher de soleil'], ['contraste', 'Contraste élevé']];
const OPTS = { size: 'm', ar: 'on', pres: 'off' };
function renderSettings() {
  const seg = (k, name, os) => `<div class="seg" role="group" aria-label="${name}">${os.map(([x, n]) => `<button type="button" data-opt="${k}" data-val="${x}" aria-pressed="${x === store.get(k, OPTS[k])}">${n}</button>`).join('')}</div>`;
  const cur = store.get('theme', 'cahier'), mode = store.get('mode', 'auto'), word = 'parl<em>er</em>';
  $('#main').innerHTML = `<h1>Paramètres</h1>
    <h2>Taille du texte</h2>${seg('size', 'Taille du texte', [['s', 'Petite'], ['m', 'Normale'], ['l', 'Grande'], ['xl', 'Très grande']])}
    <h2>Arabe</h2>${seg('ar', 'Arabe', [['on', 'Afficher'], ['off', 'Masquer']])}
    <p class="note">Traductions des verbes et des phrases, résumés des règles. La recherche en arabe reste possible.</p>
    <h2>Présent sous chaque verbe</h2>${seg('pres', 'Présent sous chaque verbe', [['on', 'Afficher'], ['off', 'Masquer']])}
    <p class="note">Dans la liste, par exemple : je fais – tu fais – il fait…</p>
    <h2>Luminosité</h2><div class="seg" role="group" aria-label="Luminosité">${[['auto', 'Automatique'], ['light', 'Clair'], ['dark', 'Sombre']]
    .map(([k, n]) => `<button type="button" data-mode="${k}" aria-pressed="${k === mode}">${n}</button>`).join('')}</div>
    <p class="note">Automatique suit le réglage de votre appareil.</p>
    <h2>Couleurs</h2><div class="themes">${THEMES.map(([k, n]) => `<button class="sw" type="button" data-pick="${k}" aria-pressed="${k === cur}"><span aria-hidden="true"><span class="l">${word}</span><span class="d">${word}</span></span><strong>${n}</strong></button>`).join('')}</div>
    <h2>Historique</h2><button class="btn" type="button" data-clear${hist.length ? '' : ' disabled'}>Effacer l’historique</button><p class="note" id="hs" role="status">${hist.length ? `${hist.length} verbe${hist.length > 1 ? 's' : ''} consulté${hist.length > 1 ? 's' : ''}, sur cet appareil seulement.` : 'L’historique est vide.'}</p>`;
}

/* ---------- Installation et infos ---------- */
let installEvt = null;
const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; if (parse().tab === 'info') renderInfo(); });
addEventListener('appinstalled', () => { installEvt = null; if (parse().tab === 'info') renderInfo(); });
function renderInfo() {
  $('#main').innerHTML = `<h1>Installer l’application</h1><div class="info">
    <div class="panel">${standalone() ? '<p>L’application est installée sur cet appareil.</p>' : installEvt ? '<p style="margin-bottom:12px">L’application s’ouvrira dans sa propre fenêtre et fonctionnera sans internet.</p><button class="btn main" type="button" id="install">Installer maintenant</button>'
    : `<ul><li><b>PC (Edge ou Chrome)</b> : cliquez sur l’icône d’installation à droite de la barre d’adresse.</li><li><b>Android (Chrome)</b> : menu ⋮, puis « Installer l’application ».</li><li><b>iPhone / iPad (Safari)</b> : bouton Partager, puis « Sur l’écran d’accueil ».</li></ul>`}</div>
    <h2>Contenu</h2><p>${verbs.fr.length.toLocaleString('fr-FR')} verbes français, ${verbs.en.length.toLocaleString('fr-FR')} verbes anglais et ${examples.length.toLocaleString('fr-FR')} phrases d’exemple.</p>
    <h2>Sources</h2><ul>
    <li>Conjugaisons françaises : LEFFF (B. Sagot, licence LGPL-LR), paquets RosaeNLG (Apache 2.0).</li>
    <li>Verbes rares et leurs définitions : Wiktionnaire français (CC BY-SA), extrait par <a href="https://kaikki.org">kaikki.org</a>.</li>
    <li>Verbes, définitions et exemples anglais : WordNet 3.1, Princeton University.</li>
    <li>Traductions arabes des verbes : Wiktionnaire anglais (CC BY-SA), extrait par <a href="https://kaikki.org">kaikki.org</a>.</li>
    <li>Phrases traduites (français, anglais, arabe) : <a href="https://tatoeba.org">Tatoeba</a> (CC BY 2.0 FR).</li>
    <li>Phrases arabes marquées « auto » : traduction automatique OPUS-MT, Université d’Helsinki (CC BY 4.0).</li>
    <li>Traductions : <a href="https://www.wikdict.com">WikDict</a>, d’après le Wiktionnaire (CC BY-SA).</li></ul>
    <p class="note">Les phrases viennent de contributeurs bénévoles et sont associées aux verbes automatiquement : une erreur reste possible.</p></div>`;
}

/* ---------- Voix ---------- */
function say(text, l) {
  if (!('speechSynthesis' in window)) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text); u.lang = l === 'fr' ? 'fr-FR' : 'en-GB'; u.rate = .92;
  const voice = speechSynthesis.getVoices().find(x => x.lang.replace('_', '-').startsWith(l)); if (voice) { u.voice = voice; u.lang = voice.lang; }
  speechSynthesis.speak(u);
}

/* ---------- Navigation ---------- */
function parse() {
  let p; try { p = decodeURIComponent(location.hash.slice(2)); } catch { p = ''; }
  if (p === 'favoris') return { tab: 'favs' };
  if (p === 'quiz') return { tab: 'quiz' };
  if (p === 'infos') return { tab: 'info' };
  if (p === 'historique') return { tab: 'hist' };
  if (p === 'parametres' || p === 'themes') return { tab: 'settings' };
  const g = p.match(/^regles(?:\/(fr|en)\/([a-z-]+))?$/);
  if (g) return { tab: 'rules', lang: g[1], rule: g[2] };
  const m = p.match(/^(fr|en)\/(.+)$/);
  return m && byId[m[1]].has(m[2]) ? { tab: 'verbs', lang: m[1], id: m[2] } : { tab: 'verbs' };
}
let lastList = '#/';
function go() {
  const r = parse(); if (r.lang && r.lang !== lang) setLang(r.lang);
  $('#menu').close();
  $$('[data-tab]').forEach(a => (a.dataset.tab === r.tab ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
  const list = !r.id && ['verbs', 'favs', 'hist'].includes(r.tab);
  if (list) lastList = { favs: '#/favoris', hist: '#/historique' }[r.tab] || '#/';
  document.body.dataset.view = list ? 'list' : 'page';
  document.title = 'Ma Conjugaison';
  $$('[data-print]').forEach(b => { b.disabled = !r.id && r.tab !== 'rules'; }); $('#print-m').hidden = $('#print').disabled;
  if (r.id) {
    const v = byId[r.lang].get(r.id), k = r.lang + ':' + r.id;
    hist = [k, ...hist.filter(x => x !== k)].slice(0, 100); store.set('hist', hist);
    view = { v, l: r.lang, refl: !!v.refl, aux: v.aux === 'e' ? 'être' : 'avoir', from: lastList };
    renderVerb(); document.title = `${label(v, r.lang)} · Ma Conjugaison`;
  } else if (r.tab === 'quiz') { quiz = null; renderQuizSetup(); } else if (r.tab === 'info') renderInfo(); else if (r.tab === 'settings') renderSettings(); else if (r.tab === 'rules') renderRules(r.rule);
  else $('#main').innerHTML = `<p class="empty">${r.tab === 'hist' ? 'Choisissez un verbe déjà consulté dans la liste.' : r.tab === 'favs' ? 'Choisissez un de vos favoris dans la liste.' : 'Choisissez un verbe dans la liste, ou cherchez-le : l’infinitif, une forme conjuguée ou sa traduction conviennent.'}</p>`;
  if (!r.rule) $('#main').scrollTop = 0;
  renderList();
}
function setLang(l) { lang = l; shown = 80; store.set('lang', l); }

document.addEventListener('click', async e => {
  const t = e.target.closest('button'); if (!t) return;
  const d = t.dataset;
  if (d.lang) { setLang(d.lang); $('#list').scrollTop = 0; const r = parse(); if (r.id) location.hash = lastList; else if (r.rule) location.hash = '#/regles'; else go(); }
  else if (d.order) { order = d.order; store.set('order', order); shown = 80; $('#list').scrollTop = 0; renderList(); }
  else if (d.pick || d.mode) {
    store.set(d.pick ? 'theme' : 'mode', d.pick || d.mode); window.applyTheme();
    const k = d.pick ? 'pick' : 'mode'; $$(`#main [data-${k}]`).forEach(b => b.setAttribute('aria-pressed', b === t));
  }
  else if (d.opt) {
    store.set(d.opt, d.val); window.applyTheme(); $$(`[data-opt=${d.opt}]`).forEach(b => b.setAttribute('aria-pressed', b === t));
    if (d.opt === 'pres') renderList();
  }
  else if ('clear' in d) {
    if (!confirm('Effacer tous les verbes de l’historique (français et anglais) ? Vos favoris sont conservés.')) return;
    hist = []; store.set('hist', hist); renderList(); if (parse().tab === 'settings') { t.disabled = true; $('#hs').textContent = 'L’historique est effacé.'; }
  }
  else if (t.id === 'burger') $('#menu').showModal();
  else if (t.id === 'menu-x') $('#menu').close();
  else if ('print' in d) { $('#menu').close(); window.print(); }
  else if (d.say) say(d.say, d.l);
  else if (d.jump) document.getElementById(d.jump).scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  else if (d.key) { const i = $('#ans'); if (!i.readOnly) { i.setRangeText(d.key, i.selectionStart, i.selectionEnd, 'end'); i.focus(); } }
  else if (t.id === 'more') { shown += 200; renderList(); }
  else if (t.id === 'fav') { const k = view.l + ':' + view.v.id; favs.has(k) ? favs.delete(k) : favs.add(k); store.set('favs', [...favs]); t.setAttribute('aria-pressed', favs.has(k)); }
  else if (t.id === 'refl') { view.refl = !view.refl; renderVerb(); $('#refl').focus(); }
  else if (t.id === 'aux') { view.aux = view.aux === 'être' ? 'avoir' : 'être'; renderVerb(); $('#aux').focus(); }
  else if (t.id === 'again') renderQuizSetup();
  else if (t.id === 'install' && installEvt) { const ev = installEvt; installEvt = null; await ev.prompt(); renderInfo(); }
});
document.addEventListener('click', e => { const d = e.target.closest('.rules summary')?.parentElement; if (d) markRead(d.id.slice(2)); });
document.addEventListener('submit', e => { e.preventDefault(); if (e.target.id === 'qs') startQuiz(e.target); else if (e.target.id === 'qa') checkQ(); });
function filterRules() {
  // Mots cherchés d'abord dans les titres ; à défaut, dans tout le texte.
  const q = norm($('#rq').value).split(/[^\p{L}\p{N}]+/u).filter(Boolean); let n = 0;
  const has = e => { const ws = norm(e.textContent).split(/[^\p{L}\p{N}]+/u); return q.every(w => ws.some(x => (w.length < 3 ? x === w : x.startsWith(w)))); };
  const inTitle = q.length && $$('.rules summary').some(has);
  $$('.rules').forEach(g => {
    let k = 0; $$('details', g).forEach(d => { d.hidden = !has(inTitle ? $('summary', d) : d); if (!d.hidden) k++; });
    g.hidden = g.previousElementSibling.hidden = !k; n += k;
  });
  $('#main .jump').hidden = !!q.length;
  $('#rn').textContent = q.length ? (n ? `${n} règle${n > 1 ? 's' : ''} trouvée${n > 1 ? 's' : ''}` : 'Aucune règle trouvée. Essayez un mot plus court.') : '';
}
$('#main').addEventListener('input', e => { if (e.target.id === 'rq') filterRules(); });
let timer; $('#q').addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(() => { shown = 80; $('#list').scrollTop = 0; renderList(); }, 90); });
$('#q').addEventListener('keydown', e => { if (e.key === 'Enter') { clearTimeout(timer); renderList(); const a = $('#list a'); if (a) { location.hash = a.getAttribute('href'); $('#q').blur(); } } });
// Menu latéral : mêmes entrées que la barre du haut, dans le même ordre.
$$('.top nav > *').forEach(n => { const c = n.cloneNode(true); c.removeAttribute('id'); c.removeAttribute('class'); $('#menu .ml').append(c); });
$('#menu').addEventListener('click', e => { if (e.target === e.currentTarget || e.target.closest('a')) e.currentTarget.close(); });
addEventListener('hashchange', go);
// Impression (bouton ou Ctrl+P) : toujours en version claire.
addEventListener('beforeprint', () => document.documentElement.removeAttribute('data-dark'));
addEventListener('afterprint', () => window.applyTheme());

if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});
load().then(go).catch(() => { $('#main').innerHTML = '<p class="empty">Les verbes n’ont pas pu être chargés. Vérifiez la connexion, puis rechargez la page.</p>'; document.body.dataset.view = 'page'; });
