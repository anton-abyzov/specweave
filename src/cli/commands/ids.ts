/**
 * `specweave ids status|sync|check` - remote claims for increment numbers.
 *
 *   ids status             local tickets and their claim state
 *   ids sync               push pending claims; renumber an increment whose
 *                          number another machine claimed first
 *   ids check --pre-push <remote> [<url>]
 *                          the pre-push gate: reads `<local ref> <local sha>
 *                          <remote ref> <remote sha>` lines on stdin. It refuses
 *                          an added increment that is pending here (until
 *                          `ids sync`) or whose number another uuid holds. One
 *                          made by an older CLI (no ticket) is claimed now.
 *
 * All of it is a no-op while `increment.numbering.remoteClaim` is `off`.
 *
 * @module cli/commands/ids
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { resolveEffectiveRoot, resolveHookRoot } from '../../utils/find-project-root.js';
import { formatIncrementNumber, parseIncrementId } from '../../utils/increment-id-validator.js';
import { markTicket, promotePending, readTickets, reservationScope } from '../../core/increment/number-reservation.js';
import { buildClaimCommit, claimKeyOf, claimRef, listRemoteClaims, loadNumberingConfig, machineName, pushClaim, readClaim } from '../../core/increment/remote-claim.js';
import { renumberIncrement } from '../../core/increment/renumber.js';

export const IDS_PROBE = 'ids-v1';

export interface IdsOptions { json?: boolean; prePush?: boolean; probe?: boolean; force?: boolean; cwd?: string; stdin?: string }

const LIFECYCLES = ['', '_archive', '_abandoned', '_paused', '_backlog'];
const ZERO = /^0+$/;

function git(root: string, args: string[]): string {
  // A hook exports GIT_DIR and friends for its own repository; never let them redirect `-C root`.
  const env: NodeJS.ProcessEnv = { ...process.env };
  for (const key of ['GIT_DIR', 'GIT_COMMON_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE', 'GIT_PREFIX']) delete env[key];
  return execFileSync('git', ['-C', root, ...args], { encoding: 'utf8', env, stdio: ['ignore', 'pipe', 'pipe'], timeout: 30000, maxBuffer: 256 * 1024 * 1024 }).trim();
}

function trackedInHead(root: string, folder: string): boolean {
  try { return git(root, ['ls-tree', '-d', '--name-only', 'HEAD', '--', folder]) !== ''; } catch { return false; }
}

function folderPath(root: string, name: string): string | null {
  for (const lifecycle of LIFECYCLES) {
    const rel = path.join('.specweave/increments', lifecycle, name);
    if (fs.existsSync(path.join(root, rel))) return rel;
  }
  return null;
}

function findFolderByUuid(root: string, uuid: string): string | null {
  for (const lifecycle of LIFECYCLES) {
    let names: string[] = [];
    try { names = fs.readdirSync(path.join(root, '.specweave/increments', lifecycle)); } catch { continue; }
    for (const name of names) {
      try {
        if (JSON.parse(fs.readFileSync(path.join(root, '.specweave/increments', lifecycle, name, 'metadata.json'), 'utf8')).uuid === uuid) return name;
      } catch { /* not an increment */ }
    }
  }
  return null;
}

/** Push pending claims; renumber what lost. Returns the exit code. */
export function idsSync(root: string, out: (line: string) => void, options: { force?: boolean } = {}): number {
  const promoted = promotePending(root);
  for (const ticket of promoted) out(`${formatIncrementNumber(ticket.number)} ${ticket.remote?.state}: ${ticket.id}`);
  const scope = reservationScope(root);
  let code = 0;
  for (const ticket of readTickets(scope)) {
    if (ticket.remote?.state === 'pending') { out(`${formatIncrementNumber(ticket.number)} still pending: ${ticket.remote.message ?? ''}`); code = 1; }
    if (ticket.remote?.state !== 'conflict') continue;
    const folder = findFolderByUuid(root, ticket.uuid);
    if (!folder) { markTicket(ticket, { ...ticket.remote, state: 'lost' }); continue; }
    // A folder already committed gets its rename committed too, so the tree is never left half-moved.
    const rel = folderPath(root, folder);
    const commit = !!rel && trackedInHead(root, rel);
    const result = renumberIncrement(root, folder, { winner: ticket.remote.message, commit, force: options.force });
    if (result.status === 'deferred') { out(`deferred ${folder}: ${result.reason}`); code = 2; continue; }
    markTicket(ticket, { ...ticket.remote, state: 'renumbered', message: `moved to ${result.to}` });
    out(`renumbered ${folder} -> ${result.to} (number claimed elsewhere)`);
  }
  return code;
}

