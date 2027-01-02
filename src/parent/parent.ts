import { avatarSvg } from '../core/avatars';
import { CATALOG } from '../core/catalog';
import { masteryPct } from '../core/elo';
import { gamesForEach, openNow } from '../core/gameGate';
import { escapeHtml, whenText } from '../core/html';
import { ideasHtml } from '../core/ideasHtml';
import { newVersionReady } from '../core/newVersion';
import { listProfiles } from '../core/profiles';
import { recentAccuracy, stateLabel } from '../core/progress';
import { saveSettings, settings } from '../core/settings';
import { forgetCode } from '../core/savedCode';
import { SKILLS } from '../core/skills';
import { PLACES, familyStars, getStars, rankFor, totalStars, type Building } from '../core/stars';
import { TREAT_MAX, getTreats, markGiven, setTreat, treatState } from '../core/treats';
import { store } from '../core/store';
import {
  deleteOnlineCopy,
  familyCode,
  joinFamily,
  lastSyncAt,
  makeFamilyCode,
  syncNow,
  type DeleteResult,
  type LinkResult,
} from '../core/sync';
import { formatCode } from '../core/syncContract';
import { VERSION_HTML } from '../core/version';
import { weekHtml } from '../core/weekHtml';
import { confirmBox } from './confirmBox';
import { joinHtml, wireJoin, type Player } from './joinSection';
import { openProfileForm } from './profileForm';

/**
 * Parent page: a plain HTML overlay behind a small maths gate.
 * Shows mastery per skill and the version, and offers editing and joining players, the family code, backup, switches and reset.
 */

const el = (): HTMLElement => document.getElementById('parent') as HTMLElement;

