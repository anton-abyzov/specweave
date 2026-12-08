/**
 * Durable, number-only reservations. Exclusive files coordinate processes and
 * linked Git worktrees. Separate clones and machines also see each other's
 * numbers once fetched: allocation reads the folders in HEAD and in every
 * last-fetched `refs/remotes/*` head, with no network call.
 * A crash may leave a gap, never a stale lock or a number available for reuse.
 */
import fs from 'node:fs';
import * as path from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { formatIncrementNumber, parseIncrementId } from '../../utils/increment-id-validator.js';
import { upstreamIncrements } from './duplicate-detector.js';
import { buildClaimCommit, claimKeyOf, claimRef, listRemoteClaims, loadNumberingConfig, machineName, pushClaim, readClaim, sleepMs, type ClaimMessage, type NumberingConfig } from './remote-claim.js';

const LIFECYCLES = ['', '_archive', '_abandoned', '_paused', '_backlog'];
export interface ReservationScope { directory: string; roots: string[]; git?: boolean; key?: string; claimKey?: string }
export interface IncrementReservation { id: string; uuid: string; path: string; claim?: 'claimed' | 'pending' }

function git(root: string, args: string[]): string {
  // Hooks may inherit Git's checkout variables; the requested planning root is
  // authoritative, otherwise a foreign GIT_DIR can split or misdirect allocation.
  const env = { ...process.env };
  for (const key of ['GIT_DIR', 'GIT_COMMON_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE', 'GIT_OBJECT_DIRECTORY', 'GIT_ALTERNATE_OBJECT_DIRECTORIES', 'GIT_PREFIX']) delete env[key];
  return execFileSync('git', ['-C', root, ...args], {
    env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 10000,
  }).trim();
}

export function reservationScope(projectRoot: string): ReservationScope {
  const root = fs.realpathSync(projectRoot);
  let top: string;
  try { top = fs.realpathSync(git(root, ['rev-parse', '--show-toplevel'])); }
  catch (error) {
    for (let dir = root; ; dir = path.dirname(dir)) {
      if (fs.existsSync(path.join(dir, '.git'))) throw error;
      if (path.dirname(dir) === dir) break;
    }
    return { directory: path.join(root, '.specweave/state/increment-reservations'), roots: [root] };
  }
  // Once Git identifies a repository, failing to enumerate it must not silently
  // switch to a separate allocator (which could issue the same number).
  const common = fs.realpathSync(path.resolve(root, git(root, ['rev-parse', '--git-common-dir'])));
  const relativeRoot = path.relative(top, root);
  const key = createHash('sha256').update(relativeRoot || '.').digest('hex').slice(0, 24);
  const worktrees = git(root, ['worktree', 'list', '--porcelain', '-z']).split('\0')
    .filter((line) => line.startsWith('worktree ')).map((line) => line.slice(9));
  const roots = [...new Set([root, ...worktrees.map((worktree) => path.resolve(worktree, relativeRoot))])];
  // Claim refs live on a shared remote, so their key must not depend on the OS path separator.
  const claimKey = createHash('sha256').update(relativeRoot.split(path.sep).join('/') || '.').digest('hex').slice(0, 24);
  return { directory: path.join(common, 'specweave/increment-reservations', key), roots, git: true, key, claimKey };
}

function existingNumbers(scope: ReservationScope): Set<number> {
  const numbers = new Set<number>();
  for (const root of scope.roots) {
    for (const lifecycle of LIFECYCLES) {
      const dir = path.join(root, '.specweave/increments', lifecycle);
      let entries: fs.Dirent[];
      try { entries = fs.readdirSync(dir, { withFileTypes: true }); }
      catch (error: any) { if (error.code === 'ENOENT') continue; throw error; }
      for (const entry of entries) {
        if (!entry.isDirectory()) continue;
        const parsed = parseIncrementId(entry.name, { allowLegacy: true });
        if (parsed) numbers.add(parsed.number);
      }
    }
  }
  for (const number of upstreamNumbers(scope)) numbers.add(number);
  // Empty/partial files still reserve their number after interruption.
  for (const entry of fs.readdirSync(scope.directory)) {
    if (!/^\d+\.json$/.test(entry)) continue;
    const number = Number(entry.slice(0, -5));
    if (Number.isSafeInteger(number) && number > 0) numbers.add(number);
  }
  return numbers;
}

/**
 * Numbers committed in HEAD of each checkout in scope and in every last-fetched
 * remote-tracking ref. Offline: reads local objects only. A missing ref or a
 * repository without commits adds nothing; a real Git error throws (fail closed).
 */