/**
 * Increment folders (name -> uuid) added by commits that `localSha` brings and
 * the remote does not have yet. `--no-renames` so a renumber (a rename) counts
 * as an add of its new name. A name already in `base` is not new.
 */
function addedIncrements(root: string, remoteName: string, base: string | null, localSha: string): Map<string, string | null> {
  const prefix = git(root, ['rev-parse', '--show-prefix']);
  const scope = `${prefix}.specweave/increments`;
  // Nothing new for the remote (a fast-forward to a remote branch, a tag on one): nothing to claim.
  if (!git(root, ['rev-list', '-n', '1', localSha, '--not', `--remotes=${remoteName}`])) return new Map();
  const exclude = [`--remotes=${remoteName}`, ...(base ? [base] : [])];
  // With a base, compare trees: that also sees folders a merge commit brings.
  // Without one, `-m` makes `git log` show what each merge adds.
  const files = (base
    ? git(root, ['diff', '--no-renames', '--diff-filter=A', '--name-only', base, localSha, '--', scope])
    : git(root, ['log', '-m', '--no-renames', '--diff-filter=A', '--name-only', '--format=', localSha, '--not', ...exclude, '--', scope])
  ).split('\n').filter(Boolean);
  // Names the remote already has: the base and every remote commit this push builds on.
  const before = new Set<string>();
  const boundary = git(root, ['rev-list', '--boundary', localSha, '--not', ...exclude]).split('\n').filter((line) => line.startsWith('-')).map((line) => line.slice(1));
  for (const commit of new Set([...(base ? [base] : []), ...boundary.slice(0, 50)])) {
    for (const line of git(root, ['ls-tree', '-r', '-d', '--name-only', commit, '--', scope]).split('\n')) {
      const name = line.split('/').pop();
      if (name) before.add(name);
    }
  }
  // Only folders still there at the tip: one added and later renamed away is not pushed under that name.
  const atTip = new Set(git(root, ['ls-tree', '-r', '-d', '--name-only', localSha, '--', scope]).split('\n').map((line) => line.split('/').pop()).filter(Boolean));
  const added = new Map<string, string | null>();
  for (const file of files) {
    const parts = file.slice(prefix.length).split('/');
    const lifecycle = LIFECYCLES.includes(parts[2]) && parts[2] ? parts[2] : '';
    const name = lifecycle ? parts[3] : parts[2];
    if (!name || !atTip.has(name) || !parseIncrementId(name, { allowLegacy: true }) || before.has(name) || added.has(name)) continue;
    // Read the uuid where the folder is at the tip; a folder added and then moved is read from its new place.
    let uuid: string | null = null;
    for (const life of LIFECYCLES) {
      try { uuid = JSON.parse(git(root, ['show', `${localSha}:${scope}/${life ? life + '/' : ''}${name}/metadata.json`])).uuid ?? null; break; }
      catch { /* not in this lifecycle folder */ }
    }
    added.set(name, uuid);
  }
  return added;
}

