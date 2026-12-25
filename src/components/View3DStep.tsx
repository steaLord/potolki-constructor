import { useCallback, useState, type RefObject } from 'react';
import type { Draft } from '../types';
import { Scene3D, type SceneQuality, type SceneView } from './Scene3D';
import { CEILING_LABELS, FABRIC_LABELS } from '../labels';
import { formatMeters } from '../geometry';
import { lightsSummary } from '../summary';
import { IconArrowLeft, IconSparkle } from './Icons';

interface View3DStepProps {
  draft: Draft;
  captureRef: RefObject<(() => string | null) | null>;
  autoRotate: boolean;
  onUserInteract: () => void;
  onBack: () => void;
  onGetCalc: () => void;
}

const Q_KEY = 'potolki.quality';
const QM_KEY = 'potolki.quality.manual';

function readQuality(): SceneQuality {
  try {
    return localStorage.getItem(Q_KEY) === 'low' ? 'low' : 'high';
  } catch {
    return 'high';
  }
}

function readManual(): boolean {
  try {
    return localStorage.getItem(QM_KEY) === '1';
  } catch {
    return false;
  }
}

function storeQuality(q: SceneQuality, manual: boolean) {
  try {
    localStorage.setItem(Q_KEY, q);
    if (manual) localStorage.setItem(QM_KEY, '1');
  } catch {
    // localStorage недоступен — просто не запоминаем
  }
}

export function View3DStep({ draft, captureRef, autoRotate, onUserInteract, onBack, onGetCalc }: View3DStepProps) {
  const { room, ceiling, fabric, fixtures, cornices } = draft;
  const [view, setView] = useState<SceneView>('room');
  const [quality, setQuality] = useState<SceneQuality>(() => readQuality());
  const [manual, setManual] = useState<boolean>(() => readManual());
  const [autoNote, setAutoNote] = useState(false);

  // Слабый телефон сам переходит на упрощённый вид; выбор пользователя не трогаем
  const handleSlow = useCallback(() => {
    if (manual) return;
    setQuality('low');
    storeQuality('low', false);
    setAutoNote(true);
  }, [manual]);

  const toggleQuality = () => {
    const next: SceneQuality = quality === 'high' ? 'low' : 'high';
    setQuality(next);
    setManual(true);
    setAutoNote(false);
    storeQuality(next, true);
  };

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
          autoRotate={autoRotate && view === 'top'}
          onUserInteract={onUserInteract}
          view={view}
          quality={quality}
          onSlow={handleSlow}
        />
        <div className="scene-chip scene-chip--top">
          <IconSparkle size={16} />
          <span>
            {CEILING_LABELS[ceiling].short} · {FABRIC_LABELS[fabric].title.toLowerCase()}
          </span>
        </div>
        <div className="scene-bar">
          <div className="scene-seg" role="group" aria-label="Ракурс">
            <button
              type="button"
              className={`scene-seg__btn${view === 'room' ? ' is-active' : ''}`}
              aria-pressed={view === 'room'}
              onClick={() => setView('room')}
            >
              В комнате
            </button>
            <button
              type="button"
              className={`scene-seg__btn${view === 'top' ? ' is-active' : ''}`}
              aria-pressed={view === 'top'}
              onClick={() => setView('top')}
            >
              Сверху
            </button>
          </div>
          <button
            type="button"
            className={`scene-quality${quality === 'low' ? ' is-on' : ''}`}
            aria-pressed={quality === 'low'}
            onClick={toggleQuality}
          >
            {quality === 'high' ? 'Упрощённый вид' : 'Обычный вид'}
          </button>
        </div>
      </div>
      {autoNote && quality === 'low' && !manual && (
        <p className="scene-note">Включили упрощённый вид: так комната двигается плавнее. Вернуть обычный можно кнопкой на картинке.</p>
      )}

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
