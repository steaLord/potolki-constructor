import { useEffect, useId, useMemo, useState, type KeyboardEvent, type MouseEvent } from 'react';
import type { CeilingType, Cornice, FabricType, Fixture, Room } from '../types';
import {
  bestInteriorPoint,
  corniceSegment,
  formatMeters,
  getLightLinePolygon,
  getNicheRect,
  getPolygon,
  getTwoLevelPolygon,
  pointInPolygon,
  type Pt,
} from '../geometry';
import { planMetrics } from '../planLayout';

interface PlanSvgProps {
  room: Room;
  ceiling: CeilingType;
  fabric: FabricType;
  fixtures: Fixture[];
  cornices: Cornice[];
  interactive?: boolean;
  showDims?: boolean;
  showDecor?: boolean;
  onPoint?: (pt: Pt) => void;
  onCursorChange?: (pt: Pt | null) => void;
  ariaLabel?: string;
}

const FABRIC_FILL: Record<FabricType, string> = {
  matte: '#F8F5EF',
  glossy: '#EDF4F6',
  satin: '#F8F2E7',
};

const INK = '#2B3540';
const DIM = '#7C8794';
const DIM_LINE = '#B8C0C9';

export function PlanSvg({
  room,
  ceiling,
  fabric,
  fixtures,
  cornices,
  interactive = false,
  showDims = true,
  showDecor = true,
  onPoint,
  onCursorChange,
  ariaLabel = 'План потолка',
}: PlanSvgProps) {
  const W = room.length;
  const H = room.width;
  const poly = useMemo(() => getPolygon(room), [room]);
  const points = poly.map((p) => `${p.x},${p.y}`).join(' ');
  const isL = room.shape === 'l';
  const cutL = Math.min(room.cutLength, W - 1);
  const cutW = Math.min(room.cutWidth, H - 1);
  const m = useMemo(() => planMetrics(room, showDims), [room, showDims]);
  const viewBox = `${-m.padL} ${-m.padT} ${m.vbW} ${m.vbH}`;
  // Узкая длинная комната: даём плану больше высоты, чтобы подписи читались.
  const isTall = H > W * 2.4;
  const gap = 0.06 * m.k;

  const innerTwo = useMemo(() => getTwoLevelPolygon(room), [room]);
  const innerLine = useMemo(() => getLightLinePolygon(room), [room]);
  const niche = useMemo(() => getNicheRect(room), [room]);
  const clipId = useMemo(() => `room-clip-${Math.random().toString(36).slice(2, 8)}`, []);
  const descId = useId();

  // Курсор для управления планом с клавиатуры.
  const [cursor, setCursor] = useState<Pt | null>(null);
  const [focused, setFocused] = useState(false);

  const updateCursor = (pt: Pt | null) => {
    setCursor(pt);
    onCursorChange?.(pt);
  };

  useEffect(() => {
    if (!interactive) return;
    setCursor((prev) => prev ?? bestInteriorPoint(room));
  }, [interactive, room]);

  const stepCursor = (prev: Pt, dx: number, dy: number): Pt => {
    const tryPoint = (x: number, y: number): Pt | null => {
      if (x < 0.02 || x > W - 0.02 || y < 0.02 || y > H - 0.02) return null;
      const p = { x, y };
      return pointInPolygon(p, poly) ? p : null;
    };
    return (
      tryPoint(prev.x + dx, prev.y + dy) ??
      tryPoint(prev.x + dx, prev.y) ??
      tryPoint(prev.x, prev.y + dy) ??
      prev
    );
  };

  const handleKeyDown = (e: KeyboardEvent<SVGSVGElement>) => {
    if (!interactive || !onPoint) return;
    const base = cursor ?? bestInteriorPoint(room);
    const step = e.shiftKey ? 0.5 : 0.1;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault();
      const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
      const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
      updateCursor(stepCursor(base, dx, dy));
      return;
    }
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      updateCursor(base);
      onPoint(base);
    }
  };

  const handleClick = (e: MouseEvent<SVGSVGElement>) => {
    if (!interactive || !onPoint) return;
    const svg = e.currentTarget;
    const ctm = svg.getScreenCTM();
    if (!ctm) return;
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(ctm.inverse());
    if (pointInPolygon(p, poly)) updateCursor(p);
    onPoint({ x: p.x, y: p.y });
  };

  const textStyle = {
    fontFamily: "'Manrope Variable', Manrope, system-ui, sans-serif",
    fontWeight: 700,
  } as const;

  return (
    <svg
      className={`plan-svg${interactive ? ' plan-svg--interactive' : ''}${isTall ? ' plan-svg--tall' : ''}`}
      viewBox={viewBox}
      role={interactive ? 'application' : 'img'}
      aria-label={ariaLabel}
      aria-describedby={interactive ? descId : undefined}
      tabIndex={interactive ? 0 : undefined}
      onClick={handleClick}
      onKeyDown={handleKeyDown}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      preserveAspectRatio="xMidYMid meet"
    >
      {interactive && (
        <desc id={descId}>
          Стрелки двигают курсор по плану с шагом 10 см, с Shift — 50 см. Enter или пробел ставят выбранный элемент в
          позицию курсора.
        </desc>
      )}
      <defs>
        <clipPath id={clipId}>
          <polygon points={points} />
        </clipPath>
      </defs>

      {/* Полотно */}
      <polygon points={points} fill={FABRIC_FILL[fabric]} stroke={INK} strokeWidth={0.08} strokeLinejoin="round" />

      {showDecor && (
        <g clipPath={`url(#${clipId})`}>
          {ceiling === 'two-level' && (
            <>
              <polygon points={innerTwo.map((p) => `${p.x},${p.y}`).join(' ')} fill="#FFFFFF" opacity={0.55} />
              <polygon
                points={innerTwo.map((p) => `${p.x},${p.y}`).join(' ')}
                fill="none"
                stroke="#F0B04A"
                strokeWidth={0.2}
                opacity={0.22}
                strokeLinejoin="round"
              />
              <polygon
                points={innerTwo.map((p) => `${p.x},${p.y}`).join(' ')}
                fill="none"
                stroke="#E9A53A"
                strokeWidth={0.045}
                strokeLinejoin="round"
              />
            </>
          )}

          {ceiling === 'niche' && (
            <>
              <rect
                x={niche.x0}
                y={niche.y0}
                width={niche.x1 - niche.x0}
                height={niche.y1 - niche.y0}
                rx={0.08}
                fill="#FFF3DC"
                stroke="#F0B04A"
                strokeWidth={0.16}
                opacity={0.35}
              />
              <rect
                x={niche.x0}
                y={niche.y0}
                width={niche.x1 - niche.x0}
                height={niche.y1 - niche.y0}
                rx={0.08}
                fill="#FFF6E6"
                stroke="#E39B2E"
                strokeWidth={0.04}
                strokeDasharray="0.12 0.08"
              />
            </>
          )}

          {ceiling === 'light-line' && (
            <>
              <polygon
                points={innerLine.map((p) => `${p.x},${p.y}`).join(' ')}
                fill="none"
                stroke="#F4B853"
                strokeWidth={0.17}
                opacity={0.28}
                strokeLinejoin="round"
              />
              <polygon
                points={innerLine.map((p) => `${p.x},${p.y}`).join(' ')}
                fill="none"
                stroke="#E9A53A"
                strokeWidth={0.055}
                strokeLinejoin="round"
              />
              <polygon
                points={innerLine.map((p) => `${p.x},${p.y}`).join(' ')}
                fill="none"
                stroke="#FFF6DC"
                strokeWidth={0.018}
                strokeLinejoin="round"
              />
            </>
          )}

          {/* Карнизы */}
          {cornices.map((c) => {
            const seg = corniceSegment(room, c);
            if (!seg) return null;
            const [a, b] = seg;
            return (
              <g key={c.id}>
                <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#FFFFFF" strokeWidth={0.16} strokeLinecap="round" opacity={0.9} />
                <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#0E7C6B" strokeWidth={0.085} strokeLinecap="round" />
              </g>
            );
          })}
        </g>
      )}

      {/* Светильники */}
      {fixtures.map((f) =>
        f.type === 'spot' ? (
          <g key={f.id} transform={`translate(${f.x} ${f.y})`}>
            <circle r={0.12} fill="#FFFFFF" stroke={INK} strokeWidth={0.032} />
            <circle r={0.055} fill="#F4AE3C" />
          </g>
        ) : (
          <g key={f.id} transform={`translate(${f.x} ${f.y})`}>
            <circle r={0.235} fill="#FFFFFF" stroke={INK} strokeWidth={0.036} />
            {[0, 1, 2, 3, 4, 5].map((i) => {
              const a = (i * Math.PI) / 3;
              return <circle key={i} cx={Math.cos(a) * 0.145} cy={Math.sin(a) * 0.145} r={0.048} fill="#F4AE3C" />;
            })}
            <circle r={0.058} fill={INK} />
          </g>
        ),
      )}

      {/* Курсор для клавиатуры */}
      {interactive && cursor && focused && (
        <g className="plan-cursor" transform={`translate(${cursor.x} ${cursor.y})`} aria-hidden="true">
          <circle r={0.24} fill="none" stroke="#0E7C6B" strokeWidth={0.055} strokeDasharray="0.12 0.1" />
          <line x1={-0.34} y1={0} x2={0.34} y2={0} stroke="#0E7C6B" strokeWidth={0.045} />
          <line x1={0} y1={-0.34} x2={0} y2={0.34} stroke="#0E7C6B" strokeWidth={0.045} />
          <circle r={0.07} fill="#0E7C6B" />
        </g>
      )}

      {/* Размеры */}
      {showDims && (
        <g style={textStyle}>
          {/* Нижняя сторона: длина */}
          <line x1={0} y1={H + gap} x2={0} y2={H + m.bottomLine + 0.1 * m.k} stroke={DIM_LINE} strokeWidth={0.018} />
          <line x1={W} y1={H + gap} x2={W} y2={H + m.bottomLine + 0.1 * m.k} stroke={DIM_LINE} strokeWidth={0.018} />
          <line x1={0} y1={H + m.bottomLine} x2={W} y2={H + m.bottomLine} stroke={DIM_LINE} strokeWidth={0.02} />
          <line x1={-gap} y1={H + m.bottomLine} x2={gap} y2={H + m.bottomLine} stroke={DIM} strokeWidth={0.028} />
          <line x1={W - gap} y1={H + m.bottomLine} x2={W + gap} y2={H + m.bottomLine} stroke={DIM} strokeWidth={0.028} />
          <text x={W / 2} y={H + m.bottomLabel} textAnchor="middle" fontSize={m.fontMain} fill={INK}>
            {formatMeters(W)} м
          </text>

          {/* Левая сторона: ширина */}
          <line x1={-gap} y1={0} x2={-m.leftLine - 0.1 * m.k} y2={0} stroke={DIM_LINE} strokeWidth={0.018} />
          <line x1={-gap} y1={H} x2={-m.leftLine - 0.1 * m.k} y2={H} stroke={DIM_LINE} strokeWidth={0.018} />
          <line x1={-m.leftLine} y1={0} x2={-m.leftLine} y2={H} stroke={DIM_LINE} strokeWidth={0.02} />
          <line x1={-m.leftLine} y1={-gap} x2={-m.leftLine} y2={gap} stroke={DIM} strokeWidth={0.028} />
          <line x1={-m.leftLine} y1={H - gap} x2={-m.leftLine} y2={H + gap} stroke={DIM} strokeWidth={0.028} />
          <text
            x={-m.leftLabel}
            y={H / 2}
            textAnchor="middle"
            fontSize={m.fontMain}
            fill={INK}
            transform={`rotate(-90 ${-m.leftLabel} ${H / 2})`}
          >
            {formatMeters(H)} м
          </text>

          {isL && (
            <>
              {/* Верхняя сторона до выреза */}
              <line x1={0} y1={-gap} x2={0} y2={-m.topLine - 0.1 * m.k} stroke={DIM_LINE} strokeWidth={0.018} />
              <line x1={W - cutL} y1={-gap} x2={W - cutL} y2={-m.topLine - 0.1 * m.k} stroke={DIM_LINE} strokeWidth={0.018} />
              <line x1={0} y1={-m.topLine} x2={W - cutL} y2={-m.topLine} stroke={DIM_LINE} strokeWidth={0.02} />
              <line x1={-gap} y1={-m.topLine} x2={gap} y2={-m.topLine} stroke={DIM} strokeWidth={0.028} />
              <line x1={W - cutL - gap} y1={-m.topLine} x2={W - cutL + gap} y2={-m.topLine} stroke={DIM} strokeWidth={0.028} />
              <text x={(W - cutL) / 2} y={-m.topLabel} textAnchor="middle" fontSize={m.fontSmall} fill={INK}>
                {formatMeters(W - cutL)} м
              </text>

              {/* Подписи выреза на самом плане: только если помещаются крупно */}
              {m.cut.inner && (
                <>
                  <line
                    x1={W - cutL}
                    y1={H - cutW - gap}
                    x2={W - cutL}
                    y2={H - cutW - m.innerLine - 0.1 * m.k}
                    stroke={DIM_LINE}
                    strokeWidth={0.018}
                  />
                  <line
                    x1={W}
                    y1={H - cutW - gap}
                    x2={W}
                    y2={H - cutW - m.innerLine - 0.1 * m.k}
                    stroke={DIM_LINE}
                    strokeWidth={0.018}
                  />
                  <line
                    x1={W - cutL}
                    y1={H - cutW - m.innerLine}
                    x2={W}
                    y2={H - cutW - m.innerLine}
                    stroke={DIM_LINE}
                    strokeWidth={0.02}
                  />
                  <line
                    x1={W - cutL - gap}
                    y1={H - cutW - m.innerLine}
                    x2={W - cutL + gap}
                    y2={H - cutW - m.innerLine}
                    stroke={DIM}
                    strokeWidth={0.028}
                  />
                  <line
                    x1={W - gap}
                    y1={H - cutW - m.innerLine}
                    x2={W + gap}
                    y2={H - cutW - m.innerLine}
                    stroke={DIM}
                    strokeWidth={0.028}
                  />
                  <text
                    x={W - cutL / 2}
                    y={H - cutW - m.innerLabel}
                    textAnchor="middle"
                    fontSize={m.fontSmall}
                    fill={INK}
                  >
                    {formatMeters(cutL)} м
                  </text>
                </>
              )}

              {(m.cut.rightCut || m.cut.rightRest) && (
                <>
                  <line
                    x1={W + gap}
                    y1={0}
                    x2={W + m.rightLine + 0.1 * m.k}
                    y2={0}
                    stroke={DIM_LINE}
                    strokeWidth={0.018}
                  />
                  <line
                    x1={W + gap}
                    y1={H - cutW}
                    x2={W + m.rightLine + 0.1 * m.k}
                    y2={H - cutW}
                    stroke={DIM_LINE}
                    strokeWidth={0.018}
                  />
                  <line
                    x1={W + gap}
                    y1={H}
                    x2={W + m.rightLine + 0.1 * m.k}
                    y2={H}
                    stroke={DIM_LINE}
                    strokeWidth={0.018}
                  />
                  <line
                    x1={W + m.rightLine}
                    y1={0}
                    x2={W + m.rightLine}
                    y2={H}
                    stroke={DIM_LINE}
                    strokeWidth={0.02}
                  />
                  <line
                    x1={W + m.rightLine - gap}
                    y1={0}
                    x2={W + m.rightLine + gap}
                    y2={0}
                    stroke={DIM}
                    strokeWidth={0.028}
                  />
                  <line
                    x1={W + m.rightLine - gap}
                    y1={H - cutW}
                    x2={W + m.rightLine + gap}
                    y2={H - cutW}
                    stroke={DIM}
                    strokeWidth={0.028}
                  />
                  <line
                    x1={W + m.rightLine - gap}
                    y1={H}
                    x2={W + m.rightLine + gap}
                    y2={H}
                    stroke={DIM}
                    strokeWidth={0.028}
                  />
                  {m.cut.rightRest && (
                    <text
                      x={W + m.rightLabel}
                      y={(H - cutW) / 2}
                      textAnchor="middle"
                      fontSize={m.fontSmall}
                      fill={INK}
                      transform={`rotate(90 ${W + m.rightLabel} ${(H - cutW) / 2})`}
                    >
                      {formatMeters(H - cutW)} м
                    </text>
                  )}
                  {m.cut.rightCut && (
                    <text
                      x={W + m.rightLabel}
                      y={H - cutW / 2}
                      textAnchor="middle"
                      fontSize={m.fontSmall}
                      fill={INK}
                      transform={`rotate(90 ${W + m.rightLabel} ${H - cutW / 2})`}
                    >
                      {formatMeters(cutW)} м
                    </text>
                  )}
                </>
              )}

              {/* Второстепенные подписи выреза не помещаются — пишем их строкой под планом */}
              {m.cut.caption && (
                <text
                  x={W / 2}
                  y={H + m.captionBaseline}
                  textAnchor="middle"
                  fontSize={m.fontCaption}
                  fill={INK}
                >
                  {m.cut.caption}
                </text>
              )}
            </>
          )}
        </g>
      )}
    </svg>
  );
}
