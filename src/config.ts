interface CompanyConfig {
  companyName: string;
  tagline: string;
  whatsappNumber: string;
  telegramUsername: string;
  phoneDisplay: string;
}

export const CONFIG: CompanyConfig = {
  /** Название компании. Показывается в шапке, в заявке и на картинке. */
  companyName: 'Потолки',

  /** Короткий слоган под названием. */
  tagline: 'натяжные потолки',

  /**
   * Номер WhatsApp для заявок: только цифры, с кодом страны.
   * Пример: '79001234567'. Пока пусто — заявка отправляется
   * через «Поделиться» (клиент сам выбирает чат компании).
   */
  whatsappNumber: '',

  /** Ник в Telegram без @ (например, 'potolki_manager'). Можно оставить пустым. */
  telegramUsername: '',

  /** Телефон для звонка в шапке (необязательно). */
  phoneDisplay: '',
};
