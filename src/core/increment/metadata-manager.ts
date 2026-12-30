/**
 * Metadata Manager
 *
 * Handles CRUD operations for increment metadata (status, type, timestamps).
 * Part of increment 0007: Smart Status Management
 */

import * as fs from '../../utils/fs-native.js';
import path from 'path';
import matter from 'gray-matter';
import {
  IncrementMetadata,
  IncrementMetadataExtended,
  IncrementMetadataV2,
  IncrementStatus,
  IncrementType,
  SyncTarget,
  PrRef,
  createDefaultMetadata,
  isValidTransition,
  isStale,
  shouldAutoAbandon,
  migrateLegacyStatus,
  UNKNOWN_STATUS_FALLBACK
} from '../types/increment-metadata.js';
import { ActiveIncrementManager } from './active-increment-manager.js';
import { detectDuplicatesByNumber } from './duplicate-detector.js';
import { SpecFrontmatterUpdater } from './spec-frontmatter-updater.js';
import { Logger, consoleLogger } from '../../utils/logger.js';
import { getProjectRoot, resolveEffectiveRoot } from '../../utils/find-project-root.js';
import { validateIncrementId, compareIncrementIds } from '../../utils/increment-id-validator.js';
import { appendStatusEvent } from '../tasks/ledger.js';

/**
 * Error thrown when metadata operations fail
 */
export class MetadataError extends Error {
  constructor(message: string, public incrementId: string, public cause?: Error) {
    super(message);
    this.name = 'MetadataError';
  }
}

/**
 * Result of validateMetadataSchema: corrected metadata + any warnings emitted.
 */
interface SchemaValidationResult {
  metadata: IncrementMetadata;
  corrected: boolean;
  warnings: string[];
  /** The status on disk when this CLI does not know it (see unrecognizedStatus). */
  unknownStatus?: string;
}

/**
 * The status of a raw metadata.json when this CLI can neither use it nor map
 * it from a legacy spelling: most likely one a newer SpecWeave wrote. Such a
 * status is shown as UNKNOWN_STATUS_FALLBACK but stays on disk untouched.
 */
function unrecognizedStatus(raw: unknown): string | undefined {
  const status = (raw as { status?: unknown } | null)?.status;
  if (typeof status !== 'string' || status.trim() === '') return undefined;
  if ((Object.values(IncrementStatus) as string[]).includes(status)) return undefined;
  return migrateLegacyStatus({ status }).changed ? undefined : status;
}

/**
 * Non-standard type values mapped to their canonical IncrementType equivalents.
 */
const TYPE_ALIAS_MAP: Record<string, IncrementType> = {
  enhancement: IncrementType.FEATURE,
  improvement: IncrementType.FEATURE,
  task: IncrementType.EXPERIMENT,
  spike: IncrementType.EXPERIMENT,
};

/**
 * Metadata Manager
 *
 * Provides CRUD operations and queries for increment metadata
 */
/** Schema-repair diagnostics are opt-in (SPECWEAVE_DEBUG=1). */
function isMetadataDebug(): boolean {
  const v = process.env.SPECWEAVE_DEBUG;
  return !!v && v !== '0' && v.toLowerCase() !== 'false';
}

export class MetadataManager {
  /**
   * Logger instance (injectable for testing)
   */
  private static logger: Logger = consoleLogger;

  /**
   * When true, updateStatus() stays quiet about intermediate transitions.
   *
   * `specweave complete` auto-walks planning → active → ready_for_review →
   * completed. Announcing "ready for review - run sw:done to close" in the
   * middle of that walk contradicted the "completed!" line printed two lines
   * later. Set by completeIncrement() for the duration of the closure.
   */
  static suppressTransitionNotices = false;

  /** Files already reported for an unrecognized status, so a command says it once. */
  private static readonly reportedUnknownStatus = new Set<string>();

  /**
   * Set logger instance (primarily for testing with silentLogger)
   *
   * @param logger - Logger instance to use
   */
  static setLogger(logger: Logger): void {
    this.logger = logger;
  }

  /**
   * Get metadata file path for increment
   *
   * Uses resolveEffectiveRoot() to find the umbrella root in multi-repo setups,
   * or the nearest project root in single-repo setups.
   *
   * SECURITY: Validates increment ID to prevent path traversal attacks.
   */
  private static getMetadataPath(incrementId: string, rootDir?: string): string {
    validateIncrementId(incrementId, { allowLegacy: true }); // SECURITY: Prevent path traversal
    const specweavePath = path.join(rootDir || resolveEffectiveRoot(), '.specweave');
    return path.join(specweavePath, 'increments', incrementId, 'metadata.json');
  }

  /**
   * Get increment directory path
   *
   * Uses resolveEffectiveRoot() to find the umbrella root in multi-repo setups,
   * or the nearest project root in single-repo setups.
   *
   * SECURITY: Validates increment ID to prevent path traversal attacks.
   */
  private static getIncrementPath(incrementId: string, rootDir?: string): string {
    validateIncrementId(incrementId, { allowLegacy: true }); // SECURITY: Prevent path traversal
    const specweavePath = path.join(rootDir || resolveEffectiveRoot(), '.specweave');
    return path.join(specweavePath, 'increments', incrementId);
  }

  /**
   * Check if metadata file exists
   */
  static exists(incrementId: string, rootDir?: string): boolean {
    const metadataPath = this.getMetadataPath(incrementId, rootDir);
    return fs.existsSync(metadataPath);
  }