export function upstreamNumbers(scope: ReservationScope): Set<number> {
  const numbers = new Set<number>();
  if (!scope.git) return numbers;
  const root = scope.roots[0];
  // Every linked worktree's HEAD commit, read in the same batch as the remotes.
  const heads = git(root, ['worktree', 'list', '--porcelain', '-z']).split('\0')
    .filter((line) => line.startsWith('HEAD ')).map((line) => line.slice(5));
  for (const entry of upstreamIncrements(root, { extraRefs: heads })) {
    const parsed = parseIncrementId(entry.name, { allowLegacy: true });
    if (parsed) numbers.add(parsed.number);
  }
  return numbers;
}

interface Ticket { id: string; uuid: string; number: number; path: string; created: string }

/** Take the first free local `wx` ticket at or above `candidate` (exactly `candidate` when explicit). */
function takeTicket(scope: ReservationScope, candidate: number, explicit: boolean, options: { name?: string; id?: string; uuid?: string; suffix?: string }): Ticket {
  for (;;) {
    const number = formatIncrementNumber(candidate);
    const id = options.id ?? `${number}${options.suffix ?? ''}-${options.name}`;
    const uuid = options.uuid ?? randomUUID();
    const ticket = path.join(scope.directory, `${number}.json`);
    let fd: number;
    try { fd = fs.openSync(ticket, 'wx', 0o600); }
    catch (error: any) {
      if (error.code !== 'EEXIST') throw error;
      if (explicit) throw new Error(`DUPLICATE INCREMENT ID: number ${number} is already reserved in this workspace`);
      candidate++;
      continue;
    }
    const created = new Date().toISOString();
    try {
      fs.writeFileSync(fd, JSON.stringify({ version: 1, id, uuid, number: candidate, created }) + '\n');
      fs.fsyncSync(fd);
    } finally { fs.closeSync(fd); }
    return { id, uuid, number: candidate, path: ticket, created };
  }
}

/** Ticket v2: the local reservation plus what the remote said about it. */
export interface TicketRemote { state: ClaimState; ref?: string; sha?: string; remote?: string; message?: string }
export type ClaimState = 'claimed' | 'pending' | 'lost' | 'conflict' | 'renumbered';

function writeTicket(ticket: Ticket, remote: TicketRemote): void {
  const temporary = `${ticket.path}.${process.pid}.tmp`;
  fs.writeFileSync(temporary, JSON.stringify({ version: 2, id: ticket.id, uuid: ticket.uuid, number: ticket.number, created: ticket.created, remote }) + '\n', { mode: 0o600 });
  fs.renameSync(temporary, ticket.path);
}

export interface StoredTicket extends Ticket { remote?: TicketRemote }

export function readTickets(scope: ReservationScope): StoredTicket[] {
  const tickets: StoredTicket[] = [];
  let entries: string[] = [];
  try { entries = fs.readdirSync(scope.directory); } catch { return tickets; }
  for (const entry of entries) {
    if (!/^\d+\.json$/.test(entry)) continue;
    try {
      const data = JSON.parse(fs.readFileSync(path.join(scope.directory, entry), 'utf8'));
      tickets.push({ id: data.id, uuid: data.uuid, number: data.number, created: data.created, path: path.join(scope.directory, entry), remote: data.remote });
    } catch { /* empty or partial ticket: still reserves its number */ }
  }
  return tickets.sort((x, y) => x.number - y.number);
}

function claimFor(ticket: Ticket): ClaimMessage {
  return { v: 1, number: ticket.number, id: ticket.id, uuid: ticket.uuid, machine: machineName(), created: ticket.created };
}

/** Push one claim; a lost push response for our own uuid counts as claimed. */
function claimTicket(root: string, scope: ReservationScope, config: NumberingConfig, ticket: Ticket): TicketRemote {
  const suffix = parseIncrementId(ticket.id, { allowLegacy: true })?.suffix ?? '';
  const ref = claimRef(config, scope.claimKey!, claimKeyOf(ticket.number, suffix));
  const sha = buildClaimCommit(root, claimFor(ticket));
  const pushed = pushClaim(root, config, ref, sha);
  if (pushed.outcome === 'lost') {
    const holder = readClaim(root, config, ref);
    if (holder.claim?.uuid === ticket.uuid) return { state: 'claimed', ref, sha, remote: config.remote };
    // Could not read who holds it: unknown, so keep it pending rather than call it lost.
    if (!holder.fetched) return { state: 'pending', ref, remote: config.remote, message: 'claim holder unreadable; retry with ids sync' };
    return { state: 'lost', ref, remote: config.remote, message: holder.claim ? `claimed by ${holder.claim.machine} (${holder.claim.id})` : pushed.message };
  }
  if (pushed.outcome === 'claimed') return { state: 'claimed', ref, sha, remote: config.remote };
  return { state: 'pending', ref, remote: config.remote, message: `${pushed.outcome}: ${pushed.message.split('\n').pop()}` };
}

/**
 * Push claims for pending tickets. Claimed stays claimed; a number someone
 * else claimed first becomes `conflict` (the increment must be renumbered:
 * `specweave ids sync`). Stops at the first offline answer.
 */
