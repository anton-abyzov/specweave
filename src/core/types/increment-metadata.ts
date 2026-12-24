/**
 * Increment Metadata Types
 *
 * Defines the schema for increment metadata tracking (status, type, timestamps).
 * Part of increment 0007: Smart Status Management
 */

/**
 * Increment status enum — the 2.0 closed vocabulary.
 *
 * SpecWeave 2.0 recognises exactly five statuses on disk:
 *   planned | active | paused | completed | abandoned
 * and they are set ONLY by CLI transitions (`create-increment`, `start`,
 * `pause`, `resume`, `abandon`, `complete`) — never by hand.
 *
 * `backlog` and `ready_for_review` are 1.x states kept for backwards
 * compatibility with increments already on disk (and with the 1.x
 * ready-for-review closure gate). They are not part of the 2.0 vocabulary
 * and `create-increment` never writes them.
 */
export enum IncrementStatus {
  /**
   * Spec exists, work has not started (does NOT count towards WIP limits).
   *
   * 1.x wrote `planning` for the same state; that spelling is migrated to
   * `planned` on read (see {@link LEGACY_STATUS_MAP}).
   */
  PLANNED = 'planned',

  /** Currently being worked on — what `task`/`verify`/`handoff` resolve to */
  ACTIVE = 'active',
  SHIPPED_AWAITING_PROOF = 'shipped_awaiting_proof',

  /** @deprecated 1.x only. Planned but not ready to start yet. */
  BACKLOG = 'backlog',

  /** Temporarily stopped (blocked by external dependency, deprioritized) */
  PAUSED = 'paused',

  /**
   * @deprecated 1.x only — 2.0 closes through `specweave complete`.
   *
   * All tasks complete, awaiting user review. Still resolved as "in flight"
   * so 1.x increments mid-closure keep working.
   */
  READY_FOR_REVIEW = 'ready_for_review',

  /** All tasks complete AND user approved - increment finished */
  COMPLETED = 'completed',

  /** Work abandoned (requirements changed, obsolete, etc.) */
  ABANDONED = 'abandoned'
}

/**
 * Increment type enum
 * Determines rules and limits applied to the increment
 */
export enum IncrementType {
  /** Critical production fix (bypasses all limits) */
  HOTFIX = 'hotfix',

  /** Standard feature development (limit: 2 active) */
  FEATURE = 'feature',

  /** Production bug fix with SRE investigation (unlimited, urgent) */
  BUG = 'bug',

  /** Change request from stakeholders (limit: 2 active) */
  CHANGE_REQUEST = 'change-request',

  /** Code improvement (limit: 1 active) */
  REFACTOR = 'refactor',

  /** POC/spike work (unlimited, auto-abandon after 14 days) */
  EXPERIMENT = 'experiment'
}

/**
 * Increment metadata schema
 * Stored in .specweave/increments/{id}/metadata.json
 */
export interface IncrementMetadata {
  pendingProof?: { since: string; acs: string[] };
  /** Increment ID (e.g., "0007-smart-increment-discipline") */
  id: string;

  /** Immutable identity for new increments. Legacy metadata may omit it. */
  readonly uuid?: string;

  /** Current status */
  status: IncrementStatus;

  /** Increment type */
  type: IncrementType;

  /** Creation timestamp (ISO 8601) */
  created: string;

  /** Last activity timestamp (ISO 8601) */
  lastActivity: string;

  /** Testing mode for this increment (defaults to global config) */
  testMode?: 'TDD' | 'test-after' | 'manual' | 'none';

  /** Coverage target percentage (0-100, 0 = no tracking, defaults to global config) */
  coverageTarget?: number;

  /** Reason for moving to backlog (only if status = backlog) */
  backlogReason?: string;

  /** Timestamp when moved to backlog (ISO 8601) */
  backlogAt?: string;

  /** Reason for pausing (only if status = paused) */
  pausedReason?: string;

  /** Timestamp when paused (ISO 8601) */
  pausedAt?: string;

  /** Reason for abandoning (only if status = abandoned) */
  abandonedReason?: string;

  /** Timestamp when abandoned (ISO 8601) */
  abandonedAt?: string;

  /**
   * Timestamp when moved to ready_for_review (ISO 8601)
   * Set automatically when all tasks are completed
   * (v0.28.63+)
   */
  readyForReviewAt?: string;

  /**
   * Timestamp when user approved completion (ISO 8601)
   * Set only via explicit sw:done command
   * (v0.28.63+)
   */
  approvedAt?: string;