  /**
   * Read metadata from file
   * Creates default metadata if file doesn't exist (lazy initialization)
   */
  static read(incrementId: string, rootDir?: string): IncrementMetadata {
    const metadataPath = this.getMetadataPath(incrementId, rootDir);

    // Lazy initialization: Create metadata if doesn't exist, ONLY when spec.md is present
    // so stray/empty folders never get phantom metadata.json stubs fabricated on read.
    if (!fs.existsSync(metadataPath)) {
      // Check if increment folder exists
      const incrementPath = this.getIncrementPath(incrementId, rootDir);
      if (!fs.existsSync(incrementPath)) {
        throw new MetadataError(
          `Increment not found: ${incrementId}`,
          incrementId
        );
      }
      if (
        !fs.existsSync(path.join(incrementPath, 'spec.md')) &&
        !fs.existsSync(path.join(incrementPath, 'tasks.md'))
      ) {
        throw new MetadataError(
          `Increment folder missing spec.md or tasks.md: ${incrementId}`,
          incrementId
        );
      }

      // Create default metadata and run through schema validation
      const raw = createDefaultMetadata(incrementId) as any;
      const { metadata: defaultMetadata, warnings } = this.validateMetadataSchema(raw, incrementId);
      if (isMetadataDebug()) {
        for (const w of warnings) {
          this.logger.warn(`metadata(${incrementId}): ${w}`);
        }
      }
      this.write(incrementId, defaultMetadata, rootDir);

      // **CRITICAL**: Update active increment state if default status is ACTIVE
      // This ensures that newly created increments are immediately tracked for status line
      // Skip validation to prevent circular dependency during lazy initialization
      if (defaultMetadata.status === IncrementStatus.ACTIVE) {
        const activeManager = new ActiveIncrementManager();
        activeManager.setActive(incrementId, true); // skipValidation = true
      }

      return defaultMetadata;
    }

    try {
      const content = fs.readFileSync(metadataPath, 'utf-8');
      const rawMetadata: any = JSON.parse(content);

      // Validate & auto-correct schema issues (T-012/T-013)
      const { metadata, corrected, warnings, unknownStatus } = this.validateMetadataSchema(
        rawMetadata,
        incrementId
      );

      // Not a repair and never persisted, so it is the one schema note the
      // user must see without SPECWEAVE_DEBUG: this CLI is showing a stand-in.
      if (unknownStatus !== undefined) {
        const reportKey = `${metadataPath}\0${unknownStatus}`;
        if (!this.reportedUnknownStatus.has(reportKey)) {
          this.reportedUnknownStatus.add(reportKey);
          this.logger.warn(
            `metadata(${incrementId}): status '${unknownStatus}' is not known to this SpecWeave version — ` +
              `shown as '${UNKNOWN_STATUS_FALLBACK}', left unchanged on disk. Update SpecWeave to work with it.`,
          );
        }
      }

      // Schema repairs are auto-applied AND persisted, so they are diagnostics,
      // not user-actionable warnings — printing them mid-command corrupted the
      // output of `specweave status` (and anything parsing it). Behind
      // SPECWEAVE_DEBUG they are still available.
      if (warnings.length > 0 && isMetadataDebug()) {
        for (const w of warnings) {
          this.logger.warn(`metadata(${incrementId}): ${w}`);
        }
      }

      // Validate hard constraints (id, status enum, type enum, required fields)
      this.validate(metadata);

      // Write corrected file back so the fix persists
      if (corrected) {
        this.write(incrementId, metadata, rootDir);
      }

      return metadata;
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      throw new MetadataError(
        `Failed to read metadata for ${incrementId}: ${errorMessage}`,
        incrementId,
        error instanceof Error ? error : new Error(String(error))
      );
    }
  }

  /**
   * Reserved increment IDs that cannot be used
   * These are status values, special folders, and state files
   */
  private static readonly RESERVED_INCREMENT_IDS = [
    // Status values (would confuse state management)
    'active', 'backlog', 'paused', 'completed', 'abandoned',

    // Special folders (file system conflicts)
    '_archive', '_templates', '_config',

    // State files (would overwrite critical files)
    'active-increment', 'state', 'config',

    // Common terms that should not be IDs
    'current', 'latest', 'new', 'temp', 'test'
  ];

  /**
   * Validate increment ID is not a reserved name
   * Throws if ID is reserved
   */
  private static validateNotReserved(incrementId: string): void {
    // Check exact match
    if (this.RESERVED_INCREMENT_IDS.includes(incrementId)) {
      throw new MetadataError(
        `Invalid increment ID "${incrementId}": This is a reserved name.\n\n` +
        `Reserved names include:\n` +
        `  - Status values: active, backlog, paused, completed, abandoned\n` +
        `  - Special folders: _archive, _templates, _config\n` +
        `  - State files: active-increment, state, config\n\n` +
        `Please use a descriptive name like "0035-my-feature" instead.`,
        incrementId
      );
    }

    // Check if it starts with underscore (reserved for special folders)
    if (incrementId.startsWith('_')) {
      throw new MetadataError(
        `Invalid increment ID "${incrementId}": Increment IDs cannot start with underscore.\n` +
        `Names starting with "_" are reserved for special folders like _archive.\n\n` +
        `Please use a name like "0035-my-feature" instead.`,
        incrementId
      );
    }

    // Check base name (before first hyphen) is not reserved
    const baseName = incrementId.split('-')[0];
    if (this.RESERVED_INCREMENT_IDS.includes(baseName)) {
      throw new MetadataError(
        `Invalid increment ID "${incrementId}": Base name "${baseName}" is reserved.\n\n` +
        `Please use a 4-digit number prefix like "0035-my-feature".`,
        incrementId
      );
    }
  }

