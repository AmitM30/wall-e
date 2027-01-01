import { escapeHtml } from '../core/html';

export interface Question {
  title: string;
  /** One paragraph each. */
  text: string[];
  /** The button that goes ahead. */
  yes: string;
  /** The safe button. It has the focus, and Escape means the same. */
  no: string;
}

/** Asks a parent before something that cannot be undone, in a box over the parent page. */
export function confirmBox({ title, text, yes, no }: Question): Promise<boolean> {
  const box = document.createElement('dialog');
  box.setAttribute('aria-labelledby', 'box-title');
  box.innerHTML = `
    <form method="dialog">
      <h2 id="box-title">${escapeHtml(title)}</h2>
      ${text.map((line) => `<p>${escapeHtml(line)}</p>`).join('')}
      <div class="row">
        <button id="box-no" value="no">${escapeHtml(no)}</button>
        <button id="box-yes" value="yes" class="danger">${escapeHtml(yes)}</button>
      </div>
    </form>`;
  // Inside the parent page, for its look.
  document.getElementById('parent')!.append(box);
  return new Promise((resolve) => {
    box.addEventListener('close', () => {
      box.remove();
      // Escape closes the box without a value.
      resolve(box.returnValue === 'yes');
    });
    box.showModal();
    box.querySelector<HTMLButtonElement>('#box-no')!.focus();
  });
}