  /**
   * Why the increment was closed without a passing `reports/verify.json`
   * (`specweave complete --reason "<text>"`), or why it was abandoned in
   * favour of another increment. Present only when the 2.0 closure gate was
   * overridden or the increment was superseded.
   */
  closeReason?: string;

  /**
   * Increment id this one replaces (`specweave create-increment --supersedes NNNN`).
   * The superseded increment is moved to `abandoned` with
   * `closeReason: "superseded by <this id>"`.
   */
  supersedes?: string;

  /** Parent increment id when this increment is a split-off / follow-up child. */
  parent?: string;

  /**
   * Each `specweave reopen` of this increment, oldest first. The closure it
   * undid (`approvedAt`, `closeReason`, `readyForReviewAt`) moves here, so a
   * reopened increment keeps its history without showing a completion date.
   */
  reopened?: ReopenRecord[];

  /**
   * Repositories this increment changes, beyond the project root's own
   * repository (which is implied and never listed). Each entry is either a
   * POSIX path relative to the project root (`repositories/acme/api`,
   * `../web`) or the `id` of a repository registered in `workspace.repos` /
   * `umbrella.childRepos`. Sorted, unique, never empty (omitted instead).
   *
   * Task commands add the owners of every task `Files` entry; `specweave task
   * repos --set` replaces the hand-declared rest. Readers such as SpecWithCode
   * create one worktree per entry at the same relative path.
   */
  repositories?: string[];
}

/** One `specweave reopen`: completed → planned, never active. */
export interface ReopenRecord {
  from: IncrementStatus.COMPLETED;
  to: IncrementStatus.PLANNED;
  at: string;
  /** Agent id that ran the command (`SPECWEAVE_AGENT`, else `<tool>@<host>[#<scope>]`). */
  by: string;
  reason: string;
  approvedAt?: string;
  closeReason?: string;
  readyForReviewAt?: string;
}

/**
 * Statuses seen in the wild that are not part of the 2.0 vocabulary, mapped to
 * the status 2.0 uses instead.
 *
 * - `planning` is the 1.x spelling of `planned` (what `create-increment` wrote
 *   up to 1.x, and what 217+ increments on disk carry).
 * - `superseded` was written by hand (and by older skills) whenever an
 *   increment was replaced by a newer one.
 *
 * Anything here is rewritten on read by {@link migrateLegacyStatus}, so legacy
 * increments keep resolving instead of silently disappearing from
 * `specweave status` totals.
 */
export const LEGACY_STATUS_MAP: Record<string, IncrementStatus> = {
  planning: IncrementStatus.PLANNED,
  new: IncrementStatus.PLANNED,
  todo: IncrementStatus.PLANNED,
  superseded: IncrementStatus.ABANDONED,
  cancelled: IncrementStatus.ABANDONED,
  canceled: IncrementStatus.ABANDONED,
  done: IncrementStatus.COMPLETED,
  closed: IncrementStatus.COMPLETED,
  complete: IncrementStatus.COMPLETED,
  finished: IncrementStatus.COMPLETED,
  in_progress: IncrementStatus.ACTIVE,
  'in-progress': IncrementStatus.ACTIVE,
  'in progress': IncrementStatus.ACTIVE,
  started: IncrementStatus.ACTIVE,
  'ready-for-review': IncrementStatus.READY_FOR_REVIEW,
  'ready_for_review ': IncrementStatus.READY_FOR_REVIEW,
  'in-review': IncrementStatus.READY_FOR_REVIEW,
  'in_review': IncrementStatus.READY_FOR_REVIEW,
  review: IncrementStatus.READY_FOR_REVIEW,
  on_hold: IncrementStatus.PAUSED,
  'on-hold': IncrementStatus.PAUSED,
  blocked: IncrementStatus.PAUSED,
};

/**
 * What `metadata.json` falls back to when its status is neither an
 * {@link IncrementStatus} nor in {@link LEGACY_STATUS_MAP}. Surfacing such an
 * increment as `planned` keeps it visible (and fixable) in `specweave status`;
 * before 2.0 the read threw and the increment vanished from every total.
 */
export const UNKNOWN_STATUS_FALLBACK = IncrementStatus.PLANNED;

export interface LegacyStatusMigration {
  /** The patched metadata (a copy; unchanged input when nothing matched). */
  metadata: Record<string, unknown>;
  /** True when a legacy status was rewritten. */
  changed: boolean;
  /** Human-readable note for the caller's warning channel. */
  note?: string;
}

