// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// The windows over the page: options, keys, and credits.

import { ACTIONS, keyOf, nameOf } from './keys.js';
import { SETTINGS } from './options.js';
import { $, fillChoices, make } from './page.js';

/** Every window closes by its button, and by a press beside it. */
export function openDialogs(options) {
  for (const dialog of document.querySelectorAll('dialog')) {
    dialog.addEventListener('click', event => {
      if (event.target === dialog || event.target.dataset.close !== undefined) {
        dialog.close();
      }
    });
  }
  for (const button of document.querySelectorAll('[data-opens]')) {
    button.onclick = () => $(button.dataset.opens).showModal();
  }
  fillOptions(options);
  fillKeys(options);
}

function fillOptions(options) {
  fillChoices(
    $('units'),
    [
      ['metric', 'Kilometres'],
      ['miles', 'Miles'],
    ],
    options.unitsName,
    unitsName => options.change({ unitsName }),
  );
  $('volume').value = options.volume * 100;
  $('volume').oninput = () => options.change({ volume: Number($('volume').value) / 100 });
  $('settings').append(
    ...SETTINGS.map(([name, , text]) => {
      const box = make('input', '', {
        type: 'checkbox',
        name,
        checked: options.setting(name),
        onchange: () => options.change({ settings: { ...options.settings, [name]: box.checked } }),
      });
      const label = make('label');
      label.append(box, text);
      return label;
    }),
  );
}

function fillKeys(options) {
  const list = () => {
    const { keys } = options;
    $('keyList').replaceChildren(
      ...ACTIONS.map(([id, name]) => {
        const row = make('tr');
        const cell = make('td');
        const button = make('button', '', {
          type: 'button',
          title: `Choose another key for: ${name}`,
          onclick: () => listen(id, button),
        });
        button.append(
          ...(keys[id].length
            ? keys[id].map(key => make('kbd', nameOf(key)))
            : [make('span', 'No key')]),
        );
        cell.append(button);
        row.append(make('td', name), cell);
        return row;
      }),
    );
    $('usualKeys').hidden = !Object.keys(options.ownKeys).length;
  };
  /** The next key that is pressed belongs to this action, and to no other. */
  const listen = (id, button) => {
    button.textContent = 'Press a key';
    const take = event => {
      if (['Shift', 'Control', 'Alt', 'Meta'].includes(event.key)) {
        return;
      }
      stop();
      if (event.type === 'keydown') {
        event.preventDefault();
        event.stopPropagation();
      }
      if (event.type === 'keydown' && event.key !== 'Escape' && event.key !== 'Tab') {
        const key = keyOf(event);
        const others = Object.entries(options.ownKeys).map(([other, keys]) => [
          other,
          keys.filter(one => one !== key),
        ]);
        options.change({ ownKeys: { ...Object.fromEntries(others), [id]: [key] } });
      }
      list();
    };
    const stop = () => {
      removeEventListener('keydown', take, true);
      button.removeEventListener('blur', take);
    };
    addEventListener('keydown', take, true);
    button.addEventListener('blur', take);
  };
  $('usualKeys').onclick = () => {
    options.change({ ownKeys: {} });
    list();
  };
  list();
}
