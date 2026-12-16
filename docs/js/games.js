// Мини-игры. Каждая игра рисует себя в root и по окончании вызывает done(result).
// result: { correct, total, xp, extra }.
'use strict';

const G = {
  frame({ title, back, idx, total, body, counter }) {
    const pct = total ? Math.round(idx / total * 100) : 0;
    return `
      <header class="bar">
        <button class="icon" data-act="leave" data-href="${back}" aria-label="Выйти">✕</button>
        <div class="bar-title">${U.esc(title)}</div>
        <div class="bar-count">${counter != null ? counter : (total ? `${Math.min(idx + 1, total)}/${total}` : '')}</div>
      </header>
      <div class="meter" aria-hidden="true"><i style="width:${pct}%"></i></div>
      <main class="game">${body}</main>`;
  },
  // Общий счётчик ответа: XP, серия, архив
  score(res, ok, archiveItem, xp = 10) {
    res.total++;
    P.answer(ok);
    if (ok) { res.correct++; res.xp += xp; }
    else if (archiveItem) P.toArchive(archiveItem);
  },
  hook(obj) { window.__game = obj; },
  next(root, label, fn) {
    const b = root.querySelector('[data-next]');
    if (b) { b.hidden = false; b.textContent = label || 'Дальше'; b.onclick = fn; b.focus({ preventScroll: true }); }
  }
};

// ---------- Вопросы с вариантами (испытание, экзамен, архив, понятия памяток) ----------
G.quiz = function (root, { title, back, questions, done, archiveMode }) {
  let i = 0; const res = { correct: 0, total: 0, xp: 0, wrong: [] };
  function show() {
    const q = questions[i];
    root.innerHTML = G.frame({ title, back, idx: i, total: questions.length, body: `
      <p class="prompt">${U.esc(q.prompt)}</p>
      ${q.body ? `<div class="card qbody">${q.body}</div>` : ''}
      <div class="opts">${q.options.map((o, k) => `<button class="opt" data-k="${k}">${U.esc(o)}</button>`).join('')}</div>
      <div class="fb" hidden></div>
      <button class="btn primary" data-next hidden>Дальше</button>` });
    root.querySelectorAll('.opt').forEach(b => b.onclick = () => pick(+b.dataset.k));
    G.hook({ kind: 'quiz', expected: () => q.options.indexOf(q.answer) });
  }
  function pick(k) {
    const q = questions[i];
    const ok = q.options[k] === q.answer;
    root.querySelectorAll('.opt').forEach((b, j) => {
      b.disabled = true;
      if (q.options[j] === q.answer) b.classList.add('right');
      else if (j === k) b.classList.add('wrong');
    });
    const item = { type: q.type, ref: q.ref };
    G.score(res, ok, item);
    if (!ok) res.wrong.push(item);
    if (archiveMode && ok) P.fromArchive(item);
    const fb = root.querySelector('.fb');
    fb.hidden = false;
    fb.className = 'fb ' + (ok ? 'ok' : 'no');
    fb.innerHTML = `<div class="fb-head">${ok ? '✓ Верно' : '✕ Неверно. Правильный ответ: ' + U.esc(q.answer)}</div><div class="fb-body">${q.explain}</div>${!ok && !archiveMode ? '<div class="fb-note">Добавлено в «Архив ошибок» — вернёмся к этому позже.</div>' : ''}`;
    G.next(root, i + 1 < questions.length ? 'Дальше' : 'Завершить', () => { i++; i < questions.length ? show() : done(res); });
  }
  show();
};