/**
 * One-shot migration for `metadata.json` files carrying a status that is not
 * in {@link IncrementStatus}. `superseded` becomes `abandoned` and records the
 * intent in `closeReason` (+ `supersedes` when the file names a successor).
 * Idempotent: metadata already using enum statuses is returned untouched.
 */
export function migrateLegacyStatus(raw: Record<string, unknown>): LegacyStatusMigration {
  const status = typeof raw.status === 'string' ? raw.status : undefined;
  if (!status || (Object.values(IncrementStatus) as string[]).includes(status)) {
    return { metadata: raw, changed: false };
  }
  const mapped = LEGACY_STATUS_MAP[status.trim().toLowerCase()];
  // A status we cannot interpret is NOT silently rewritten here — callers that
  // must keep the increment visible (metadata.json) coerce it themselves with
  // UNKNOWN_STATUS_FALLBACK; callers validating authored content (spec.md
  // frontmatter) still reject it.
  if (!mapped) return { metadata: raw, changed: false };
  const mappedStatus: IncrementStatus = mapped;

  const metadata: Record<string, unknown> = { ...raw, status: mappedStatus };
  if (mappedStatus === IncrementStatus.ABANDONED) {
    // `supersedes` points forward (new → old), so a superseded increment records
    // its successor in closeReason, never in its own `supersedes` field.
    const successor = typeof raw.supersededBy === 'string' ? raw.supersededBy : undefined;
    if (!metadata.closeReason) {
      metadata.closeReason = successor ? `superseded by ${successor}` : `migrated from legacy status "${status}"`;
    }
    if (!metadata.abandonedAt) metadata.abandonedAt = (raw.lastActivity as string) || new Date().toISOString();
  }
  return { metadata, changed: true, note: `Legacy status '${status}' migrated to '${mappedStatus}'` };
}

/**
 * Increment metadata with additional computed fields
 * Used for rich status displays
 */
export interface IncrementMetadataExtended extends IncrementMetadata {
  /** Progress percentage (0-100) */
  progress?: number;

  /** Number of completed tasks */
  completedTasks?: number;

  /** Total number of tasks */
  totalTasks?: number;

  /** Age in days since creation */
  ageInDays?: number;

  /** Days since paused (if paused) */
  daysPaused?: number;
}

/**
 * Valid status transitions
 * Enforces increment lifecycle rules
 *
 * CRITICAL (v0.28.63+): ACTIVE cannot directly transition to COMPLETED!
 * Must go through READY_FOR_REVIEW first, which requires explicit user approval.
 * This prevents the auto-completion bug where increments are marked "completed"
 * without ACs being checked or user confirmation.
 */
export const VALID_TRANSITIONS: Record<IncrementStatus, IncrementStatus[]> = {
  [IncrementStatus.PLANNED]: [
    IncrementStatus.ACTIVE,     // Move to active when tasks start
    IncrementStatus.BACKLOG,    // Move to backlog if deprioritized
    IncrementStatus.ABANDONED   // Cancel planning
  ],
  [IncrementStatus.SHIPPED_AWAITING_PROOF]: [
    IncrementStatus.READY_FOR_REVIEW, IncrementStatus.ACTIVE, IncrementStatus.ABANDONED
  ],
  [IncrementStatus.ACTIVE]: [
    IncrementStatus.SHIPPED_AWAITING_PROOF,
    IncrementStatus.PLANNED,
    IncrementStatus.BACKLOG,
    IncrementStatus.PAUSED,
    IncrementStatus.READY_FOR_REVIEW, // All tasks done → awaiting review
    IncrementStatus.ABANDONED
    // NOTE: COMPLETED intentionally NOT allowed! Must go through READY_FOR_REVIEW
  ],
  [IncrementStatus.BACKLOG]: [
    IncrementStatus.PLANNED,   // Resume planning
    IncrementStatus.ACTIVE,
    IncrementStatus.ABANDONED
  ],
  [IncrementStatus.PAUSED]: [
    IncrementStatus.PLANNED,
    IncrementStatus.ACTIVE,
    IncrementStatus.READY_FOR_REVIEW, // Can mark done while paused
    IncrementStatus.ABANDONED
  ],
  [IncrementStatus.READY_FOR_REVIEW]: [
    IncrementStatus.SHIPPED_AWAITING_PROOF,
    IncrementStatus.COMPLETED,  // ONLY via explicit sw:done with user approval
    IncrementStatus.ACTIVE,     // Reopen if more work needed
    IncrementStatus.ABANDONED   // Cancel if requirements changed
  ],
  [IncrementStatus.COMPLETED]: [
    // Allow reopening completed increments when issues discovered
    IncrementStatus.ACTIVE,     // Reopen for fixes
    IncrementStatus.ABANDONED   // Mark as failed (rare)
  ],
  [IncrementStatus.ABANDONED]: [
    IncrementStatus.ACTIVE  // Can un-abandon if needed (rare)
  ]
};

