/** Each path's ideas in teaching order, the same on the parent page and the progress page. */
import { ideaPaths, ideaState } from './ideas';
import type { StarMap } from './stars';

export function ideasHtml(stars: StarMap): string {
  const paths = ideaPaths().map(
    ({ name, ideas }) => `<section>
        <h4>${name}</h4>
        <ol>${ideas
          .map((idea) => {
            const state = ideaState(idea, stars);
            // The word says it; the shape of the mark says it too, and colour only helps.
            return `<li class="${state.replace(' ', '-')}"><i aria-hidden="true"></i><span>${idea.name}</span><em>${state}</em></li>`;
          })
          .join('')}</ol>
      </section>`,
  );
  return `<h3>Ideas, in order</h3><div class="ideas">${paths.join('')}</div>`;
}
