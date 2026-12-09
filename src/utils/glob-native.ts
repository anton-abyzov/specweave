import { glob as globImpl, type GlobOptionsWithFileTypesUnset } from 'glob';

export function glob(pattern: string, options?: GlobOptionsWithFileTypesUnset): Promise<string[]> {
  if (process.platform === 'win32') {
    // Glob treats backslashes as escapes unless Windows path handling is enabled.
    return globImpl(pattern, { ...options, windowsPathsNoEscape: true });
  }

  return options ? globImpl(pattern, options) : globImpl(pattern);
}
