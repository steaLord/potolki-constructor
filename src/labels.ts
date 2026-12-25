import type { CeilingType, ContactMethod, FabricType } from './types';

export const CEILING_LABELS: Record<CeilingType, { title: string; short: string; desc: string }> = {
  single: {
    title: 'Одноуровневый',
    short: 'Одноуровневый',
    desc: 'Ровное полотно по всей комнате. Классика, которая подходит любому интерьеру.',
  },
  'two-level': {
    title: 'Двухуровневый',
    short: 'Двухуровневый',
    desc: 'Второй уровень по центру и мягкая подсветка по контуру. Комната выглядит глубже.',
  },
  niche: {
    title: 'С нишей',
    short: 'С нишей',
    desc: 'Углубление в центре потолка с подсветкой. Красиво выделяет зону отдыха или спальню.',
  },
  'light-line': {
    title: 'Со световой линией',
    short: 'Световая линия',
    desc: 'Тонкая светящаяся линия по периметру комнаты. Мягкий свет без громоздких ламп.',
  },
};

export const FABRIC_LABELS: Record<FabricType, { title: string; desc: string }> = {
  matte: { title: 'Матовое', desc: 'Мягкий ровный свет, без бликов и отражений' },
  glossy: { title: 'Глянцевое', desc: 'Зеркальный эффект, комната кажется выше' },
  satin: { title: 'Сатин', desc: 'Лёгкий перламутровый блеск и мягкие переходы' },
};

export const CONTACT_LABELS: Record<ContactMethod, string> = {
  whatsapp: 'WhatsApp',
  telegram: 'Telegram',
  call: 'Звонок',
};

export const CEILING_ORDER: CeilingType[] = ['single', 'two-level', 'niche', 'light-line'];
export const FABRIC_ORDER: FabricType[] = ['matte', 'glossy', 'satin'];
export const STEP_LABELS = ['Комната', 'Потолок', 'Свет', '3D-вид', 'Заявка'];
