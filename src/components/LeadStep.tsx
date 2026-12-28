import { useMemo, useState, type FormEvent } from 'react';
import type { Contact, ContactMethod, Draft, Lead } from '../types';
import { CEILING_LABELS, FABRIC_LABELS } from '../labels';
import { formatDims, formatMeters } from '../geometry';
import { formatPhone, isValidPhone } from '../phone';
import { lightsSummary } from '../summary';
import { CONFIG } from '../config';
import { dataUrlToFile, telegramLink, whatsappLink } from '../share';
import { PlanSvg } from './PlanSvg';
import {
  IconArrowLeft,
  IconCheck,
  IconCopy,
  IconDownload,
  IconPhone,
  IconShare,
  IconTelegram,
  IconWhatsApp,
} from './Icons';

interface LeadStepProps {
  draft: Draft;
  lead: Lead | null;
  /** Сохранённая заявка устарела: параметры потолка изменились после отправки. */
  stale?: boolean;
  submitting: boolean;
  onSubmit: (contact: Contact) => void;
  onContactChange: (contact: Contact) => void;
  onBack: () => void;
  onNew: () => void;
}

const METHODS: Array<{ id: ContactMethod; label: string; Icon: typeof IconWhatsApp }> = [
  { id: 'whatsapp', label: 'WhatsApp', Icon: IconWhatsApp },
  { id: 'telegram', label: 'Telegram', Icon: IconTelegram },
  { id: 'call', label: 'Звонок', Icon: IconPhone },
];

function Summary({ draft }: { draft: Draft }) {
  const { room, ceiling, fabric, fixtures, cornices } = draft;
  return (
    <div className="card summary-card">
      <div className="summary-card__plan">
        <PlanSvg room={room} ceiling={ceiling} fabric={fabric} fixtures={fixtures} cornices={cornices} showDims />
      </div>
      <ul className="summary-list">
        <li>
          <span>Комната</span>
          <b>{formatDims(room)}</b>
        </li>
        <li>
          <span>Потолок</span>
          <b>{CEILING_LABELS[ceiling].title}</b>
        </li>
        <li>
          <span>Полотно</span>
          <b>{FABRIC_LABELS[fabric].title}</b>
        </li>
        <li>
          <span>Свет</span>
          <b>{lightsSummary(fixtures, cornices)}</b>
        </li>
      </ul>
    </div>
  );
}

function LeadForm({ draft, stale, submitting, onSubmit, onContactChange, onBack }: Omit<LeadStepProps, 'lead' | 'onNew'>) {
  const [name, setName] = useState(draft.contact.name);
  const [phone, setPhone] = useState(draft.contact.phone);
  const [method, setMethod] = useState<ContactMethod>(draft.contact.method);
  const [consent, setConsent] = useState(draft.contact.consent);
  const [errors, setErrors] = useState<{ name?: string; phone?: string; consent?: string }>({});
  const [touched, setTouched] = useState(false);

  const syncContact = (patch: Partial<Contact>) => {
    onContactChange({ name, phone, method, consent, ...patch });
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setTouched(true);
    const next: { name?: string; phone?: string; consent?: string } = {};
    if (name.trim().length < 2) next.name = 'Напишите, как к вам обращаться';
    if (!isValidPhone(phone)) next.phone = 'Нужен номер из 11 цифр, например +7 (701) 123-45-67';
    if (!consent) next.consent = 'Нужно согласие на обработку данных';
    setErrors(next);
    if (Object.keys(next).length > 0) return;
    onSubmit({ name: name.trim(), phone, method, consent });
  };

  const clearError = (key: keyof typeof errors) => {
    if (touched && errors[key]) setErrors((prev) => ({ ...prev, [key]: undefined }));
  };

  return (
    <div className="single-col">
      <div className="step-head">
        <p className="eyebrow">Шаг 5 из 5 · Заявка</p>
        <h1>Остался один шаг</h1>
        <p className="lead">
          Оставьте контакты. Консультант посмотрит ваш потолок, уточнит детали и назовёт стоимость. Это бесплатно.
        </p>
      </div>

      <Summary draft={draft} />

      {stale && (
        <p className="lead-stale-note" role="status">
          Параметры потолка изменились после прошлой заявки. Проверьте контакты и нажмите «Обновить заявку» — она
          соберётся заново с новыми размерами и светом.
        </p>
      )}

      <form className="card lead-form" onSubmit={handleSubmit} noValidate>
        <div className="field">
          <label htmlFor="lead-name">Как вас зовут?</label>
          <input
            id="lead-name"
            name="name"
            type="text"
            autoComplete="name"
            placeholder="Например, Анна"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              syncContact({ name: e.target.value });
              clearError('name');
            }}
            aria-invalid={Boolean(errors.name)}
            aria-describedby={errors.name ? 'lead-name-error' : undefined}
          />
          {errors.name && (
            <p className="field__error" id="lead-name-error" role="alert">
              {errors.name}
            </p>
          )}
        </div>

        <div className="field">
          <label htmlFor="lead-phone">Телефон</label>
          <input
            id="lead-phone"
            name="phone"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            placeholder="+7 (701) 123-45-67"
            value={phone}
            onChange={(e) => {
              const next = formatPhone(e.target.value);
              setPhone(next);
              syncContact({ phone: next });
              clearError('phone');
            }}
            aria-invalid={Boolean(errors.phone)}
            aria-describedby={errors.phone ? 'lead-phone-error' : undefined}
          />
          {errors.phone && (
            <p className="field__error" id="lead-phone-error" role="alert">
              {errors.phone}
            </p>
          )}
        </div>

        <div className="field">
          <span className="field__label" id="lead-method-label">
            Как удобнее связаться?
          </span>
          <div className="segmented segmented--3" role="group" aria-labelledby="lead-method-label">
            {METHODS.map(({ id, label, Icon }) => (
              <button
                key={id}
                type="button"
                className={`segmented__btn segmented__btn--compact${method === id ? ' is-active' : ''}`}
                aria-pressed={method === id}
                onClick={() => {
                  setMethod(id);
                  syncContact({ method: id });
                }}
              >
                <Icon size={20} />
                <span>{label}</span>
              </button>
            ))}
          </div>
        </div>

        <label className={`consent${errors.consent ? ' has-error' : ''}`}>
          <input
            type="checkbox"
            checked={consent}
            onChange={(e) => {
              setConsent(e.target.checked);
              syncContact({ consent: e.target.checked });
              clearError('consent');
            }}
            aria-invalid={Boolean(errors.consent)}
          />
          <span className="consent__box" aria-hidden="true">
            <IconCheck size={16} />
          </span>
          <span className="consent__text">
            Согласен на обработку персональных данных и принимаю{' '}
            <a href="/privacy.html" target="_blank" rel="noopener noreferrer">
              политику конфиденциальности
            </a>
            .
          </span>
        </label>
        {errors.consent && (
          <p className="field__error" role="alert">
            {errors.consent}
          </p>
        )}

        <button type="submit" className="btn btn--primary btn--block btn--lg" disabled={submitting}>
          {submitting ? 'Готовим заявку…' : stale ? 'Обновить заявку' : 'Отправить заявку'}
        </button>
        <p className="fine-print fine-print--center">
          Цены на сайте нет: стоимость зависит от материалов и монтажа. Её назовёт консультант.
        </p>
      </form>

      <div className="step-nav">
        <button type="button" className="btn btn--ghost btn--lg" onClick={onBack} disabled={submitting}>
          <IconArrowLeft size={20} />
          <span>Назад к 3D-виду</span>
        </button>
      </div>
    </div>
  );
}