// ---------- Карточки ----------
G.cards = function (root, { title, back, terms, done }) {
  let deck = U.shuffle(terms).map(t => ({ t, miss: 0 }));
  const total = deck.length; let known = 0;
  const res = { correct: 0, total: 0, xp: 0 };
  function show() {
    if (!deck.length) { res.total = total; res.correct = known; return done(res); }
    const c = deck[0];
    root.innerHTML = G.frame({ title, back, idx: total - deck.length, total, counter: `осталось ${deck.length}`, body: `
      <p class="prompt">Вспомни определение, потом переверни карточку.</p>
      <button class="flash" data-flip aria-live="polite">
        <span class="flash-term">${U.esc(c.t.t)}</span>
        <span class="flash-hint">нажми, чтобы перевернуть</span>
      </button>
      <div class="row two" data-rate hidden>
        <button class="btn" data-again>Ещё не знаю</button>
        <button class="btn primary" data-know>Знаю</button>
      </div>` });
    const flip = root.querySelector('[data-flip]');
    flip.onclick = () => {
      flip.classList.add('flipped');
      flip.innerHTML = `<span class="flash-term small">${U.esc(c.t.t)}</span><span class="flash-def">${U.esc(c.t.d)}</span>`;
      root.querySelector('[data-rate]').hidden = false;
    };
    root.querySelector('[data-know]').onclick = () => { known++; res.xp += 2; P.answer(true); deck.shift(); show(); };
    root.querySelector('[data-again]').onclick = () => {
      deck.shift();
      if (c.miss === 0) { c.miss = 1; deck.push(c); }          // покажем ещё раз в конце колоды
      else { P.toArchive({ type: 'term', ref: c.t.id }); }      // второй раз — в архив ошибок
      show();
    };
    G.hook({ kind: 'cards' });
  }
  show();
};

// ---------- Пары ----------
G.pairs = function (root, { title, back, terms, done }) {
  const eligible = terms.filter(t => t.d.length <= 190);
  const pick = U.sample(eligible.length >= 4 ? eligible : terms, Math.min(8, terms.length));
  const rounds = []; for (let i = 0; i < pick.length; i += 4) rounds.push(pick.slice(i, i + 4));
  if (rounds.length > 1 && rounds[rounds.length - 1].length < 2) rounds[rounds.length - 2].push(...rounds.pop());
  let r = 0; const res = { correct: 0, total: 0, xp: 0 };
  function show() {
    const set = rounds[r]; let sel = null; let left = set.length; const missed = new Set();
    const defs = U.shuffle(set);
    root.innerHTML = G.frame({ title, back, idx: r, total: rounds.length, counter: `раунд ${r + 1}/${rounds.length}`, body: `
      <p class="prompt">Выбери термин, затем его определение.</p>
      <div class="chips">${U.shuffle(set).map(t => `<button class="chip" data-term="${t.id}">${U.esc(t.t)}</button>`).join('')}</div>
      <div class="defs">${defs.map(t => `<button class="def" data-def="${t.id}">${U.esc(Q.mask(t.t, t.d))}</button>`).join('')}</div>
      <div class="fb" hidden></div>
      <button class="btn primary" data-next hidden>Дальше</button>` });
    const fb = root.querySelector('.fb');
    root.querySelectorAll('[data-term]').forEach(b => b.onclick = () => {
      if (b.classList.contains('done')) return;
      root.querySelectorAll('[data-term]').forEach(x => x.classList.remove('sel'));
      b.classList.add('sel'); sel = b.dataset.term; fb.hidden = true;
    });
    root.querySelectorAll('[data-def]').forEach(b => b.onclick = () => {
      if (b.classList.contains('done')) return;
      if (!sel) { fb.hidden = false; fb.className = 'fb'; fb.textContent = 'Сначала выбери термин сверху.'; return; }
      const termBtn = root.querySelector(`[data-term="${sel}"]`);
      if (b.dataset.def === sel) {
        const t = DB.term(sel);
        G.score(res, !missed.has(sel), null);
        termBtn.classList.add('done'); termBtn.classList.remove('sel'); b.classList.add('done');
        b.innerHTML = `<b>${U.esc(t.t)}</b> — ${U.esc(t.d)}`;
        sel = null; left--; fb.hidden = true;
        if (left === 0) G.next(root, r + 1 < rounds.length ? 'Следующий раунд' : 'Завершить', () => { r++; r < rounds.length ? show() : done(res); });
      } else {
        if (!missed.has(sel)) { missed.add(sel); P.answer(false); P.toArchive({ type: 'term', ref: sel }); }
        b.classList.add('shake'); setTimeout(() => b.classList.remove('shake'), 400);
        fb.hidden = false; fb.className = 'fb no'; fb.textContent = 'Не подходит. Перечитай определение и попробуй ещё раз.';
      }
    });
    G.hook({ kind: 'pairs', pairs: () => set.map(t => t.id) });
  }
  show();
};

