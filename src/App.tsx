import { useEffect, useRef, useState } from 'react';
import type { CeilingType, Contact, Cornice, Draft, FabricType, Fixture, Lead, LightTool } from './types';
import { STEP_LABELS } from './labels';
import { CONFIG } from './config';
import {
  checkFixturePlacement,
  getPolygon,
  isInCut,
  makeCornice,
  nearestWall,
  normalizeRoom,
  pointInPolygon,
  sanitizeCornices,
  sanitizeFixtures,
  snap,
  uid,
  type Pt,
} from './geometry';
import { leadMatchesDraft } from './lead';
import type { Room } from './types';
import {
  clearLead,
  defaultDraft,
  loadDraft,
  loadLead,
  saveDraft,
  saveLead,
} from './storage';
import { buildLeadImage, buildMessage, type LeadData } from './share';
import { RoomStep } from './components/RoomStep';
import { CeilingStep } from './components/CeilingStep';
import { LightStep } from './components/LightStep';
import { View3DStep } from './components/View3DStep';
import { LeadStep } from './components/LeadStep';
import { IconCheck, LogoMark } from './components/Icons';

interface HistoryItem {
  fixtures: Fixture[];
  cornices: Cornice[];
}

export default function App() {
  const [draft, setDraft] = useState<Draft>(() => loadDraft());
  const [lead, setLead] = useState<Lead | null>(() => loadLead());
  const [toast, setToast] = useState<string | null>(null);
  const [lightTool, setLightTool] = useState<LightTool>('spot');
  const [historyLen, setHistoryLen] = useState(0);
  const [autoRotate, setAutoRotate] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const toastTimer = useRef(0);
  const historyRef = useRef<HistoryItem[]>([]);
  const captureRef = useRef<(() => string | null) | null>(null);

  useEffect(() => {
    saveDraft(draft);
  }, [draft]);

  // Кнопка «Назад» браузера возвращает на предыдущий шаг конструктора, а не закрывает сайт.
  useEffect(() => {
    const initialStep = draft.step;
    try {
      window.history.replaceState({ ...(window.history.state ?? {}), potolkiStep: initialStep }, '');
    } catch {
      // history недоступна — шаги работают как раньше
    }
    const onPop = (e: PopStateEvent) => {
      const state = e.state as { potolkiStep?: unknown } | null;
      const raw = state && typeof state.potolkiStep === 'number' ? state.potolkiStep : 0;
      const next = Math.min(4, Math.max(0, Math.floor(raw)));
      setDraft((d) => (d.step === next ? d : { ...d, step: next }));
      window.scrollTo({ top: 0 });
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const pushStep = (step: number) => {
    try {
      window.history.pushState({ ...(window.history.state ?? {}), potolkiStep: step }, '');
    } catch {
      // ignore
    }
  };

  useEffect(
    () => () => {
      window.clearTimeout(toastTimer.current);
    },
    [],
  );

  const showToast = (message: string) => {
    setToast(message);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 3200);
  };

  const scrollTop = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const goTo = (step: number) => {
    if (step !== draft.step) pushStep(step);
    setDraft((d) => ({ ...d, step }));
    scrollTop();
  };

  const changeRoom = (room: Room) => {
    historyRef.current = [];
    setHistoryLen(0);
    const normalized = normalizeRoom(room);
    const shapeChanged = normalized.shape !== draft.room.shape;
    const fixtures = sanitizeFixtures(normalized, draft.ceiling, draft.fixtures);
    const cornices = shapeChanged ? [] : sanitizeCornices(normalized, draft.cornices);
    if (fixtures.length < draft.fixtures.length || cornices.length < draft.cornices.length) {
      showToast('Часть света убрана: в новый размер она не помещается.');
    }
    setDraft((d) => ({
      ...d,
      room: normalized,
      fixtures: sanitizeFixtures(normalized, d.ceiling, d.fixtures),
      cornices,
      snapshot: null,
    }));
  };

  const changeCeiling = (ceiling: CeilingType) => {
    setDraft((d) => {
      const fixtures = sanitizeFixtures(d.room, ceiling, d.fixtures);
      if (fixtures.length < d.fixtures.length) {
        showToast('Часть светильников убрана: они мешали линии потолка.');
      }
      return { ...d, ceiling, fixtures, snapshot: null };
    });
    // Старые шаги отмены могут вернуть светильники, которые уже не подходят потолку.
    historyRef.current = [];
    setHistoryLen(0);
  };

  const changeFabric = (fabric: FabricType) => {
    setDraft((d) => ({ ...d, fabric, snapshot: null }));
  };

  const addAt = (raw: Pt) => {
    const room = draft.room;
    const poly = getPolygon(room);

    if (isInCut(room, raw)) {
      showToast('Это вырез, здесь потолка нет. Нажмите внутри комнаты.');
      return;
    }

    if (lightTool === 'cornice') {
      const wall = nearestWall(room, raw);
      if (!pointInPolygon(raw, poly) && wall.dist > 0.6) {
        showToast('Нажмите на план, ближе к стене.');
        return;
      }
      if (wall.dist > 1.5) {
        showToast('Нажмите ближе к стене — карниз встанет вдоль неё.');
        return;
      }
      historyRef.current.push({ fixtures: draft.fixtures, cornices: draft.cornices });
      setHistoryLen(historyRef.current.length);
      const seg = makeCornice(room, raw);
      const rest = draft.cornices.filter((c) => c.wall !== seg.wall);
      setDraft((d) => ({
        ...d,
        cornices: [...rest, { id: uid('cornice'), ...seg }],
        snapshot: null,
      }));
      return;
    }

    const snapped = { x: snap(raw.x), y: snap(raw.y) };
    const error = checkFixturePlacement(room, draft.ceiling, draft.fixtures, lightTool, snapped);
    if (error) {
      showToast(error);
      return;
    }
    historyRef.current.push({ fixtures: draft.fixtures, cornices: draft.cornices });
    setHistoryLen(historyRef.current.length);
    setDraft((d) => ({
      ...d,
      fixtures: [...d.fixtures, { id: uid(lightTool), type: lightTool, x: snapped.x, y: snapped.y }],
      snapshot: null,
    }));
  };

  const undo = () => {
    const prev = historyRef.current.pop();
    setHistoryLen(historyRef.current.length);
    if (!prev) return;
    setDraft((d) => ({ ...d, fixtures: prev.fixtures, cornices: prev.cornices, snapshot: null }));
  };

  const clearAll = () => {
    if (draft.fixtures.length === 0 && draft.cornices.length === 0) return;
    historyRef.current.push({ fixtures: draft.fixtures, cornices: draft.cornices });
    setHistoryLen(historyRef.current.length);
    setDraft((d) => ({ ...d, fixtures: [], cornices: [], snapshot: null }));
    showToast('План света очищен. Можно расставить заново.');
  };

  const handleGetCalc = () => {
    let snapshot: string | null = null;
    try {
      snapshot = captureRef.current ? captureRef.current() : null;
    } catch {
      snapshot = null;
    }
    if (draft.step !== 4) pushStep(4);
    setDraft((d) => ({ ...d, step: 4, snapshot: snapshot ?? d.snapshot }));
    scrollTop();
  };

  const updateContact = (contact: Contact) => {
    setDraft((d) => ({ ...d, contact }));
  };

  const submitLead = async (contact: Contact) => {
    if (submitting) return;
    setSubmitting(true);
    try {
      const data: LeadData = {
        name: contact.name,
        phone: contact.phone,
        method: contact.method,
        room: draft.room,
        ceiling: draft.ceiling,
        fabric: draft.fabric,
        fixtures: draft.fixtures,
        cornices: draft.cornices,
      };
      const createdAt = Date.now();
      const message = buildMessage(data);
      const image = await buildLeadImage(data, draft.snapshot, createdAt);
      const newLead: Lead = {
        id: 'P-' + createdAt.toString(36).slice(-5).toUpperCase(),
        createdAt,
        name: data.name,
        phone: data.phone,
        method: data.method,
        room: { ...draft.room },
        ceiling: draft.ceiling,
        fabric: draft.fabric,
        fixtures: draft.fixtures,
        cornices: draft.cornices,
        message,
        image,
      };
      const stored = saveLead(newLead);
      setLead({ ...newLead, saved: stored });
      setDraft((d) => ({ ...d, contact }));
      if (stored === 'no-image') {
        showToast('Заявка готова, но картинка не поместилась в память браузера. Скачайте её сейчас.');
      } else if (stored === 'failed') {
        showToast('Заявка готова, но сохранить её в браузере не удалось. Отправьте или скачайте её сейчас.');
      }
      scrollTop();
    } catch {
      showToast('Не получилось подготовить заявку. Попробуйте ещё раз.');
    } finally {
      setSubmitting(false);
    }
  };

  const startNew = () => {
    clearLead();
    setLead(null);
    historyRef.current = [];
    setHistoryLen(0);
    if (draft.step !== 0) pushStep(0);
    setDraft((d) => ({
      ...defaultDraft(),
      contact: { name: d.contact.name, phone: d.contact.phone, method: d.contact.method, consent: false },
    }));
    scrollTop();
  };

  const handleUserInteract = () => {
    if (autoRotate) setAutoRotate(false);
  };

  const step = draft.step;
  const leadCurrent = lead ? leadMatchesDraft(lead, draft) : false;

  return (
    <div className="app">
      <header className="topbar">
        <div className="container topbar__inner">
          <button type="button" className="brand" onClick={() => goTo(0)} aria-label={`${CONFIG.companyName} — в начало`}>
            <LogoMark size={38} />
            <span className="brand__text">
              <span className="brand__name">{CONFIG.companyName}</span>
              <span className="brand__sub">{CONFIG.tagline}</span>
            </span>
          </button>
          {CONFIG.phoneDisplay ? (
            <a className="topbar__phone" href={`tel:${CONFIG.phoneDisplay.replace(/[^\d+]/g, '')}`}>
              {CONFIG.phoneDisplay}
            </a>
          ) : (
            <span className="topbar__pill">Без регистрации</span>
          )}
        </div>
      </header>

      {lead && step !== 4 && (
        <div className="container">
          <div className="saved-banner">
            <span>
              {leadCurrent
                ? `Заявка № ${lead.id} сохранена в этом браузере.`
                : `Вы изменили потолок. Заявка № ${lead.id} устарела — её нужно собрать заново.`}
            </span>
            <button type="button" className="btn btn--soft btn--sm" onClick={() => goTo(4)}>
              {leadCurrent ? 'Открыть заявку' : 'Обновить заявку'}
            </button>
          </div>
        </div>
      )}

      <main className="container app-main">
        <nav className="steps" aria-label="Шаги конструктора">
          {STEP_LABELS.map((label, i) => {
            const state = i < step ? 'done' : i === step ? 'current' : 'todo';
            return (
              <button
                key={label}
                type="button"
                className={`steps__item is-${state}`}
                disabled={i > step}
                onClick={() => goTo(i)}
                aria-current={i === step ? 'step' : undefined}
              >
                <span className="steps__dot">{i < step ? <IconCheck size={15} /> : i + 1}</span>
                <span className="steps__label">{label}</span>
              </button>
            );
          })}
        </nav>

        <div className="step-view" key={step}>
          {step === 0 && <RoomStep draft={draft} onRoom={changeRoom} onNext={() => goTo(1)} />}
          {step === 1 && (
            <CeilingStep
              draft={draft}
              onCeiling={changeCeiling}
              onFabric={changeFabric}
              onBack={() => goTo(0)}
              onNext={() => goTo(2)}
            />
          )}
          {step === 2 && (
            <LightStep
              draft={draft}
              tool={lightTool}
              canUndo={historyLen > 0}
              onTool={setLightTool}
              onPoint={addAt}
              onUndo={undo}
              onClear={clearAll}
              onBack={() => goTo(1)}
              onNext={() => {
                setAutoRotate(true);
                goTo(3);
              }}
            />
          )}
          {step === 3 && (
            <View3DStep
              draft={draft}
              captureRef={captureRef}
              autoRotate={autoRotate}
              onUserInteract={handleUserInteract}
              onBack={() => goTo(2)}
              onGetCalc={handleGetCalc}
            />
          )}
          {step === 4 && (
            <LeadStep
              draft={draft}
              lead={leadCurrent ? lead : null}
              stale={Boolean(lead && !leadCurrent)}
              submitting={submitting}
              onSubmit={submitLead}
              onContactChange={updateContact}
              onBack={() => goTo(3)}
              onNew={startNew}
            />
          )}
        </div>
      </main>

      <footer className="footer">
        <div className="container footer__inner">
          <p>
            © {new Date().getFullYear()} {CONFIG.companyName} · {CONFIG.tagline}
          </p>
          <a href="/privacy.html" target="_blank" rel="noopener noreferrer">
            Политика конфиденциальности
          </a>
        </div>
      </footer>

      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </div>
  );
}
