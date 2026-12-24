import { useTranslation } from 'react-i18next';

import { isLanguage, type Language } from './index';

/** The current language, for picking a version of bundled content. */
export function useLanguage(): Language {
  const { i18n } = useTranslation();
  return isLanguage(i18n.language) ? i18n.language : 'en';
}
