import useDocusaurusContext from '@docusaurus/useDocusaurusContext';
import {persiHref} from '../lib/persiUrl';

/** persiHref for the current locale: the persi.dev page that Cloudflare redirects the /code/ page to. */
export default function usePersiHref(to: string): string {
  const {i18n} = useDocusaurusContext();
  return persiHref(to, i18n.currentLocale);
}