export function openParent(onClose: () => void): void {
  const root = el();
  root.hidden = false;
  // The newest players should be there by the time the sum is solved. Nothing redraws when they arrive.
  void syncNow();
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

/** `news` says what the parent's last tap did, and the page opens where it is written. */
async function render(close: () => void, news = ''): Promise<void> {
  const root = el();
  const code = await familyCode();
  const syncedAt = await lastSyncAt();
  const states = await store.allSkills();
  const attempts = await store.allAttempts();
  const profiles = await listProfiles();
  const family = await familyStars();
  const sections: string[] = [];
  const players: Player[] = [];
  const gates = await gamesForEach(profiles.map((p) => p.id));
  for (const [i, p] of profiles.entries()) {
    const stars = await getStars(p.id);
    const total = totalStars(stars);
    players.push({ ...p, stars: total });
    const mine = attempts.filter((a) => a.childId === p.id);
    const rows = SKILLS.map((skill) => {
      const s = states.find((x) => x.skillId === skill.id && x.childId === p.id);
      if (!s) return '';
      const pct = s.state === 'mastered' ? 100 : masteryPct(s.theta, skill.startTheta, skill.masteryTheta);
      const acc = s.recent.length ? `${Math.round(recentAccuracy(s) * 100)}%` : '-';
      return `<tr>
        <td>${skill.name}<br /><small style="color:#9aa3c7">${skill.ncert}</small></td>
        <td><div class="bar"><i style="width:${pct}%"></i></div></td>
        <td>${acc}</td>
        <td>${s.attempts}</td>
        <td>${stateLabel(s)}</td>
      </tr>`;
    }).join('');
    const playedDays = new Set(mine.map((a) => new Date(a.ts).toDateString())).size;
    const wrapped = CATALOG.filter((g) => !gates[i].open.has(g.id))
      .map(
        (g) => `<div class="row wrapped-game"><span>${g.title} is still wrapped.</span>
          <button class="open-now" data-child="${escapeHtml(p.id)}" data-game="${g.id}"
                  aria-label="Open ${g.title} now for ${escapeHtml(p.tag)}">Open now</button></div>`,
      )
      .join('');
    sections.push(`
      <div class="player">
        ${avatarSvg(p.avatar, 48)}
        <h2>${escapeHtml(p.tag)} <small>age ${p.age}, ${rankFor(total).name}, ${total} stars, played on ${playedDays} day${playedDays === 1 ? '' : 's'}</small></h2>
        <button class="edit" data-id="${escapeHtml(p.id)}" aria-label="Edit ${escapeHtml(p.tag)}">Edit</button>
      </div>
      ${
        rows
          ? `<table>
        <thead><tr><th>Skill</th><th>Mastery</th><th>Last 10</th><th>First tries</th><th>State</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>`
          : '<p>No games played yet.</p>'
      }
      ${rows || mine.length > 0 ? weekHtml(mine, Date.now(), true) : ''}
      ${ideasHtml(stars)}
      ${wrapped}`);
  }

  const treats = await getTreats();
  const treatRow = (b: Building) => {
    const state = treatState(treats[b.id], b.stars, family);
    const label =
      state === 'ready'
        ? `<button class="give" data-id="${b.id}" data-given="1">Earned: mark as given</button>`
        : state === 'given'
          ? `given <button class="give" data-id="${b.id}" data-given="0">undo</button>`
          : state === 'wrapped'
            ? 'wrapped'
            : '-';
    return `<tr>
      <td>${b.name}</td>
      <td>${b.stars}</td>
      <td><input class="treat" data-id="${b.id}" maxlength="${TREAT_MAX}" value="${escapeHtml(treats[b.id]?.text ?? '')}"
                 placeholder="No treat" aria-label="Treat for ${b.name}" /></td>
      <td>${label}</td>
    </tr>`;
  };
  const treatRows = PLACES.map(
    (place) => `<tr><th class="place" colspan="4">${place.name}</th></tr>${place.buildings.map(treatRow).join('')}`,
  ).join('');

  const days = new Set(attempts.map((a) => new Date(a.ts).toDateString())).size;

  // "Edit" was tapped while this was being read, as when leaving a treat's box redraws the page.
  if (root.querySelector('#tag')) return;
  root.innerHTML = `
    <div class="wrap">
      <h1>Progress</h1>
      <p>${profiles.length} player${profiles.length === 1 ? '' : 's'}, ${family} family stars,
         ${attempts.length} tries logged over ${days} day${days === 1 ? '' : 's'}.</p>
      ${sections.join('')}
      <p>A new game opens the day after a child has two thirds of the stars of the one before.
         "Open now" opens one on this device at once.</p>
      <p>Mastery needs at least 6 first tries, 4 out of 5 of the latest right, at a hard enough level.
         Only first tries count, so guessing does not move the meter.</p>

      <h2>Family treats</h2>
      <p>Write a treat for any building, such as "pizza night". The children see a wrapped
         gift until the family's stars reach it. Stars come only from learning, and the whole family
         earns them together. Leave a box empty for no treat.</p>
      <table>
        <thead><tr><th>Building</th><th>Family stars</th><th>Treat</th><th>State</th></tr></thead>
        <tbody>${treatRows}</tbody>
      </table>

      <h2>Family code</h2>
      ${code ? linkedHtml(code, syncedAt) : unlinkedHtml(profiles.length > 0)}
      <p class="msg" id="family-msg" aria-live="polite"></p>
      ${joinHtml(players)}

      <h2>Backup</h2>
      <p>${
        code
          ? 'Progress lives on this device, and online under your family code. You can also keep a copy as a file. The file does not contain the code.'
          : 'Progress lives on this device. Export a copy now and then.'
      }</p>
      <div class="row">
        <button class="primary" id="export">Export progress (.json)</button>
      </div>

      <h2>Switches</h2>
      <div class="row">
        <button id="sound">Sound: ${settings.sound ? 'on' : 'off'}</button>
        <button id="voice">Voice: ${settings.voice ? 'on' : 'off'}</button>
      </div>

      <h2>Reset</h2>
      ${
        code
          ? `<p>This clears this device only and unlinks it. The family's copy online stays.
         Write the family code down first: you need it to get back in. To remove the online copy too,
         first use "Delete the online copy" under Family code.</p>`
          : ''
      }
      <div class="row">
        <button id="reset">Erase all progress</button>
        <span class="err" id="err" aria-live="polite"></span>
      </div>

      <div class="row" style="margin-top:32px">
        <button class="primary" id="back">Back to the game</button>
      </div>

      <p class="version">${VERSION_HTML}</p>
      <p id="new-version" aria-live="polite"></p>
    </div>`;

  const newVersion = root.querySelector<HTMLElement>('#new-version')!;
  void newVersionReady.then(() => (newVersion.textContent = 'A new version is ready. Close the app and open it again.'));
  const msg = root.querySelector<HTMLElement>('#family-msg')!;
  msg.textContent = news;
  wireFamily(close, msg);
  wireJoin(root, players, (joined) => void render(close, joined));
  if (news) {
    // Two players with one tag, as after linking, is what the parent should see next: right under the news.
    const ask = root.querySelector('#join.ask');
    if (ask) ask.scrollIntoView({ block: 'end' });
    else msg.scrollIntoView({ block: 'center' });
  }
  root.querySelectorAll<HTMLButtonElement>('button.edit').forEach((b) =>
    b.addEventListener('click', async () => {
      const place = root.scrollTop;
      await openProfileForm(true, profiles.find((p) => p.id === b.dataset.id));
      root.hidden = false;
      await render(close);
      root.scrollTop = place;
    }),
  );
  root.querySelectorAll<HTMLButtonElement>('button.open-now').forEach((b) =>
    b.addEventListener('click', async () => {
      const place = root.scrollTop;
      await openNow(b.dataset.child!, b.dataset.game!);
      await render(close);
      root.scrollTop = place;
    }),
  );
  root.querySelectorAll<HTMLInputElement>('input.treat').forEach((input) =>
    input.addEventListener('change', async () => {
      await setTreat(input.dataset.id!, input.value);
      void render(close);
    }),
  );
  root.querySelectorAll<HTMLButtonElement>('button.give').forEach((b) =>
    b.addEventListener('click', async () => {
      await markGiven(b.dataset.id!, b.dataset.given === '1');
      void render(close);
    }),
  );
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
      err.textContent = code
        ? 'Tap again to erase everything on this device.'
        : 'Tap again to erase everything. This cannot be undone.';
      return;
    }
    await store.resetAll();
    forgetCode();
    void render(close);
  });
}

