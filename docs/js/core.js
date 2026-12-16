// Ядро: утилиты, доступ к данным, прогресс ученика, генераторы вопросов.
'use strict';

const U = {
  shuffle(a) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; },
  sample(a, n) { return U.shuffle(a).slice(0, n); },
  plain(s) { return String(s).replace(/́/g, ''); },
  esc(s) { return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); },
  slug(s) { return U.plain(s).toLowerCase().replace(/[^a-zа-яё0-9]+/gi, '-').replace(/^-|-$/g, ''); },
  uniq(a) { return [...new Set(a)]; },
  plural(n, one, few, many) { const m10 = n % 10, m100 = n % 100; if (m10 === 1 && m100 !== 11) return one; if (m10 >= 2 && m10 <= 4 && (m100 < 10 || m100 >= 20)) return few; return many; },
  today() { return new Date().toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' }); }
};

// ---------- Данные ----------
const DB = (() => {
  TERMS.forEach(t => { t.id = U.slug(t.t); });
  MEMOS.forEach(m => m.defs.forEach(d => { d.id = 'm-' + U.slug(d.t); d.s = 'memo'; d.memo = m.id; }));
  const byId = {};
  TERMS.forEach(t => byId[t.id] = t);
  MEMOS.forEach(m => m.defs.forEach(d => byId[d.id] = d));
  const evById = {}; EVENTS.forEach(e => evById[e.id] = e);
  const pById = {}; PERSONS.forEach(p => pById[p.id] = p);
  const stById = {}; STATIONS.forEach((s, i) => { s.n = i + 1; stById[s.id] = s; });
  return {
    term: id => byId[id],
    termByName: name => TERMS.find(t => U.plain(t.t) === U.plain(name)),
    terms: st => TERMS.filter(t => t.s === st),
    memoTerms: () => MEMOS.flatMap(m => m.defs),
    event: id => evById[id],
    events: st => EVENTS.filter(e => e.kind !== 'life' && (!st || e.s === st)),
    person: id => pById[id],
    persons: st => PERSONS.filter(p => !st || p.s === st),
    station: id => stById[id],
    memo: id => MEMOS.find(m => m.id === id)
  };
})();

// ---------- Хранилище ----------
const Store = (() => {
  const KEY = 'chronist.v1';
  let mem = null;
  const blank = () => ({ v: 1, name: '', xp: 0, steps: {}, stations: {}, archive: [], ach: {}, streak: 0, best: 0, fixed: 0, ok: 0, bad: 0, algos: {}, final: null });
  return {
    get() {
      if (mem) return mem;
      try { const s = localStorage.getItem(KEY); mem = s ? Object.assign(blank(), JSON.parse(s)) : blank(); } catch (e) { mem = blank(); }
      return mem;
    },
    save() { try { localStorage.setItem(KEY, JSON.stringify(mem)); } catch (e) { /* в режиме без хранилища прогресс живёт до закрытия вкладки */ } },
    reset() { mem = blank(); this.save(); }
  };
})();

