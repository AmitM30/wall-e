/** Small helpers for the plain HTML screens. */

export function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

/** "today at 14:05", or "Monday 28 Dec at 14:05", in the reader's own format. */
export function whenText(ts: number, now = Date.now()): string {
  const at = new Date(ts);
  const time = at.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  const isToday = at.toDateString() === new Date(now).toDateString();
  const day = isToday ? 'today' : at.toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'short' });
  return `${day} at ${time}`;
}