// ---------- Лента времени ----------
G.timeline = function (root, { title, back, events, done }) {
  const list = U.sample(events, Math.min(5, events.length));
  const MIN = 1480, MAX = 1700;
  let i = 0; const res = { correct: 0, total: 0, xp: 0, exact: 0 }; const placed = [];
  function show() {
    const e = list[i]; let year = 1590;
    root.innerHTML = G.frame({ title, back, idx: i, total: list.length, body: `
      <p class="prompt">${e.y2 && !e.approx ? 'В каком году это началось?' : 'Когда это было?'} Поставь событие на ленту.</p>
      <div class="card qbody">${U.esc(Q.cap(e.text))}</div>
      <div class="year" aria-live="polite"><span data-year>${year}</span> г.</div>
      <input type="range" min="${MIN}" max="${MAX}" value="${year}" data-range aria-label="Год">
      <div class="ruler"><span>${MIN}</span><span>1550</span><span>1600</span><span>1650</span><span>${MAX}</span></div>
      <div class="row four">
        <button class="btn" data-d="-10">−10</button><button class="btn" data-d="-1">−1</button>
        <button class="btn" data-d="1">+1</button><button class="btn" data-d="10">+10</button>
      </div>
      <button class="btn primary" data-check>Проверить</button>
      <div class="fb" hidden></div>
      <button class="btn primary" data-next hidden>Дальше</button>` });
    const range = root.querySelector('[data-range]'), out = root.querySelector('[data-year]');
    const set = y => { year = Math.max(MIN, Math.min(MAX, y)); range.value = year; out.textContent = year; };
    range.oninput = () => set(+range.value);
    root.querySelectorAll('[data-d]').forEach(b => b.onclick = () => set(year + +b.dataset.d));
    root.querySelector('[data-check]').onclick = () => {
      const lo = e.y, hi = e.approx ? e.y2 : e.y;
      const diff = year < lo ? lo - year : year > hi ? year - hi : 0;
      const exact = diff === 0, near = diff > 0 && diff <= 5;
      G.score(res, exact, { type: 'year', ref: e.id }, 10);
      if (exact) res.exact++;
      if (near) { res.xp += 5; }
      root.querySelectorAll('[data-d],[data-check],[data-range]').forEach(b => b.disabled = true);
      placed.push({ e, year, exact });
      const pos = y => ((y - MIN) / (MAX - MIN) * 100).toFixed(1) + '%';
      const fb = root.querySelector('.fb');
      fb.hidden = false; fb.className = 'fb ' + (exact ? 'ok' : 'no');
      fb.innerHTML = `<div class="fb-head">${exact ? '✓ Точно!' : near ? `≈ Близко, но не точно (ошибка ${diff} ${U.plural(diff, 'год', 'года', 'лет')})` : `✕ Мимо на ${diff} ${U.plural(diff, 'год', 'года', 'лет')}`}</div>
        <div class="line"><i class="mark you" style="left:${pos(year)}" title="твой ответ"></i><i class="mark real" style="left:${pos(e.y)}"></i></div>
        <div class="legend"><span>○ твой ответ: ${year}</span><span>● верно: ${U.esc(e.date)}</span></div>
        <div class="fb-body"><b>${U.esc(e.date)}</b> — ${U.esc(e.text)}</div>
        ${!exact ? '<div class="fb-note">Добавлено в «Архив ошибок».</div>' : ''}`;
      G.next(root, i + 1 < list.length ? 'Дальше' : 'Посмотреть ленту', () => { i++; i < list.length ? show() : summary(); });
    };
    G.hook({ kind: 'timeline', expected: () => e.y, set });
  }
  function summary() {
    const sorted = placed.slice().sort((a, b) => a.e.y - b.e.y);
    root.innerHTML = G.frame({ title, back, idx: list.length, total: list.length, counter: 'итог', body: `
      <p class="prompt">Твоя лента времени</p>
      <ol class="tl">${sorted.map(p => `<li class="${p.exact ? 'ok' : 'no'}"><b>${U.esc(p.e.date)}</b><span>${U.esc(Q.cap(p.e.text))}</span>${p.exact ? '' : `<em>ты поставил(а): ${p.year}</em>`}</li>`).join('')}</ol>
      <button class="btn primary" data-next>Завершить</button>` });
    root.querySelector('[data-next]').onclick = () => { if (res.exact === list.length && list.length >= 2) P.grant('sharp_eye'); done(res); };
    G.hook({ kind: 'summary' });
  }
  show();
};