/**
 * Compute the shortest valid transition path from `from` to `to`.
 *
 * Uses BFS over the VALID_TRANSITIONS graph.
 * Returns the sequence of intermediate + final states (excluding the starting state).
 * Returns null if no valid path exists.
 *
 * Example: computeTransitionPath(PLANNING, COMPLETED)
 *   => [ACTIVE, READY_FOR_REVIEW, COMPLETED]
 */
export function computeTransitionPath(
  from: IncrementStatus,
  to: IncrementStatus
): IncrementStatus[] | null {
  if (from === to) return [];

  const queue: Array<{ status: IncrementStatus; path: IncrementStatus[] }> = [
    { status: from, path: [] }
  ];
  const visited = new Set<IncrementStatus>([from]);

  while (queue.length > 0) {
    const current = queue.shift()!;
    const neighbors = VALID_TRANSITIONS[current.status] ?? [];

    for (const next of neighbors) {
      if (visited.has(next)) continue;
      const newPath = [...current.path, next];

      if (next === to) return newPath;

      visited.add(next);
      queue.push({ status: next, path: newPath });
    }
  }

  return null;
}

/**
 * Staleness thresholds (days)
 * When to warn about stale increments
 */
export const STALENESS_THRESHOLDS = {
  /** Warn if paused for more than this many days */
  PAUSED: 7,

  /** Warn if active for more than this many days */
  ACTIVE: 30,

  /** Auto-abandon experiments after this many days */
  EXPERIMENT: 14
};

/**
 * Default metadata for an increment whose metadata.json is missing (lazy
 * repair of a folder created by hand).
 *
 * NOTE: this is the REPAIR default, not what `create-increment` writes —
 * `createIncrementTemplates` writes `active` so the 2.0 loop
 * (`task next` → `claim` → `done` → `verify` → `complete`) works on a freshly
 * created increment without any hand-editing of metadata.json.
 */
export function createDefaultMetadata(id: string, type: IncrementType = IncrementType.FEATURE): IncrementMetadata {
  const now = new Date().toISOString();

  return {
    id,
    status: IncrementStatus.PLANNED,  // Repair default: spec exists, work not claimed
    type,
    created: now,
    lastActivity: now
  };
}

/**
 * Check if status transition is valid
 */
export function isValidTransition(from: IncrementStatus, to: IncrementStatus): boolean {
  const allowedTransitions = VALID_TRANSITIONS[from];
  return allowedTransitions.includes(to);
}

/**
 * Calculate days elapsed since a given date
 */
function daysSince(dateStr: string): number {
  return (Date.now() - new Date(dateStr).getTime()) / (1000 * 60 * 60 * 24);
}

/**
 * Check if increment is stale (paused too long or active too long)
 */
export function isStale(metadata: IncrementMetadata): boolean {
  if (metadata.status === IncrementStatus.PAUSED && metadata.pausedAt) {
    return daysSince(metadata.pausedAt) > STALENESS_THRESHOLDS.PAUSED;
  }

  if (metadata.status === IncrementStatus.ACTIVE) {
    return daysSince(metadata.created) > STALENESS_THRESHOLDS.ACTIVE;
  }

  return false;
}

/**
 * Check if increment should be auto-abandoned (experiments only)
 */
export function shouldAutoAbandon(metadata: IncrementMetadata): boolean {
  return metadata.type === IncrementType.EXPERIMENT &&
    daysSince(metadata.lastActivity) > STALENESS_THRESHOLDS.EXPERIMENT;
}

/**
 * Statuses that count as "active" for the advisory WIP note (limits.activeIncrements).
 *
 * ACTIVE: currently executing tasks
 * READY_FOR_REVIEW: tasks done, awaiting approval (still in progress)
 *
 * Not counted: PLANNING (lightweight, parallel-safe), BACKLOG (not started),
 * PAUSED (explicitly parked — pausing is how you get under the limit),
 * COMPLETED, ABANDONED.
 */
