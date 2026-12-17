// Смоук-тесты «Хрониста» (React + Fluid Functionalism) в эмуляции телефона.
// Запуск: собрать (cd app && npm run build), из папки docs поднять сервер (python3 -m http.server 8765),
// затем: node tests/smoke.js [папка для скриншотов]
const { chromium, devices } = require('playwright');
const fs = require('fs');
const path = require('path');

const URL = process.env.URL || 'http://localhost:8765/';
const SHOTS = process.argv[2] || path.join(__dirname, 'shots');
fs.mkdirSync(SHOTS, { recursive: true });

const results = [];
function check(name, ok, detail = '') { results.push({ name, ok: !!ok, detail }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`); }

async function newPhone(browser, device = 'iPhone 13') {
  const ctx = await browser.newContext({ ...devices[device], acceptDownloads: true });
  const page = await ctx.newPage();
  page.errors = [];
  page.on('pageerror', e => page.errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') page.errors.push(m.text()); });
  page.on('dialog', d => d.accept());
  await page.goto(URL);
  return { ctx, page };
}
const game = p => p.evaluate(() => window.__game && { kind: window.__game.kind, exp: window.__game.expected ? window.__game.expected() : null, pairs: window.__game.pairs ? window.__game.pairs() : null });
const shot = (p, name, full = false) => p.screenshot({ path: path.join(SHOTS, name + '.png'), fullPage: full });
const overflow = p => p.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1);

// Закрыть всплывающие карточки достижений, вернуть их id
async function closeModals(p) {
  const seen = [];
  await p.waitForTimeout(350);
  const OPEN = '.modal[data-state="open"]';
  while (await p.$(OPEN)) {
    seen.push(await p.getAttribute(`${OPEN} [data-brag]`, 'data-brag'));
    await p.click(`${OPEN} [data-close]`);
    await p.waitForTimeout(450); // окно уходит, следующее достижение из очереди появляется
  }
  return seen;
}

// Пройти текущий шаг (игру) до экрана итога. correct=false — отвечать неверно, где можно.
async function playToResult(p, correct = true, opts = {}) {
  for (let guard = 0; guard < 400; guard++) {
    const g = await game(p);
    if (!g) { await p.waitForTimeout(50); continue; }
    if (g.kind === 'result') return closeModals(p);
    if (g.kind === 'scroll') { await p.click('[data-done]'); continue; }
    if (g.kind === 'summary') { await p.click('[data-next]'); continue; }
    if (g.kind === 'cards') {
      if (await p.$('[data-flip]:not(.flipped)')) await p.click('[data-flip]');
      await p.click(correct ? '[data-know]' : '[data-again]');
      continue;
    }
    if (g.kind === 'quiz') {
      const n = (await p.$$('.opt')).length;
      const k = correct ? g.exp : (g.exp + 1) % n;
      await p.click(`.opt[data-k="${k}"]`);
      await p.click('[data-next]');
      continue;
    }
    if (g.kind === 'pairs') {
      for (const id of g.pairs) {
        if (await p.$(`[data-term="${id}"].done`)) continue;
        await p.click(`[data-term="${id}"]`);
        if (!correct) { const wrong = await p.$(`[data-def]:not(.done):not([data-def="${id}"])`); if (wrong) await wrong.click(); }
        await p.click(`[data-def="${id}"]`);
      }
      await p.click('[data-next]');
      continue;
    }
    if (g.kind === 'timeline') {
      await p.evaluate(y => window.__game.set(y), correct ? g.exp : g.exp + 30);
      await p.click('[data-check]');
      await p.click('[data-next]');
      continue;
    }
    if (g.kind === 'order') {
      if (!correct) {
        const keys = await p.$$eval('.pile [data-key]', els => els.map(e => e.dataset.key));
        const wrong = keys.find(k => k !== g.exp);
        if (wrong) await p.click(`[data-key="${wrong}"]`);
      }
      if (g.exp) await p.click(`[data-key="${g.exp}"]`);
      const nxt = await p.$('[data-next]:not([hidden])');
      if (nxt) await nxt.click();
      continue;
    }
    throw new Error('Неизвестная игра: ' + g.kind);
  }
  throw new Error('Игра не закончилась');
}
const text = p => p.evaluate(() => document.getElementById('app').innerText);
const toastShown = async p => !!(await p.$('#toast'));
const state = p => p.evaluate(() => JSON.parse(localStorage.getItem('chronist.v1')));

(async () => {
  const browser = await chromium.launch();

  // ===================== Смоук 1: первая станция новичка =====================
  {
    console.log('\n=== Смоук 1: новичок проходит первую станцию ===');
    const { ctx, page: p } = await newPhone(browser);
    check('С1 первый запуск ведёт на приветствие', (await p.evaluate(() => location.hash)) === '#/welcome');
    await shot(p, '01_welcome');
    check('С1 приветствие: жирные слова не рвут строку', (await p.$$eval('.story b', els => els.every(e => getComputedStyle(e).display === 'inline'))));
    await p.fill('#name', 'Аня'); await p.click('#start'); await p.waitForTimeout(200);
    const map = await text(p);
    check('С1 на карте видны все 8 станций и итоговый экзамен', ['Великие открытия', 'Возрождение и наука', 'Новая экономика', 'Реформация', 'Монархи', 'Войны и союзы', 'Английская революция', 'Страны Востока', 'Итоговый экзамен'].every(s => map.includes(s)));
    check('С1 открыты сразу все 8 станций, закрыт только итоговый экзамен', (await p.$$('.stop.open')).length === 8 && (await p.$$('.stop.locked')).length === 1);
    check('С1 видна лестница сословий от пилигрима до курфюрста', map.includes('Пилигрим') && map.includes('Курфюрст'));
    await shot(p, '02_map');
    await p.click('[data-go="#/st/open"]'); await p.waitForTimeout(250);
    check('С1 станция 1: 7 шагов, открыт только первый', (await p.$$('.step')).length === 7 && (await p.$$('.step.open')).length === 1);
    await shot(p, '03_station');
    const seenAch = [];
    const shotsByKind = {};
    for (let i = 0; i < 7; i++) {
      await p.click('main button[data-go^="#/play/open/"]'); // «Начать / Продолжить: …»
      await p.waitForTimeout(150);
      const g = await game(p);
      if (!shotsByKind[g.kind]) { shotsByKind[g.kind] = 1; await shot(p, `04_game_${i}_${g.kind}`); }
      if (g.kind === 'timeline') { await p.evaluate(y => window.__game.set(y), g.exp); await p.click('[data-check]'); await shot(p, '05_timeline_feedback'); await p.click('[data-next]'); }
      if (g.kind === 'quiz' && i === 6) { await p.click(`.opt[data-k="${g.exp}"]`); await shot(p, '06_test_feedback'); await p.click('[data-next]'); }
      seenAch.push(...await playToResult(p, true));
      if (i === 6) await shot(p, '07_test_result');
      const back = await p.$('.result [data-go^="#/st/open"]');
      if (i < 6) { await p.goto(URL + '#/st/open'); await p.waitForTimeout(100); }
    }
    const st = await state(p);
    check('С1 станция 1 пройдена, печать получена', st.stations.open && st.stations.open.passed && st.ach.seal_open, `звёзд: ${st.stations.open && st.stations.open.stars}`);
    check('С1 получены промежуточные достижения', seenAch.includes('first_step') && seenAch.includes('seal_open'), seenAch.join(', '));
    check('С1 ранг повышен до «Бакалавр» после первой станции', st.xp >= 250 && seenAch.includes('rank_1'), `опыт: ${st.xp}`);
    await p.goto(URL + '#/map'); await p.waitForTimeout(150);
    check('С1 на карте: станция 1 с печатью, остальные 7 открыты', (await p.$$('.stop.open')).length === 7 && (await p.$$('.stop.passed')).length === 1);
    await p.reload(); await p.waitForTimeout(200);
    const map2 = await text(p);
    check('С1 после перезагрузки прогресс на месте', map2.includes('Бакалавр') && (await p.$$('.stop.passed')).length === 1);
    await shot(p, '08_map_after_station1');
    check('С1 нет горизонтальной прокрутки', !(await overflow(p)));
    check('С1 нет ошибок JavaScript', p.errors.length === 0, p.errors.join(' | '));

    // ===================== Смоук 2: похвастушка, памятки, словарь =====================
    console.log('\n=== Смоук 2: похвастушка, памятки, словарь ===');
    await p.goto(URL + '#/me'); await p.waitForTimeout(150);
    const got = (await p.$$('.ach.got')).length;
    check('С2 в профиле видны полученные достижения', got >= 3, `получено: ${got}`);
    await shot(p, '09_profile', true);
    await p.click('.ach.got[data-ach="seal_open"]'); await p.waitForTimeout(350);
    const card = await p.$('.modal .brag');
    const cardText = card ? await card.innerText() : '';
    check('С2 карточка для скриншота: имя, ранг, достижение, статистика', cardText.includes('Аня') && cardText.includes('Бакалавр') && cardText.includes('Великие открытия') && cardText.includes('Станций: 1/8'));
    await shot(p, '10_brag_card');
    const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 5000 }).catch(() => null), p.click('.modal [data-share]')]);
    if (dl) {
      const f = path.join(SHOTS, '11_brag_share.png'); await dl.saveAs(f);
      const size = fs.statSync(f).size;
      check('С2 «Поделиться» отдаёт картинку PNG', size > 20000 && fs.readFileSync(f).slice(1, 4).toString() === 'PNG', `${Math.round(size / 1024)} КБ`);
    } else check('С2 «Поделиться» отдаёт картинку PNG', false, 'нет скачивания');
    await p.click('.modal [data-close]'); await p.waitForTimeout(300);
    await p.goto(URL + '#/memos'); await p.waitForTimeout(100);
    await p.waitForTimeout(300);
    check('С2 сообщение «Поделиться» не висит на следующем экране', !(await toastShown(p)));
    check('С2 в библиотеке 10 памяток', (await p.$$('.steps [data-slot=card]')).length === 10);
    await p.click('[data-go="#/memo/proof"]'); await p.waitForTimeout(100);
    const memo = await text(p);
    check('С2 памятка «Как доказывать» открывается с текстом и схемой', memo.includes('Структура доказательства') && memo.includes('контраргументы'));
    await shot(p, '12_memo', true);
    await p.click('[data-go="#/play/workshop/proof"]'); await p.waitForTimeout(100);
    await shot(p, '13_algo');
    await playToResult(p, true);
    await p.goto(URL + '#/workshop'); await p.waitForTimeout(100);
    check('С2 «Собери алгоритм» засчитан в Мастерской', (await p.$$('.steps .done')).length === 1);
    await p.goto(URL + '#/dict/terms'); await p.waitForTimeout(100);
    check('С2 словарь: все 118 терминов', (await p.$$('.terms > div')).length === 118);
    await p.fill('#q', 'инквиз'); await p.waitForTimeout(100);
    check('С2 поиск по словарю находит «Инквизиция»', (await p.$$eval('.terms dt', e => e.map(x => x.textContent))).join() === 'Инквизиция');
    await p.fill('#q', 'аутодафе'); await p.waitForTimeout(50);
    check('С2 поиск находит слово с ударением («Аутодафе́»)', (await p.$$('.terms dt')).length === 1);
    await p.goto(URL + '#/dict/dates'); await p.waitForTimeout(100);
    check('С2 хронология: все 52 строки учебника', (await p.$$('.tl li')).length === 52);
    await p.goto(URL + '#/dict/people'); await p.waitForTimeout(100);
    check('С2 линии жизни: 10 правителей и деятелей с годами жизни', (await p.$$('.life')).length === 10);
    const imgs = await p.$$eval('.person img', els => els.map(e => ({ ok: e.complete && e.naturalWidth > 0, alt: e.alt })));
    // картинки ленивые: подгружаем все сразу, ждём не дольше 10 с
    await p.evaluate(() => Promise.race([new Promise(r => setTimeout(r, 10000)), Promise.all([...document.querySelectorAll('.person img')].map(i => { i.loading = 'eager'; return i.complete ? 0 : new Promise(r => { i.onload = i.onerror = r }) }))]));
    const loaded = await p.$$eval('.person img', els => els.filter(e => e.naturalWidth > 0).length);
    check('С2 портреты: у всех 20 личностей портрет загрузился', imgs.length === 20 && loaded === 20, `загружено: ${loaded}/${imgs.length}`);
    const credits = await p.$$eval('.person .credit', els => els.map(e => e.textContent));
    check('С2 портреты: у каждого подписан источник и лицензия', credits.length === 20 && credits.every(c => c.includes('Викисклад')));
    check('С2 портреты: посмертные и памятник отмечены', ['Колумб', 'Кортес', 'Магеллан', 'Писарро', 'Коперник', 'Бруно'].every(n => credits.some(c => c.includes('после смерти ' + n))) && credits.some(c => c.includes('памятник')));
    await shot(p, '14_lives');
    check('С2 нет ошибок JavaScript', p.errors.length === 0, p.errors.join(' | '));
    await ctx.close();
  }

  // ===================== Неверный путь =====================
  {
    console.log('\n=== Неверный путь ===');
    const { ctx, page: p } = await newPhone(browser, 'Galaxy S8'); // узкий экран 360 px
    await p.click('#start'); await p.waitForTimeout(100);
    check('Н пустое имя не пускает дальше и объясняет почему', (await p.textContent('#err')).includes('2 буквы') && (await p.evaluate(() => location.hash)) === '#/welcome');
    await p.fill('#name', '   '); await p.click('#start');
    check('Н имя из пробелов не принимается', (await p.evaluate(() => location.hash)) === '#/welcome');
    await p.fill('#name', 'Петя'); await p.click('#start'); await p.waitForTimeout(150);
    await p.click('[data-go="#/st/england"]'); await p.waitForTimeout(250);
    check('Н новичок сразу заходит на станцию 7 (все открыты)', (await p.evaluate(() => location.hash)) === '#/st/england' && (await text(p)).includes('Английская революция'));
    await p.click('main button[data-go="#/play/england/scroll"]'); await p.waitForTimeout(200);
    check('Н на станции 7 можно начать с её свитка', (await game(p) || {}).kind === 'scroll');
    await p.goto(URL + '#/final'); await p.waitForTimeout(200);
    check('Н итоговый экзамен закрыт до 8 печатей и объясняет почему', (await text(p)).includes('печати всех 8 станций') && !!(await p.$('.locked')));
    await shot(p, '20_final_locked');
    await p.goto(URL + '#/play/open/test'); await p.waitForTimeout(200);
    check('Н испытание нельзя открыть, пропустив шаги: подсказка, какой шаг первый', (await text(p)).includes('Сначала пройди шаг «Свиток станции»') && (await game(p) || {}).kind === 'locked');
    await shot(p, '20b_step_locked');
    await p.goto(URL + '#/play/open/nonsense'); await p.waitForTimeout(100);
    check('Н несуществующий шаг ведёт на станцию', (await p.evaluate(() => location.hash)) === '#/st/open');
    await p.goto(URL + '#/what/ever'); await p.waitForTimeout(100);
    check('Н несуществующий адрес показывает карту', (await text(p)).includes('Путь хрониста'));

    // Проходим практику с ошибками
    for (const step of ['scroll', 'cards', 'pairs', 'timeline', 'chain', 'who']) {
      await p.goto(URL + `#/play/open/${step}`); await p.waitForTimeout(120);
      if (step === 'cards') {
        check('Н карточки: кнопки «Знаю/Ещё не знаю» скрыты до переворота', !(await p.isVisible('[data-know]')) && !(await p.isVisible('[data-again]')));
        await p.click('[data-flip]');
        check('Н карточки: после переворота кнопки появились', await p.isVisible('[data-know]'));
      }
      if (step === 'pairs') {
        check('Н пары: «Дальше» скрыта, пока раунд не собран', !(await p.isVisible('[data-next]')));
        const g = await game(p);
        await p.click(`[data-term="${g.pairs[0]}"]`); await p.click(`[data-def="${g.pairs[1]}"]`);
        check('Н пары: неверное сопоставление — подсказка, термин не засчитан', (await p.textContent('.fb')).includes('Не подходит') && !(await p.$(`[data-term="${g.pairs[0]}"].done`)));
        await shot(p, '21_pairs_wrong');
      }
      if (step === 'timeline') {
        const g = await game(p);
        await p.evaluate(y => window.__game.set(y), g.exp + 3); await p.click('[data-check]');
        check('Н лента: промах на 3 года — «близко», верный год показан', (await p.textContent('.fb')).includes('Близко') && (await p.textContent('.fb')).includes('Архив'));
        await shot(p, '22_timeline_near');
        await p.click('[data-next]');
      }
      if (step === 'chain') {
        const g = await game(p);
        check('Н цепочка: «Дальше» скрыта до конца раунда', !(await p.isVisible('[data-next]')));
        const keys = await p.$$eval('.pile [data-key]', e => e.map(x => x.dataset.key));
        await p.click(`[data-key="${keys.find(k => k !== g.exp)}"]`);
        check('Н цепочка: неверный порядок не принимается', (await p.textContent('.fb')).includes('Не это') && (await p.$$('.placed li')).length === 0);
        await shot(p, '23_chain_wrong');
      }
      await playToResult(p, false);
    }
    let st = await state(p);
    check('Н ошибки попали в архив', st.archive.length >= 5, `в архиве: ${st.archive.length}`);
    await p.goto(URL + '#/play/open/test'); await p.waitForTimeout(120);
    const g = await game(p);
    await p.click(`.opt[data-k="${(g.exp + 1) % (await p.$$('.opt')).length}"]`);
    const fb = await p.textContent('.fb');
    check('Н испытание: неверный ответ показывает правильный и пояснение', fb.includes('Неверно. Правильный ответ') && fb.includes('Архив'));
    await shot(p, '24_test_wrong');
    await p.click('[data-next]');
    await playToResult(p, false);
    const res = await text(p);
    check('Н испытание провалено: «Пока не пройдено», 0 звёзд, есть «Попробовать снова»', res.includes('Пока не пройдено') && res.includes('☆☆☆') && res.includes('Попробовать снова'));
    await shot(p, '25_test_failed');
    st = await state(p);
    check('Н ответы наугад почти не дают опыта (бонус шага урезан)', st.xp < 120, `опыт: ${st.xp}`);
    check('Н после провала печать станции не выдаётся', !(st.stations.open && st.stations.open.passed) && !st.ach.seal_open);
    await p.goto(URL + '#/map'); await p.waitForTimeout(100);
    check('Н на карте появился «Архив ошибок»', (await text(p)).includes('Архив ошибок'));
    await shot(p, '26_map_archive');
    const before = st.archive.length;
    await p.goto(URL + '#/archive'); await p.waitForTimeout(120);
    await playToResult(p, true);
    st = await state(p);
    check('Н верные ответы в архиве убирают ошибки', st.archive.length < before, `${before} → ${st.archive.length}`);
    // Выход из игры посреди шага
    await p.goto(URL + '#/play/open/cards'); await p.waitForTimeout(100);
    await p.click('[data-act="leave"]'); await p.waitForTimeout(250);
    check('Н кнопка ✕ в игре сначала спрашивает', !!(await p.$('[data-confirm-leave]')) && (await p.evaluate(() => location.hash)) === '#/play/open/cards');
    await shot(p, '27_leave_dialog');
    await p.click('[data-stay]'); await p.waitForTimeout(250);
    check('Н «Остаться» оставляет в игре', (await game(p) || {}).kind === 'cards');
    await p.click('[data-act="leave"]'); await p.waitForTimeout(250);
    await p.click('[data-confirm-leave]'); await p.waitForTimeout(250);
    check('Н «Выйти» выводит к станции', (await p.evaluate(() => location.hash)) === '#/st/open');
    check('Н нет горизонтальной прокрутки на 360 px', !(await overflow(p)));
    // Сброс
    await p.goto(URL + '#/me'); await p.waitForTimeout(100);
    await p.click('[data-reset]'); await p.waitForTimeout(250);
    await p.click('[data-confirm-reset]'); await p.waitForTimeout(250);
    check('Н «Начать путь заново» стирает прогресс', (await p.evaluate(() => location.hash)) === '#/welcome' && (await state(p)).xp === 0);
    check('Н нет ошибок JavaScript', p.errors.length === 0, p.errors.join(' | '));
    await ctx.close();
  }

  // ===================== Полное прохождение =====================
  {
    console.log('\n=== Полное прохождение пути ===');
    const { ctx, page: p } = await newPhone(browser);
    await p.fill('#name', 'Тест'); await p.click('#start'); await p.waitForTimeout(100);
    const xpLog = [];
    const stations = await p.evaluate(() => window.__chronist.STATIONS.map(s => ({ id: s.id, steps: window.__chronist.Path.steps(s.id).map(x => x.id) })));
    for (const s of stations) {
      for (const step of s.steps) { await p.goto(URL + `#/play/${s.id}/${step}`); await p.waitForTimeout(60); await playToResult(p, true); }
      const st = await state(p); xpLog.push(`${s.id}:${st.xp}`);
    }
    await p.goto(URL + '#/final'); await p.waitForTimeout(100);
    await playToResult(p, true);
    for (const m of await p.evaluate(() => window.__chronist.MEMOS.map(x => x.id))) { await p.goto(URL + `#/play/workshop/${m}`); await p.waitForTimeout(50); await playToResult(p, true); }
    const st = await state(p);
    check('П все 8 станций пройдены', Object.values(st.stations).filter(x => x.passed).length === 8);
    check('П итоговый экзамен сдан, достижение «Хронист»', st.final && st.final.passed && st.ach.chronist);
    check('П достигнут высший ранг «Курфюрст»', st.ach.rank_7, `опыт: ${st.xp}; по станциям: ${xpLog.join(' ')}`);
    check('П «Мастер метода» за все алгоритмы', !!st.ach.method);
    await p.goto(URL + '#/map'); await p.waitForTimeout(100);
    await shot(p, '30_map_complete', true);
    await p.goto(URL + '#/me'); await p.waitForTimeout(100);
    check('П получено достижений', true, `${Object.keys(st.ach).length} из 22`);
    check('П нет ошибок JavaScript', p.errors.length === 0, p.errors.join(' | '));
    await ctx.close();
  }

  await browser.close();
  const fail = results.filter(r => !r.ok);
  console.log(`\nИтого: ${results.length - fail.length}/${results.length} проверок пройдено`);
  process.exit(fail.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
