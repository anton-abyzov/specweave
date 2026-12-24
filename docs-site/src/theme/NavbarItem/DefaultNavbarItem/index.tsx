/* WRAP mode: keep the original navbar item, but send app visitors to the app repository,
   and point Persi items at persi.dev, where spec-weave.com/code/... redirects in every locale. */
import React, {type ReactNode} from 'react';
import DefaultNavbarItem from '@theme-original/NavbarItem/DefaultNavbarItem';
import type {Props} from '@theme/NavbarItem/DefaultNavbarItem';
import useUnprefixedPathname from '@site/src/hooks/useUnprefixedPathname';
import usePersiHref from '@site/src/hooks/usePersiHref';
import {currentProduct} from '../../Navbar/FamilyBar';

export default function DefaultNavbarItemWrapper(props: Props): ReactNode {
  const pathname = useUnprefixedPathname();
  const persiTo = usePersiHref(props.to ?? '');
  const appGitHub = props.className?.split(/\s+/).includes('header-github-link')
    && currentProduct(pathname) === 'specwithcode';
  return <DefaultNavbarItem {...props} {...(appGitHub ? {
    href: 'https://github.com/anton-abyzov/persi',
    'aria-label': 'Persi on GitHub',
  } : {})} {...(props.to && persiTo !== props.to ? {to: persiTo, target: '_self'} : {})} />;
}
