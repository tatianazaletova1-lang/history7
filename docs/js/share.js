// Карточки достижений («похвастушки»): экран для скриншота + картинка PNG для отправки в чат класса.
'use strict';

const Share = {
  info(id) {
    const a = ACHIEVEMENTS.find(x => x.id === id);
    if (!a) return null;
    let text = a.text || '';
    let def = '';
    if (a.rank != null) { const r = P.rank(a.rank); text = 'Поднялся(-лась) по лестнице сословий'; def = `${U.plain(r.term)} — ${r.def}`; }
    return { ...a, text, def };
  },
  stats() {
    const s = P.s;
    return {
      name: s.name || 'Хронист',
      title: P.title(),
      line: `Станций: ${P.passedCount()}/${STATIONS.length} · Звёзд: ${P.stars()} · Опыт: ${s.xp}`
    };
  },
  cardHTML(id) {
    const a = Share.info(id), st = Share.stats();
    const when = P.s.ach[id] ? new Date(P.s.ach[id]).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' }) : U.today();
    return `
      <div class="brag" data-brag="${id}">
        <div class="brag-top">ЛЕТОПИСЬ ХРОНИСТА</div>
        <div class="brag-sub">История Нового времени · конец XV — XVII в.</div>
        <div class="brag-sym">${a.sym}</div>
        <div class="brag-label">достижение</div>
        <div class="brag-title">${U.esc(a.title)}</div>
        <div class="brag-text">${U.esc(a.text)}</div>
        ${a.def ? `<div class="brag-def">${U.esc(a.def)}</div>` : ''}
        <div class="brag-who"><b>${U.esc(st.name)}</b> · ранг: ${U.esc(st.title)}</div>
        <div class="brag-stats">${U.esc(st.line)}</div>
        <div class="brag-date">${U.esc(when)}</div>
      </div>`;
  },
  // Рисуем ту же карточку на canvas, чтобы отправить картинкой.
  async png(id) {
    const a = Share.info(id), st = Share.stats();
    const W = 1080, H = 1350, c = document.createElement('canvas'); c.width = W; c.height = H;
    const x = c.getContext('2d');
    x.fillStyle = '#fff'; x.fillRect(0, 0, W, H);
    x.strokeStyle = '#000'; x.lineWidth = 14; x.strokeRect(40, 40, W - 80, H - 80);
    x.lineWidth = 3; x.strokeRect(70, 70, W - 140, H - 140);
    x.fillStyle = '#000'; x.textAlign = 'center';
    const serif = 'Georgia, "Times New Roman", serif', sans = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
    const wrap = (text, y, font, lh, maxW = W - 220) => {
      x.font = font; const words = String(text).split(' '); let line = '';
      for (const w of words) { const t = line ? line + ' ' + w : w; if (x.measureText(t).width > maxW && line) { x.fillText(line, W / 2, y); y += lh; line = w; } else line = t; }
      if (line) { x.fillText(line, W / 2, y); y += lh; }
      return y;
    };
    let y = 170;
    x.font = `bold 46px ${serif}`; x.fillText('ЛЕТОПИСЬ ХРОНИСТА', W / 2, y); y += 56;
    x.font = `30px ${sans}`; x.fillText('История Нового времени · конец XV — XVII в.', W / 2, y); y += 150;
    x.font = `150px ${serif}`; x.fillText(a.sym, W / 2, y); y += 90;
    x.font = `28px ${sans}`; x.fillText('Д О С Т И Ж Е Н И Е', W / 2, y); y += 80;
    y = wrap(a.title, y, `bold 64px ${serif}`, 74);
    y = wrap(a.text, y + 10, `34px ${sans}`, 44);
    if (a.def) y = wrap(a.def, y + 10, `italic 32px ${serif}`, 42);
    y = Math.max(y + 40, 1020);
    x.beginPath(); x.moveTo(200, y - 40); x.lineTo(W - 200, y - 40); x.lineWidth = 2; x.stroke();
    y = wrap(`${st.name} · ранг: ${st.title}`, y + 10, `bold 40px ${sans}`, 50);
    y = wrap(st.line, y + 6, `30px ${sans}`, 40);
    x.font = `28px ${sans}`; x.fillText(U.today(), W / 2, H - 110);
    return new Promise(res => c.toBlob(res, 'image/png'));
  },
  async send(id) {
    const a = Share.info(id);
    const blob = await Share.png(id);
    const file = new File([blob], `hronist-${id}.png`, { type: 'image/png' });
    const text = `Я получил(а) достижение «${a.title}» в тренажёре «Хронист»!`;
    try {
      if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], text }); return 'shared'; }
    } catch (e) { if (e && e.name === 'AbortError') return 'cancel'; }
    // Запасной путь: скачать картинку
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a'); link.href = url; link.download = file.name;
    document.body.appendChild(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    return 'downloaded';
  }
};
