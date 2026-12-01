import React from 'react';
import clsx from 'clsx';
import Translate, {translate} from '@docusaurus/Translate';
import useBaseUrl from '@docusaurus/useBaseUrl';
import {FileSpreadsheet, FolderGit2, MonitorSmartphone, Repeat} from 'lucide-react';
import {OS_ICON} from './osIcons';
import styles from './NoLockIn.module.css';

/*
  "No vendor lock-in" on /code (increment 1586). Every line was checked on 30 November 2026 against
  the released app, tag v1.1.4; the evidence is in the increment's reports/claims.md. Limits, so
  the copy stays inside them:
  - Sheets made in the app are stored as the app's own JSON and EXPORT to .xlsx and .csv. An
    existing .xlsx opened in the app saves back to the same file. Charts, pivot tables and
    comments are not kept, and the app says so before a save.
  - Documents are .docx (agents write them, the editor opens and saves them) and export to PDF
    and Markdown. A save says up front which Word features it drops.
  - Whiteboards are plain .excalidraw files. Designs are JSON in .specweave/design/ and EXPORT to
    PowerPoint, PDF, SVG, PNG and HTML; they do not save back to a .pptx.
  - Chat history is in a SQLite database on the machine; the app has no thread export. Connect's relay
    can keep project and thread titles and status (agent awareness), so the fine print says so.
  - PowerPoint export is offered only for slide decks (DesignEditor gates it on slides).
  - The xlsx loss check misses threaded comments without a legacy comments part: never promise comments.
  - A provider switch carries a selection of the recent conversation, never all of it.
  - Never claim "all formats", never name another product's projects feature, never say fork.
*/

const FORMATS = ['.xlsx', '.csv', '.docx', '.pdf', '.md', '.excalidraw', '.pptx', '.svg', '.png', '.html'];
/** White marks sit on a plate that stays dark in both themes; OpenCode's dark mark on a light one. */
const DARK = new Set(['openai', 'copilot', 'cursor']);
const LIGHT = new Set(['opencode']);
const AGENTS: {mark: string; name: string}[] = [
  {mark: 'claude', name: 'Claude Code'},
  {mark: 'openai', name: 'Codex'},
  {mark: 'copilot', name: 'GitHub Copilot'},
  {mark: 'gemini', name: 'Gemini CLI'},
  {mark: 'cursor', name: 'Cursor'},
  {mark: 'opencode', name: 'OpenCode'},
  {mark: 'deepseek', name: 'DeepSeek'},
];
const FOLDER = ['.specweave/design/', '.specweave/artifacts/plan.docx', '.specweave/artifacts/board.excalidraw', '.specweave/reports/budget.sheet.json'];

