import type { RefObject } from 'react';
import type { Draft } from '../types';
import { Scene3D } from './Scene3D';
import { CEILING_LABELS, FABRIC_LABELS } from '../labels';
import { formatMeters } from '../geometry';
import { lightsSummary } from '../summary';
import { IconArrowLeft, IconRotate, IconSparkle } from './Icons';

interface View3DStepProps {
  draft: Draft;
  captureRef: RefObject<(() => string | null) | null>;
  autoRotate: boolean;
  onUserInteract: () => void;
  onBack: () => void;
  onGetCalc: () => void;
}

export function View3DStep({ draft, captureRef, autoRotate, onUserInteract, onBack, onGetCalc }: View3DStepProps) {
  const { room, ceiling, fabric, fixtures, cornices } = draft;

  return (
    <div className="single-col single-col--wide">
      <div className="step-head">
        <p className="eyebrow">Шаг 4 из 5 · 3D-вид</p>
        <h1>Посмотрите, как это будет</h1>
        <p className="lead">Покрутите комнату и загляните под другим углом. Так потолок будет выглядеть после монтажа.</p>
      </div>

      <div className="scene-card">
        <Scene3D
          room={room}
          ceiling={ceiling}
          fabric={fabric}
          fixtures={fixtures}
          cornices={cornices}
          captureRef={captureRef}
          autoRotate={autoRotate}
          onUserInteract={onUserInteract}
        />
        <div className="scene-chip scene-chip--top">
          <IconSparkle size={16} />
          <span>
            {CEILING_LABELS[ceiling].short} · {FABRIC_LABELS[fabric].title.toLowerCase()}
          </span>
        </div>
        <div className="scene-chip scene-chip--bottom">
          <IconRotate size={16} />
          <span>Крутите пальцем или мышкой</span>
        </div>
      </div>

      <div className="summary-chips">
        <span className="summary-chip">
          Комната {formatMeters(room.length)} × {formatMeters(room.width)} м
        </span>
        <span className="summary-chip">Свет: {lightsSummary(fixtures, cornices)}</span>
      </div>

      <div className="step-nav step-nav--split">
        <button type="button" className="btn btn--ghost btn--lg" onClick={onBack}>
          <IconArrowLeft size={20} />
          <span>Назад</span>
        </button>
        <button type="button" className="btn btn--primary btn--lg btn--grow" onClick={onGetCalc}>
          Получить расчёт
        </button>
      </div>
      <p className="fine-print">Бесплатно и ни к чему не обязывает. Стоимость назовёт консультант.</p>
    </div>
  );
}