  /**
   * Validate increment before creation (check for duplicates and reserved names)
   * Throws if duplicates exist in other locations or ID is reserved
   */
  static async validateBeforeCreate(incrementId: string, rootDir?: string): Promise<void> {
    // Check for reserved names first
    this.validateNotReserved(incrementId);

    // Extract increment number from ID (e.g., "0033-feature-name" → "0033")
    const numberMatch = incrementId.match(/^(\d+[A-Za-z]?)(?=-|$)/);
    if (!numberMatch) {
      throw new MetadataError(
        `Invalid increment ID format: ${incrementId}. Expected format: ####-name`,
        incrementId
      );
    }

    const incrementNumber = numberMatch[1];

    // Check for duplicates
    const duplicates = await detectDuplicatesByNumber(incrementNumber, rootDir || resolveEffectiveRoot());

    if (duplicates.length > 0) {
      const locations = duplicates.map(d => d.path).join('\n  - ');
      throw new MetadataError(
        `Cannot create increment ${incrementId}: Increment number ${incrementNumber} already exists in other location(s):\n  - ${locations}\n\n` +
        `Resolution options:\n` +
        `  1. Use a different increment number\n` +
        `  2. Delete/archive the existing increment(s)\n` +
        `  3. Run sw:fix-duplicates to resolve conflicts`,
        incrementId
      );
    }
  }

  /**
   * Write metadata to file
   * Uses atomic write (temp file → rename)
   *
   * @param incrementId - Increment ID
   * @param metadata - Metadata to write
   * @param rootDir - Optional root directory (defaults to process.cwd())
   */
  static write(incrementId: string, metadata: IncrementMetadata, rootDir?: string): void {
    const metadataPath = this.getMetadataPath(incrementId, rootDir);
    const incrementPath = this.getIncrementPath(incrementId, rootDir);

    // Ensure increment directory exists
    if (!fs.existsSync(incrementPath)) {
      throw new MetadataError(
        `Increment directory not found: ${incrementId}`,
        incrementId
      );
    }

    // A status this CLI does not know stays on disk through every write that
    // carries only the in-memory stand-in (a schema repair, touch, a PR link).
    // updateStatus() refuses such an increment, and any other status is
    // refused below, so no transition is written over it.
    let preservedStatus: string | undefined;

    // Identity survives all status/schema updates, including callers passing a
    // legacy-shaped object. Never silently replace another increment's identity.
    if (fs.existsSync(metadataPath)) {
      const previous = JSON.parse(fs.readFileSync(metadataPath, 'utf-8'));
      if (previous.uuid) {
        if (metadata.uuid && metadata.uuid !== previous.uuid) {
          throw new MetadataError('Increment UUID is immutable', incrementId);
        }
        metadata = { ...metadata, uuid: previous.uuid };
      }
      preservedStatus = unrecognizedStatus(previous);
      // Only the stand-in read() hands out may be written over a status this
      // CLI cannot interpret; write() then puts the original back.
      if (preservedStatus !== undefined && metadata.status !== UNKNOWN_STATUS_FALLBACK) {
        throw new MetadataError(
          `Cannot change the status of ${incrementId}: its status '${preservedStatus}' is not known to this ` +
            `SpecWeave version. Update SpecWeave, then retry.`,
          incrementId
        );
      }
    }

    // CRITICAL FIX (2025-11-24): Detect if this is a NEW active increment
    // When creating a new increment directly with status ACTIVE (bypassing updateStatus),
    // we need to trigger living docs sync to create FS-XXX folders
    // This does NOT cause double-sync because updateStatus() only calls write()
    // when the file ALREADY EXISTS (for updates, not creation)
    const withUpdated = metadata as IncrementMetadata & { updated?: string };
    if (!withUpdated.updated) {
      // 2.0 shape: `updated` is the documented field. Back-fill it from the
      // legacy `lastActivity` so old increments gain it on their next write.
      withUpdated.updated = metadata.lastActivity ?? new Date().toISOString();
    }

    try {
      // Validate before writing
      this.validate(metadata);

      // Atomic write: temp file → rename. End with a newline like every other
      // JSON file in a repository, so a write does not show up as a diff.
      const tempPath = `${metadataPath}.tmp`;
      const onDisk =
        preservedStatus !== undefined && metadata.status === UNKNOWN_STATUS_FALLBACK
          ? { ...metadata, status: preservedStatus }
          : metadata;
      fs.writeFileSync(tempPath, `${JSON.stringify(onDisk, null, 2)}\n`, 'utf-8');
      fs.renameSync(tempPath, metadataPath);
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      throw new MetadataError(
        `Failed to write metadata for ${incrementId}: ${errorMessage}`,
        incrementId,
        error instanceof Error ? error : new Error(String(error))
      );
    }
  }

  /**
   * Delete metadata file
   */
  static delete(incrementId: string, rootDir?: string): void {
    const metadataPath = this.getMetadataPath(incrementId, rootDir);

    if (!fs.existsSync(metadataPath)) {
      return; // Already deleted
    }

    try {
      fs.unlinkSync(metadataPath);
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      throw new MetadataError(
        `Failed to delete metadata for ${incrementId}: ${errorMessage}`,
        incrementId,
        error instanceof Error ? error : new Error(String(error))
      );
    }
  }

