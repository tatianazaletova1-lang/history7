// Экраны и маршруты. Адреса: #/map, #/st/<id>, #/play/<id>/<шаг>, #/final, #/workshop, #/memos, #/memo/<id>,
// #/dict/<terms|dates|people>, #/archive, #/me.
'use strict';

const App = {
  root: null,
  init() {
    App.root = document.getElementById('app');
    window.addEventListener('hashchange', App.route);
    document.addEventListener('click', e => {
      const go = e.target.closest('[data-go]');
      if (go) { e.preventDefault(); location.hash = go.dataset.go; return; }
      const leave = e.target.closest('[data-act="leave"]');
      if (leave) { e.preventDefault(); if (App.root.querySelector('.game') && !confirm('Выйти? Прогресс этого шага не сохранится.')) return; location.hash = leave.dataset.href; }
    });
    App.route();
  },
  go(h) { if (location.hash === h) App.route(); else location.hash = h; },
  toast(msg, keep = false) { // keep — показать и на экране, куда сейчас перенаправим
    let t = document.getElementById('toast');
    if (!t) { t = document.createElement('div'); t.id = 'toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
    t.textContent = msg; t.classList.add('show'); App._keep = keep;
    clearTimeout(App._tt); App._tt = setTimeout(() => t.classList.remove('show'), 3200);
  },
  route() {
    window.__game = null;
    window.scrollTo(0, 0);
    const t = document.getElementById('toast');
    if (t && !App._keep) t.classList.remove('show'); // старое сообщение не тянется на новый экран
    App._keep = false;
    const h = location.hash.replace(/^#\/?/, '');
    const [a, b, c] = h.split('/');
    if (!P.s.name && a !== 'welcome') return App.go('#/welcome');
    switch (a) {
      case 'welcome': return Screens.welcome();
      case 'st': return Screens.station(b);
      case 'play': return Screens.play(b, c);
      case 'final': return Screens.final();
      case 'workshop': return Screens.workshop();
      case 'memos': return Screens.memos();
      case 'memo': return Screens.memo(b);
      case 'dict': return Screens.dict(b || 'terms');
      case 'archive': return Screens.archive();
      case 'me': return Screens.me();
      default: return Screens.map();
    }
  },
  nav(active) {
    const it = [['map', 'Путь', '#/map'], ['dict', 'Словарь', '#/dict/terms'], ['memos', 'Памятки', '#/memos'], ['me', 'Я', '#/me']];
    return `<nav class="tabs">${it.map(([k, l, href]) => `<button data-go="${href}" class="${k === active ? 'on' : ''}" ${k === active ? 'aria-current="page"' : ''}>${l}</button>`).join('')}</nav>`;
  },
  page(title, body, { back, nav } = {}) {
    App.root.innerHTML = `
      <header class="bar">
        ${back ? `<button class="icon" data-go="${back}" aria-label="Назад">←</button>` : '<span class="icon"></span>'}
        <div class="bar-title">${U.esc(title)}</div><span class="icon"></span>
      </header>
      <main class="page">${body}</main>${nav ? App.nav(nav) : ''}`;
  },
  stars(n, max = 3) { return `<span class="stars" aria-label="${n} из ${max} звёзд">${'★'.repeat(n)}${'☆'.repeat(max - n)}</span>`; },
  portrait(p) {
    if (p.portrait) return `<img class="portrait" src="${U.esc(p.portrait)}" alt="${U.esc(p.name)}">`;
    const ini = p.name.replace(/[^A-ZА-ЯЁ]/g, '').slice(0, 2);
    return `<div class="portrait empty" title="Портрет из учебника будет добавлен"><span>${U.esc(ini)}</span><small>портрет</small></div>`;
  },
  // ---------- Достижения: модальное окно ----------
  showQueue() {
    if (!P.queue.length || document.querySelector('.modal')) return;
    const id = P.queue.shift();
    App.showCard(id, true);
  },
  showCard(id, fromQueue) {
    const m = document.createElement('div');
    m.className = 'modal'; m.setAttribute('role', 'dialog'); m.setAttribute('aria-label', 'Достижение');
    m.innerHTML = `<div class="modal-in">
      ${fromQueue ? '<div class="modal-new">Новое достижение!</div>' : ''}
      ${Share.cardHTML(id)}
      <p class="hint">Сделай скриншот этой карточки и отправь в чат класса — или нажми «Поделиться».</p>
      <div class="row two"><button class="btn" data-close>${P.queue.length ? 'Следующее' : 'Закрыть'}</button><button class="btn primary" data-share>Поделиться</button></div>
    </div>`;
    document.body.appendChild(m);
    m.querySelector('[data-close]').onclick = () => { m.remove(); App.showQueue(); };
    m.querySelector('[data-share]').onclick = async () => {
      const r = await Share.send(id).catch(() => 'error');
      App.toast(r === 'shared' ? 'Отправлено!' : r === 'downloaded' ? 'Картинка сохранена — отправь её в чат' : r === 'cancel' ? 'Отменено' : 'Не получилось — сделай скриншот');
    };
  },
  // ---------- Итог шага ----------
  finish(ctx, res) {
    window.__game = null;
    const s = P.s; let msg = '', passed = true, stars = 0, extraXP = 0, nextHref = null, nextLabel = '';
    const pct = res.total ? Math.round(res.correct / res.total * 100) : 100;
    if (ctx.kind === 'test') {
      stars = pct === 100 ? 3 : pct >= 80 ? 2 : pct >= 60 ? 1 : 0;
      passed = pct >= 60;
      const prev = P.stationState(ctx.st);
      if (passed) {
        P.markStep(ctx.st, 'test');
        if (!prev.passed) { extraXP += 50; P.grant('seal_' + ctx.st); }
        if (stars > prev.stars) extraXP += 20 * (stars - prev.stars);
        if (stars === 3) P.grant('perfect');
        s.stations[ctx.st] = { passed: true, stars: Math.max(stars, prev.stars), best: Math.max(pct, prev.best) };
        const i = P.stationIndex(ctx.st);
        msg = 'Печать станции получена!';
        if (i + 1 < STATIONS.length) { nextHref = '#/st/' + STATIONS[i + 1].id; nextLabel = `Открыта станция ${i + 2}: ${STATIONS[i + 1].title}`; }
        else { nextHref = '#/final'; nextLabel = 'Открыт итоговый экзамен'; }
      } else {
        s.stations[ctx.st] = Object.assign({}, prev, { best: Math.max(pct, prev.best) });
        msg = 'Нужно 60% и больше. Загляни в «Архив ошибок» или пройди карточки ещё раз — и попробуй снова.';
      }
    } else if (ctx.kind === 'final') {
      passed = pct >= 70;
      if (passed) { if (!s.final || !s.final.passed) extraXP += 100; P.grant('chronist'); msg = 'Летопись 1488—1689 восстановлена. Ты — Хронист!'; }
      else msg = 'Нужно 70% и больше. Повтори ошибки в архиве и попробуй снова.';
      s.final = { passed: passed || !!(s.final && s.final.passed), best: Math.max(pct, (s.final && s.final.best) || 0) };
    } else if (ctx.kind === 'algo' || ctx.kind === 'memoterms') {
      const key = ctx.kind === 'algo' ? ctx.memo : 'terms';
      if (!s.algos[key]) extraXP += 15;
      s.algos[key] = true;
      if (MEMOS.every(m => s.algos[m.id])) P.grant('method');
    } else if (ctx.kind === 'archive') {
      msg = s.archive.length ? `В архиве осталось: ${s.archive.length}` : 'Архив пуст — все ошибки исправлены!';
    } else {
      // практический шаг станции
      const first = P.markStep(ctx.st, ctx.step);
      if (first) extraXP += (!res.total || pct >= 50) ? 20 : 5; // полный бонус — за старание, а не за просто «прокликивание»
      const steps = Path.steps(ctx.st); const i = steps.findIndex(x => x.id === ctx.step);
      if (steps[i + 1]) { nextHref = `#/play/${ctx.st}/${steps[i + 1].id}`; nextLabel = `Дальше: ${steps[i + 1].title}`; }
    }
    Store.save();
    P.addXP(res.xp + extraXP);
    const back = ctx.back;
    App.root.innerHTML = `
      <header class="bar"><span class="icon"></span><div class="bar-title">${U.esc(ctx.title)}</div><span class="icon"></span></header>
      <main class="page result">
        <div class="res-head ${passed ? 'ok' : 'no'}">${passed ? (ctx.kind === 'test' || ctx.kind === 'final' ? 'Испытание пройдено' : 'Шаг пройден') : 'Пока не пройдено'}</div>
        ${ctx.kind === 'test' ? `<div class="res-stars">${App.stars(stars)}</div>` : ''}
        ${res.total ? `<div class="res-num">${res.correct} из ${res.total} <small>(${pct}%)</small></div>` : ''}
        <div class="res-xp">+${res.xp + extraXP} опыта · ранг: ${U.esc(P.title())}</div>
        ${msg ? `<p class="res-msg">${U.esc(msg)}</p>` : ''}
        ${nextHref ? `<button class="btn primary" data-go="${nextHref}">${U.esc(nextLabel)}</button>` : ''}
        ${!passed ? `<button class="btn primary" data-retry>Попробовать снова</button>` : ''}
        <button class="btn" data-go="${back}">${back.startsWith('#/st/') ? 'К станции' : 'Назад'}</button>
        ${s.archive.length && ctx.kind !== 'archive' ? `<button class="btn ghost" data-go="#/archive">Архив ошибок (${s.archive.length})</button>` : ''}
      </main>`;
    const retry = App.root.querySelector('[data-retry]');
    if (retry) retry.onclick = () => App.route();
    G.hook({ kind: 'result', passed });
    setTimeout(App.showQueue, 250);
  }
};

const Screens = {
  welcome() {
    App.root.innerHTML = `
      <main class="page welcome">
        <div class="logo">ХРОНИСТ</div>
        <p class="lead">История Нового времени<br>конец XV — XVII в.</p>
        <div class="card story">
          <p>Летопись 1488—1689 годов рассыпалась: события, люди и слова перепутались.</p>
          <p>Ты — хронист. Пройди <b>8 станций</b>, верни каждое событие на свой год и поднимись по лестнице сословий: от <b>пилигрима</b> до <b>курфюрста</b>.</p>
        </div>
        <label class="field">Как тебя зовут? <small>(имя будет на карточках достижений)</small>
          <input id="name" maxlength="24" autocomplete="given-name" placeholder="Например, Аня">
        </label>
        <div class="err" id="err" role="alert"></div>
        <button class="btn primary" id="start">Начать путь</button>
      </main>`;
    const inp = document.getElementById('name');
    inp.value = P.s.name || '';
    const start = () => {
      const v = inp.value.trim().replace(/\s+/g, ' ');
      if (v.length < 2) { document.getElementById('err').textContent = 'Напиши имя — хотя бы 2 буквы.'; inp.focus(); return; }
      P.s.name = v; Store.save(); App.go('#/map');
    };
    document.getElementById('start').onclick = start;
    inp.onkeydown = e => { if (e.key === 'Enter') start(); };
  },

  map() {
    const s = P.s, ri = P.rankIndex(), r = P.rank(), nx = RANKS[ri + 1];
    const toNext = nx ? Math.round((s.xp - r.xp) / (nx.xp - r.xp) * 100) : 100;
    const stations = STATIONS.map((st, i) => {
      const open = P.stationOpen(st.id), state = P.stationState(st.id);
      const steps = Path.steps(st.id), done = steps.filter(x => P.stepDone(st.id, x.id)).length;
      const status = state.passed ? `${App.stars(state.stars)} печать` : open ? `шагов: ${done}/${steps.length}` : 'закрыта';
      return `<li class="stop ${state.passed ? 'passed' : open ? 'open' : 'locked'}">
        <button data-go="#/st/${st.id}" ${open ? '' : 'aria-disabled="true"'}>
          <span class="num">${state.passed ? '✓' : open ? i + 1 : '🔒︎'}</span>
          <span class="stop-body"><b>${i + 1}. ${U.esc(st.title)}</b><small>${U.esc(st.years)}</small></span>
          <span class="stop-st">${status}</span>
        </button></li>`;
    }).join('');
    const finalOpen = P.allPassed();
    App.page('Путь хрониста', `
      <section class="hero">
        <div class="hello">${U.esc(s.name)}</div>
        <div class="rank">Ранг: <b>${U.esc(P.title())}</b></div>
        <div class="rank-def">${U.esc(U.plain(r.term))} — ${U.esc(r.def)}</div>
        <div class="xp"><div class="meter"><i style="width:${toNext}%"></i></div>
          <small>${s.xp} опыта${nx ? ` · до ранга «${U.esc(nx.name || U.plain(nx.term))}»: ${nx.xp - s.xp}` : ' · высший ранг'}</small></div>
        <div class="ladder" aria-label="Лестница сословий">${RANKS.map((k, i) => `<span class="${i < ri ? 'past' : i === ri ? 'now' : ''}">${U.esc(k.name || U.plain(k.term))}</span>`).join('<i>›</i>')}</div>
      </section>
      ${s.archive.length ? `<button class="card alert" data-go="#/archive"><b>Архив ошибок: ${s.archive.length}</b><span>Исправь ошибки — получишь опыт</span></button>` : ''}
      <h2 class="h2">Станции: 1488 → 1689</h2>
      <ol class="path">${stations}
        <li class="stop final ${s.final && s.final.passed ? 'passed' : finalOpen ? 'open' : 'locked'}">
          <button data-go="#/final" ${finalOpen ? '' : 'aria-disabled="true"'}>
            <span class="num">${s.final && s.final.passed ? '♔' : finalOpen ? '★' : '🔒︎'}</span>
            <span class="stop-body"><b>Итоговый экзамен хрониста</b><small>вся летопись 1488—1689</small></span>
            <span class="stop-st">${s.final && s.final.passed ? 'сдан' : finalOpen ? 'открыт' : 'после 8 станций'}</span>
          </button></li>
      </ol>
      <h2 class="h2">В стороне от пути</h2>
      <button class="card side" data-go="#/workshop"><b>Мастерская хрониста</b><span>Памятки: собери алгоритмы — ${MEMOS.filter(m => s.algos[m.id]).length}/${MEMOS.length}</span></button>
      <button class="card side" data-go="#/dict/people"><b>Линии жизни</b><span>Правители и деятели на одной ленте</span></button>
    `, { nav: 'map' });
  },

  station(id) {
    const st = DB.station(id);
    if (!st) return App.go('#/map');
    if (!P.stationOpen(id)) {
      const prev = STATIONS[P.stationIndex(id) - 1];
      App.toast(`Станция закрыта. Сначала пройди «${prev.title}».`, true);
      return App.go('#/map');
    }
    const steps = Path.steps(id), state = P.stationState(id);
    const nextIdx = steps.findIndex(x => !P.stepDone(id, x.id));
    const terms = DB.terms(id), evs = DB.events(id), ps = DB.persons(id);
    App.page(`Станция ${st.n}`, `
      <h1 class="h1">${U.esc(st.title)}</h1>
      <p class="muted">${U.esc(st.years)} · ${terms.length} ${U.plural(terms.length, 'термин', 'термина', 'терминов')}${evs.length ? ` · ${evs.length} ${U.plural(evs.length, 'дата', 'даты', 'дат')}` : ''}${ps.length ? ` · ${ps.length} ${U.plural(ps.length, 'личность', 'личности', 'личностей')}` : ''}</p>
      ${state.passed ? `<div class="card seal">${App.stars(state.stars)} <b>Печать получена</b><small>лучший результат: ${state.best}%</small></div>` : ''}
      ${nextIdx >= 0 ? `<button class="btn primary" data-go="#/play/${id}/${steps[nextIdx].id}">${nextIdx === 0 ? 'Начать' : 'Продолжить'}: ${U.esc(steps[nextIdx].title)}</button>` : ''}
      <ol class="steps">${steps.map((x, i) => {
        const done = P.stepDone(id, x.id), open = P.stepOpen(id, i);
        return `<li class="${done ? 'done' : open ? 'open' : 'locked'}"><button data-go="#/play/${id}/${x.id}" ${open ? '' : 'aria-disabled="true"'}>
          <span class="num">${done ? '✓' : open ? i + 1 : '🔒︎'}</span><span><b>${U.esc(x.title)}</b><small>${U.esc(x.hint)}</small></span></button></li>`;
      }).join('')}</ol>
    `, { back: '#/map' });
  },

  play(id, stepId) {
    if (id === 'workshop') return Screens.playWorkshop(stepId);
    const st = DB.station(id);
    if (!st) return App.go('#/map');
    if (!P.stationOpen(id)) { App.toast('Эта станция пока закрыта.', true); return App.go('#/map'); }
    const steps = Path.steps(id), idx = steps.findIndex(x => x.id === stepId), step = steps[idx];
    if (!step) return App.go('#/st/' + id);
    if (!P.stepOpen(id, idx)) { App.toast('Сначала пройди предыдущие шаги станции.', true); return App.go('#/st/' + id); }
    const back = '#/st/' + id, title = step.title;
    const ctx = { kind: step.kind === 'test' ? 'test' : 'step', st: id, step: step.id, title, back };
    const done = res => App.finish(ctx, res);
    const root = App.root, terms = DB.terms(id), evs = DB.events(id), ps = DB.persons(id);
    switch (step.kind) {
      case 'scroll': return Screens.scroll(st, done);
      case 'cards': return G.cards(root, { title, back, terms, done });
      case 'pairs': return G.pairs(root, { title, back, terms, done });
      case 'timeline': return G.timeline(root, { title, back, events: evs, done });
      case 'chain': return G.order(root, { title, back, rounds: G.chainRounds(evs), prompt: 'Нажимай на события по порядку: от самого раннего к самому позднему.', done, archiveType: 'year' });
      case 'who': return G.who(root, { title, back, persons: ps, done });
      case 'sort': return G.sort(root, { title, back, cfg: st.sort, done });
      case 'test': return G.quiz(root, { title: 'Испытание: ' + st.title, back, questions: Q.stationTest(id), done });
    }
  },

  scroll(st, done) {
    const terms = DB.terms(st.id), evs = EVENTS.filter(e => e.s === st.id), ps = DB.persons(st.id);
    App.root.innerHTML = `
      <header class="bar"><button class="icon" data-go="#/st/${st.id}" aria-label="Назад">←</button><div class="bar-title">Свиток станции</div><span class="icon"></span></header>
      <main class="page">
        <h1 class="h1">${U.esc(st.title)}</h1>
        <p class="muted">Прочитай свиток. Дальше будут карточки, игры и испытание по этим материалам.</p>
        ${evs.length ? `<h2 class="h2">Даты</h2><ol class="tl">${evs.slice().sort((a, b) => a.y - b.y).map(e => `<li><b>${U.esc(e.date)}</b><span>${U.esc(Q.cap(e.text))}</span></li>`).join('')}</ol>` : ''}
        ${ps.length ? `<h2 class="h2">Личности</h2>${ps.map(p => `<div class="person card">${App.portrait(p)}<div><b>${U.esc(p.name)}</b><br>${p.clues.map(U.esc).join('<br>')}</div></div>`).join('')}` : ''}
        <h2 class="h2">Термины</h2>
        <dl class="terms">${terms.map(t => `<div><dt>${U.esc(t.t)}</dt><dd>${U.esc(t.d)}</dd></div>`).join('')}</dl>
        <button class="btn primary" data-done>Я прочитал(а) свиток</button>
      </main>`;
    App.root.querySelector('[data-done]').onclick = () => done({ correct: 0, total: 0, xp: 0 });
    G.hook({ kind: 'scroll' });
  },

  final() {
    if (!P.allPassed()) {
      App.toast(`Итоговый экзамен откроется после всех 8 станций (пройдено: ${P.passedCount()}).`, true);
      return App.go('#/map');
    }
    const ctx = { kind: 'final', title: 'Итоговый экзамен', back: '#/map' };
    G.quiz(App.root, { title: 'Итоговый экзамен', back: '#/map', questions: Q.finalExam(), done: res => App.finish(ctx, res) });
  },

  workshop() {
    const s = P.s;
    App.page('Мастерская хрониста', `
      <p class="muted">Памятки учебника — как работать с историческим материалом. Здесь можно потренироваться собирать их шаги по порядку. Мастерская открыта всегда и не закрывает станции.</p>
      <button class="card side" data-go="#/play/workshop/terms"><b>${s.algos.terms ? '✓ ' : ''}Понятия памяток</b><span>Сообщение, доклад, тезис, легенда карты…</span></button>
      <h2 class="h2">Собери алгоритм</h2>
      <ol class="steps">${MEMOS.map(m => `<li class="${s.algos[m.id] ? 'done' : 'open'}"><button data-go="#/play/workshop/${m.id}"><span class="num">${s.algos[m.id] ? '✓' : '•'}</span><span><b>${U.esc(m.title)}</b><small>${m.algo.length} шагов</small></span></button></li>`).join('')}</ol>
      <button class="btn" data-go="#/memos">Открыть памятки целиком</button>
    `, { back: '#/map' });
  },

  playWorkshop(key) {
    const back = '#/workshop';
    if (key === 'terms') {
      const ctx = { kind: 'memoterms', title: 'Понятия памяток', back };
      const qs = U.sample(DB.memoTerms(), 8).map(t => Q.term(t));
      return G.quiz(App.root, { title: ctx.title, back, questions: qs, done: res => App.finish(ctx, res) });
    }
    const m = DB.memo(key);
    if (!m) return App.go(back);
    const ctx = { kind: 'algo', memo: m.id, title: 'Собери алгоритм', back };
    G.order(App.root, { title: 'Собери алгоритм', back, rounds: [m.algo.map((x, i) => ({ key: 's' + i, label: x, after: (i + 1) + '.' }))], prompt: `«${m.title}»: нажимай на шаги по порядку.`, done: res => App.finish(ctx, res) });
  },

  memos() {
    App.page('Памятки', `
      <p class="muted">Памятки из учебника. Открой нужную, когда готовишь план, сообщение, доклад или проект.</p>
      <ol class="steps">${MEMOS.map((m, i) => `<li class="open"><button data-go="#/memo/${m.id}"><span class="num">${i + 1}</span><span><b>${U.esc(m.title)}</b></span></button></li>`).join('')}</ol>
    `, { nav: 'memos' });
  },

  memo(id) {
    const m = DB.memo(id);
    if (!m) return App.go('#/memos');
    const flow = m.flow ? `<div class="flow"><div class="flow-t">${U.esc(m.flowTitle)}</div>${m.flow.map(f => `<div class="flow-b">${U.esc(f)}</div>`).join('<div class="flow-a">↓</div>')}</div>` : '';
    App.page('Памятка', `
      <h1 class="h1">${U.esc(m.title)}</h1>
      ${m.defs.filter(d => !(m.notes || []).some(n => n.toLowerCase().includes(U.plain(d.t).toLowerCase() + ' —'))).filter(d => !['Тезис', 'Вывод (в доказательстве)'].includes(d.t)).map(d => `<p><b>${U.esc(d.t)}</b> — ${U.esc(d.d)}</p>`).join('')}
      ${flow}
      <ol class="memo">${m.steps.map(s => `<li>${U.esc(s.text)}${s.sub ? `<ul>${s.sub.map(x => `<li>${U.esc(x)}</li>`).join('')}</ul>` : ''}</li>`).join('')}</ol>
      ${m.table ? `<table class="tbl"><tr>${m.table.map(c => `<th>${U.esc(c)}</th>`).join('')}</tr><tr>${m.table.map(() => '<td>&nbsp;</td>').join('')}</tr></table>` : ''}
      ${(m.notes || []).map(n => `<div class="note">${U.esc(n)}</div>`).join('')}
      <button class="btn primary" data-go="#/play/workshop/${m.id}">Потренироваться: собери алгоритм</button>
    `, { back: '#/memos', nav: 'memos' });
  },

  dict(tab) {
    const tabs = `<div class="seg">${[['terms', 'Термины'], ['dates', 'Даты'], ['people', 'Личности']].map(([k, l]) => `<button data-go="#/dict/${k}" class="${k === tab ? 'on' : ''}">${l}</button>`).join('')}</div>`;
    if (tab === 'dates') {
      return App.page('Словарь', tabs + `<p class="muted">Хронология событий конца XV — XVII в. (как в учебнике).</p>
        <ol class="tl">${EVENTS.filter(e => !e.src).map(e => `<li><b>${U.esc(e.date)}</b><span>${U.esc(Q.cap(e.text))}</span></li>`).join('')}</ol>`, { nav: 'dict' });
    }
    if (tab === 'people') {
      const MIN = 1480, MAX = 1720, pos = y => ((y - MIN) / (MAX - MIN) * 100).toFixed(2);
      const lifers = PERSONS.filter(p => p.life).sort((a, b) => a.life[0] - b.life[0]);
      return App.page('Словарь', tabs + `
        <h2 class="h2">Линии жизни</h2>
        <p class="muted">Тонкая линия — годы жизни, толстая — годы правления. Видно, кто жил в одно время.</p>
        <div class="lives">
          <div class="lives-axis">${[1500, 1550, 1600, 1650, 1700].map(y => `<span style="left:${pos(y)}%">${y}</span>`).join('')}</div>
          ${lifers.map(p => `<div class="life"><div class="life-name">${U.esc(p.name)} <small>${p.life[0]}—${p.life[1]}</small></div>
            <div class="life-track"><i class="life-l" style="left:${pos(p.life[0])}%;width:${pos(p.life[1]) - pos(p.life[0])}%"></i><i class="life-r" style="left:${pos(p.rule[0])}%;width:${pos(p.rule[1]) - pos(p.rule[0])}%"></i></div></div>`).join('')}
        </div>
        <h2 class="h2">Все личности</h2>
        ${PERSONS.map(p => `<div class="person card">${App.portrait(p)}<div><b>${U.esc(p.name)}</b><br>${p.clues.map(U.esc).join('<br>')}</div></div>`).join('')}
      `, { nav: 'dict' });
    }
    App.page('Словарь', tabs + `
      <input class="search" id="q" type="search" placeholder="Найти термин…" aria-label="Поиск по словарю">
      <select id="f" class="search" aria-label="Тема"><option value="">Все темы (${TERMS.length})</option>${STATIONS.map(s => `<option value="${s.id}">${U.esc(s.title)}</option>`).join('')}<option value="general">Общие понятия</option></select>
      <dl class="terms" id="list"></dl>`, { nav: 'dict' });
    const q = document.getElementById('q'), f = document.getElementById('f'), list = document.getElementById('list');
    const draw = () => {
      const v = U.plain(q.value.trim().toLowerCase());
      const items = TERMS.filter(t => (!f.value || t.s === f.value) && (!v || U.plain(t.t).toLowerCase().includes(v)));
      list.innerHTML = items.length ? items.map(t => `<div><dt>${U.esc(t.t)}</dt><dd>${U.esc(t.d)}</dd></div>`).join('') : '<p class="muted">Ничего не найдено. Проверь написание.</p>';
    };
    q.oninput = draw; f.onchange = draw; draw();
  },

  archive() {
    const keys = P.s.archive.slice();
    if (!keys.length) return App.page('Архив ошибок', `<p class="muted">Архив пуст. Сюда попадают термины, даты и личности, в которых ты ошибся(-лась), — чтобы повторить их позже.</p><button class="btn" data-go="#/map">К пути</button>`, { back: '#/map' });
    const qs = U.shuffle(keys).slice(0, 10).map(Q.fromArchive).filter(Boolean);
    const ctx = { kind: 'archive', title: 'Архив ошибок', back: '#/map' };
    G.quiz(App.root, { title: `Архив ошибок (${keys.length})`, back: '#/map', questions: qs, archiveMode: true, done: res => App.finish(ctx, res) });
  },

  me() {
    const s = P.s, r = P.rank();
    const got = ACHIEVEMENTS.filter(a => s.ach[a.id]).length;
    App.page('Мой прогресс', `
      <section class="hero">
        <div class="hello">${U.esc(s.name)}</div>
        <div class="rank">Ранг: <b>${U.esc(P.title())}</b></div>
        <div class="rank-def">${U.esc(U.plain(r.term))} — ${U.esc(r.def)}</div>
      </section>
      <div class="stats">
        <div><b>${P.passedCount()}/${STATIONS.length}</b><small>станций</small></div>
        <div><b>${P.stars()}</b><small>звёзд</small></div>
        <div><b>${s.xp}</b><small>опыта</small></div>
        <div><b>${s.best}</b><small>лучшая серия</small></div>
      </div>
      <h2 class="h2">Достижения: ${got}/${ACHIEVEMENTS.length}</h2>
      <p class="muted">Нажми на полученное достижение, чтобы открыть карточку для скриншота.</p>
      <div class="achs">${ACHIEVEMENTS.map(a => `<button class="ach ${s.ach[a.id] ? 'got' : ''}" data-ach="${a.id}" ${s.ach[a.id] ? '' : 'aria-disabled="true"'}><span>${a.sym}</span><small>${U.esc(a.title)}</small></button>`).join('')}</div>
      <h2 class="h2">Настройки</h2>
      <button class="btn" data-rename>Изменить имя</button>
      <button class="btn ghost danger" data-reset>Начать путь заново</button>
    `, { nav: 'me' });
    App.root.querySelectorAll('[data-ach]').forEach(b => b.onclick = () => {
      if (!s.ach[b.dataset.ach]) { const a = ACHIEVEMENTS.find(x => x.id === b.dataset.ach); return App.toast(`Ещё не получено: ${a.text || a.title}`); }
      App.showCard(b.dataset.ach);
    });
    App.root.querySelector('[data-rename]').onclick = () => {
      const v = (prompt('Твоё имя для карточек достижений:', s.name) || '').trim();
      if (v.length >= 2) { s.name = v.slice(0, 24); Store.save(); Screens.me(); } else if (v) App.toast('Имя — хотя бы 2 буквы.');
    };
    App.root.querySelector('[data-reset]').onclick = () => {
      if (confirm('Стереть весь прогресс и начать путь заново? Это нельзя отменить.')) { Store.reset(); P.queue = []; App.go('#/welcome'); }
    };
  }
};

document.addEventListener('DOMContentLoaded', App.init);
