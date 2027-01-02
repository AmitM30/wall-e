/**
 * Which version of the game this is, so that a parent can tell what a device has loaded.
 * It sets itself: 0.8 is the eighth commit on `main`, and every merged pull request is one commit.
 */

export interface Release {
  /** Commits on `main` up to this one. */
  commits: number;
  /** The day it was merged, as "2027-01-02". */
  day: string;
}

/** vite.config.ts fills this in. Null in every build but the one that is deployed. */
declare const __RELEASE__: Release | null;

/** Not left to the browser: some write "Sept". */
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "Version 0.8 · 2 Jan 2027", or "Version dev". */
export function versionText(release: Release | null): string {
  if (!release) return 'Version dev';
  const [year, month, day] = release.day.split('-').map(Number);
  return `Version 0.${release.commits} · ${day} ${MONTHS[month - 1]} ${year}`;
}

export const VERSION = versionText(__RELEASE__);

/** For the foot of a page: the date is quieter than the number. */
export const VERSION_HTML = VERSION.replace(/ · .+/, '<small>$&</small>');
