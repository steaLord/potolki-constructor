import { useMemo, type MouseEvent } from 'react';
import type { CeilingType, Cornice, FabricType, Fixture, Room } from '../types';
import {
  corniceSegment,
  formatMeters,
  getLightLinePolygon,
  getNicheRect,
  getPolygon,
  getTwoLevelPolygon,
  type Pt,
} from '../geometry';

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
  ariaLabel = 'План потолка',
}: PlanSvgProps) {
  const W = room.length;
  const H = room.width;
  const poly = useMemo(() => getPolygon(room), [room]);
  const points = poly.map((p) => `${p.x},${p.y}`).join(' ');
  const isL = room.shape === 'l';
  const cutL = Math.min(room.cutLength, W - 1);
  const cutW = Math.min(room.cutWidth, H - 1);

  // Вытянутая комната: увеличиваем подписи и отступы, чтобы размеры читались на телефоне.
  const k = showDims
    ? Math.min(2.2, Math.max(1, Math.max(W, H) / 5.2, Math.max(W, H) / Math.min(W, H) / 2.9))
    : 1;
  const k2 = Math.min(k, 1.3);
  const padL = showDims ? 0.84 * k : 0.22;
  const padT = showDims ? (isL ? 0.86 * k : 0.22) : 0.22;
  const padR = showDims ? (isL ? 0.9 * k : 0.24) : 0.22;
  const padB = showDims ? 0.86 * k : 0.22;
  const vbW = W + padL + padR;
  const vbH = H + padT + padB;
  const viewBox = `${-padL} ${-padT} ${vbW} ${vbH}`;
  // Узкая длинная комната: даём плану больше высоты, чтобы подписи читались.
  const isTall = H > W * 2.4;

  const innerTwo = useMemo(() => getTwoLevelPolygon(room), [room]);
  const innerLine = useMemo(() => getLightLinePolygon(room), [room]);
  const niche = useMemo(() => getNicheRect(room), [room]);
  const clipId = useMemo(() => `room-clip-${Math.random().toString(36).slice(2, 8)}`, []);

  const handleClick = (e: MouseEvent<SVGSVGElement>) => {
    if (!interactive || !onPoint) return;
    const svg = e.currentTarget;
    const ctm = svg.getScreenCTM();
    if (!ctm) return;
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(ctm.inverse());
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
      role="img"
      aria-label={ariaLabel}
      onClick={handleClick}
      preserveAspectRatio="xMidYMid meet"
    >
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

      {/* Размеры */}
      {showDims && (
        <g style={textStyle}>
          {/* Нижняя сторона: длина */}
          <line x1={0} y1={H + 0.06 * k} x2={0} y2={H + 0.44 * k} stroke={DIM_LINE} strokeWidth={0.018} />
          <line x1={W} y1={H + 0.06 * k} x2={W} y2={H + 0.44 * k} stroke={DIM_LINE} strokeWidth={0.018} />
          <line x1={0} y1={H + 0.34 * k} x2={W} y2={H + 0.34 * k} stroke={DIM_LINE} strokeWidth={0.02} />
          <line x1={-0.06 * k} y1={H + 0.34 * k} x2={0.06 * k} y2={H + 0.34 * k} stroke={DIM} strokeWidth={0.028} />
          <line x1={W - 0.06 * k} y1={H + 0.34 * k} x2={W + 0.06 * k} y2={H + 0.34 * k} stroke={DIM} strokeWidth={0.028} />
          <text x={W / 2} y={H + 0.66 * k} textAnchor="middle" fontSize={0.27 * k} fill={INK}>
            {formatMeters(W)} м
          </text>

          {/* Левая сторона: ширина */}
          <line x1={-0.06 * k} y1={0} x2={-0.44 * k} y2={0} stroke={DIM_LINE} strokeWidth={0.018} />
          <line x1={-0.06 * k} y1={H} x2={-0.44 * k} y2={H} stroke={DIM_LINE} strokeWidth={0.018} />
          <line x1={-0.34 * k} y1={0} x2={-0.34 * k} y2={H} stroke={DIM_LINE} strokeWidth={0.02} />
          <line x1={-0.34 * k} y1={-0.06 * k} x2={-0.34 * k} y2={0.06 * k} stroke={DIM} strokeWidth={0.028} />
          <line x1={-0.34 * k} y1={H - 0.06 * k} x2={-0.34 * k} y2={H + 0.06 * k} stroke={DIM} strokeWidth={0.028} />
          <text
            x={-0.5 * k}
            y={H / 2}
            textAnchor="middle"
            fontSize={0.27 * k}
            fill={INK}
            transform={`rotate(-90 ${-0.5 * k} ${H / 2})`}
          >
            {formatMeters(H)} м
          </text>

          {isL && (
            <>
              {/* Верхняя сторона до выреза */}
              <line x1={0} y1={-0.06 * k} x2={0} y2={-0.42 * k} stroke={DIM_LINE} strokeWidth={0.018} />
              <line x1={W - cutL} y1={-0.06 * k} x2={W - cutL} y2={-0.42 * k} stroke={DIM_LINE} strokeWidth={0.018} />
              <line x1={0} y1={-0.32 * k} x2={W - cutL} y2={-0.32 * k} stroke={DIM_LINE} strokeWidth={0.02} />
              <line x1={-0.06 * k} y1={-0.32 * k} x2={0.06 * k} y2={-0.32 * k} stroke={DIM} strokeWidth={0.028} />
              <line x1={W - cutL - 0.06 * k} y1={-0.32 * k} x2={W - cutL + 0.06 * k} y2={-0.32 * k} stroke={DIM} strokeWidth={0.028} />
              <text x={(W - cutL) / 2} y={-0.46 * k} textAnchor="middle" fontSize={0.25 * k} fill={INK}>
                {formatMeters(W - cutL)} м
              </text>

              {/* Внутренняя горизонтальная сторона выреза: длина выреза.
                  Отдельный, чуть меньший масштаб, чтобы подпись не выходила за вырез. */}
              <line x1={W - cutL} y1={H - cutW - 0.06 * k2} x2={W - cutL} y2={H - cutW - 0.38 * k2} stroke={DIM_LINE} strokeWidth={0.018} />
              <line x1={W} y1={H - cutW - 0.06 * k2} x2={W} y2={H - cutW - 0.38 * k2} stroke={DIM_LINE} strokeWidth={0.018} />
              <line x1={W - cutL} y1={H - cutW - 0.28 * k2} x2={W} y2={H - cutW - 0.28 * k2} stroke={DIM_LINE} strokeWidth={0.02} />
              <line x1={W - cutL - 0.06 * k2} y1={H - cutW - 0.28 * k2} x2={W - cutL + 0.06 * k2} y2={H - cutW - 0.28 * k2} stroke={DIM} strokeWidth={0.028} />
              <line x1={W - 0.06 * k2} y1={H - cutW - 0.28 * k2} x2={W + 0.06 * k2} y2={H - cutW - 0.28 * k2} stroke={DIM} strokeWidth={0.028} />
              <text
                x={W - cutL / 2}
                y={H - cutW - 0.42 * k2}
                textAnchor="middle"
                fontSize={Math.min(0.24 * k, cutL / 2.35, (H - cutW - 0.42 * k2 - 0.05) / 0.32)}
                fill={INK}
              >
                {formatMeters(cutL)} м
              </text>

              {/* Правая сторона: сверху внутренняя стена выреза, снизу — его ширина */}
              <line x1={W - cutL} y1={0} x2={W + 0.44 * k} y2={0} stroke={DIM_LINE} strokeWidth={0.018} />
              <line x1={W + 0.06 * k} y1={H - cutW} x2={W + 0.44 * k} y2={H - cutW} stroke={DIM_LINE} strokeWidth={0.018} />
              <line x1={W + 0.06 * k} y1={H} x2={W + 0.44 * k} y2={H} stroke={DIM_LINE} strokeWidth={0.018} />
              <line x1={W + 0.34 * k} y1={0} x2={W + 0.34 * k} y2={H} stroke={DIM_LINE} strokeWidth={0.02} />
              <line x1={W + 0.28 * k} y1={0} x2={W + 0.4 * k} y2={0} stroke={DIM} strokeWidth={0.028} />
              <line x1={W + 0.28 * k} y1={H - cutW} x2={W + 0.4 * k} y2={H - cutW} stroke={DIM} strokeWidth={0.028} />
              <line x1={W + 0.28 * k} y1={H} x2={W + 0.4 * k} y2={H} stroke={DIM} strokeWidth={0.028} />
              <text
                x={W + 0.56 * k}
                y={(H - cutW) / 2}
                textAnchor="middle"
                fontSize={Math.min(0.24 * k, (H - cutW) / 2.7)}
                fill={INK}
                transform={`rotate(90 ${W + 0.56 * k} ${(H - cutW) / 2})`}
              >
                {formatMeters(H - cutW)} м
              </text>
              <text
                x={W + 0.56 * k}
                y={H - cutW / 2}
                textAnchor="middle"
                fontSize={Math.min(0.24 * k, cutW / 2.7)}
                fill={INK}
                transform={`rotate(90 ${W + 0.56 * k} ${H - cutW / 2})`}
              >
                {formatMeters(cutW)} м
              </text>
            </>
          )}
        </g>
      )}
    </svg>
  );
}
