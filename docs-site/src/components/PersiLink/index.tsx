import React, {type ComponentProps, type ReactNode} from 'react';
import Link from '@docusaurus/Link';
import usePersiHref from '@site/src/hooks/usePersiHref';

type Props = ComponentProps<typeof Link> & {to: string};

/** A Link to a Persi page: persi.dev in English (same tab), the translated /code/ page otherwise. */
export default function PersiLink({to, ...props}: Props): ReactNode {
  const href = usePersiHref(to);
  return <Link {...props} to={href} {...(href !== to ? {target: '_self'} : {})} />;
}
