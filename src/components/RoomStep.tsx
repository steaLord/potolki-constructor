import { useEffect, useRef, useState } from 'react';
import type { Draft, Room } from '../types';
import { LIMITS, ROOM_PRESETS, clamp, formatMeters, round1 } from '../geometry';
import { PlanSvg } from './PlanSvg';
import { IconArrowRight, IconLShape, IconMinus, IconPlus, IconRect } from './Icons';

interface RoomStepProps {
  draft: Draft;
  onRoom: (room: Room) => void;
  onNext: () => void;
}

function sameRoom(a: Room, b: Room) {
  return (
    a.shape === b.shape &&
    a.length === b.length &&
    a.width === b.width &&
    (a.shape === 'rect' || (a.cutLength === b.cutLength && a.cutWidth === b.cutWidth))
  );
}

function DimStepper({
  label,
  value,
  min,
  max,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (v: number) => void;
}) {
  const [text, setText] = useState(formatMeters(value));
  const focused = useRef(false);

  useEffect(() => {
    if (!focused.current) setText(formatMeters(value));
  }, [value]);

  const apply = (v: number) => {
    const next = round1(clamp(v, min, max));
    setText(formatMeters(next));
    onChange(next);
  };

  const commit = (raw: string) => {
    const parsed = parseFloat(raw.replace(',', '.').replace(/\s/g, ''));
    if (Number.isFinite(parsed)) apply(parsed);
    else setText(formatMeters(value));
  };

  const canMinus = round1(value) > round1(min);
  const canPlus = round1(value) < round1(max);

  return (
    <div className="stepper">
      <span className="stepper__label">{label}</span>
      <div className="stepper__controls">
        <button
          type="button"
          className="stepper__btn"
          aria-label={`Уменьшить: ${label}`}
          disabled={!canMinus}
          onClick={() => apply(value - 0.1)}
        >
          <IconMinus size={20} />
        </button>
        <label className="stepper__field">
          <input
            aria-label={`${label}, метров`}
            inputMode="decimal"
            value={text}
            onChange={(e) => {
              focused.current = true;
              setText(e.target.value.replace(/[^\d.,]/g, '').slice(0, 5));
            }}
            onFocus={(e) => {
              focused.current = true;
              e.currentTarget.select();
            }}
            onBlur={(e) => {
              focused.current = false;
              commit(e.target.value);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') e.currentTarget.blur();
            }}
          />
          <span className="stepper__unit">м</span>
        </label>
        <button
          type="button"
          className="stepper__btn"
          aria-label={`Увеличить: ${label}`}
          disabled={!canPlus}
          onClick={() => apply(value + 0.1)}
        >
          <IconPlus size={20} />
        </button>
      </div>
    </div>
  );
}

export function RoomStep({ draft, onRoom, onNext }: RoomStepProps) {
  const { room } = draft;
  const isL = room.shape === 'l';

  return (
    <div className="two-col">
      <div className="two-col__head">
        <p className="eyebrow">Шаг 1 из 5 · Комната</p>
        <h1>Какая у вас комната?</h1>
        <p className="lead">Выберите форму и размеры. План ниже обновится сразу.</p>
        <ul className="hero-points">
          <li>≈ 2 минуты</li>
          <li>Без регистрации</li>
          <li>Цену назовёт консультант</li>
        </ul>
      </div>

      <div className="two-col__preview">
        <div className="card preview-card">
          <PlanSvg room={room} ceiling={draft.ceiling} fabric={draft.fabric} fixtures={draft.fixtures} cornices={draft.cornices} />
          <p className="preview-card__caption">План потолка · размеры в метрах</p>
        </div>
      </div>

      <div className="two-col__controls">
        <div className="card controls-card">
          <h2 className="section-title">Форма комнаты</h2>
          <div className="segmented segmented--2" role="group" aria-label="Форма комнаты">
            <button
              type="button"
              className={`segmented__btn${room.shape === 'rect' ? ' is-active' : ''}`}
              aria-pressed={room.shape === 'rect'}
              onClick={() => onRoom({ ...room, shape: 'rect' })}
            >
              <IconRect size={26} />
              <span>Прямоугольная</span>
            </button>
            <button
              type="button"
              className={`segmented__btn${isL ? ' is-active' : ''}`}
              aria-pressed={isL}
              onClick={() => onRoom({ ...room, shape: 'l' })}
            >
              <IconLShape size={26} />
              <span>Г-образная</span>
            </button>
          </div>

          <h2 className="section-title">Готовые размеры</h2>
          <div className="chips">
            {ROOM_PRESETS.map((preset) => {
              const candidate: Room = preset.room.shape === 'l' ? preset.room : { ...preset.room, cutLength: room.cutLength, cutWidth: room.cutWidth };
              const active = room.shape === preset.room.shape && sameRoom(room, candidate);
              return (
                <button
                  key={preset.label}
                  type="button"
                  className={`chip${active ? ' is-active' : ''}`}
                  onClick={() => onRoom({ ...preset.room })}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>

          <h2 className="section-title">Размеры комнаты</h2>
          <div className="steppers">
            <DimStepper
              label="Длина"
              value={room.length}
              min={isL ? LIMITS.minCut + 1 : LIMITS.minSide}
              max={LIMITS.maxSide}
              onChange={(v) => onRoom({ ...room, length: v })}
            />
            <DimStepper
              label="Ширина"
              value={room.width}
              min={isL ? LIMITS.minCut + 1 : LIMITS.minSide}
              max={LIMITS.maxSide}
              onChange={(v) => onRoom({ ...room, width: v })}
            />
            {isL && (
              <>
                <p className="hint">
                  У Г-образной комнаты один угол как будто вырезан. Он на плане в правом верхнем углу.
                </p>
                <DimStepper
                  label="Вырез: длина"
                  value={room.cutLength}
                  min={LIMITS.minCut}
                  max={Math.max(LIMITS.minCut, round1(room.length - 1))}
                  onChange={(v) => onRoom({ ...room, cutLength: v })}
                />
                <DimStepper
                  label="Вырез: ширина"
                  value={room.cutWidth}
                  min={LIMITS.minCut}
                  max={Math.max(LIMITS.minCut, round1(room.width - 1))}
                  onChange={(v) => onRoom({ ...room, cutWidth: v })}
                />
              </>
            )}
          </div>
        </div>
      </div>

      <div className="two-col__nav">
        <button type="button" className="btn btn--primary btn--block btn--lg" onClick={onNext}>
          Далее: выбор потолка
          <IconArrowRight size={20} />
        </button>
      </div>
    </div>
  );
}