// ---------- Упорядочивание: цепочка событий и «Собери алгоритм» ----------
// items: [{ key, label, after }] в правильном порядке. after — что показать, когда элемент поставлен.
G.order = function (root, { title, back, rounds, prompt, done, archiveType }) {
  let r = 0; const res = { correct: 0, total: 0, xp: 0, errors: 0 };
  function show() {
    const items = rounds[r]; let pos = 0; let errs = 0;
    const cards = U.shuffle(items);
    root.innerHTML = G.frame({ title, back, idx: r, total: rounds.length, counter: rounds.length > 1 ? `раунд ${r + 1}/${rounds.length}` : '', body: `
      <p class="prompt">${U.esc(prompt)}</p>
      <ol class="placed" data-placed></ol>
      <div class="pile">${cards.map(it => `<button class="tile" data-key="${U.esc(it.key)}">${U.esc(it.label)}</button>`).join('')}</div>
      <div class="fb" hidden></div>
      <button class="btn primary" data-next hidden>Дальше</button>` });
    const placedEl = root.querySelector('[data-placed]'), fb = root.querySelector('.fb');
    root.querySelectorAll('[data-key]').forEach(b => b.onclick = () => {
      const want = items[pos];
      if (b.dataset.key === want.key) {
        const li = document.createElement('li');
        li.innerHTML = (want.after ? `<b>${U.esc(want.after)}</b> ` : '') + U.esc(want.label);
        placedEl.appendChild(li); b.remove(); pos++; fb.hidden = true;
        if (pos === items.length) {
          const ok = Math.max(0, items.length - errs);
          res.correct += ok; res.total += items.length; res.xp += ok * 5; res.errors += errs;
          for (let k = 0; k < ok; k++) P.answer(true);
          fb.hidden = false; fb.className = 'fb ' + (errs ? 'no' : 'ok');
          fb.innerHTML = `<div class="fb-head">${errs ? `Готово, ошибок: ${errs}` : '✓ Без ошибок!'}</div>`;
          G.next(root, r + 1 < rounds.length ? 'Следующий раунд' : 'Завершить', () => { r++; r < rounds.length ? show() : done(res); });
        }
      } else {
        errs++; P.answer(false);
        if (archiveType) P.toArchive({ type: archiveType, ref: b.dataset.key });
        b.classList.add('shake'); setTimeout(() => b.classList.remove('shake'), 400);
        fb.hidden = false; fb.className = 'fb no';
        fb.textContent = archiveType ? 'Не это. Подумай: что из оставшегося было раньше всего?' : 'Не это. Подумай: какой шаг идёт следующим?';
      }
    });
    G.hook({ kind: 'order', expected: () => items[pos] && items[pos].key });
  }
  show();
};

G.chainRounds = function (events) {
  // события с разными годами начала, раунды по 4
  const pool = U.shuffle(events); const rounds = [];
  const take = () => { const used = new Set(); const out = []; for (const e of pool.slice()) { if (out.length === 4) break; if (!used.has(e.y)) { used.add(e.y); out.push(e); pool.splice(pool.indexOf(e), 1); } } return out; };
  const n = events.length >= 7 ? 2 : 1;
  for (let k = 0; k < n; k++) { const r = take(); if (r.length >= 3) rounds.push(r.sort((a, b) => a.y - b.y)); }
  return rounds.map(r => r.map(e => ({ key: e.id, label: Q.cap(e.text), after: e.date })));
};

