// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Parts of the page by their id, and the small things that every part of the shell does with them.

export const $ = id => document.getElementById(id);

/** Writes a sentence, or hides its place when there is none. */
export function tell(element, text) {
  element.textContent = text;
  element.hidden = !text;
}

/** An element with its text and properties: make('p', 'Hello', { className: 'fine' }). */
export function make(kind, text = '', properties = {}) {
  const element = document.createElement(kind);
  element.textContent = text;
  return Object.assign(element, properties);
}

/** Fills a list box with [value, text], and marks one. */
export function fillOptions(box, items, chosen) {
  box.replaceChildren(...items.map(([value, text]) => new Option(text, value)));
  box.value = chosen;
}

/** Fills a field with one button for each [value, name, about], of which one is chosen. */
export function fillChoices(field, items, chosen, changed) {
  field.querySelectorAll('label').forEach(label => label.remove());
  for (const [value, name, about] of items) {
    const input = make('input', '', {
      type: 'radio',
      name: field.id,
      value,
      checked: value === chosen,
      onchange: () => changed(value),
    });
    const label = make('label');
    if (about === undefined) {
      label.append(input, name);
    } else {
      label.className = 'railway';
      label.append(input, make('strong', name), make('span', about));
    }
    field.append(label);
  }
}

let timer;
export function toast(text, seconds = 3) {
  $('toast').textContent = text;
  $('toast').classList.add('show');
  clearTimeout(timer);
  timer = setTimeout(() => $('toast').classList.remove('show'), seconds * 1000);
}
