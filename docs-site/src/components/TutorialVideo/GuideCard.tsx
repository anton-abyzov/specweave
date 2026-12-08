import React, {type ReactNode} from 'react';
import clsx from 'clsx';
import Link from '@docusaurus/Link';
import {translate} from '@docusaurus/Translate';
import {formatDuration, guidePath, productLabel, type Tutorial} from '@site/src/data/tutorials';
import styles from './guideCard.module.css';

export type GuideCardSize = 'feature' | 'regular' | 'compact';

/**
 * The one guide card: a 16:9 frame from the guide's own recording with the topic and length
 * on top, then the title, an optional outcome and "N chapters · m:ss". Used by the /tutorials
 * hero, learning paths and guide list, and by Related and Previous/Next on guide pages.
 */
export default function GuideCard({tutorial: t, size = 'regular', step, eyebrow, outcome = false, titleAs: Title = 'span', eager = false, rel, children, className}: {
  tutorial: Tutorial;
  size?: GuideCardSize;
  /** Position in a learning path, shown as a numbered badge. */
  step?: number;
  /** A short label above the title, such as "Next". */
  eyebrow?: string;
  outcome?: boolean;
  titleAs?: 'h2' | 'h3' | 'span';
  eager?: boolean;
  rel?: string;
  /** Extra meta chips under the chapter line. */
  children?: ReactNode;
  className?: string;
}): ReactNode {
  const length = formatDuration(t.durationSeconds);
  // Every guide has at least two chapters (verify-tutorials.mjs), so the plural form is the only one shown.
  const chapters = translate({
    id: 'tutorials.card.chapters',
    message: '{count} chapters',
    description: 'Guide card meta; {count} is the number of video chapters, always 2 or more',
  }, {count: t.chapters.length});
  return (
    <div className={clsx(styles.card, styles[size], className)}>
      <div className={styles.thumb}>
        <img src={t.thumbnail} alt="" width={1280} height={720} loading={eager ? 'eager' : 'lazy'} decoding="async" />
        <span className={styles.topLeft}>
          {step !== undefined && <span className={styles.step} aria-hidden="true">{step}</span>}
          <span className={styles.chip}>{productLabel(t.product)}</span>
        </span>
        <span className={clsx(styles.chip, styles.length)} aria-hidden="true">
          <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M5 3.5v9l7.5-4.5z" fill="currentColor" /></svg>
          {length}
        </span>
      </div>
      <div className={styles.body}>
        {eyebrow && <span className={styles.eyebrow}>{eyebrow}</span>}
        <Title className={styles.title}>
          <Link className={styles.link} to={guidePath(t.slug)} rel={rel}>
            {step !== undefined && <span className={styles.srOnly}>{translate({id: 'tutorials.path.step', message: 'Step {number}: ', description: 'Screen-reader prefix before a guide title in a path; keep the trailing space'}, {number: step})}</span>}
            {t.title}
          </Link>
        </Title>
        {outcome && <span className={styles.outcome}>{t.outcome}</span>}
        <span className={styles.meta}>{chapters} · {length}</span>
        {children}
      </div>
    </div>
  );
}
