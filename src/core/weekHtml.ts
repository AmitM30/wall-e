/** The "this week, by game" table, the same on the parent page and the progress page. */
import { escapeHtml } from './html';
import { gameWeek, type PlayedAttempt } from './week';

/** Nothing at all when the attempts do not say which game they were. */
export function weekHtml(heading: string, attempts: PlayedAttempt[], now: number): string {
  const week = gameWeek(attempts, now);
  if (!week) return '';
  const table =
    week.rows.length > 0
      ? `<table class="by-game">
        <thead><tr><th>Game</th><th>Days</th><th>Minutes</th><th>Tried</th></tr></thead>
        <tbody>${week.rows
          .map(
            (r) =>
              `<tr><td>${escapeHtml(r.title)}</td><td>${r.days}</td><td>${r.minutes || 'under 1'}</td><td>${r.tried}</td></tr>`,
          )
          .join('')}</tbody>
      </table>`
      : '';
  const rest =
    week.notPlayed.length > 0 ? `<p class="not-played">Not played this week: ${escapeHtml(week.notPlayed.join(', '))}.</p>` : '';
  return `<h3>${escapeHtml(heading)}</h3>${table}${rest}`;
}