// ---------- Кто я? ----------
G.who = function (root, { title, back, persons, done }) {
  const list = U.shuffle(persons);
  let i = 0; const res = { correct: 0, total: 0, xp: 0 };
  function show() {
    const p = list[i]; let shown = 1;
    const q = Q.person(p);
    root.innerHTML = G.frame({ title, back, idx: i, total: list.length, body: `
      <p class="prompt">Кто я? Подсказки открываются по одной: чем меньше подсказок, тем больше очков.</p>
      <div class="card qbody" data-clues></div>
      <button class="btn ghost" data-more>Ещё подсказка</button>
      <div class="opts">${q.options.map((o, k) => `<button class="opt" data-k="${k}">${U.esc(o)}</button>`).join('')}</div>
      <div class="fb" hidden></div>
      <button class="btn primary" data-next hidden>Дальше</button>` });
    const cl = root.querySelector('[data-clues]'), more = root.querySelector('[data-more]');
    const draw = () => { cl.innerHTML = p.clues.slice(0, shown).map((c, k) => `<div>Подсказка ${k + 1}: ${U.esc(c)}</div>`).join(''); more.hidden = shown >= p.clues.length; };
    draw();
    more.onclick = () => { shown++; draw(); };
    root.querySelectorAll('.opt').forEach(b => b.onclick = () => {
      const k = +b.dataset.k; const ok = q.options[k] === q.answer;
      root.querySelectorAll('.opt').forEach((x, j) => { x.disabled = true; if (q.options[j] === q.answer) x.classList.add('right'); else if (j === k) x.classList.add('wrong'); });
      more.hidden = true;
      G.score(res, ok, { type: 'person', ref: p.id }, Math.max(4, 12 - (shown - 1) * 4));
      const fb = root.querySelector('.fb'); fb.hidden = false; fb.className = 'fb ' + (ok ? 'ok' : 'no');
      fb.innerHTML = `<div class="fb-head">${ok ? '✓ Верно!' : '✕ Неверно. Это ' + U.esc(p.name)}</div>
        <div class="person">${App.portrait(p)}<div><b>${U.esc(p.name)}</b><br>${p.clues.map(U.esc).join('<br>')}</div></div>
        ${!ok ? '<div class="fb-note">Добавлено в «Архив ошибок».</div>' : ''}`;
      G.next(root, i + 1 < list.length ? 'Дальше' : 'Завершить', () => { i++; i < list.length ? show() : done(res); });
    });
    G.hook({ kind: 'quiz', expected: () => q.options.indexOf(q.answer) });
  }
  show();
};

// ---------- Сортировка ----------
G.sort = function (root, { title, back, cfg, done }) {
  const items = U.shuffle(cfg.items);
  let i = 0; const res = { correct: 0, total: 0, xp: 0 };
  function show() {
    const [name, cat] = items[i]; const t = DB.termByName(name);
    root.innerHTML = G.frame({ title, back, idx: i, total: items.length, body: `
      <p class="prompt">${U.esc(cfg.title)}</p>
      <div class="card big">${U.esc(name)}</div>
      <div class="opts">${cfg.cats.map((c, k) => `<button class="opt" data-k="${k}">${U.esc(c)}</button>`).join('')}</div>
      <div class="fb" hidden></div>
      <button class="btn primary" data-next hidden>Дальше</button>` });
    root.querySelectorAll('.opt').forEach(b => b.onclick = () => {
      const k = +b.dataset.k, ok = k === cat;
      root.querySelectorAll('.opt').forEach((x, j) => { x.disabled = true; if (j === cat) x.classList.add('right'); else if (j === k) x.classList.add('wrong'); });
      G.score(res, ok, t && { type: 'term', ref: t.id });
      const fb = root.querySelector('.fb'); fb.hidden = false; fb.className = 'fb ' + (ok ? 'ok' : 'no');
      fb.innerHTML = `<div class="fb-head">${ok ? '✓ Верно' : '✕ Правильно: ' + U.esc(cfg.cats[cat])}</div>${t ? `<div class="fb-body"><b>${U.esc(t.t)}</b> — ${U.esc(t.d)}</div>` : ''}`;
      G.next(root, i + 1 < items.length ? 'Дальше' : 'Завершить', () => { i++; i < items.length ? show() : done(res); });
    });
    G.hook({ kind: 'quiz', expected: () => cat });
  }
  show();
};