export function promotePending(projectRoot: string): StoredTicket[] {
  const scope = reservationScope(projectRoot);
  const config = loadNumberingConfig(projectRoot);
  const changed: StoredTicket[] = [];
  if (!scope.git || config.remoteClaim === 'off') return changed;
  for (const ticket of readTickets(scope)) {
    if (ticket.remote?.state !== 'pending' || !ticket.uuid) continue;
    const remote = claimTicket(projectRoot, scope, config, ticket);
    if (remote.state === 'pending') break;
    const next = { ...remote, state: remote.state === 'lost' ? 'conflict' as const : remote.state };
    writeTicket(ticket, next);
    changed.push({ ...ticket, remote: next });
  }
  return changed;
}

/** Mark a ticket after its increment moved to another number. */
export function markTicket(ticket: StoredTicket, remote: TicketRemote): void { writeTicket(ticket, remote); }

/**
 * Reserve before creating any increment files. Tickets are intentionally permanent.
 * `uuid` keeps an existing increment's identity (renumber); otherwise a new one is made.
 */
export function reserveIncrement(projectRoot: string, options: { name?: string; id?: string; uuid?: string; suffix?: string }): IncrementReservation {
  if ((options.id === undefined) === (options.name === undefined)) throw new Error('Pass either increment id or name');
  const explicit = options.id === undefined ? null : parseIncrementId(options.id, { allowLegacy: true });
  if (options.id !== undefined && !explicit) throw new Error(`Invalid increment ID format: ${options.id}`);
  if (options.name !== undefined && !parseIncrementId(`0001-${options.name}`)) throw new Error(`Invalid increment name: ${options.name}`);
  const scope = reservationScope(projectRoot);
  fs.mkdirSync(scope.directory, { recursive: true, mode: 0o700 });
  const config = scope.git ? loadNumberingConfig(projectRoot) : null;
  const claiming = !!config && config.remoteClaim !== 'off';
  let listing = claiming ? listRemoteClaims(projectRoot, config!, scope.claimKey!) : null;
  if (listing && !listing.ok && config!.remoteClaim === 'required') {
    throw new Error(`Cannot claim an increment number on ${config!.remote}: ${listing.message}`);
  }
  if (listing?.ok) { try { promotePending(projectRoot); } catch { /* best effort */ } }
  const pick = () => {
    const existing = existingNumbers(scope);
    if (listing?.ok && listing.max > 0) existing.add(listing.max);
    let maximum = 0;
    for (const number of existing) maximum = Math.max(maximum, number);
    return { existing, next: maximum + 1 };
  };
  let { existing, next } = pick();
  if (explicit && existing.has(explicit.number)) throw new Error(`DUPLICATE INCREMENT ID: number ${explicit.number} already exists or is reserved in this workspace`);
  let candidate = explicit?.number ?? next;
  for (let attempt = 1; ; attempt++) {
    const ticket = takeTicket(scope, candidate, !!explicit, options);
    if (!claiming) return { id: ticket.id, uuid: ticket.uuid, path: ticket.path };
    if (!listing?.ok) {
      if (config!.remoteClaim === 'required') throw new Error(`Cannot claim increment number ${ticket.number} on ${config!.remote}: ${listing && !listing.ok ? listing.message : 'remote not reached'}`);
      const message = listing && !listing.ok ? listing.message : 'remote not reached';
      writeTicket(ticket, { state: 'pending', remote: config!.remote, message });
      process.stderr.write(`warning: increment number ${ticket.number} is provisional (${config!.remote} not reached); run \`specweave ids sync\` before pushing\n`);
      return { id: ticket.id, uuid: ticket.uuid, path: ticket.path, claim: 'pending' };
    }
    const remote = claimTicket(projectRoot, scope, config!, ticket);
    writeTicket(ticket, remote);
    if (remote.state === 'claimed') return { id: ticket.id, uuid: ticket.uuid, path: ticket.path, claim: 'claimed' };
    if (remote.state === 'pending') {
      if (config!.remoteClaim === 'required') throw new Error(`Cannot claim increment number ${ticket.number} on ${config!.remote}: ${remote.message}`);
      process.stderr.write(`warning: increment number ${ticket.number} is provisional (${remote.message}); run \`specweave ids sync\` before pushing\n`);
      return { id: ticket.id, uuid: ticket.uuid, path: ticket.path, claim: 'pending' };
    }
    // Lost the race: the number is burnt here, pick past the new maximum.
    if (explicit) throw new Error(`DUPLICATE INCREMENT ID: number ${ticket.number} is ${remote.message ?? 'claimed'} on ${config!.remote}`);
    if (attempt >= config!.maxAttempts) throw new Error(`Could not claim an increment number after ${attempt} attempts`);
    sleepMs(50 + Math.floor(Math.random() * 350));
    listing = listRemoteClaims(projectRoot, config!, scope.claimKey!);
    ({ next } = pick());
    candidate = Math.max(next, ticket.number + 1);
  }
}