export const WIP_COUNTED_STATUSES: IncrementStatus[] = [
  IncrementStatus.SHIPPED_AWAITING_PROOF,
  IncrementStatus.ACTIVE,
  IncrementStatus.READY_FOR_REVIEW
];

/**
 * Check if increment status counts toward WIP (Work In Progress) limits
 */
export function countsTowardWipLimit(status: IncrementStatus): boolean {
  return WIP_COUNTED_STATUSES.includes(status);
}

/**
 * Validate if a status transition is allowed
 * @throws Error if transition is invalid
 */
export function validateTransition(from: IncrementStatus, to: IncrementStatus): void {
  if (!isValidTransition(from, to)) {
    const validTransitions = VALID_TRANSITIONS[from];
    throw new Error(
      `Invalid transition: ${from} → ${to}.\n` +
      `Valid transitions from ${from}: ${validTransitions.join(', ')}`
    );
  }
}

// ============================================================================
// Multi-Project User Story Types (v0.29.0+)
// ============================================================================

/**
 * Project scope for a multi-project user story
 * Defines what portion of the work belongs to each project
 */
export interface MultiProjectScope {
  /** SpecWeave project ID (e.g., "FE", "BE", "Shared") */
  id: string;

  /** Description of work scope for this project */
  scope: string;

  /** Keywords for this project's portion (for auto-classification) */
  keywords?: string[];

  /** Estimated effort percentage (0-100) */
  effortPercentage?: number;
}

/**
 * Cross-project dependency
 * Defines dependencies between projects within a user story
 */
export interface CrossProjectDependency {
  /** Project that depends on another */
  from: string;

  /** Project being depended upon */
  to: string;

  /** Description of the dependency */
  reason: string;

  /** Type of dependency */
  type?: 'blocking' | 'soft' | 'interface';
}

/**
 * Multi-project user story configuration
 * Used when a single user story spans multiple SpecWeave projects
 */
export interface MultiProjectUserStory {
  /** List of projects this user story touches */
  projects: MultiProjectScope[];

  /** Dependencies between projects (optional) */
  dependencies?: CrossProjectDependency[];

  /** Primary project (receives the main spec, others get derived specs) */
  primaryProject?: string;

  /** How to handle sync - create linked issues in each project's external tool */
  syncStrategy?: 'linked' | 'primary-only' | 'all';
}

/**
 * External container context for 2-level directory structure
 * Used for JIRA boards / ADO area paths mapping
 */
export interface ExternalContainerContext {
  /** Container type (e.g., "jira-project", "ado-project") */
  type: 'jira-project' | 'ado-project' | 'github-org';

  /** External container ID (e.g., "CORE" for JIRA, "MyProduct" for ADO) */
  containerId: string;

  /** Display name */
  containerName: string;

  /** Board ID (JIRA only) */
  boardId?: number;

  /** Board name (JIRA only) */
  boardName?: string;

  /** Area path (ADO only) */
  areaPath?: string;
}

/**
 * External reference for a single US in a single external tool
 * @since v0.33.0
 */
export interface USExternalRef {
  /** External tool type */
  provider: 'github' | 'jira' | 'ado';

  /** Issue/work item number */
  issueNumber: number | string;

  /** Issue URL */
  url: string;

  /** Target project/repo for this US (from projectMappings) */
  targetProject: string;

  /** Last sync timestamp */
  lastSynced?: string;
}

/**
 * Per-US external references map
 * Maps US-ID → provider → reference
 * @since v0.33.0
 */
export interface USExternalRefsMap {
  [usId: string]: {
    github?: USExternalRef;
    jira?: USExternalRef;
    ado?: USExternalRef;
  };
}

// ============================================================================
// External Tool Sync Target Types (v1.0.31+ - ADR-0211)
// ============================================================================

/**
 * How the sync target was determined
 * Used for debugging and audit trails
 */
export type SyncTargetDerivation =
  | 'user-selection'        // User explicitly selected profile
  | 'project-mapping'       // Derived from **Project**: field → projectMappings
  | 'default-profile'       // Fallback to config.sync.defaultProfile
  | 'first-profile-fallback' // Fallback to first available profile (no explicit default set)
  | 'auto-detected';        // Auto-detected from git remote or existing refs

