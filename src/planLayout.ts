import { formatMeters } from './geometry.ts';
import type { Room } from './types.ts';

/** Нижняя граница размера подписей на плане, px на экране телефона. */
export const PLAN_MIN_FONT_PX = 11;
/** Ширина плана на телефоне 320px (контейнер 292px минус поля карточки). */
export const PLAN_MIN_WIDTH_PX = 270;
/** Средняя ширина символа жирного Manrope в долях от кегля. */
export const CHAR_EM = 0.62;

export interface PlanCutLabels {
  /** Подпись длины выреза над внутренней стеной. */
  inner: boolean;
  /** Подпись ширины выреза справа. */
  rightCut: boolean;
  /** Подпись оставшейся части правой стены. */
  rightRest: boolean;
  /** Строка под планом, если подписи выреза не помещаются. */
  caption: string | null;
}

export interface PlanMetrics {
  k: number;
  k2: number;
  padL: number;
  padT: number;
  padR: number;
  padB: number;
  fontMain: number;
  fontSmall: number;
  fontCaption: number;
  bottomLine: number;
  bottomLabel: number;
  topLine: number;
  topLabel: number;
  leftLine: number;
  leftLabel: number;
  rightLine: number;
  rightLabel: number;
  innerLine: number;
  innerLabel: number;
  captionBaseline: number;
  cut: PlanCutLabels;
  isL: boolean;
  cutL: number;
  cutW: number;
  vbW: number;
  vbH: number;
}

export function estimateTextWidth(text: string, font: number) {
  return text.length * CHAR_EM * font;
}

export function planMetrics(room: Room, showDims: boolean): PlanMetrics {
  const W = room.length;
  const H = room.width;
  const isL = room.shape === 'l';
  const cutL = Math.min(room.cutLength, W - 1);
  const cutW = Math.min(room.cutWidth, H - 1);

  if (!showDims) {
    const pad = 0.22;
    return {
      k: 1,
      k2: 1,
      padL: pad,
      padT: pad,
      padR: pad,
      padB: pad,
      fontMain: 0,
      fontSmall: 0,
      fontCaption: 0,
      bottomLine: 0,
      bottomLabel: 0,
      topLine: 0,
      topLabel: 0,
      leftLine: 0,
      leftLabel: 0,
      rightLine: 0,
      rightLabel: 0,
      innerLine: 0,
      innerLabel: 0,
      captionBaseline: 0,
      cut: { inner: false, rightCut: false, rightRest: false, caption: null },
      isL,
      cutL,
      cutW,
      vbW: W + pad * 2,
      vbH: H + pad * 2,
    };
  }

  const maxSide = Math.max(W, H);
  const minSide = Math.min(W, H);
  const k = Math.min(2.2, Math.max(1, maxSide / 5.2, maxSide / minSide / 2.9));
  const k2 = Math.min(k, 1.3);
  const fontMain = 0.31 * k;
  const fontSmall = 0.31 * k;

  const bottomLine = 0.34 * k;
  const bottomLabel = bottomLine + Math.max(0.32 * k, 0.92 * fontMain);
  const padB0 = bottomLabel + 0.45 * fontMain;

  const leftLine = 0.34 * k;
  const leftLabel = leftLine + Math.max(0.3 * k, 0.92 * fontMain);
  const padL = leftLabel + 1.2 * fontMain;

  const topLine = 0.32 * k;
  const topLabel = topLine + Math.max(0.14 * k, 0.9 * fontSmall);
  const padT = isL ? Math.max(0.86 * k, topLabel + 1.2 * fontSmall) : 0.22;

  const rightLine = 0.34 * k;
  const rightLabel = rightLine + Math.max(0.16 * k, 0.9 * fontSmall);
  const padR = isL ? Math.max(0.9 * k, rightLabel + 1.2 * fontSmall) : 0.24;

  const innerLine = 0.28 * k2;
  const innerLabel = innerLine + 0.4 * fontSmall;

  let cut: PlanCutLabels = { inner: false, rightCut: false, rightRest: false, caption: null };
  let captionBaseline = bottomLabel;
  let fontCaption = fontSmall;
  let padB = padB0;

  if (isL) {
    const innerText = `${formatMeters(cutL)} м`;
    const innerTop = (H - cutW) - innerLabel - 0.8 * fontSmall;
    const innerFit = cutL >= estimateTextWidth(innerText, fontSmall) + 0.16 && innerTop >= 0.02;
    const cutText = `${formatMeters(cutW)} м`;
    const restText = `${formatMeters(H - cutW)} м`;
    const cutFit = cutW >= estimateTextWidth(cutText, fontSmall) + 0.14;
    const restFit = (H - cutW) >= estimateTextWidth(restText, fontSmall) + 0.14;

    if (innerFit && cutFit && restFit) {
      cut = { inner: true, rightCut: true, rightRest: true, caption: null };
    } else {
      // Второстепенные подписи выреза не помещаются: убираем их с плана и пишем строкой под ним.
      const caption = `вырез ${formatMeters(cutL)} × ${formatMeters(cutW)} м`;
      const maxW = W + padL + padR - 0.2;
      const need = estimateTextWidth(caption, fontCaption);
      if (need > maxW) fontCaption = Math.max(0.18, (maxW / (caption.length * CHAR_EM)));
      captionBaseline = bottomLabel + 1.3 * fontCaption + 0.05;
      padB = Math.max(padB0, captionBaseline + 0.45 * fontCaption);
      cut = { inner: false, rightCut: false, rightRest: false, caption };
    }
  }

  return {
    k,
    k2,
    padL,
    padT,
    padR,
    padB,
    fontMain,
    fontSmall,
    fontCaption,
    bottomLine,
    bottomLabel,
    topLine,
    topLabel,
    leftLine,
    leftLabel,
    rightLine,
    rightLabel,
    innerLine,
    innerLabel,
    captionBaseline,
    cut,
    isL,
    cutL,
    cutW,
    vbW: W + padL + padR,
    vbH: H + padT + padB,
  };
}

/** Минимальный размер подписи на экране при данной ширине плана, px. */
export function minVisibleFontPx(m: PlanMetrics, planWidthPx = PLAN_MIN_WIDTH_PX): number {
  const fonts: number[] = [m.fontMain];
  if (m.isL) {
    if (m.cut.inner || m.cut.rightCut || m.cut.rightRest) fonts.push(m.fontSmall);
    if (m.cut.caption) fonts.push(m.fontCaption);
  }
  const used = fonts.filter((f) => f > 0);
  if (used.length === 0) return Infinity;
  return (Math.min(...used) * planWidthPx) / m.vbW;
}