async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      return ok;
    } catch {
      return false;
    }
  }
}

function LeadSuccess({ lead, onNew }: { lead: Lead; onNew: () => void }) {
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useMemo(() => ({ id: 0 }), []);

  const showToast = (msg: string) => {
    setToast(msg);
    window.clearTimeout(toastTimer.id);
    toastTimer.id = window.setTimeout(() => setToast(null), 3600);
  };

  const canShareFiles = useMemo(() => {
    try {
      if (typeof navigator.share !== 'function' || typeof navigator.canShare !== 'function') return false;
      const test = new File(['x'], 'x.jpg', { type: 'image/jpeg' });
      return navigator.canShare({ files: [test] });
    } catch {
      return false;
    }
  }, []);

  const hasCompanyNumber = Boolean(CONFIG.whatsappNumber.replace(/\D/g, ''));
  const hasTelegram = Boolean(CONFIG.telegramUsername);

  const handlePrimary = async () => {
    if (canShareFiles) {
      try {
        const file = lead.image ? dataUrlToFile(lead.image, `zayavka-potolok-${lead.id}.jpg`) : null;
        if (file) {
          await navigator.share({ files: [file], title: `Заявка на потолок — ${lead.name}`, text: lead.message });
        } else {
          await navigator.share({ title: `Заявка на потолок — ${lead.name}`, text: lead.message });
        }
        showToast('Готово! Заявка ушла в выбранный мессенджер.');
      } catch (err) {
        if ((err as Error)?.name !== 'AbortError') {
          showToast('Не получилось открыть меню. Скачайте картинку и отправьте её в чат вместе с текстом.');
        }
      }
      return;
    }
    window.open(whatsappLink(lead.message), '_blank', 'noopener,noreferrer');
    showToast(
      hasCompanyNumber
        ? 'Открыли WhatsApp. Картинку прикрепите из файла — скачайте её кнопкой ниже.'
        : 'Открыли WhatsApp. Выберите чат компании, а картинку прикрепите из файла — скачайте её кнопкой ниже.',
    );
  };

  const handleWhatsApp = () => {
    window.open(whatsappLink(lead.message), '_blank', 'noopener,noreferrer');
  };

  const handleTelegram = () => {
    window.open(telegramLink(lead.message), '_blank', 'noopener,noreferrer');
  };

  const handleDownload = () => {
    if (!lead.image) {
      showToast('Картинка не сохранилась на этом устройстве. Отправьте текст заявки.');
      return;
    }
    const a = document.createElement('a');
    a.href = lead.image;
    a.download = `zayavka-potolok-${lead.id}.jpg`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    showToast('Картинка сохранена. Прикрепите её в чат с консультантом.');
  };

  const handleCopy = async () => {
    const ok = await copyText(lead.message);
    showToast(ok ? 'Текст заявки скопирован.' : 'Не получилось скопировать. Выделите текст вручную.');
  };

  const caption = canShareFiles
    ? 'Нажмите кнопку — откроется список приложений. Выберите WhatsApp или Telegram и чат компании. Текст и картинка прикрепятся сами.'
    : hasCompanyNumber
      ? 'Нажмите кнопку — откроется чат WhatsApp с номером компании, текст уже в поле ввода. Картинку прикрепите из файла: скачайте её кнопкой ниже.'
      : 'Нажмите кнопку — откроется WhatsApp с готовым текстом. Выберите чат компании, а картинку прикрепите из файла: скачайте её кнопкой ниже.';

  const saveState = lead.saved ?? 'ok';

  return (
    <div className="single-col">
      <div className="result-head">
        <span className="result-check" aria-hidden="true">
          <IconCheck size={30} />
        </span>
        <p className="eyebrow">Заявка № {lead.id}</p>
        <h1>Заявка готова!</h1>
        <p className="lead">Осталось отправить её консультанту. Одна кнопка — и заявка с картинкой уйдёт в мессенджер.</p>
      </div>

      {lead.image ? (
        <div className="card result-image">
          <img
            src={lead.image}
            alt={`Заявка на потолок: 3D-вид, план и размеры. Комната ${formatMeters(lead.room.length)} на ${formatMeters(lead.room.width)} метров`}
          />
        </div>
      ) : (
        <div className="card result-noimage">Картинка не сохранилась на этом устройстве, но текст заявки готов.</div>
      )}

      <div className="result-actions">
        <button type="button" className="btn btn--primary btn--block btn--lg" onClick={handlePrimary}>
          <IconShare size={20} />
          <span>{canShareFiles ? 'Отправить заявку' : 'Отправить в WhatsApp'}</span>
        </button>
        <p className="result-caption">{caption}</p>

        <div className="result-row">
          <button type="button" className="btn btn--soft btn--lg btn--grow" onClick={handleWhatsApp}>
            <IconWhatsApp size={20} />
            <span>WhatsApp</span>
          </button>
          <button type="button" className="btn btn--soft btn--lg btn--grow" onClick={handleTelegram}>
            <IconTelegram size={20} />
            <span>Telegram</span>
          </button>
        </div>
        <div className="result-row">
          <button type="button" className="btn btn--ghost btn--grow" onClick={handleDownload}>
            <IconDownload size={20} />
            <span>Скачать картинку</span>
          </button>
          <button type="button" className="btn btn--ghost btn--grow" onClick={handleCopy}>
            <IconCopy size={20} />
            <span>Скопировать текст</span>
          </button>
        </div>

        {!hasCompanyNumber && !hasTelegram && !canShareFiles && (
          <p className="result-note">
            Тестовый режим: номер компании ещё не указан.{' '}
            {saveState === 'ok'
              ? 'Заявка сохранена в этом браузере — её можно открыть снова.'
              : 'Отправьте или скачайте заявку сейчас.'}
          </p>
        )}

        {saveState === 'ok' && (
          <p className="result-saved">
            <IconCheck size={16} />
            <span>Заявка сохранена в этом браузере. Если страница перезагрузится, она не пропадёт.</span>
          </p>
        )}
        {saveState === 'no-image' && (
          <p className="result-saved is-warn" role="status">
            <IconCheck size={16} />
            <span>
              Текст заявки сохранён в этом браузере, но картинка не поместилась в память. Скачайте картинку сейчас —
              после перезагрузки её не будет.
            </span>
          </p>
        )}
        {saveState === 'failed' && (
          <p className="result-saved is-warn" role="status">
            <IconCheck size={16} />
            <span>
              Заявка не сохранилась в браузере: памяти не хватило. Скачайте картинку и отправьте заявку сейчас — после
              перезагрузки страницы она пропадёт.
            </span>
          </p>
        )}
      </div>

      <details className="card lead-text">
        <summary>Текст заявки</summary>
        <pre>{lead.message}</pre>
      </details>

      <div className="step-nav">
        <button type="button" className="btn btn--ghost btn--lg" onClick={onNew}>
          <span>Собрать другой потолок</span>
        </button>
      </div>

      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </div>
  );
}

export function LeadStep(props: LeadStepProps) {
  if (props.lead) return <LeadSuccess lead={props.lead} onNew={props.onNew} />;
  return (
    <LeadForm
      draft={props.draft}
      stale={props.stale}
      submitting={props.submitting}
      onSubmit={props.onSubmit}
      onContactChange={props.onContactChange}
      onBack={props.onBack}
    />
  );
}
