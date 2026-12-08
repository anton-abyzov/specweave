import React, {type ReactNode} from 'react';
import Layout from '@theme/Layout';
import Head from '@docusaurus/Head';
import Link from '@docusaurus/Link';
import {APP_REPO, formatDate, KIND_LABEL, PLATFORM_LABEL, ROBOTS, tagLabel, type ChangelogView} from './types';
import styles from './changelog.module.css';

/** Route component for /code/changelog/<slug>/, one approved entry. */
export default function ChangelogEntry({entry, earlier = [], feed}: {entry: ChangelogView; earlier?: {slug: string; title: string; date: string}[]; feed: string}): ReactNode {
  return (
    <Layout title={`${entry.title} · Persi changelog`} description={entry.summary}>
      <Head>
        <meta name="robots" content={ROBOTS} />
        <meta property="og:type" content="article" />
        <link rel="alternate" type="application/rss+xml" title="What's new in Persi" href={feed} />
      </Head>
      <main className={`${styles.page} ${styles.article}`}>
        <nav className={styles.crumb} aria-label="Breadcrumb"><Link to="/code/changelog/">Changelog</Link> / {tagLabel(entry.tags[0])}</nav>
        <p className={styles.meta}>
          <span className={styles[`kind_${entry.kind}`]}>{KIND_LABEL[entry.kind]}</span>
          <time dateTime={entry.date}>{formatDate(entry.date)}</time>
          <span className={styles.version}>Persi {entry.version}</span>
          {entry.platforms.length ? <span>{entry.platforms.map(p => PLATFORM_LABEL[p] ?? p).join(', ')}</span> : null}
        </p>
        <h1 className={styles.entryHeading}>{entry.title}</h1>
        <p className={styles.lead}>{entry.summary}</p>
        {entry.image ? <img className={styles.image} src={entry.image.src} alt={entry.image.alt} /> : null}
        {/* Escaped and limited to p, h2, ul, li, strong, code and a by plugins/changelog-pages/markdown.js. */}
        <div className={styles.body} dangerouslySetInnerHTML={{__html: entry.html}} />
        {entry.docs.length || entry.pr ? (
          <div className={styles.related}>
            {entry.docs.map(doc => <a key={doc.href} href={doc.href}>{doc.label}</a>)}
            {entry.pr ? <a href={`${APP_REPO}/pull/${entry.pr}`}>Pull request #{entry.pr}</a> : null}
          </div>
        ) : null}
        {entry.x ? (
          // A static card, not X's widget script: no third-party code or trackers on the page.
          <figure className={styles.xcard}>
            <blockquote>{entry.x.text}</blockquote>
            <figcaption><a href={entry.x.url}>{entry.x.author ?? 'Post'} on X · {formatDate(entry.x.date)}</a></figcaption>
          </figure>
        ) : null}
        <p className={styles.share}><a href={feed}>RSS feed</a> · <Link to="/code/changelog/">All updates</Link></p>
        {earlier.length ? (
          <section className={styles.earlier} aria-labelledby="earlier">
            <h2 id="earlier">Earlier updates</h2>
            <ul>{earlier.map(e => <li key={e.slug}><Link to={`/code/changelog/${e.slug}/`}>{e.title}</Link> <time dateTime={e.date}>{formatDate(e.date)}</time></li>)}</ul>
          </section>
        ) : null}
      </main>
    </Layout>
  );
}