  /**
   * Update increment status
   * Validates transition and updates timestamps
   *
   * **CRITICAL**: Also updates active increment state automatically!
   *
   * NOTE: This method is now SYNCHRONOUS to ensure spec.md is updated
   * before returning. This prevents race conditions in tests and ensures
   * data consistency.
   */
  static updateStatus(
    incrementId: string,
    newStatus: IncrementStatus,
    reason?: string,
    rootDir?: string
  ): IncrementMetadata {
    // Checked before read(), so a refused transition repairs nothing either.
    this.assertStatusKnown(incrementId, rootDir);

    const metadata = this.read(incrementId, rootDir);
    const oldStatus = metadata.status; // ← Capture old status for sync trigger

    // Validate transition
    if (!isValidTransition(metadata.status, newStatus)) {
      throw new MetadataError(
        `Invalid status transition: ${metadata.status} → ${newStatus}`,
        incrementId
      );
    }

    // Update status
    metadata.status = newStatus;
    if (newStatus === IncrementStatus.COMPLETED) delete metadata.pendingProof;
    metadata.lastActivity = new Date().toISOString();
    // 2.0 metadata shape uses `updated`; `lastActivity` is kept as the legacy
    // alias so the 261 increments already on disk keep working.
    (metadata as IncrementMetadata & { updated?: string }).updated = metadata.lastActivity;

    // Update status-specific fields
    if (newStatus === IncrementStatus.BACKLOG) {
      metadata.backlogReason = reason || 'Planned for future work';
      metadata.backlogAt = new Date().toISOString();
    } else if (newStatus === IncrementStatus.PAUSED) {
      metadata.pausedReason = reason || 'No reason provided';
      metadata.pausedAt = new Date().toISOString();
    } else if (newStatus === IncrementStatus.PLANNED) {
      metadata.backlogReason = undefined;
      metadata.backlogAt = undefined;
      metadata.pausedReason = undefined;
      metadata.pausedAt = undefined;
      metadata.readyForReviewAt = undefined;
    } else if (newStatus === IncrementStatus.ACTIVE) {
      // Clear backlog/paused fields when activating
      metadata.backlogReason = undefined;
      metadata.backlogAt = undefined;
      metadata.pausedReason = undefined;
      metadata.pausedAt = undefined;
      // Clear ready_for_review field if reopening
      metadata.readyForReviewAt = undefined;
    } else if (newStatus === IncrementStatus.READY_FOR_REVIEW) {
      // v0.28.63+: All tasks completed, awaiting user approval
      metadata.readyForReviewAt = new Date().toISOString();
      if (!this.suppressTransitionNotices) {
        this.logger.log(`📋 Increment ${incrementId} ready for review - run sw:done to close`);
      }
    } else if (newStatus === IncrementStatus.COMPLETED) {
      // v0.28.63+: User explicitly approved completion via sw:done
      metadata.approvedAt = new Date().toISOString();
    } else if (newStatus === IncrementStatus.ABANDONED) {
      metadata.abandonedReason = reason || 'No reason provided';
      metadata.abandonedAt = new Date().toISOString();
    }

    // **CRITICAL FIX (2025-11-20)**: Atomic transaction with rollback
    // Update spec.md FIRST, then metadata.json. If spec.md fails, no desync occurs.
    // This prevents the silent failure bug that caused increment 0047 desync.
    //
    // Previous bug: metadata.json updated, spec.md failed silently → desync
    // New behavior: spec.md fails → error thrown → metadata.json never written
    //
    // AC-US2-01: updateStatus() updates both metadata.json AND spec.md frontmatter
    // AC-US2-03: All status transitions update spec.md
    // SYNCHRONOUS call to ensure spec.md is updated before returning
    // This prevents race conditions and ensures data consistency

    try {
      // Step 1: Update spec.md (may throw if spec.md exists but has errors)
      this.updateSpecMdStatusSync(incrementId, newStatus, rootDir);

      // Step 2: Update metadata.json (only if spec.md succeeded)
      this.write(incrementId, metadata, rootDir);
    } catch (error) {
      // CRITICAL: spec.md update failed - prevent desync by NOT updating metadata.json
      this.logger.error(
        `CRITICAL: Failed to update status for ${incrementId} - aborting to prevent desync`,
        error
      );

      // Throw detailed error with fix instructions
      throw new MetadataError(
        `Cannot update increment status - spec.md sync failed.\n` +
          `\n` +
          `This prevents source-of-truth violations (CLAUDE.md Rule #7).\n` +
          `Both metadata.json AND spec.md must update atomically.\n` +
          `\n` +
          `Error: ${error instanceof Error ? error.message : String(error)}\n` +
          `\n` +
          `If this persists, check:\n` +
          `1. File permissions for .specweave/increments/${incrementId}/spec.md\n` +
          `2. YAML frontmatter syntax in spec.md\n` +
          `3. Disk space availability\n` +
          `\n` +
          `To check for desyncs, run: sw:sync-status`,
        incrementId,
        error instanceof Error ? error : undefined
      );
    }

    // **CRITICAL**: Update active increment state
    const activeManager = new ActiveIncrementManager(rootDir);

    if (newStatus === IncrementStatus.ACTIVE) {
      // Increment became active → set as active
      activeManager.setActive(incrementId);
    } else if (
      newStatus === IncrementStatus.COMPLETED ||
      newStatus === IncrementStatus.PLANNED ||
      newStatus === IncrementStatus.BACKLOG ||
      newStatus === IncrementStatus.PAUSED ||
      newStatus === IncrementStatus.ABANDONED
    ) {
      // Increment no longer active → smart update (find next active or clear)
      activeManager.smartUpdate();
    }

    // Record the status transition monotonically in ledger.jsonl when present.
    try {
      const incrementPath = this.getIncrementPath(incrementId, rootDir);
      appendStatusEvent(incrementPath, newStatus, reason, metadata.lastActivity);
    } catch {
      // Non-fatal if the increment folder is read-only or test-mocked.
    }

    // 3.0: a status change never touches an external tracker. Issues are
    // created, updated and closed only by `specweave sync push` (and by the
    // explicit close-on-complete settings `specweave complete` honours).

    return metadata;
  }