function unlinkedHtml(hasPlayers: boolean): string {
  return `
      <p>One code links your devices: each child's tag, age and progress, and the family treats,
         are kept online, so they can carry on anywhere and you can look in from your phone.</p>
      <div class="row">
        <button class="primary" id="family-make">Make a family code</button>
      </div>
      <label for="family-input">Made a code on another device?</label>
      <div class="row">
        <input id="family-input" placeholder="ABCD-EFGH" autocomplete="off" autocapitalize="characters" spellcheck="false" />
        <button id="family-join">Use this code</button>
      </div>
      ${
        hasPlayers
          ? '<p>Players on both devices are kept. If a child has a player on each, you can join the two into one afterwards.</p>'
          : ''
      }`;
}

function linkedHtml(code: string, syncedAt: number | null): string {
  const page = new URL('progress.html', document.baseURI);
  return `
      <p class="code" id="family-code">${formatCode(code)}</p>
      <p>Type this code on another device to play there too. Anyone who has it can see,
         change and delete this progress, so keep it in the family.</p>
      <p>See how they are doing from any phone:
         <a href="${escapeHtml(page.href)}" target="_blank" rel="noopener">${escapeHtml(page.host + page.pathname)}</a></p>
      <p>${syncedAt ? `Last synced ${whenText(syncedAt)}.` : 'Not synced yet. It will try again when a child plays.'}</p>
      <div class="row">
        <button id="family-delete">Delete the online copy</button>
      </div>`;
}

const FAMILY_WORDS: Record<LinkResult, string> = {
  ok: 'This device is linked.',
  'bad-code': 'A family code has 8 letters and numbers, like ABCD-EFGH. Check it and try again.',
  unknown: 'No family has that code. Check it and try again.',
  unreachable: 'We could not get through. Check the internet connection and try again.',
};

const DELETE_WORDS: Record<DeleteResult, string> = {
  ok: 'The online copy is deleted and this device is no longer linked. All progress is still on this device.',
  unreachable: 'We could not get through, so nothing was deleted. Check the internet connection and try again.',
  unsure: 'The connection was lost, so the online copy may still be there. Please try again in a moment.',
};

/** The buttons of the "Family code" section: "make" and "join" without a code, "delete" with one. */
function wireFamily(close: () => void, msg: HTMLElement): void {
  const root = el();
  /** Does one thing at a time with the sync service, and says how it went. */
  const ask = async <R extends string>(work: () => Promise<R>, words: Record<R, string>, buttons: HTMLButtonElement[]) => {
    if (buttons[0].disabled) return;
    for (const b of buttons) b.disabled = true;
    msg.classList.remove('err');
    msg.textContent = 'One moment...';
    const result = await work();
    // Closed while waiting: another screen owns the overlay now.
    if (!msg.isConnected) return;
    if (result === 'ok') {
      void render(close, words[result]);
      return;
    }
    for (const b of buttons) b.disabled = false;
    msg.classList.add('err');
    msg.textContent = words[result];
  };

  const remove = root.querySelector<HTMLButtonElement>('#family-delete');
  remove?.addEventListener('click', async () => {
    const sure = await confirmBox({
      title: 'Delete the online copy?',
      text: [
        "This deletes every child's progress stored online. It can never be recovered.",
        'Each device keeps its own progress. Your other devices stop syncing.',
      ],
      yes: 'Delete for ever',
      no: 'Keep it',
    });
    if (sure) await ask(deleteOnlineCopy, DELETE_WORDS, [remove]);
  });

  const make = root.querySelector<HTMLButtonElement>('#family-make');
  const join = root.querySelector<HTMLButtonElement>('#family-join');
  const input = root.querySelector<HTMLInputElement>('#family-input');
  if (!make || !join || !input) return;

  const link = (work: () => Promise<LinkResult>) => void ask(work, FAMILY_WORDS, [make, join]);
  make.addEventListener('click', () => link(makeFamilyCode));
  join.addEventListener('click', () => link(() => joinFamily(input.value)));
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') join.click();
  });
}
