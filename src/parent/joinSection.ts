import { avatarAt, avatarSvg } from '../core/avatars';
import { escapeHtml, whenText } from '../core/html';
import { olderFirst, sameTag } from '../core/join';
import { joinPlayers, type Profile } from '../core/profiles';
import { syncNow } from '../core/sync';
import { confirmBox } from './confirmBox';

/**
 * The part of the parent page that makes two players one, for a child who made
 * a player on two devices. If two share a tag it asks about those by itself.
 */

export interface Player extends Profile {
  stars: number;
}

/** What tells two players with the same tag apart. The character first: it is what a family knows a player by. */
const details = (p: Player): string[] => [
  avatarAt(p.avatar).name,
  `age ${p.age}`,
  `${p.stars} star${p.stars === 1 ? '' : 's'}`,
  `made ${whenText(p.createdAt)}`,
];

/** Empty with fewer than two players: there is nobody to join. */
export function joinHtml(players: Player[]): string {
  if (players.length < 2) return '';
  const twins = sameTag(players);
  const times = twins.length === 2 ? 'twice' : `${twins.length} times`;
  const picked = twins.slice(0, 2);
  return `
      <section id="join"${twins.length > 0 ? ' class="ask"' : ''}>
        <h2>${twins.length > 0 ? `${escapeHtml(twins[0].tag)} is here ${times}. Is it the same child?` : 'One child, two players?'}</h2>
        <p>A child who made a player on two devices has two here. Pick both to join them into one.</p>
        <div class="row">
          ${players
            .map(
              (p) => `<button class="pick" data-id="${escapeHtml(p.id)}" aria-pressed="${picked.includes(p)}">
            ${avatarSvg(p.avatar, 56)}
            <span><b>${escapeHtml(p.tag)}</b><br />${details(p).join('<br />')}</span>
          </button>`,
            )
            .join('')}
        </div>
        <div class="row">
          <button class="primary" id="join-go"${picked.length === 2 ? '' : ' disabled'}>They are the same child</button>
        </div>
      </section>`;
}

/** Wires the section up, if it is there. `onJoined` gets what to tell the parent. */
export function wireJoin(root: HTMLElement, players: Player[], onJoined: (news: string) => void): void {
  const go = root.querySelector<HTMLButtonElement>('#join-go');
  const cards = [...root.querySelectorAll<HTMLButtonElement>('#join .pick')];
  let picked = cards.filter((c) => c.getAttribute('aria-pressed') === 'true');
  for (const card of cards) {
    card.addEventListener('click', () => {
      // A third pick replaces the older of the two.
      picked = picked.includes(card) ? picked.filter((c) => c !== card) : [...picked, card].slice(-2);
      for (const c of cards) c.setAttribute('aria-pressed', String(picked.includes(c)));
      go!.disabled = picked.length !== 2;
    });
  }
  go?.addEventListener('click', async () => {
    const ids = picked.map((c) => c.dataset.id!);
    const [stays, goes] = players.filter((p) => ids.includes(p.id)).sort(olderFirst);
    const sure = await confirmBox({
      title: 'Join these two into one player?',
      text: [
        `${stays.tag} (${details(stays).join(', ')}) stays, because this player was made first.`,
        `${goes.tag} (${details(goes).join(', ')}) becomes part of that player.`,
        'Their stars are combined: for each level, the better result counts. This cannot be undone.',
      ],
      yes: 'Join them',
      no: 'Cancel',
    });
    if (!sure) return;
    await joinPlayers(stays.id, goes.id);
    void syncNow();
    onJoined(`${stays.tag} is one player now, with the stars of both.`);
  });
}
