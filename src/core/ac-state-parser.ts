import type { ACState } from './ac-checkbox-formatter.js';

export function parseUSIdParts(usId: string): { prefix?: string; num: number } {
  const compoundMatch = usId.match(/^US-([A-Z]+)-(\d+)$/);
  if (compoundMatch) {
    return { prefix: compoundMatch[1], num: parseInt(compoundMatch[2], 10) };
  }
  const simpleMatch = usId.match(/^US-(\d+)$/);
  if (simpleMatch) {
    return { num: parseInt(simpleMatch[1], 10) };
  }
  // Legacy IDs can use a different prefix but still end with a story number.
  const fallback = usId.match(/(\d+)$/);
  return { num: fallback ? parseInt(fallback[1], 10) : 0 };
}

/** US-001 maps to AC-US1- and US-SPE-001 to AC-SPE-US1-. */
export function buildACPrefix(usId: string): string {
  const { prefix, num } = parseUSIdParts(usId);
  if (prefix) {
    return `AC-${prefix}-US${num}-`;
  }
  return `AC-US${num}-`;
}

export function parseACStatesForUS(content: string, usId: string): ACState[] {
  const states: ACState[] = [];
  const acPrefix = buildACPrefix(usId);
  const escapedPrefix = acPrefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

  // Support both bold (**AC-...**:) and plain (AC-...:) formats
  const acPattern = new RegExp(
    `- \\[([ x])\\] (?:\\*\\*)?${escapedPrefix}(\\d+)(?:\\*\\*)?:\\s*(.+)`,
    'g',
  );

  let match;
  while ((match = acPattern.exec(content)) !== null) {
    states.push({
      id: `${acPrefix}${match[2]}`,
      description: match[3].trim(),
      completed: match[1] === 'x',
    });
  }

  return states;
}
