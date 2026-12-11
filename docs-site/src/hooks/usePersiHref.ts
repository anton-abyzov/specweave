import useDocusaurusContext from '@docusaurus/useDocusaurusContext';
import {persiHref} from '../lib/persiUrl';

/** persiHref for the current locale: persi.dev in English, the translated /code/ page otherwise. */
export default function usePersiHref(to: string): string {
  const {i18n} = useDocusaurusContext();
  return persiHref(to, i18n.currentLocale);
}
