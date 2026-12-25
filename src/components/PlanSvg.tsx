import { useMemo, type MouseEvent } from 'react';
import type { CeilingType, Cornice, FabricType, Fixture, Room } from '../types';
import {
  corniceSegment,
  formatMeters,
  getInnerPolygon,
  getNicheRect,
  getPolygon,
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

  const padL = showDims ? 0.78 : 0.22;
  const padT = showDims ? 0.7 : 0.22;
  const padR = showDims ? (isL ? 0.86 : 0.24) : 0.22;
  const padB = showDims ? 0.86 : 0.22;
  const viewBox = `${-padL} ${-padT} ${W + padL + padR} ${H + padT + padB}`;

  const innerTwo = useMemo(() => getInnerPolygon(room, 0.5), [room]);
  const innerLine = useMemo(() => getInnerPolygon(room, 0.4), [room]);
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
      className={`plan-svg${interactive ? ' plan-svg--interactive' : ''}`}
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
          <line x1={0} y1={H + 0.06} x2={0} y2={H + 0.44} stroke={DIM_LINE} strokeWidth={0.018} />
          <line x1={W} y1={H + 0.06} x2={W} y2={H + 0.44} stroke={DIM_LINE} strokeWidth={0.018} />
          <line x1={0} y1={H + 0.34} x2={W} y2={H + 0.34} stroke={DIM_LINE} strokeWidth={0.02} />
          <line x1={-0.06} y1={H + 0.34} x2={0.06} y2={H + 0.34} stroke={DIM} strokeWidth={0.028} />
          <line x1={W - 0.06} y1={H + 0.34} x2={W + 0.06} y2={H + 0.34} stroke={DIM} strokeWidth={0.028} />
          <text x={W / 2} y={H + 0.66} textAnchor="middle" fontSize={0.27} fill={INK}>
            {formatMeters(W)} м
          </text>

          {/* Левая сторона: ширина */}
          <line x1={-0.06} y1={0} x2={-0.44} y2={0} stroke={DIM_LINE} strokeWidth={0.018} />
          <line x1={-0.06} y1={H} x2={-0.44} y2={H} stroke={DIM_LINE} strokeWidth={0.018} />
          <line x1={-0.34} y1={0} x2={-0.34} y2={H} stroke={DIM_LINE} strokeWidth={0.02} />
          <line x1={-0.34} y1={-0.06} x2={-0.34} y2={0.06} stroke={DIM} strokeWidth={0.028} />
          <line x1={-0.34} y1={H - 0.06} x2={-0.34} y2={H + 0.06} stroke={DIM} strokeWidth={0.028} />
          <text x={-0.5} y={H / 2} textAnchor="middle" fontSize={0.27} fill={INK} transform={`rotate(-90 -0.5 ${H / 2})`}>
            {formatMeters(H)} м
          </text>

          {isL && (
            <>
              {/* Верхняя сторона до выреза */}
              <line x1={0} y1={-0.06} x2={0} y2={-0.42} stroke={DIM_LINE} strokeWidth={0.018} />
              <line x1={W - room.cutLength} y1={-0.06} x2={W - room.cutLength} y2={-0.42} stroke={DIM_LINE} strokeWidth={0.018} />
              <line x1={0} y1={-0.32} x2={W - room.cutLength} y2={-0.32} stroke={DIM_LINE} strokeWidth={0.02} />
              <line x1={-0.06} y1={-0.32} x2={0.06} y2={-0.32} stroke={DIM} strokeWidth={0.028} />
              <line x1={W - room.cutLength - 0.06} y1={-0.32} x2={W - room.cutLength + 0.06} y2={-0.32} stroke={DIM} strokeWidth={0.028} />
              <text x={(W - room.cutLength) / 2} y={-0.46} textAnchor="middle" fontSize={0.25} fill={INK}>
                {formatMeters(W - room.cutLength)} м
              </text>

              {/* Правая сторона ниже выреза */}
              <line x1={W + 0.06} y1={H - room.cutWidth} x2={W + 0.44} y2={H - room.cutWidth} stroke={DIM_LINE} strokeWidth={0.018} />
              <line x1={W + 0.06} y1={H} x2={W + 0.44} y2={H} stroke={DIM_LINE} strokeWidth={0.018} />
              <line x1={W + 0.34} y1={H - room.cutWidth} x2={W + 0.34} y2={H} stroke={DIM_LINE} strokeWidth={0.02} />
              <line x1={W + 0.28} y1={H - room.cutWidth} x2={W + 0.4} y2={H - room.cutWidth} stroke={DIM} strokeWidth={0.028} />
              <line x1={W + 0.28} y1={H - 0.06} x2={W + 0.4} y2={H - 0.06} stroke={DIM} strokeWidth={0.028} />
              <text
                x={W + 0.56}
                y={H - room.cutWidth / 2}
                textAnchor="middle"
                fontSize={0.25}
                fill={INK}
                transform={`rotate(90 ${W + 0.56} ${H - room.cutWidth / 2})`}
              >
                {formatMeters(room.cutWidth)} м
              </text>
            </>
          )}
        </g>
      )}
    </svg>
  );
}