/**
 * External tool sync target for an increment
 *
 * Explicitly specifies which external tool profile this increment syncs with.
 * Stored in metadata.json to provide audit trail and deterministic sync behavior.
 *
 * @since v1.0.31 (ADR-0211)
 *
 * @example
 * ```json
 * {
 *   "syncTarget": {
 *     "profileId": "github-frontend",
 *     "provider": "github",
 *     "derivedFrom": "project-mapping",
 *     "setAt": "2025-12-18T10:30:00Z"
 *   }
 * }
 * ```
 */
export interface SyncTarget {
  /**
   * Profile ID from config.sync.profiles
   * This is the key that links to the full profile configuration
   *
   * @example "github-frontend", "jira-backend", "ado-main"
   */
  profileId: string;

  /**
   * Provider type for quick filtering without loading full config
   */
  provider: 'github' | 'jira' | 'ado';

  /**
   * How this target was determined (for debugging/audit)
   */
  derivedFrom: SyncTargetDerivation;

  /**
   * Timestamp when target was set (ISO 8601)
   */
  setAt: string;

  /**
   * Optional: Source project ID that led to this target
   * Useful when derivedFrom is 'project-mapping'
   */
  sourceProjectId?: string;
}

/**
 * Validation result for external tool configuration
 *
 * @since v1.0.31
 */
export interface ExternalToolValidationResult {
  /** Whether the configuration is valid */
  valid: boolean;

  /** Resolved sync target (if valid) */
  syncTarget?: SyncTarget;

  /** List of validation errors */
  errors: string[];

  /** List of validation warnings (non-blocking) */
  warnings: string[];

  /** Suggested fixes for errors */
  suggestions?: string[];
}

/**
 * Extended increment metadata with multi-project support (v0.29.0+)
 *
 * NOTE (v0.29.0): featureId field was REMOVED
 * Feature ID is derived from increment number: 0081 → FS-081
 * Use deriveFeatureId() from src/utils/feature-id-derivation.ts
 * See ADR-0140 for rationale
 */
export interface IncrementMetadataV2 extends IncrementMetadata {
  /** Single project ID (backward compatible) */
  projectId?: string;

  /** Multi-project configuration (v0.29.0+, overrides projectId if set) */
  multiProject?: MultiProjectUserStory;

  /** External container context for 2-level directory structure */
  externalContainer?: ExternalContainerContext;

  /** Epic ID if part of an epic */
  epicId?: string;

  /**
   * Per-US external references (v0.33.0+)
   * Replaces the single external_ref for cross-project increments
   * Maps: US-001 → { github: {...}, jira: {...} }
   */
  externalRefs?: USExternalRefsMap;

  /**
   * External tool sync target (v1.0.31+ - ADR-0211)
   *
   * Explicitly specifies which external tool profile this increment syncs with.
   * Provides deterministic sync behavior and audit trail.
   *
   * Resolution priority:
   * 1. This field (explicit)
   * 2. **Project**: field in spec.md → config.projectMappings
   * 3. config.sync.defaultProfile (fallback)
   *
   * @example
   * ```json
   * {
   *   "syncTarget": {
   *     "profileId": "github-frontend",
   *     "provider": "github",
   *     "derivedFrom": "project-mapping",
   *     "setAt": "2025-12-18T10:30:00Z"
   *   }
   * }
   * ```
   */
  syncTarget?: SyncTarget;

  /**
   * Pull request references for pr-based push strategy (v1.0.437+)
   *
   * Tracks branch names and PR URLs created during increment closure.
   * Single-repo: array with one entry. Multi-repo/umbrella: one entry per touched repo.
   *
   * @example
   * ```json
   * {
   *   "prRefs": [{
   *     "branch": "sw/0520-pr-based-closure",
   *     "prNumber": 42,
   *     "prUrl": "https://github.com/org/repo/pull/42",
   *     "state": "open",
   *     "createdAt": "2026-03-12T10:00:00Z"
   *   }]
   * }
   * ```
   */
  prRefs?: PrRef[];

  /** When true, skip living docs sync for this increment (per-increment override) */
  skipLivingDocsSync?: boolean;
}

/**
 * Pull request reference for a single repository (v1.0.437+)
 */
export interface PrRef {
  /** Branch name (e.g., 'sw/0016-checkout-flow') */
  branch: string;
  /** PR number */
  prNumber?: number;
  /** PR URL */
  prUrl?: string;
  /** Repository slug (owner/repo) for multi-repo. Omit for single-repo. */
  repoSlug?: string;
  /** PR state */
  state?: 'open' | 'merged' | 'closed';
  /** When the PR was created */
  createdAt?: string;
}