  /**
   * Update spec.md status synchronously (used by updateStatus)
   *
   * This is a private helper to avoid async/await in updateStatus() which would
   * break backward compatibility with callers expecting sync behavior.
   */
  private static updateSpecMdStatusSync(
    incrementId: string,
    status: IncrementStatus,
    rootDir?: string
  ): void {
    // Validate status is valid enum value
    if (!Object.values(IncrementStatus).includes(status)) {
      throw new MetadataError(
        `Invalid status value: "${status}". Must be one of: ${Object.values(IncrementStatus).join(', ')}`,
        incrementId
      );
    }

    // Build spec.md path
    const specPath = path.join(
      rootDir || resolveEffectiveRoot(),
      '.specweave',
      'increments',
      incrementId,
      'spec.md'
    );

    // Check if spec.md exists
    if (!fs.existsSync(specPath)) {
      // Spec doesn't exist - this is OK for legacy increments
      return;
    }

    // Read spec.md content (synchronously)
    const content = fs.readFileSync(specPath, 'utf-8');

    // 3.0 specs carry no frontmatter: metadata.json is the only status store.
    // Only specs that already mirror the status (created before 3.0) are kept
    // in step; never add a frontmatter block to a spec that has none.
    if (!/^---\r?\n/.test(content)) return;

    // Parse and update YAML frontmatter using gray-matter
    const parsed = matter(content);
    parsed.data.status = status;

    // Stringify updated content
    const updatedContent = matter.stringify(parsed.content, parsed.data);

    // Atomic write: temp file → rename (synchronously)
    const tempPath = `${specPath}.tmp`;
    fs.writeFileSync(tempPath, updatedContent, 'utf-8');
    fs.renameSync(tempPath, specPath);
  }

  /**
   * Refuse a status change on an increment whose status this CLI cannot
   * interpret: the transition would be judged against the stand-in and
   * overwrite what a newer SpecWeave recorded. Commands call this before
   * their first read(), so a refused command repairs nothing in the file.
   */
  static assertStatusKnown(incrementId: string, rootDir?: string): void {
    const unknownStatus = this.getUnrecognizedStatus(incrementId, rootDir);
    if (unknownStatus !== undefined) {
      throw new MetadataError(
        `Cannot change the status of ${incrementId}: its status '${unknownStatus}' is not known to this ` +
          `SpecWeave version. Update SpecWeave, then retry.`,
        incrementId
      );
    }
  }

  /**
   * The raw on-disk status when this CLI does not know it, else undefined.
   * A missing or unreadable file gives undefined: read() reports those.
   */
  static getUnrecognizedStatus(incrementId: string, rootDir?: string): string | undefined {
    try {
      return unrecognizedStatus(JSON.parse(fs.readFileSync(this.getMetadataPath(incrementId, rootDir), 'utf-8')));
    } catch {
      return undefined;
    }
  }

  /**
   * Update increment type
   */
  static updateType(incrementId: string, type: IncrementType): IncrementMetadata {
    const metadata = this.read(incrementId);
    metadata.type = type;
    metadata.lastActivity = new Date().toISOString();
    this.write(incrementId, metadata);
    return metadata;
  }

  /**
   * Touch increment (update lastActivity)
   */
  static touch(incrementId: string): IncrementMetadata {
    const metadata = this.read(incrementId);
    metadata.lastActivity = new Date().toISOString();
    this.write(incrementId, metadata);
    return metadata;
  }

  /**
   * Get all increments
   *
   * Uses resolveEffectiveRoot() to find umbrella root in multi-repo setups.
   */
  static getAll(): IncrementMetadata[] {
    const incrementsPath = path.join(resolveEffectiveRoot(), '.specweave', 'increments');

    if (!fs.existsSync(incrementsPath)) {
      return [];
    }

    const incrementFolders = fs.readdirSync(incrementsPath)
      .filter(name => {
        const folderPath = path.join(incrementsPath, name);
        return fs.statSync(folderPath).isDirectory() && !name.startsWith('_');
      });

    return incrementFolders
      .map(folder => {
        try {
          return this.read(folder);
        } catch (error) {
          // An increment that cannot be read must never vanish silently: before
          // 2.0 a metadata.json with an unrecognised status dropped out of every
          // total and the project read as "100% complete". Legacy statuses are
          // migrated in validateMetadataSchema; anything left here is corrupt
          // JSON or a missing folder, and the user has to know.
          this.logger.warn(
            `metadata(${folder}): excluded from status — ${error instanceof Error ? error.message : String(error)}`,
          );
          return null;
        }
      })
      .filter((m): m is IncrementMetadata => m !== null)
      .sort((a, b) => compareIncrementIds(a.id, b.id));
  }

  /**
   * Get increments by status
   */
  static getByStatus(status: IncrementStatus): IncrementMetadata[] {
    return this.getAll().filter(m => m.status === status);
  }

