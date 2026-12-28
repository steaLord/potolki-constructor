import { CONFIG } from './config';

// Контакты в политике берутся из настроек компании (src/config.ts).
const company = CONFIG.companyName.trim();
const phone = CONFIG.phoneDisplay.trim();

const companyEl = document.getElementById('privacy-company');
if (companyEl) {
  companyEl.textContent = company
    ? `Заявки принимает компания «${company}».`
    : 'Заявки принимает компания, которая указана в шапке конструктора.';
}

const phoneEl = document.getElementById('privacy-phone');
if (phoneEl) {
  if (phone) {
    phoneEl.append('Телефон для обращений: ');
    const link = document.createElement('a');
    link.href = `tel:${phone.replace(/[^\d+]/g, '')}`;
    link.textContent = phone;
    phoneEl.append(link, '.');
  } else {
    phoneEl.textContent =
      'Телефон для обращений не указан. Напишите нам через форму заявки на сайте или в мессенджер, куда вы отправили заявку, — консультант ответит и поможет с обращением.';
  }
}
