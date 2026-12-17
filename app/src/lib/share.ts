// Карточки достижений («похвастушки»): данные карточки + картинка PNG для отправки в чат класса.
import { ACHIEVEMENTS, STATIONS, P, U } from '@/lib/chronist'

export const Share: any = {
  info(id: string) {
    const a = ACHIEVEMENTS.find((x: any) => x.id === id);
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
  // Рисуем ту же карточку на canvas, чтобы отправить картинкой: пергамент в латунной рамке на ночной карте.
  async png(id: string): Promise<Blob> {
    const a = Share.info(id), st = Share.stats();
    const W = 1080, H = 1350, c = document.createElement('canvas'); c.width = W; c.height = H;
    const x = c.getContext('2d')!;
    const serif = '"Playfair Display Variable", Georgia, serif', hand = '"Caveat Variable", cursive', sans = '"Inter Variable", system-ui, sans-serif';
    try {
      await Promise.all([
        document.fonts.load(`900 64px ${serif}`, a.title + 'Летопись'), document.fonts.load(`700 40px ${hand}`, 'достижение' + U.today()),
        document.fonts.load(`600 34px ${sans}`, st.name),
      ]);
    } catch { /* без своих шрифтов нарисуем запасными */ }
    const INK = '#2A1D0F', MUTED = '#59432A', BRASS = '#D6A64F', BRASS_LO = '#8E6428';
    // ночная карта
    x.fillStyle = '#0A1626'; x.fillRect(0, 0, W, H);
    let g = x.createRadialGradient(0, 0, 0, 0, 0, 900); g.addColorStop(0, 'rgba(70,201,186,0.22)'); g.addColorStop(1, 'rgba(70,201,186,0)'); x.fillStyle = g; x.fillRect(0, 0, W, H);
    g = x.createRadialGradient(W, H, 0, W, H, 900); g.addColorStop(0, 'rgba(214,166,79,0.2)'); g.addColorStop(1, 'rgba(214,166,79,0)'); x.fillStyle = g; x.fillRect(0, 0, W, H);
    x.strokeStyle = 'rgba(214,166,79,0.09)'; x.lineWidth = 1.5;
    for (let i = 0; i <= W; i += 90) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, H); x.stroke(); }
    for (let j = 0; j <= H; j += 90) { x.beginPath(); x.moveTo(0, j); x.lineTo(W, j); x.stroke(); }
    // пергамент
    const L = 90, T = 100, R = W - 90, B = H - 100;
    x.save(); x.shadowColor = 'rgba(0,0,0,0.6)'; x.shadowBlur = 50; x.shadowOffsetY = 20;
    x.fillStyle = '#EBDDBB'; x.fillRect(L, T, R - L, B - T); x.restore();
    g = x.createRadialGradient(W / 2, H / 2, 300, W / 2, H / 2, 820); g.addColorStop(0, 'rgba(120,78,28,0)'); g.addColorStop(1, 'rgba(120,78,28,0.32)');
    x.fillStyle = g; x.fillRect(L, T, R - L, B - T);
    for (let k = 0; k < 9000; k++) { x.fillStyle = `rgba(90,56,20,${Math.random() * 0.09})`; x.fillRect(L + Math.random() * (R - L), T + Math.random() * (B - T), 2, 2); }
    x.strokeStyle = BRASS_LO; x.lineWidth = 6; x.strokeRect(L + 26, T + 26, R - L - 52, B - T - 52);
    x.lineWidth = 2; x.strokeRect(L + 40, T + 40, R - L - 80, B - T - 80);
    x.textAlign = 'center';
    const wrap = (text: string, y: number, font: string, lh: number, color: string, maxW = W - 300) => {
      x.font = font; x.fillStyle = color; const words = String(text).split(' '); let line = '';
      for (const w of words) { const t = line ? line + ' ' + w : w; if (x.measureText(t).width > maxW && line) { x.fillText(line, W / 2, y); y += lh; line = w; } else line = t; }
      if (line) { x.fillText(line, W / 2, y); y += lh; }
      return y;
    };
    let y = 240;
    y = wrap('Летопись хрониста', y, `900 54px ${serif}`, 60, INK);
    y = wrap('История Нового времени · конец XV — XVII в.', y, `500 28px ${sans}`, 40, MUTED); y += 130;
    x.font = `150px ${serif}`; x.fillStyle = BRASS_LO; x.fillText(a.sym, W / 2, y); y += 80;
    y = wrap('достижение', y, `700 46px ${hand}`, 70, BRASS_LO);
    y = wrap(a.title, y, `900 68px ${serif}`, 76, INK);
    if (a.text) y = wrap(a.text, y + 6, `500 32px ${sans}`, 44, INK);
    if (a.def) y = wrap(U.plain(a.def), y + 8, `600 40px ${hand}`, 44, INK);
    y = Math.max(y + 40, 1000);
    x.setLineDash([10, 10]); x.strokeStyle = BRASS; x.lineWidth = 2; x.beginPath(); x.moveTo(260, y - 40); x.lineTo(W - 260, y - 40); x.stroke(); x.setLineDash([]);
    y = wrap(`${st.name} · ранг: ${st.title}`, y + 10, `700 38px ${sans}`, 48, INK);
    y = wrap(st.line, y + 4, `500 28px ${sans}`, 38, MUTED);
    x.font = `700 38px ${hand}`; x.fillStyle = MUTED; x.fillText(U.today(), W / 2, B - 80);
    return new Promise(res => c.toBlob(b => res(b as Blob), 'image/png'));
  },
  async send(id: string) {
    const a = Share.info(id);
    const blob = await Share.png(id);
    const file = new File([blob], `hronist-${id}.png`, { type: 'image/png' });
    const text = `Я получил(а) достижение «${a.title}» в тренажёре «Хронист»!`;
    try {
      if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], text }); return 'shared'; }
    } catch (e: any) { if (e && e.name === 'AbortError') return 'cancel'; }
    // Запасной путь: скачать картинку
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a'); link.href = url; link.download = file.name;
    document.body.appendChild(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    return 'downloaded';
  }
};
