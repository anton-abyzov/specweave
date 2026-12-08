import React, {useState, type ReactNode} from 'react';
import Layout from '@theme/Layout';
import Head from '@docusaurus/Head';
import Link from '@docusaurus/Link';
import {formatDate, KIND_LABEL, ROBOTS, tagLabel, type ChangelogWeek} from './types';
import styles from './changelog.module.css';

/**
 * Route component for /code/changelog/. plugins/changelog-pages passes the approved entries
 * grouped by week, the tags by frequency and the feed path.
 */
export default function ChangelogIndex({weeks = [], tags = [], feed}: {weeks?: ChangelogWeek[]; tags?: string[]; feed: string}): ReactNode {
  const [tag, setTag] = useState<string | null>(null);
  const visible = weeks
    .map(week => ({...week, entries: week.entries.filter(entry => !tag || entry.tags.includes(tag))}))
    .filter(week => week.entries.length > 0);

  return (
    <Layout title="What's new in Persi" description="Every change that reaches Persi (formerly SpecWithCode), in plain words, with the version that shipped it.">
      <Head>
        <meta name="robots" content={ROBOTS} />
        <link rel="alternate" type="application/rss+xml" title="What's new in Persi" href={feed} />
      </Head>
      <main className={styles.page}>
        <header className={styles.hero}>
          <p className={styles.eyebrow}>Changelog · formerly SpecWithCode</p>
          <h1 className={styles.title}>What's new in Persi</h1>
          <p className={styles.lead}>Every change that reaches your machines, in plain words. New builds ship several times a day; each entry names the version that brought it.</p>
        </header>
        <div className={styles.bar}>
          <div className={styles.chips} role="group" aria-label="Filter by topic">
            <button type="button" className={styles.chip} aria-pressed={tag === null} onClick={() => setTag(null)}>All</button>
            {tags.map(t => (
              <button key={t} type="button" className={styles.chip} aria-pressed={tag === t} onClick={() => setTag(tag === t ? null : t)}>{tagLabel(t)}</button>
            ))}
          </div>
          <a className={styles.feed} href={feed}>RSS feed</a>
        </div>
        {visible.length === 0 ? (
          <p className={styles.empty}>No entries yet. The first ones appear once they are approved.</p>
        ) : visible.map(week => {
          const versions = [...new Set(week.entries.map(e => e.version))].sort((a, b) => a.localeCompare(b, undefined, {numeric: true}));
          return (
            <section key={week.start} className={styles.week} aria-labelledby={`week-${week.start}`}>
              <div className={styles.rail}>
                <h2 id={`week-${week.start}`} className={styles.weekTitle}>Week of {formatDate(week.start, false)}</h2>
                <span className={styles.version}>{versions.length > 1 ? `Persi ${versions[0]} – ${versions[versions.length - 1]}` : `Persi ${versions[0]}`}</span>
              </div>
              <div>
                {week.entries.map(entry => (
                  <article key={entry.slug} className={styles.entry}>
                    <p className={styles.meta}><time dateTime={entry.date}>{formatDate(entry.date)}</time></p>
                    <h3 className={styles.entryTitle}><Link to={`/code/changelog/${entry.slug}/`}>{entry.title}</Link></h3>
                    <p className={styles.summary}>{entry.summary}</p>
                    <ul className={styles.tags} aria-label="Topics">
                      <li className={styles[`kind_${entry.kind}`]}>{KIND_LABEL[entry.kind]}</li>
                      {entry.tags.map(t => <li key={t}>{tagLabel(t)}</li>)}
                    </ul>
                    {entry.image ? <img className={styles.image} src={entry.image.src} alt={entry.image.alt} loading="lazy" /> : null}
                  </article>
                ))}
              </div>
            </section>
          );
        })}
      </main>
    </Layout>
  );
}