/** The pre-push gate. Returns the exit code. */
export function idsPrePush(root: string, remoteName: string, stdin: string, err: (line: string) => void): number {
  const config = loadNumberingConfig(root);
  if (config.remoteClaim === 'off' || remoteName !== config.remote) return 0;
  const scope = reservationScope(root);
  const added = new Map<string, string | null>();
  for (const line of stdin.split('\n')) {
    const [localRef, localSha, , remoteSha] = line.trim().split(/\s+/);
    if (!localRef || !localSha || ZERO.test(localSha)) continue; // deletion
    let base: string | null = remoteSha && !ZERO.test(remoteSha) ? remoteSha : null;
    try { if (base) git(root, ['cat-file', '-e', `${base}^{commit}`]); } catch { base = null; }
    if (!base) {
      // A new branch: compare with the remote's default branch as last fetched.
      for (const ref of [`refs/remotes/${config.remote}/HEAD`, ...['main', 'develop', 'master'].map((b) => `refs/remotes/${config.remote}/${b}`)]) {
        try { base = git(root, ['merge-base', localSha, ref]); break; } catch { /* try the next */ }
      }
    }
    for (const [name, uuid] of addedIncrements(root, remoteName, base, localSha)) added.set(name, uuid);
  }
  if (added.size === 0) return 0;
  const listing = listRemoteClaims(root, config, scope.claimKey!);
  if (!listing.ok) { err(`specweave: cannot list increment claims on ${config.remote}: ${listing.message}`); return 1; }
  // Keyed by number plus suffix: 0657 and 0657E are different increments.
  const tickets = new Map(readTickets(scope).map((t) => [claimKeyOf(t.number, parseIncrementId(t.id, { allowLegacy: true })?.suffix ?? ''), t]));
  let failed = 0;
  for (const [name, uuid] of added) {
    const parsed = parseIncrementId(name, { allowLegacy: true })!;
    const key = claimKeyOf(parsed.number, parsed.suffix);
    const ref = claimRef(config, scope.claimKey!, key);
    const sha = listing.claims.get(key);
    const ticket = tickets.get(key);
    // Without a ticket here, `ids sync` cannot renumber it: name the command that can.
    const fix = ticket && ticket.uuid === uuid ? '`specweave ids sync`' : `\`specweave renumber ${name} --auto --commit\``;
    if (!sha && ticket?.remote && ticket.uuid === uuid && (ticket.remote.state === 'pending' || ticket.remote.state === 'conflict')) {
      err(`specweave: ${name} is ${ticket.remote.state} (no claim on ${config.remote} yet); run \`specweave ids sync\`, then push again`);
      failed++;
      continue;
    }
    if (!sha) {
      // Unclaimed and never ticketed here (an older CLI made it): claim it now with its own uuid.
      if (!uuid) { err(`specweave: ${name} has no uuid and no claim on ${config.remote}; add a "uuid" to its metadata.json, commit, then push again`); failed++; continue; }
      const message = { v: 1 as const, number: parsed.number, id: name, uuid, machine: machineName(), created: ticket?.created ?? new Date(0).toISOString() };
      const pushed = pushClaim(root, config, ref, buildClaimCommit(root, message));
      const holder = pushed.outcome === 'lost' ? readClaim(root, config, ref) : null;
      if (pushed.outcome === 'claimed' || holder?.claim?.uuid === uuid) {
        if (ticket && ticket.uuid === uuid) markTicket(ticket, { state: 'claimed', ref, remote: config.remote });
        continue;
      }
      if (holder && !holder.fetched) { err(`specweave: cannot read the claim for ${name} on ${config.remote}; push again when it answers`); failed++; continue; }
      err(pushed.outcome === 'lost'
        ? `specweave: ${name} lost number ${key} to another claim; run ${fix} to renumber it`
        : `specweave: ${name} has no claim on ${config.remote} (${pushed.outcome}); run \`specweave ids sync\` first`);
      failed++;
      continue;
    }
    if (ticket?.remote?.sha === sha && ticket.uuid === uuid) continue;
    const read = readClaim(root, config, ref);
    if (!read.fetched) { err(`specweave: cannot read the claim for ${name} on ${config.remote}; push again when it answers`); failed++; continue; }
    const claim = read.claim;
    if (!uuid || claim?.uuid !== uuid) {
      err(`specweave: ${name} lost number ${key} to ${claim ? `${claim.id} on ${claim.machine}` : 'another claim'}; run ${fix} to renumber it`);
      failed++;
    }
  }
  return failed > 0 ? 1 : 0;
}

export function idsCommand(action: string | undefined, args: string[], options: IdsOptions = {}): number {
  if (options.probe) { process.stdout.write(`${IDS_PROBE}\n`); return 0; }
  const cwd = options.cwd ?? process.cwd();
  // `ids check` is the pre-push hook: it judges only the repository being pushed.
  const hookRoot = action === 'check' ? resolveHookRoot(cwd) : undefined;
  if (hookRoot === null) return 0;
  const root = hookRoot ?? resolveEffectiveRoot(cwd);
  const out = (line: string) => process.stdout.write(line + '\n');
  const err = (line: string) => process.stderr.write(line + '\n');
  try {
    switch (action) {
      case 'status': {
        const config = loadNumberingConfig(root);
        const tickets = readTickets(reservationScope(root)).filter((t) => t.remote);
        if (options.json) out(JSON.stringify({ mode: config.remoteClaim, tickets }, null, 2));
        else {
          out(`remote claims: ${config.remoteClaim} (${config.remote})`);
          for (const t of tickets) out(`${formatIncrementNumber(t.number)} ${t.remote!.state} ${t.id}${t.remote!.message ? ` - ${t.remote!.message}` : ''}`);
        }
        return 0;
      }
      case 'sync':
        if (loadNumberingConfig(root).remoteClaim === 'off') { out('remote claims are off (increment.numbering.remoteClaim)'); return 0; }
        return idsSync(root, out, { force: options.force });
      case 'check':
        if (!options.prePush) { err('ids check needs --pre-push <remote>'); return 1; }
        return idsPrePush(root, args[0] ?? 'origin', options.stdin ?? fs.readFileSync(0, 'utf8'), err);
      default:
        err('Usage: specweave ids status|sync|check --pre-push <remote>');
        return 1;
    }
  } catch (error) {
    err(`specweave ids: ${(error as Error).message}`);
    return 1;
  }
}