  /**
   * Get active increments (FAST: cache-first strategy)
   *
   * **PERFORMANCE UPGRADE**: Uses ActiveIncrementManager cache instead of scanning all increments
   * - Old: Scan 31 metadata files (~50ms)
   * - New: Read 1 cache file + 1-2 metadata files (~5ms) = **10x faster**
   *
   * Fallback to full scan if cache is stale or missing
   */
  static getActive(): IncrementMetadata[] {
    const activeManager = new ActiveIncrementManager();

    // FAST PATH: Read from cache
    const cachedIds = activeManager.getActive();

    if (cachedIds.length > 0) {
      // Validate cache is correct
      const isValid = activeManager.validate();

      if (isValid) {
        // Cache is good! Read only the cached increments
        return cachedIds
          .map(id => {
            try {
              return this.read(id);
            } catch (error) {
              // Stale cache entry, trigger rebuild
              activeManager.smartUpdate();
              return null;
            }
          })
          .filter((m): m is IncrementMetadata => m !== null)
          .sort((a, b) => compareIncrementIds(a.id, b.id));
      }
    }

    // SLOW PATH: Cache miss or invalid, scan all increments
    const allActive = this.getByStatus(IncrementStatus.ACTIVE);

    // Rebuild cache from scan results (DIRECTLY without calling smartUpdate to avoid circular dependency)
    if (allActive.length > 0) {
      // Sort by lastActivity (most recent first)
      const sorted = allActive.sort((a, b) => {
        const aTime = new Date(a.lastActivity).getTime();
        const bTime = new Date(b.lastActivity).getTime();
        return bTime - aTime; // Descending
      });

      // Take max 2 and write state directly
      const activeIds = sorted.slice(0, 2).map(m => m.id);
      const state = {
        ids: activeIds,
        lastUpdated: new Date().toISOString()
      };
      // Write state directly using private method (copy logic from ActiveIncrementManager.writeState)
      const stateFile = activeManager.getStateFilePath();
      const stateDir = path.dirname(stateFile);
      if (!fs.existsSync(stateDir)) {
        fs.mkdirSync(stateDir, { recursive: true });
      }
      const tempFile = `${stateFile}.tmp`;
      fs.writeFileSync(tempFile, JSON.stringify(state, null, 2), 'utf-8');
      fs.renameSync(tempFile, stateFile);
    } else {
      // No active increments, clear cache
      activeManager.clearActive();
    }

    return allActive;
  }

  /**
   * Get backlog increments
   */
  static getBacklog(): IncrementMetadata[] {
    return this.getByStatus(IncrementStatus.BACKLOG);
  }

  /**
   * Get paused increments
   */
  static getPaused(): IncrementMetadata[] {
    return this.getByStatus(IncrementStatus.PAUSED);
  }

  /**
   * Get completed increments
   */
  static getCompleted(): IncrementMetadata[] {
    return this.getByStatus(IncrementStatus.COMPLETED);
  }

  /**
   * Get abandoned increments
   */
  static getAbandoned(): IncrementMetadata[] {
    return this.getByStatus(IncrementStatus.ABANDONED);
  }

  /**
   * Get increments by type
   */
  static getByType(type: IncrementType): IncrementMetadata[] {
    return this.getAll().filter(m => m.type === type);
  }

  /**
   * Get stale increments (paused >7 days or active >30 days)
   */
  static getStale(): IncrementMetadata[] {
    return this.getAll().filter(m => isStale(m));
  }

  /**
   * Get increments that should be auto-abandoned (experiments inactive >14 days)
   */
  static getShouldAutoAbandon(): IncrementMetadata[] {
    return this.getAll().filter(m => shouldAutoAbandon(m));
  }

  /**
   * Get extended metadata with computed fields (progress, age, etc.)
   */
  static getExtended(incrementId: string): IncrementMetadataExtended {
    const metadata = this.read(incrementId);
    const extended: IncrementMetadataExtended = { ...metadata };

    // Calculate progress from tasks.md
    try {
      const tasksPath = path.join(this.getIncrementPath(incrementId), 'tasks.md');
      if (fs.existsSync(tasksPath)) {
        const tasksContent = fs.readFileSync(tasksPath, 'utf-8');

        // Count completed tasks: [x] or [X]
        const completedMatches = tasksContent.match(/\[x\]/gi);
        extended.completedTasks = completedMatches ? completedMatches.length : 0;

        // Count total tasks: [ ] or [x]
        const totalMatches = tasksContent.match(/\[ \]|\[x\]/gi);
        extended.totalTasks = totalMatches ? totalMatches.length : 0;

        // Calculate progress percentage
        if (extended.totalTasks > 0) {
          extended.progress = Math.round((extended.completedTasks / extended.totalTasks) * 100);
        }
      }
    } catch (error) {
      // Ignore errors reading tasks.md
    }

    // Calculate age in days
    const now = new Date();
    const createdDate = new Date(metadata.created);
    extended.ageInDays = Math.floor((now.getTime() - createdDate.getTime()) / (1000 * 60 * 60 * 24));

    // Calculate days paused
    if (metadata.status === IncrementStatus.PAUSED && metadata.pausedAt) {
      const pausedDate = new Date(metadata.pausedAt);
      extended.daysPaused = Math.floor((now.getTime() - pausedDate.getTime()) / (1000 * 60 * 60 * 24));
    }

    return extended;
  }

