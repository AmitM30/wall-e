import { masteryPct } from '../core/elo';
import { recentAccuracy } from '../core/progress';
import { saveSettings, settings } from '../core/settings';
import { SKILLS } from '../core/skills';
import { store } from '../core/store';

/**
 * Parent page: a plain HTML overlay behind a small maths gate.
 * Shows mastery per skill, and offers backup, switches and reset.
 */

const el = (): HTMLElement => document.getElementById('parent') as HTMLElement;

export function openParent(onClose: () => void): void {
  const root = el();
  root.hidden = false;
  const a = 12 + Math.floor(Math.random() * 8);
  const b = 3 + Math.floor(Math.random() * 6);
  root.innerHTML = `
    <div class="wrap">
      <h1>For grown-ups</h1>
      <p>What is ${a} &times; ${b}?</p>
      <div class="row">
        <input id="gate" inputmode="numeric" autocomplete="off" aria-label="Answer" />
        <button class="primary" id="go">Open</button>
        <button id="back">Back to the game</button>
      </div>
      <p class="err" id="err" aria-live="polite"></p>
    </div>`;
  const close = () => {
    root.hidden = true;
    root.innerHTML = '';
    onClose();
  };
  const input = root.querySelector<HTMLInputElement>('#gate')!;
  const err = root.querySelector<HTMLElement>('#err')!;
  const go = () => {
    if (Number(input.value.trim()) === a * b) void render(close);
    else err.textContent = 'Not quite. Try again.';
  };
  root.querySelector('#go')!.addEventListener('click', go);
  input.addEventListener('keydown', (e) => {
    err.textContent = '';
    if (e.key === 'Enter') go();
  });
  root.querySelector('#back')!.addEventListener('click', close);
}

async function render(close: () => void): Promise<void> {
  const root = el();
  const states = await store.allSkills();
  const attempts = await store.allAttempts();
  const missions = await store.get<number[]>('lander.completed', []);
  const rows = SKILLS.map((skill) => {
    const s = states.find((x) => x.skillId === skill.id);
    const pct = s ? (s.state === 'mastered' ? 100 : masteryPct(s.theta, skill.startTheta, skill.masteryTheta)) : 0;
    const acc = s && s.recent.length ? `${Math.round(recentAccuracy(s) * 100)}%` : '-';
    const state = s ? s.state : 'not started';
    const struggling = s && s.recent.length >= 6 && recentAccuracy(s) < 0.5;
    return `<tr>
      <td>${skill.name}<br /><small style="color:#9aa3c7">${skill.ncert}</small></td>
      <td><div class="bar"><i style="width:${pct}%"></i></div></td>
      <td>${acc}</td>
      <td>${s?.attempts ?? 0}</td>
      <td>${struggling ? 'needs help' : state}</td>
    </tr>`;
  }).join('');

  const days = new Set(attempts.map((a) => new Date(a.ts).toDateString())).size;

  root.innerHTML = `
    <div class="wrap">
      <h1>Progress</h1>
      <p>${attempts.length} tries logged over ${days} day${days === 1 ? '' : 's'}.
         Lander missions completed: ${missions.length ? [...missions].sort().join(', ') : 'none yet'}.</p>
      <table>
        <thead><tr><th>Skill</th><th>Mastery</th><th>Last 10</th><th>First tries</th><th>State</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
      <p>Mastery needs 8 of the last 10 first tries right, at a hard enough level.
         Only first tries count, so guessing does not move the meter.</p>

      <h2>Backup</h2>
      <p>Progress lives on this device. Export a copy now and then.</p>
      <div class="row">
        <button class="primary" id="export">Export progress (.json)</button>
      </div>

      <h2>Switches</h2>
      <div class="row">
        <button id="sound">Sound: ${settings.sound ? 'on' : 'off'}</button>
        <button id="voice">Voice: ${settings.voice ? 'on' : 'off'}</button>
      </div>

      <h2>Reset</h2>
      <div class="row">
        <button id="reset">Erase all progress</button>
        <span class="err" id="err" aria-live="polite"></span>
      </div>

      <div class="row" style="margin-top:32px">
        <button class="primary" id="back">Back to the game</button>
      </div>
    </div>`;

  root.querySelector('#back')!.addEventListener('click', close);
  root.querySelector('#export')!.addEventListener('click', async () => {
    const data = JSON.stringify(await store.exportAll(), null, 2);
    const url = URL.createObjectURL(new Blob([data], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `space-block-progress-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  });
  root.querySelector('#sound')!.addEventListener('click', () => {
    settings.sound = !settings.sound;
    saveSettings();
    void render(close);
  });
  root.querySelector('#voice')!.addEventListener('click', () => {
    settings.voice = !settings.voice;
    saveSettings();
    void render(close);
  });
  let armed = false;
  root.querySelector('#reset')!.addEventListener('click', async () => {
    const err = root.querySelector<HTMLElement>('#err')!;
    if (!armed) {
      armed = true;
      err.textContent = 'Tap again to erase everything. This cannot be undone.';
      return;
    }
    await store.resetAll();
    void render(close);
  });
}