// ---------- Прогресс, ранги, достижения ----------
const P = {
  get s() { return Store.get(); },
  queue: [], // новые достижения, которые надо показать
  rankIndex(xp = P.s.xp) { let r = 0; RANKS.forEach((k, i) => { if (xp >= k.xp) r = i; }); return r; },
  rank(i = P.rankIndex()) { const k = RANKS[i]; const t = DB.termByName(k.term); return { i, name: k.name || U.plain(k.term), term: k.term, def: t ? t.d : '', xp: k.xp }; },
  title() { return P.s.final && P.s.final.passed ? 'Хронист' : P.rank().name; },
  addXP(n) {
    if (!n) return;
    const before = P.rankIndex();
    P.s.xp += n;
    const after = P.rankIndex();
    for (let i = before + 1; i <= after; i++) P.grant('rank_' + i);
    Store.save();
  },
  grant(id) {
    if (P.s.ach[id]) return false;
    P.s.ach[id] = Date.now();
    P.queue.push(id);
    Store.save();
    return true;
  },
  answer(ok) {
    if (ok) { P.s.ok++; P.s.streak++; P.s.best = Math.max(P.s.best, P.s.streak); if (P.s.streak >= 10) P.grant('streak10'); }
    else { P.s.bad++; P.s.streak = 0; }
    Store.save();
  },
  // Архив ошибок
  toArchive(item) { if (!item) return; const key = item.type + ':' + item.ref; if (!P.s.archive.includes(key)) { P.s.archive.push(key); Store.save(); } },
  fromArchive(item) { const key = item.type + ':' + item.ref; const i = P.s.archive.indexOf(key); if (i >= 0) { P.s.archive.splice(i, 1); P.s.fixed++; if (P.s.fixed >= 10) P.grant('archivist'); Store.save(); } },
  // Станции и шаги
  stationIndex(id) { return STATIONS.findIndex(s => s.id === id); },
  stationState(id) { return P.s.stations[id] || { passed: false, stars: 0, best: 0 }; },
  stationOpen(id) { const i = P.stationIndex(id); return i === 0 || (i > 0 && P.stationState(STATIONS[i - 1].id).passed); },
  allPassed() { return STATIONS.every(s => P.stationState(s.id).passed); },
  stepDone(st, step) { return !!P.s.steps[st + ':' + step]; },
  stepOpen(st, idx) { const steps = Path.steps(st); return idx === 0 || steps.slice(0, idx).every(x => P.stepDone(st, x.id)); },
  markStep(st, step) { const k = st + ':' + step; const first = !P.s.steps[k]; P.s.steps[k] = true; if (first) P.grant('first_step'); Store.save(); return first; },
  stars() { return STATIONS.reduce((a, s) => a + P.stationState(s.id).stars, 0); },
  passedCount() { return STATIONS.filter(s => P.stationState(s.id).passed).length; }
};

// ---------- Шаги станции ----------
const Path = {
  steps(stId) {
    const st = DB.station(stId);
    const ev = DB.events(stId), ps = DB.persons(stId);
    const s = [
      { id: 'scroll', kind: 'scroll', title: 'Свиток станции', hint: 'прочитай термины, даты и личности' },
      { id: 'cards', kind: 'cards', title: 'Карточки', hint: 'термин → определение' },
      { id: 'pairs', kind: 'pairs', title: 'Пары', hint: 'соедини термин и определение' }
    ];
    if (ev.length >= 2) s.push({ id: 'timeline', kind: 'timeline', title: 'Лента времени', hint: 'поставь событие на год' });
    if (ev.length >= 3) s.push({ id: 'chain', kind: 'chain', title: 'Цепочка событий', hint: 'расставь по порядку' });
    if (ps.length) s.push({ id: 'who', kind: 'who', title: 'Кто я?', hint: 'узнай личность по подсказкам' });
    if (st.sort) s.push({ id: 'sort', kind: 'sort', title: 'Сортировка', hint: 'разложи по группам' });
    s.push({ id: 'test', kind: 'test', title: 'Испытание станции', hint: 'от 60% — печать станции' });
    return s;
  }
};