  /**
   * Validate and auto-correct metadata schema issues.
   *
   * Fixes:
   *  - id: short numeric IDs (e.g. "0399") expanded to full slug using folderName
   *  - type: non-standard aliases mapped to canonical enum values
   *  - created/createdAt: legacy field renamed
   *  - externalLinks: ensured to exist (defaults to {})
   *  - status/priority: sensible defaults applied
   *
   * @returns corrected metadata, whether any correction was made, and warnings
   */
  private static validateMetadataSchema(
    raw: any,
    folderName?: string
  ): SchemaValidationResult {
    const warnings: string[] = [];
    let corrected = false;
    let unknownStatus: string | undefined;
    const metadata = { ...raw };

    // --- id: expand short numeric-only IDs to full slug ---
    if (metadata.id && /^\d{3,}[A-Za-z]?$/.test(metadata.id) && folderName) {
      warnings.push(`Short ID '${metadata.id}' expanded to full slug '${folderName}'`);
      metadata.id = folderName;
      corrected = true;
    }

    // --- type: map non-standard aliases ---
    if (metadata.type) {
      const alias = TYPE_ALIAS_MAP[metadata.type as string];
      if (alias) {
        warnings.push(`Non-standard type '${metadata.type}' mapped to '${alias}'`);
        metadata.type = alias;
        corrected = true;
      } else if (!Object.values(IncrementType).includes(metadata.type as IncrementType)) {
        warnings.push(`Unknown type '${metadata.type}' — keeping as-is`);
      }
    }

    // --- createdAt → created ---
    if (!metadata.created && metadata.createdAt) {
      metadata.created = metadata.createdAt;
      delete metadata.createdAt;
      warnings.push(`Renamed legacy field 'createdAt' to 'created'`);
      corrected = true;
    } else if (metadata.createdAt) {
      // Both exist — drop the legacy one
      delete metadata.createdAt;
      corrected = true;
    }

    // --- updatedAt → updated (bonus, same pattern already in read()) ---
    if (metadata.updatedAt) {
      if (!metadata.updated) {
        metadata.updated = metadata.updatedAt;
      }
      delete metadata.updatedAt;
      corrected = true;
    }

    // --- externalLinks default (in-memory only; never dirty clean metadata.json on read) ---
    if (!metadata.externalLinks) {
      metadata.externalLinks = {};
    }

    // --- normalizeExternalLinks: copy legacy github → externalLinks.github ---
    const elGithub = metadata.externalLinks?.github;
    const hasNewGithubData = elGithub && elGithub.issues && Object.keys(elGithub.issues).length > 0;
    const oldGithub = metadata.github;
    const hasOldGithubData = oldGithub && Array.isArray(oldGithub.issues) && oldGithub.issues.length > 0;

    if (!hasNewGithubData && hasOldGithubData) {
      const issues: Record<string, { issueNumber: number; issueUrl: string; status: string }> = {};
      for (const issue of oldGithub.issues) {
        if (issue.userStory && issue.number) {
          issues[issue.userStory] = {
            issueNumber: issue.number,
            issueUrl: issue.url || '',
            status: 'active',
          };
        }
      }

      if (Object.keys(issues).length > 0) {
        metadata.externalLinks.github = {
          issues,
          ...(oldGithub.milestone != null ? { milestone: oldGithub.milestone } : {}),
          syncedAt: oldGithub.lastSync || new Date().toISOString(),
        };
        warnings.push('Copied legacy github data to externalLinks.github');
        corrected = true;
      }
    }

    // --- status: migrate statuses that never existed in the enum (e.g. 'superseded') ---
    {
      const migration = migrateLegacyStatus(metadata);
      if (migration.changed) {
        Object.assign(metadata, migration.metadata);
        if (migration.note) warnings.push(migration.note);
        corrected = true;
      } else if (
        typeof metadata.status === 'string' &&
        metadata.status.trim() !== '' &&
        !(Object.values(IncrementStatus) as string[]).includes(metadata.status)
      ) {
        // Not a known legacy spelling either. Keep the increment VISIBLE rather
        // than letting read() throw and getAll() drop it — a project with
        // pending work used to report "100% complete" because of exactly this.
        warnings.push(
          `Unrecognized status '${metadata.status}' — treated as '${UNKNOWN_STATUS_FALLBACK}' (2.0 statuses: ${Object.values(
            IncrementStatus,
          ).join(', ')})`,
        );
        // In memory only: `corrected` stays as it was, and write() puts the
        // original back if another repair does persist this object.
        unknownStatus = metadata.status;
        metadata.status = UNKNOWN_STATUS_FALLBACK;
      }
    }

    // --- sensible defaults ---
    if (!metadata.status || (typeof metadata.status === 'string' && metadata.status.trim() === '')) {
      metadata.status = IncrementStatus.PLANNED;
      warnings.push(`Missing 'status' — defaulted to '${IncrementStatus.PLANNED}'`);
      corrected = true;
    }

    if (!metadata.priority) {
      metadata.priority = 'medium';
    }

    if (!metadata.created) {
      metadata.created = new Date().toISOString();
      corrected = true;
    }

    if (!metadata.lastActivity) {
      metadata.lastActivity = metadata.updated || metadata.created;
      corrected = true;
    }

    // No testMode or coverageTarget default: test order and coverage are the
    // user's opt-in (config `testing.mode` / `testing.coverage`), never implied.

    if (!metadata.type) {
      metadata.type = IncrementType.FEATURE;
      warnings.push(`Missing 'type' — defaulted to '${IncrementType.FEATURE}'`);
      corrected = true;
    }

    return { metadata, corrected, warnings, unknownStatus };
  }

  /**
   * Validate metadata schema
   */
  static validate(metadata: IncrementMetadata): boolean {
    if (!metadata.id) {
      throw new Error('Metadata missing required field: id');
    }

    if (!metadata.status || !Object.values(IncrementStatus).includes(metadata.status)) {
      throw new Error(`Invalid status: ${metadata.status}`);
    }

    if (!metadata.type || !Object.values(IncrementType).includes(metadata.type)) {
      throw new Error(`Invalid type: ${metadata.type}`);
    }

    if (!metadata.created) {
      throw new Error('Metadata missing required field: created');
    }

    if (!metadata.lastActivity) {
      throw new Error('Metadata missing required field: lastActivity');
    }

    return true;
  }

  /**
   * Check if status transition is allowed
   */
  static canTransition(from: IncrementStatus, to: IncrementStatus): boolean {
    return isValidTransition(from, to);
  }

