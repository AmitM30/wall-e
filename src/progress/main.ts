import { avatarSvg } from '../core/avatars';
import { escapeHtml, whenText } from '../core/html';
import { ideasHtml } from '../core/ideasHtml';
import { minutesPerDay } from '../core/minutes';
import { stateLabel } from '../core/progress';
import { forgetCode, saveCode, savedCode } from '../core/savedCode';
import { SKILLS } from '../core/skills';
import { rankFor, totalStars } from '../core/stars';
import { fetchProgress } from '../core/sync';
import { formatCode, isFamilyCode, normaliseCode, type ProgressResponse, type WireProfile } from '../core/syncContract';
import { VERSION_HTML } from '../core/version';
import { weekHtml } from '../core/weekHtml';

/**
 * Progress page: how every child in the family is doing, on any device with a
 * browser. It only reads, and the family code is all it needs.
 */

const byId = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
const form = byId<HTMLFormElement>('ask');
const input = byId<HTMLInputElement>('code');
const open = byId<HTMLButtonElement>('open');
const msg = byId('msg');
const children = byId('children');
const more = byId('more');

function say(text: string, isError = false): void {
  msg.textContent = text;
  msg.classList.toggle('err', isError);
}

function ask(problem = ''): void {
  children.innerHTML = '';
  more.hidden = true;
  form.hidden = false;
  say(problem, true);
}

async function show(raw: string): Promise<void> {
  const code = normaliseCode(raw);
  if (!isFamilyCode(code)) {
    ask('A family code has 8 letters and numbers, like ABCD-EFGH. Check it and try again.');
    return;
  }
  open.disabled = true;
  say('One moment...');
  try {
    const family = await fetchProgress(code);
    if (!family) {
      ask('No family has that code. Check it and try again.');
      return;
    }
    const now = Date.now();
    // A player joined into another is the same child, and all they earned is there.
    const players = family.profiles.filter((p) => !p.mergedInto);
    children.innerHTML = players.map((p) => childHtml(p, family, now)).join('');
    saveCode(code);
    form.hidden = true;
    more.hidden = false;
    say(
      players.length > 0
        ? 'New results arrive when a child finishes a level with the internet on.'
        : 'No players yet. Make one in the game and it will show here.',
    );
  } catch {
    ask('We could not get the progress. Check the internet connection and try again.');
  } finally {
    open.disabled = false;
  }
}

function childHtml(p: WireProfile, family: ProgressResponse, now: number): string {
  const stars = totalStars(family.stars[p.id] ?? {});
  const attempts = family.attempts.filter((a) => a.childId === p.id);
  const skills = family.skills.filter((s) => s.childId === p.id && s.attempts > 0);
  const lastPlayed = Math.max(0, ...attempts.map((a) => a.ts), ...skills.map((s) => s.lastSeen));
  const week = minutesPerDay(attempts, now);
  // Ten minutes fills at least the whole height, so one short go does not look like a long day.
  const top = Math.max(10, ...week.map((d) => d.minutes));
  return `
    <article>
      <header>
        ${avatarSvg(p.avatar, 72)}
        <div>
          <h2>${escapeHtml(p.tag)}</h2>
          <p>Age ${escapeHtml(String(p.age))}, ${rankFor(stars).name}, ${stars} star${stars === 1 ? '' : 's'}</p>
        </div>
      </header>
      <p>${lastPlayed ? `Last played ${whenText(lastPlayed, now)}.` : 'No games played yet.'}</p>
      <h3>Minutes each day</h3>
      <ol class="week">
        ${week
          .map(
            (d, i) => `<li>
          <b>${d.minutes}</b>
          <span class="col"><i style="height:${(d.minutes / top) * 100}%"></i></span>
          <span>${i === week.length - 1 ? 'Today' : new Date(d.day).toLocaleDateString([], { weekday: 'short' })}</span>
        </li>`,
          )
          .join('')}
      </ol>
      ${lastPlayed ? weekHtml(attempts, now) : ''}
      ${ideasHtml(family.stars[p.id] ?? {})}
      ${
        skills.length > 0
          ? `<h3>Skills</h3>
      <ul class="skills">
        ${skills
          .map(
            (s) =>
              // A newer game may send a skill this page has not heard of yet.
              `<li>${escapeHtml(SKILLS.find((k) => k.id === s.skillId)?.name ?? s.skillId)} <b>${escapeHtml(stateLabel(s))}</b></li>`,
          )
          .join('')}
      </ul>`
          : ''
      }
    </article>`;
}

form.addEventListener('submit', (e) => {
  e.preventDefault();
  void show(input.value);
});
input.addEventListener('input', () => say(''));
byId('change').addEventListener('click', () => {
  forgetCode();
  input.value = '';
  ask();
  input.focus();
});

byId('version').innerHTML = VERSION_HTML;

const saved = savedCode();
if (saved) {
  input.value = formatCode(saved);
  void show(saved);
} else {
  ask();
}
