// Экспорт нотного листа в PDF: нотный стан рисуется VexFlow на Canvas (с реальными музыкальными глифами),
// затем страницы собираются в jsPDF. Кириллические заголовки рисуются на canvas — встроенные шрифты jsPDF их не знают.
import { jsPDF } from 'jspdf';
import { Renderer } from 'vexflow';
import { drawScore, planScore, Theme } from '../render/score';
import { Score, getKey, getTime } from '../theory/pitch';
import { saveBinary, SaveResult } from './platform';

const PRINT: Theme = { fg: '#000000', muted: '#666666', accent: '#2f3aa8', error: '#c2185b', warn: '#c26a00' };

export interface PdfMeta {
  title: string;
  lines: string[];
}

export async function buildPdf(score: Score, meta: PdfMeta): Promise<ArrayBuffer> {
  const W = 1000;
  const plan = planScore(score, W);
  const canvas = document.createElement('canvas');
  const renderer = new Renderer(canvas, Renderer.Backends.CANVAS);
  renderer.resize(W, plan.height);
  const ctx = renderer.getContext();
  ctx.setFillStyle('#ffffff');
  ctx.fillRect(0, 0, W, plan.height);
  const info = drawScore(ctx, { score, width: W, theme: PRINT });
  const px = canvas.width / W;

  const MM = 0.19; // мм на логический пиксель (W px = 190 мм)
  const pageW = 210 / MM;
  const pageH = 297 / MM;
  const marginX = 10 / MM;
  const headerH = 120;
  const footerH = 40;
  const pdf = new jsPDF({ unit: 'mm', format: 'a4' });

  const n = info.systems.length;
  let i = 0;
  let page = 0;
  while (i < n) {
    const avail = pageH - (page === 0 ? headerH : 40) - footerH;
    let count = 0;
    let used = 0;
    while (i + count < n) {
      const s = info.systems[i + count];
      const hgt = (i + count + 1 < n ? info.systems[i + count + 1].y0 : plan.height) - s.y0;
      if (used + hgt > avail && count > 0) break;
      used += hgt;
      count++;
    }
    const pc = document.createElement('canvas');
    pc.width = Math.round(pageW * px);
    pc.height = Math.round(pageH * px);
    const c2 = pc.getContext('2d') as CanvasRenderingContext2D;
    c2.fillStyle = '#ffffff';
    c2.fillRect(0, 0, pc.width, pc.height);
    c2.scale(px, px);
    c2.fillStyle = '#111111';
    let y0 = 40;
    if (page === 0) {
      c2.font = 'bold 30px "Segoe UI", Roboto, Helvetica, Arial, sans-serif';
      c2.fillText(meta.title, marginX, 70);
      c2.font = '17px "Segoe UI", Roboto, Helvetica, Arial, sans-serif';
      c2.fillStyle = '#555555';
      meta.lines.forEach((l, k) => c2.fillText(l, marginX, 98 + k * 22));
      y0 = headerH;
    }
    const sy = info.systems[i].y0;
    const ey = i + count < n ? info.systems[i + count].y0 : plan.height;
    c2.drawImage(canvas, 0, sy * px, W * px, (ey - sy) * px, marginX, y0, W, ey - sy);
    c2.fillStyle = '#999999';
    c2.font = '13px "Segoe UI", Roboto, Helvetica, Arial, sans-serif';
    c2.fillText(`Гармония · офлайн-решебник · стр. ${page + 1}`, marginX, pageH - 24);
    if (page > 0) pdf.addPage();
    pdf.addImage(pc.toDataURL('image/png'), 'PNG', 0, 0, 210, 297, undefined, 'FAST');
    i += count;
    page++;
  }
  return pdf.output('arraybuffer');
}

export async function exportPdf(score: Score, title: string, extra: string[]): Promise<SaveResult> {
  const key = getKey(score.keyId);
  const time = getTime(score.timeId);
  const bytes = await buildPdf(score, {
    title,
    lines: [`Тональность: ${key.name} · размер ${time.id}`, ...extra],
  });
  const safe = title.replace(/[^\p{L}\p{N}_-]+/gu, '_').slice(0, 40) || 'harmony';
  return saveBinary(bytes, `${safe}.pdf`, 'application/pdf', 'pdf');
}
