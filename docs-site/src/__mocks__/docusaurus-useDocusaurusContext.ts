// Tests render pages outside a Docusaurus build: English, the default locale, at the site root.
export const context = {siteConfig: {baseUrl: '/', url: 'https://spec-weave.com'}, i18n: {currentLocale: 'en', defaultLocale: 'en'}};
export default function useDocusaurusContext() {
  return context;
}