export default function NoLockIn() {
  const providers = useBaseUrl('/img/studio/providers/');
  return <section id="no-lock-in" className={styles.section} aria-labelledby="no-lock-in-title">
    <div className={styles.head}>
      <h2 id="no-lock-in-title"><Translate id="code.lockin.title.main" description="First part of the no-lock-in section heading">No vendor lock-in.</Translate> <em><Translate id="code.lockin.title.emphasis" description="Second, emphasized part of the no-lock-in section heading">Your work stays in files you own.</Translate></em></h2>
      <p><Translate id="code.lockin.intro" description="Intro of the no-lock-in section. Keep product names in English">Agent apps now run whole projects, with one goal split into parallel threads. Before a project moves into one, ask where its work will live. In SpecWithCode, the files a project makes live in your project folder on computers you own, and leave in formats other tools open.</Translate></p>
    </div>
    <ul className={styles.grid}>
      <li className={styles.card}>
        <span className={styles.icon}><FileSpreadsheet size={20} strokeWidth={1.75} aria-hidden="true" /></span>
        <h3><Translate id="code.lockin.formats.title" description="Card title in the no-lock-in section: open file formats">Files that open in Excel, Word and Excalidraw</Translate></h3>
        <p><Translate id="code.lockin.formats.body" description="Card text in the no-lock-in section: open file formats. Keep product names and file extensions in English">Sheets export to Excel (.xlsx) and .csv, and edits to an .xlsx you open are saved back to the same file. Documents are Word files (.docx) that also export to PDF and Markdown. Whiteboards are plain .excalidraw files. Designs export to PDF, SVG, PNG and HTML, and slide decks also to PowerPoint.</Translate></p>
        <ul className={styles.chips} aria-label={translate({id: 'code.lockin.formats.label', message: 'File formats', description: 'Accessible label of the list of file extensions in the no-lock-in section'})}>
          {FORMATS.map(f => <li key={f}><code>{f}</code></li>)}
        </ul>
      </li>
      <li className={styles.card}>
        <span className={styles.icon}><Repeat size={20} strokeWidth={1.75} aria-hidden="true" /></span>
        <h3><Translate id="code.lockin.agents.title" description="Card title in the no-lock-in section: several providers">Change agents without starting over</Translate></h3>
        <p><Translate id="code.lockin.agents.body" description="Card text in the no-lock-in section: several providers. Keep product names in English">Each agent runs on your own account or API key. Move a thread to another agent and it carries over a selection of the recent conversation. Add or drop a subscription and the project stays the same.</Translate></p>
        <ul className={styles.marks} aria-label={translate({id: 'code.lockin.agents.label', message: 'Supported coding agents', description: 'Accessible label of the list of coding agents in the no-lock-in section'})}>
          {AGENTS.map(a => <li key={a.mark}><img className={clsx(styles.mark, DARK.has(a.mark) && styles.markDark, LIGHT.has(a.mark) && styles.markLight)} src={`${providers}${a.mark}.svg?v=2`} alt="" width="18" height="18" loading="lazy" decoding="async" />{a.name}</li>)}
        </ul>
      </li>
      <li className={styles.card}>
        <span className={styles.icon}><MonitorSmartphone size={20} strokeWidth={1.75} aria-hidden="true" /></span>
        <h3><Translate id="code.lockin.os.title" description="Card title in the no-lock-in section: operating systems">Mac, Windows and Linux</Translate></h3>
        <p><Translate id="code.lockin.os.body" description="Card text in the no-lock-in section: operating systems. Keep product names in English">The same app runs on an Apple silicon Mac, a Windows PC and a Linux machine, and the iPhone and Android apps follow your work from your phone. Change computers and keep your tools.</Translate></p>
        <ul className={styles.os} aria-label={translate({id: 'code.lockin.os.label', message: 'Desktop systems', description: 'Accessible label of the list of operating systems in the no-lock-in section'})}>
          <li><span className={styles.osMark}>{OS_ICON.mac}</span>macOS</li>
          <li><span className={styles.osMark}>{OS_ICON.windows}</span>Windows</li>
          <li><span className={styles.osMark}>{OS_ICON.linux}</span>Linux</li>
        </ul>
      </li>
      <li className={styles.card}>
        <span className={styles.icon}><FolderGit2 size={20} strokeWidth={1.75} aria-hidden="true" /></span>
        <h3><Translate id="code.lockin.folder.title" description="Card title in the no-lock-in section: work kept as files in the project">Kept in your project folder</Translate></h3>
        <p><Translate id="code.lockin.folder.body" description="Card text in the no-lock-in section: work kept as files in the project; SpecWeave is a product name and SQLite a database format. Keep product names in English">Designs, sheets, documents and whiteboards you make in a project are files in its folder, so git can version them with the code. Documents and whiteboards are .docx and .excalidraw already; designs and sheets are saved as the app's own JSON files. The optional SpecWeave CLI keeps specs and task evidence there as Markdown. The app itself is open source (MIT).</Translate></p>
        <ul className={styles.tree} aria-hidden="true">
          {FOLDER.map(f => <li key={f}><code>{f}</code></li>)}
        </ul>
      </li>
    </ul>
    <p className={styles.fine}><Translate id="code.lockin.fine" description="Fine print under the no-lock-in section">Before it saves over an Excel or Word file, the app lists the features it found that it cannot keep, such as charts or pivot tables. Chat transcripts are stored in a SQLite database on your own machine; with SpecWithCode Connect, its hosted relay can also keep project titles, thread titles and thread activity status for your phone. Cloud models still receive prompts and relevant context through the provider you choose.</Translate></p>
  </section>;
}