// ---------- Вопросы ----------
const Q = {
  // Скрываем в определении сам термин и однокоренные слова, чтобы не было подсказки.
  mask(term, text) {
    const words = U.plain(term).replace(/\(.*?\)/g, ' ').split(/[\s-]+/).filter(w => w.length >= 3);
    let out = text;
    words.forEach(w => {
      const stem = w.length >= 6 ? w.slice(0, 5) : w.length >= 4 ? w.slice(0, w.length - 1) : w;
      const re = new RegExp('(^|[^а-яёa-z])(' + stem + '[а-яёa-z]*)', 'gi');
      out = out.replace(re, (m, pre) => pre + '…');
    });
    return out;
  },
  termOptions(t, n = 4) {
    const pool = t.s === 'memo' ? DB.memoTerms() : TERMS;
    const same = U.shuffle(pool.filter(x => x.id !== t.id && x.s === t.s));
    const other = U.shuffle(pool.filter(x => x.id !== t.id && x.s !== t.s));
    return U.shuffle([t, ...same.concat(other).slice(0, n - 1)]);
  },
  term(t) {
    const opts = Q.termOptions(t);
    return {
      type: 'term', ref: t.id, prompt: 'Какой термин подходит к определению?',
      body: U.esc(Q.mask(t.t, t.d)), options: opts.map(o => U.plain(o.t)), answer: U.plain(t.t),
      explain: `<b>${U.esc(t.t)}</b> — ${U.esc(t.d)}`
    };
  },
  year(e) {
    if (e.approx) {
      const labels = U.shuffle(['10-е гг. XVII в.', '50-е гг. XVI в.', '80-е гг. XVI в.', '60-е гг. XVII в.']).slice(0, 3);
      return { type: 'year', ref: e.id, prompt: 'Когда это было?', body: U.esc(Q.cap(e.text)), options: U.shuffle([e.date, ...labels]), answer: e.date, explain: `<b>${U.esc(e.date)}</b> — ${U.esc(e.text)}` };
    }
    const others = U.uniq(EVENTS.map(x => x.y)).filter(y => y !== e.y && Math.abs(y - e.y) <= 60);
    let ds = U.sample(others, 3);
    while (ds.length < 3) { const y = e.y + (Math.random() < .5 ? -1 : 1) * (5 + Math.floor(Math.random() * 40)); if (y !== e.y && !ds.includes(y)) ds.push(y); }
    const range = !!e.y2;
    return {
      type: 'year', ref: e.id, prompt: range ? 'В каком году это началось?' : 'В каком году это было?',
      body: U.esc(Q.cap(e.text)), options: U.shuffle([e.y, ...ds]).map(String), answer: String(e.y),
      explain: `<b>${U.esc(e.date)}</b> — ${U.esc(e.text)}`
    };
  },
  order(a, b) {
    const first = a.y < b.y ? a : b;
    return {
      type: 'year', ref: first.id, prompt: 'Что было раньше?', body: '',
      options: U.shuffle([a, b]).map(e => Q.cap(e.text)), answer: Q.cap(first.text),
      explain: [a, b].sort((x, y) => x.y - y.y).map(e => `<b>${U.esc(e.date)}</b> — ${U.esc(e.text)}`).join('<br>')
    };
  },
  person(p) {
    const same = PERSONS.filter(x => x.id !== p.id && x.s === p.s);
    const other = PERSONS.filter(x => x.id !== p.id && x.s !== p.s);
    const opts = U.shuffle([p, ...U.shuffle(same).concat(U.shuffle(other)).slice(0, 3)]);
    return {
      type: 'person', ref: p.id, prompt: 'Кто я?', body: p.clues.map(c => '• ' + U.esc(c)).join('<br>'),
      options: opts.map(o => o.name), answer: p.name, explain: `<b>${U.esc(p.name)}</b>: ` + p.clues.map(U.esc).join('; ')
    };
  },
  cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); },
  // Пары событий с разными годами — для вопроса «что было раньше?»
  orderPairs(evs, n) {
    const out = []; const list = U.shuffle(evs);
    for (let i = 0; i < list.length && out.length < n; i++) for (let j = i + 1; j < list.length && out.length < n; j++) {
      if (list[i].y !== list[j].y && !list[i].approx && !list[j].approx) { out.push(Q.order(list[i], list[j])); i = j; break; }
    }
    return out;
  },
  // Испытание станции: 8 вопросов разных типов.
  stationTest(stId) {
    const terms = DB.terms(stId), evs = DB.events(stId), ps = DB.persons(stId);
    const qs = [];
    const nP = ps.length ? Math.min(2, ps.length) : 0;
    const nY = evs.length >= 2 ? 2 : evs.length;
    const nO = evs.length >= 2 ? 1 : 0;
    U.sample(ps, nP).forEach(p => qs.push(Q.person(p)));
    U.sample(evs, nY).forEach(e => qs.push(Q.year(e)));
    qs.push(...Q.orderPairs(evs, nO));
    U.sample(terms, 8 - qs.length).forEach(t => qs.push(Q.term(t)));
    return U.shuffle(qs);
  },
  finalExam() {
    const qs = [];
    U.sample(TERMS.filter(t => t.s !== 'general'), 6).forEach(t => qs.push(Q.term(t)));
    U.sample(DB.events(), 4).forEach(e => qs.push(Q.year(e)));
    qs.push(...Q.orderPairs(DB.events(), 3));
    U.sample(PERSONS, 3).forEach(p => qs.push(Q.person(p)));
    return U.shuffle(qs);
  },
  fromArchive(key) {
    const [type, ref] = key.split(':');
    if (type === 'term') { const t = DB.term(ref); return t && Q.term(t); }
    if (type === 'year') { const e = DB.event(ref); return e && Q.year(e); }
    if (type === 'person') { const p = DB.person(ref); return p && Q.person(p); }
    return null;
  }
};
