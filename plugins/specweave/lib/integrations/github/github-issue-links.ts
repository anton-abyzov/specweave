import { existsSync } from 'fs';
import { readFile } from 'fs/promises';
import * as path from 'path';

interface ParsedUSIssueLink {
  issueNumber: number;
  issueUrl: string;
}

/** Read both issue maps next to the spec. External links override legacy entries. */
export async function parseIssueLinks(specPath: string): Promise<Record<string, ParsedUSIssueLink>> {
  const links: Record<string, ParsedUSIssueLink> = {};

  try {
    const metadataPath = path.join(path.dirname(specPath), 'metadata.json');
    if (!existsSync(metadataPath)) return links;

    const raw = await readFile(metadataPath, 'utf-8');
    const metadata = JSON.parse(raw);

    if (metadata.github?.issues && Array.isArray(metadata.github.issues)) {
      for (const entry of metadata.github.issues) {
        if (entry.userStory && entry.number) {
          links[entry.userStory] = {
            issueNumber: entry.number,
            issueUrl: entry.url || '',
          };
        }
      }
    }

    if (metadata.externalLinks?.github?.issues) {
      const issues = metadata.externalLinks.github.issues;
      for (const [usId, data] of Object.entries(issues)) {
        const issueData = data as { issueNumber?: number; issueUrl?: string };
        if (issueData.issueNumber) {
          links[usId] = {
            issueNumber: issueData.issueNumber,
            issueUrl: issueData.issueUrl || '',
          };
        }
      }
    }
  } catch {
    // Keep any links already read if a later entry is malformed.
  }

  return links;
}
