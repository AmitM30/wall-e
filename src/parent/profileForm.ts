import {
  AVATAR_COLORS,
  MAX_AGE,
  MIN_AGE,
  addProfile,
  cleanTag,
  listProfiles,
  type Profile,
} from '../core/profiles';

/**
 * "New player" form. A plain HTML overlay, so the on-screen keyboard and
 * text entry behave the way each device expects.
 */
export function openProfileForm(canCancel: boolean): Promise<Profile | null> {
  const root = document.getElementById('parent') as HTMLElement;
  let age = 6;
  let avatar = Math.floor(Math.random() * AVATAR_COLORS.length);
  const hex = (c: number) => `#${c.toString(16).padStart(6, '0')}`;

  root.hidden = false;
  root.innerHTML = `
    <div class="wrap">
      <h1>New player</h1>
      <label for="tag">Player tag</label>
      <input id="tag" maxlength="12" autocomplete="off" autocapitalize="words" spellcheck="false"
             aria-describedby="err" placeholder="A nickname" />
      <label>Age</label>
      <div class="row">
        <button class="step" id="minus" aria-label="Younger">&minus;</button>
        <span class="age" id="age" aria-live="polite">${age}</span>
        <button class="step" id="plus" aria-label="Older">+</button>
      </div>
      <label>Colour</label>
      <div class="row" id="colors">
        ${AVATAR_COLORS.map(
          (c, i) =>
            `<button class="swatch" data-i="${i}" style="background:${hex(c)}" aria-label="Colour ${i + 1}" aria-pressed="${i === avatar}"></button>`,
        ).join('')}
      </div>
      <p class="err" id="err" aria-live="polite"></p>
      <div class="row">
        <button class="primary" id="create">Start playing</button>
        ${canCancel ? '<button id="cancel">Back</button>' : ''}
      </div>
    </div>`;

  const tagInput = root.querySelector<HTMLInputElement>('#tag')!;
  const ageOut = root.querySelector<HTMLElement>('#age')!;
  const err = root.querySelector<HTMLElement>('#err')!;
  const setAge = (n: number) => {
    age = Math.max(MIN_AGE, Math.min(MAX_AGE, n));
    ageOut.textContent = String(age);
  };
  root.querySelector('#minus')!.addEventListener('click', () => setAge(age - 1));
  root.querySelector('#plus')!.addEventListener('click', () => setAge(age + 1));
  root.querySelectorAll<HTMLButtonElement>('.swatch').forEach((b) =>
    b.addEventListener('click', () => {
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
    const create = async () => {
      const tag = cleanTag(tagInput.value);
      if (tag.length < 2) {
        err.textContent = 'Type a tag of at least 2 letters.';
        return;
      }
      const taken = (await listProfiles()).some((p) => p.tag.toLowerCase() === tag.toLowerCase());
      if (taken) {
        err.textContent = 'That tag is already in use here. Pick another.';
        return;
      }
      close(await addProfile(tag, age, avatar));
    };
    root.querySelector('#create')!.addEventListener('click', () => void create());
    tagInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') void create();
    });
    root.querySelector('#cancel')?.addEventListener('click', () => close(null));
  });
}
