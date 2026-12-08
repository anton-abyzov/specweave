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
import { resolveEffectiveRoot } from '../../utils/find-project-root.js';
import { formatIncrementNumber, parseIncrementId } from '../../utils/increment-id-validator.js';
import { markTicket, promotePending, readTickets, reservationScope } from '../../core/increment/number-reservation.js';
import { buildClaimCommit, claimRef, listRemoteClaims, loadNumberingConfig, machineName, pushClaim, readClaim } from '../../core/increment/remote-claim.js';
import { renumberIncrement } from '../../core/increment/renumber.js';

export const IDS_PROBE = 'ids-v1';

export interface IdsOptions { json?: boolean; prePush?: boolean; probe?: boolean; cwd?: string; stdin?: string }

const LIFECYCLES = ['', '_archive', '_abandoned', '_paused', '_backlog'];
const ZERO = /^0+$/;

function git(root: string, args: string[]): string {
  return execFileSync('git', ['-C', root, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 30000, maxBuffer: 256 * 1024 * 1024 }).trim();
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
export function idsSync(root: string, out: (line: string) => void): number {
  const promoted = promotePending(root);
  for (const ticket of promoted) out(`${formatIncrementNumber(ticket.number)} ${ticket.remote?.state}: ${ticket.id}`);
  const scope = reservationScope(root);
  let code = 0;
  for (const ticket of readTickets(scope)) {
    if (ticket.remote?.state === 'pending') { out(`${formatIncrementNumber(ticket.number)} still pending: ${ticket.remote.message ?? ''}`); code = 1; }
    if (ticket.remote?.state !== 'conflict') continue;
    const folder = findFolderByUuid(root, ticket.uuid);
    if (!folder) { markTicket(ticket, { ...ticket.remote, state: 'lost' }); continue; }
    const result = renumberIncrement(root, folder, { winner: ticket.remote.message });
    if (result.status === 'deferred') { out(`deferred ${folder}: ${result.reason}`); code = 2; continue; }
    markTicket(ticket, { ...ticket.remote, state: 'renumbered', message: `moved to ${result.to}` });
    out(`renumbered ${folder} -> ${result.to} (number claimed elsewhere)`);
  }
  return code;
}

/** Increment folders (name -> uuid) that `localSha` adds over `base`. */
function addedIncrements(root: string, base: string | null, localSha: string): Map<string, string | null> {
  const prefix = git(root, ['rev-parse', '--show-prefix']);
  const range = base ? [base, localSha] : [git(root, ['hash-object', '-t', 'tree', '/dev/null']), localSha];
  const files = git(root, ['diff', '--name-only', '--diff-filter=A', ...range, '--', `${prefix}.specweave/increments`]).split('\n').filter(Boolean);
  const before = new Set<string>();
  if (base) {
    for (const line of git(root, ['ls-tree', '-r', '-d', '--name-only', base, '--', `${prefix}.specweave/increments`]).split('\n')) {
      const name = line.split('/').pop();
      if (name) before.add(name);
    }
  }
  const added = new Map<string, string | null>();
  for (const file of files) {
    const parts = file.slice(prefix.length).split('/');
    const lifecycle = LIFECYCLES.includes(parts[2]) && parts[2] ? parts[2] : '';
    const name = lifecycle ? parts[3] : parts[2];
    if (!name || !parseIncrementId(name, { allowLegacy: true }) || before.has(name) || added.has(name)) continue;
    let uuid: string | null = null;
    try { uuid = JSON.parse(git(root, ['show', `${localSha}:${prefix}.specweave/increments/${lifecycle ? lifecycle + '/' : ''}${name}/metadata.json`])).uuid ?? null; }
    catch { /* no metadata */ }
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
    for (const [name, uuid] of addedIncrements(root, base, localSha)) added.set(name, uuid);
  }
  if (added.size === 0) return 0;
  const listing = listRemoteClaims(root, config, scope.key!);
  if (!listing.ok) { err(`specweave: cannot list increment claims on ${config.remote}: ${listing.message}`); return 1; }
  const tickets = new Map(readTickets(scope).map((t) => [t.number, t]));
  let failed = 0;
  for (const [name, uuid] of added) {
    const parsed = parseIncrementId(name, { allowLegacy: true })!;
    const sha = listing.claims.get(parsed.number);
    const ticket = tickets.get(parsed.number);
    if (!sha && ticket?.remote && ticket.uuid === uuid && (ticket.remote.state === 'pending' || ticket.remote.state === 'conflict')) {
      err(`specweave: ${name} is ${ticket.remote.state} (no claim on ${config.remote} yet); run \`specweave ids sync\`, then push again`);
      failed++;
      continue;
    }
    if (!sha) {
      // Unclaimed and never ticketed here (an older CLI made it): claim it now with its own uuid.
      if (!uuid) { err(`specweave: ${name} has no uuid and no claim on ${config.remote}; run \`specweave ids sync\``); failed++; continue; }
      const ref = claimRef(config, scope.key!, formatIncrementNumber(parsed.number));
      const message = { v: 1 as const, number: parsed.number, id: name, uuid, machine: machineName(), created: ticket?.created ?? new Date(0).toISOString() };
      const pushed = pushClaim(root, config, ref, buildClaimCommit(root, message));
      if (pushed.outcome === 'claimed' || (pushed.outcome === 'lost' && readClaim(root, config, ref)?.uuid === uuid)) {
        if (ticket && ticket.uuid === uuid) markTicket(ticket, { state: 'claimed', ref, remote: config.remote });
        continue;
      }
      err(pushed.outcome === 'lost'
        ? `specweave: ${name} lost number ${parsed.number} to another claim; run \`specweave ids sync\` to renumber it`
        : `specweave: ${name} has no claim on ${config.remote} (${pushed.outcome}); run \`specweave ids sync\` first`);
      failed++;
      continue;
    }
    if (ticket?.remote?.sha === sha && ticket.uuid === uuid) continue;
    const claim = readClaim(root, config, claimRef(config, scope.key!, formatIncrementNumber(parsed.number)));
    if (!uuid || claim?.uuid !== uuid) {
      err(`specweave: ${name} lost number ${parsed.number} to ${claim ? `${claim.id} on ${claim.machine}` : 'another claim'}; run \`specweave ids sync\` to renumber it`);
      failed++;
    }
  }
  return failed > 0 ? 1 : 0;
}

export function idsCommand(action: string | undefined, args: string[], options: IdsOptions = {}): number {
  if (options.probe) { process.stdout.write(`${IDS_PROBE}\n`); return 0; }
  const root = resolveEffectiveRoot(options.cwd ?? process.cwd());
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
        return idsSync(root, out);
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
