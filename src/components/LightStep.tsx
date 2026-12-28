import { useState } from 'react';
import type { Draft, LightTool } from '../types';
import { formatMeters, type Pt } from '../geometry';
import { PlanSvg } from './PlanSvg';
import { IconArrowLeft, IconArrowRight, IconCornice, IconLamp, IconSpot, IconTrash, IconUndo } from './Icons';
import { lightsSummary } from '../summary';

interface LightStepProps {
  draft: Draft;
  tool: LightTool;
  canUndo: boolean;
  onTool: (tool: LightTool) => void;
  onPoint: (pt: Pt) => void;
  onUndo: () => void;
  onClear: () => void;
  onBack: () => void;
  onNext: () => void;
}

const TOOLS: Array<{ id: LightTool; label: string; hint: string }> = [
  {
    id: 'spot',
    label: 'Точечный светильник',
    hint: 'Нажмите на план там, где нужен светильник. Так можно поставить сколько угодно светильников.',
  },
  {
    id: 'chandelier',
    label: 'Люстра',
    hint: 'Нажмите на план в том месте, где будет висеть люстра. Обычно это центр комнаты.',
  },
  {
    id: 'cornice',
    label: 'Карниз',
    hint: 'Нажмите ближе к стене, где будут шторы. Карниз встанет вдоль этой стены.',
  },
];

export function LightStep({ draft, tool, canUndo, onTool, onPoint, onUndo, onClear, onBack, onNext }: LightStepProps) {
  const spots = draft.fixtures.filter((f) => f.type === 'spot').length;
  const chandeliers = draft.fixtures.filter((f) => f.type === 'chandelier').length;
  const cornices = draft.cornices.length;
  const total = spots + chandeliers + cornices;
  const activeTool = TOOLS.find((t) => t.id === tool) ?? TOOLS[0];
  const [cursor, setCursor] = useState<Pt | null>(null);

  return (
    <div className="single-col">
      <div className="step-head">
        <p className="eyebrow">Шаг 3 из 5 · Свет</p>
        <h1>Где будет свет?</h1>
        <p className="lead">Выберите, что добавить, и нажмите на план потолка.</p>
      </div>

      <div className="tool-row" role="group" aria-label="Что добавить">
        {TOOLS.map((t) => {
          const count = t.id === 'spot' ? spots : t.id === 'chandelier' ? chandeliers : cornices;
          const Icon = t.id === 'spot' ? IconSpot : t.id === 'chandelier' ? IconLamp : IconCornice;
          return (
            <button
              key={t.id}
              type="button"
              className={`tool-btn${tool === t.id ? ' is-active' : ''}`}
              aria-pressed={tool === t.id}
              onClick={() => onTool(t.id)}
            >
              <span className="tool-btn__icon">
                <Icon size={24} />
              </span>
              <span className="tool-btn__label">{t.label}</span>
              {count > 0 && <span className="tool-btn__count">{count}</span>}
            </button>
          );
        })}
      </div>

      <div className="card plan-card">
        <PlanSvg
          room={draft.room}
          ceiling={draft.ceiling}
          fabric={draft.fabric}
          fixtures={draft.fixtures}
          cornices={draft.cornices}
          interactive
          onPoint={onPoint}
          onCursorChange={setCursor}
          ariaLabel="План потолка. Нажмите, чтобы добавить выбранный элемент, или поставьте его с клавиатуры: стрелки двигают курсор, Enter ставит."
        />
        {total === 0 && <div className="plan-empty">Пока пусто. Нажмите на план — здесь появится свет.</div>}
      </div>
      <p className="plan-kb-hint">
        С клавиатуры: Tab — перейти на план, стрелки — двигать курсор, Enter — поставить.
      </p>
      <p className="sr-only" aria-live="polite">
        {cursor
          ? `Курсор на плане: ${formatMeters(cursor.x)} м от левого края, ${formatMeters(cursor.y)} м от верхнего края.`
          : ''}
      </p>

      <div className="light-hint">
        <span className="light-hint__dot" aria-hidden="true" />
        <p>{activeTool.hint}</p>
      </div>

      <div className="light-bar">
        <div className="light-bar__summary">
          <span>Сейчас на плане:</span>
          <strong>{lightsSummary(draft.fixtures, draft.cornices)}</strong>
        </div>
        <div className="light-bar__actions">
          <button type="button" className="btn btn--ghost btn--sm" onClick={onUndo} disabled={!canUndo}>
            <IconUndo size={18} />
            <span>Отменить</span>
          </button>
          <button type="button" className="btn btn--ghost btn--sm" onClick={onClear} disabled={total === 0}>
            <IconTrash size={18} />
            <span>Очистить</span>
          </button>
        </div>
      </div>

      <div className="step-nav step-nav--split">
        <button type="button" className="btn btn--ghost btn--lg" onClick={onBack}>
          <IconArrowLeft size={20} />
          <span>Назад</span>
        </button>
        <button type="button" className="btn btn--primary btn--lg btn--grow" onClick={onNext}>
          Далее: 3D-вид
          <IconArrowRight size={20} />
        </button>
      </div>
    </div>
  );
}