  /**
   * Get human-readable status transition error message
   */
  static getTransitionError(from: IncrementStatus, to: IncrementStatus): string {
    if (from === IncrementStatus.COMPLETED) {
      return `Cannot transition from completed state. Increment is already complete.`;
    }

    if (to === IncrementStatus.PAUSED && from === IncrementStatus.ABANDONED) {
      return `Cannot pause an abandoned increment. Resume it first with: specweave resume <id>`;
    }

    if (to === IncrementStatus.COMPLETED && from === IncrementStatus.ABANDONED) {
      return `Cannot complete an abandoned increment. Resume it first with: specweave resume <id>`;
    }

    return `Invalid transition: ${from} → ${to}`;
  }

  // ==========================================================================
  // Sync Target Methods (v1.0.31+ - ADR-0211)
  // ==========================================================================

  /**
   * Set the external tool sync target for an increment
   *
   * This explicitly specifies which sync profile the increment uses.
   * The sync target provides audit trail and deterministic sync behavior.
   *
   * @param incrementId - Increment ID
   * @param syncTarget - Sync target configuration
   * @param rootDir - Optional root directory
   * @returns Updated metadata
   *
   * @example
   * ```typescript
   * MetadataManager.setSyncTarget('0142-feature', {
   *   profileId: 'github-frontend',
   *   provider: 'github',
   *   derivedFrom: 'project-mapping',
   *   setAt: new Date().toISOString(),
   *   sourceProjectId: 'frontend-app'
   * });
   * ```
   */
  static setSyncTarget(
    incrementId: string,
    syncTarget: SyncTarget,
    rootDir?: string
  ): IncrementMetadataV2 {
    const metadata = this.read(incrementId, rootDir) as IncrementMetadataV2;
    metadata.syncTarget = syncTarget;
    metadata.lastActivity = new Date().toISOString();
    this.write(incrementId, metadata, rootDir);

    this.logger.debug(`Set sync target for ${incrementId}: ${syncTarget.profileId} (${syncTarget.provider})`);
    return metadata;
  }

  /**
   * Get the sync target for an increment
   *
   * @param incrementId - Increment ID
   * @param rootDir - Optional root directory
   * @returns Sync target or undefined if not set
   */
  static getSyncTarget(incrementId: string, rootDir?: string): SyncTarget | undefined {
    const metadata = this.read(incrementId, rootDir) as IncrementMetadataV2;
    return metadata.syncTarget;
  }

  /**
   * Clear the sync target for an increment
   *
   * Use this when the external tool configuration changes and
   * the increment needs to be re-resolved.
   *
   * @param incrementId - Increment ID
   * @param rootDir - Optional root directory
   * @returns Updated metadata
   */
  static clearSyncTarget(incrementId: string, rootDir?: string): IncrementMetadataV2 {
    const metadata = this.read(incrementId, rootDir) as IncrementMetadataV2;
    delete metadata.syncTarget;
    metadata.lastActivity = new Date().toISOString();
    this.write(incrementId, metadata, rootDir);

    this.logger.debug(`Cleared sync target for ${incrementId}`);
    return metadata;
  }

  /**
   * Check if increment has a sync target configured
   *
   * @param incrementId - Increment ID
   * @param rootDir - Optional root directory
   * @returns true if sync target is set
   */
  static hasSyncTarget(incrementId: string, rootDir?: string): boolean {
    const metadata = this.read(incrementId, rootDir) as IncrementMetadataV2;
    return !!metadata.syncTarget;
  }

  /**
   * Add a pull request reference to an increment (v1.0.437+)
   *
   * Appends a PrRef to the prRefs array. Deduplicates by repoSlug
   * (or by branch name for single-repo increments without repoSlug).
   *
   * @param incrementId - Increment ID
   * @param ref - Pull request reference to add
   * @param rootDir - Optional root directory
   * @returns Updated metadata
   */
  static addPrRef(
    incrementId: string,
    ref: PrRef,
    rootDir?: string
  ): IncrementMetadataV2 {
    const metadata = this.read(incrementId, rootDir) as IncrementMetadataV2;
    const existing = metadata.prRefs || [];

    // Deduplicate by repoSlug (multi-repo) or branch (single-repo)
    const key = ref.repoSlug || ref.branch;
    const filtered = existing.filter(r => (r.repoSlug || r.branch) !== key);
    metadata.prRefs = [...filtered, ref];
    metadata.lastActivity = new Date().toISOString();
    this.write(incrementId, metadata, rootDir);

    this.logger.debug(`Added PR ref for ${incrementId}: ${ref.branch} → ${ref.prUrl || '(no URL yet)'}`);
    return metadata;
  }

  /**
   * Get pull request references for an increment
   *
   * @param incrementId - Increment ID
   * @param rootDir - Optional root directory
   * @returns Array of PR refs, or empty array if none
   */
  static getPrRefs(incrementId: string, rootDir?: string): PrRef[] {
    const metadata = this.read(incrementId, rootDir) as IncrementMetadataV2;
    return metadata.prRefs || [];
  }

  /**
   * Get all increments with a specific sync provider
   *
   * Useful for bulk operations on all GitHub/JIRA/ADO synced increments.
   *
   * @param provider - Provider type ('github', 'jira', 'ado')
   * @returns Array of increments with that provider configured
   */
  static getByProvider(provider: 'github' | 'jira' | 'ado'): IncrementMetadataV2[] {
    return (this.getAll() as IncrementMetadataV2[]).filter(
      m => m.syncTarget?.provider === provider
    );
  }

  /**
   * Get all increments with a specific sync profile
   *
   * @param profileId - Profile ID from config.sync.profiles
   * @returns Array of increments using that profile
   */
  static getByProfile(profileId: string): IncrementMetadataV2[] {
    return (this.getAll() as IncrementMetadataV2[]).filter(
      m => m.syncTarget?.profileId === profileId
    );
  }
}
