import type { CeilingType, Draft, FabricType } from '../types';
import { CEILING_LABELS, CEILING_ORDER, FABRIC_LABELS, FABRIC_ORDER } from '../labels';
import { PlanSvg } from './PlanSvg';
import { CeilingIcon, FabricSwatch } from './Bits';
import { IconArrowLeft, IconArrowRight } from './Icons';

interface CeilingStepProps {
  draft: Draft;
  onCeiling: (v: CeilingType) => void;
  onFabric: (v: FabricType) => void;
  onBack: () => void;
  onNext: () => void;
}

export function CeilingStep({ draft, onCeiling, onFabric, onBack, onNext }: CeilingStepProps) {
  return (
    <div className="two-col">
      <div className="two-col__head">
        <p className="eyebrow">Шаг 2 из 5 · Потолок</p>
        <h1>Какой потолок хотите?</h1>
        <p className="lead">Выберите форму потолка и вид полотна. Вид на плане обновится сразу.</p>
      </div>

      <div className="two-col__preview">
        <div className="card preview-card">
          <PlanSvg room={draft.room} ceiling={draft.ceiling} fabric={draft.fabric} fixtures={draft.fixtures} cornices={draft.cornices} />
          <p className="preview-card__caption">План потолка · размеры в метрах</p>
        </div>
      </div>

      <div className="two-col__controls">
        <div className="card controls-card">
          <h2 className="section-title">Форма потолка</h2>
          <div className="ceiling-grid" role="group" aria-label="Форма потолка">
            {CEILING_ORDER.map((type) => {
              const info = CEILING_LABELS[type];
              const active = draft.ceiling === type;
              return (
                <button
                  key={type}
                  type="button"
                  className={`ceiling-option${active ? ' is-active' : ''}`}
                  aria-pressed={active}
                  onClick={() => onCeiling(type)}
                >
                  <CeilingIcon type={type} size={84} />
                  <span className="ceiling-option__body">
                    <span className="ceiling-option__title">{info.title}</span>
                    <span className="ceiling-option__desc">{info.desc}</span>
                  </span>
                </button>
              );
            })}
          </div>

          <h2 className="section-title">Полотно</h2>
          <div className="fabric-grid" role="group" aria-label="Вид полотна">
            {FABRIC_ORDER.map((fabric) => {
              const info = FABRIC_LABELS[fabric];
              const active = draft.fabric === fabric;
              return (
                <button
                  key={fabric}
                  type="button"
                  className={`fabric-option${active ? ' is-active' : ''}`}
                  aria-pressed={active}
                  onClick={() => onFabric(fabric)}
                >
                  <FabricSwatch fabric={fabric} />
                  <span className="fabric-option__title">{info.title}</span>
                  <span className="fabric-option__desc">{info.desc}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <div className="two-col__nav two-col__nav--split">
        <button type="button" className="btn btn--ghost btn--lg" onClick={onBack}>
          <IconArrowLeft size={20} />
          <span>Назад</span>
        </button>
        <button type="button" className="btn btn--primary btn--lg btn--grow" onClick={onNext}>
          Далее: расставить свет
          <IconArrowRight size={20} />
        </button>
      </div>
    </div>
  );
}
