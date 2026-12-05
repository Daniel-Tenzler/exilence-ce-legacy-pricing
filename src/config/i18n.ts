import i18n from 'i18next';
import Backend from 'i18next-xhr-backend';
import { initReactI18next } from 'react-i18next';

function configureI18n() {
  i18n
    .use(Backend)
    .use(initReactI18next)
    .init({
      lng: 'en',
      backend: {
        loadPath: './i18n/{{lng}}/{{ns}}.json',
        crossDomain: true,
      },
      fallbackLng: 'en',
      debug: false,
      ns: ['common', 'notification', 'error', 'tables', 'stepper', 'status'],
      defaultNS: 'common',
      interpolation: {
        escapeValue: false,
        formatSeparator: ',',
      },
      react: {
        useSuspense: true,
      },
    });
}

export default configureI18n;
