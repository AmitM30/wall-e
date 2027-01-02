import { AVATARS, avatarSvg } from '../core/avatars';
import { escapeHtml } from '../core/html';
import {
  MAX_AGE,
  MIN_AGE,
  addProfile,
  cleanTag,
  editProfile,
  listProfiles,
  type Profile,
} from '../core/profiles';
import { syncNow, syncSettled } from '../core/sync';
import { openParent } from './parent';

const AGES = Array.from({ length: MAX_AGE - MIN_AGE + 1 }, (_, i) => MIN_AGE + i);

/**
 * "New player" form, and with a player given, "Edit player". A plain HTML
 * overlay, so the on-screen keyboard and text entry behave the way each device
 * expects. With no players yet there is nothing to go back to; instead a parent
 * can bring the family's players over with a family code. Resolves to null when
 * no player was made here.
 */
export function openProfileForm(canCancel: boolean, player?: Profile): Promise<Profile | null> {
  const root = document.getElementById('parent') as HTMLElement;
  // Nobody is given an age they did not pick: it decides which games come first.
  let age = player?.age ?? null;
  let avatar = player?.avatar ?? Math.floor(Math.random() * AVATARS.length);
  /** From a tap on Save until it is done: what was chosen stays as it is, and a second tap does nothing. */
  let saving = false;

  root.hidden = false;
  root.innerHTML = `
    <div class="wrap">
      <h1>${player ? 'Edit player' : 'New player'}</h1>
      <label for="tag">Player tag</label>
      <input id="tag" maxlength="12" autocomplete="off" autocapitalize="words" spellcheck="false"
             aria-describedby="err" placeholder="A nickname" value="${escapeHtml(player?.tag ?? '')}" />
      <label id="age-label">Age</label>
      <div class="row" role="group" aria-labelledby="age-label">
        ${AGES.map((n) => `<button class="age" aria-pressed="${n === age}">${n}</button>`).join('')}
      </div>
      <label>Pick your character</label>
      <div class="row" id="characters">
        ${AVATARS.map(
          (a, i) =>
            `<button class="swatch" data-i="${i}" aria-label="${a.name}" aria-pressed="${i === avatar}">${avatarSvg(i, 64)}</button>`,
        ).join('')}
      </div>
      <p class="err" id="err" aria-live="polite"></p>
      <div class="row">
        <button class="primary" id="create" aria-describedby="hint"${age === null ? ' disabled' : ''}>${player ? 'Save' : 'Start playing'}</button>
        ${canCancel ? '<button id="cancel">Back</button>' : '<button class="quiet" id="have-code">I have a family code</button>'}
        <span class="hint" id="hint" aria-live="polite">${age === null ? 'Pick an age first.' : ''}</span>
      </div>
    </div>`;
  // The parent page may have been scrolled down.
  root.scrollTop = 0;

  const tagInput = root.querySelector<HTMLInputElement>('#tag')!;
  const err = root.querySelector<HTMLElement>('#err')!;
  const hint = root.querySelector<HTMLElement>('#hint')!;
  const done = root.querySelector<HTMLButtonElement>('#create')!;
  root.querySelectorAll<HTMLButtonElement>('button.age').forEach((b) =>
    b.addEventListener('click', () => {
      if (saving) return;
      age = Number(b.textContent);
      root.querySelectorAll('button.age').forEach((o) => o.setAttribute('aria-pressed', String(o === b)));
      done.disabled = false;
      hint.textContent = '';
    }),
  );
  root.querySelectorAll<HTMLButtonElement>('.swatch').forEach((b) =>
    b.addEventListener('click', () => {
      if (saving) return;
      avatar = Number(b.dataset.i);
      root.querySelectorAll('.swatch').forEach((o) => o.setAttribute('aria-pressed', String(o === b)));
    }),
  );
  tagInput.addEventListener('input', () => (err.textContent = ''));

  return new Promise((resolve) => {
    const close = (result: Profile | null) => {
      root.hidden = true;
      root.innerHTML = '';
      resolve(result);
    };
    const save = async () => {
      if (saving || age === null) return;
      const tag = cleanTag(tagInput.value);
      if (tag.length < 2) {
        err.textContent = 'Type a tag of at least 2 letters.';
        return;
      }
      saving = true;
      done.disabled = true;
      tagInput.readOnly = true;
      if (player) {
        // A sync on its way left with the player as they were, and its answer would put that back.
        hint.textContent = 'One moment...';
        await syncSettled();
        // The parent went back while waiting: another screen owns the overlay now.
        if (!done.isConnected) return;
      }
      // Two players may share a tag, as after linking two devices. Each can still be edited.
      const same = (p: Profile) => p.tag.toLowerCase() === tag.toLowerCase();
      if (!(player && same(player)) && (await listProfiles()).some(same)) {
        err.textContent = 'That tag is already in use here. Pick another.';
        hint.textContent = '';
        saving = false;
        done.disabled = false;
        tagInput.readOnly = false;
        return;
      }
      if (player) {
        await editProfile(player.id, tag, age, avatar);
        void syncNow();
        close(null);
      } else {
        close(await addProfile(tag, age, avatar));
      }
    };
    done.addEventListener('click', () => void save());
    tagInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') void save();
    });
    root.querySelector('#cancel')?.addEventListener('click', () => close(null));
    // The parent page takes over this overlay, and closes it itself.
    root.querySelector('#have-code')?.addEventListener('click', () => openParent(() => resolve(null)));
  });
}
