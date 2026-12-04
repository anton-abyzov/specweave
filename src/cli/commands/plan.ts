import { planIncrement } from '../../core/increment/status-commands.js';

/**
 * CLI command to move a zero-work increment (`active`, `paused`, or `backlog`)
 * back to `planned`. Refuses if `ledger.jsonl` has any task work events.
 *
 * @param incrementId - Increment ID, bare (`0007`) or full (`0007-name`)
 */
export async function planCommand(incrementId: string, options: { reason?: string } = {}): Promise<void> {
  await planIncrement({ incrementId, reason: options.reason });
}
