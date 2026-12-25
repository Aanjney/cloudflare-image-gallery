import { STOCKS } from '../gallery/stocks';

/**
 * Defines `detailsForm(parent, onInput)`, the film picker and text fields shared by the upload
 * queue and the editor, and `stockOf(filmStock)`. Needs FIELDS from the composer.
 */
export function buildAdminDetailsScript(): string {
  return `  const STOCKS = ${JSON.stringify(STOCKS)};
  const el = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    return node;
  };
  function canPhoto(photo) {
    const img = el('img', 'can');
    img.src = photo.src;
    img.width = photo.width;
    img.height = 300;
    img.alt = '';
    return img;
  }
  /* What a tap on a roll stores, for example KODAK GOLD 200. */
  const stockLabel = (stock) => cleanField([stock.maker, stock.name, stock.iso].join(' '));
  const stockOf = (text) => STOCKS.find((s) => cleanField(text).includes(s.match));

  function detailsForm(parent, onInput) {
    const inputs = {};
    const cans = STOCKS.map((stock) => {
      const button = el('button');
      button.type = 'button';
      button.dataset.tone = stock.tone;
      button.title = stock.name;
      button.setAttribute('aria-label', stock.name);
      button.append(canPhoto(stock.photo));
      button.addEventListener('click', () => change('filmStock', stockLabel(stock)));
      return { stock, button };
    });
    function markCan() {
      const current = stockOf(inputs.filmStock.value);
      cans.forEach(({ stock, button }) => button.setAttribute('aria-pressed', String(stock === current)));
    }
    function change(name, value) {
      inputs[name].value = value;
      if (name === 'filmStock') markCan();
      onInput(name, value);
    }
    FIELDS.forEach((field) => {
      const group = el('div', 'field ' + field.name);
      const label = el('label');
      const input = el('input');
      input.type = 'text';
      input.maxLength = field.maxLength;
      input.autocomplete = 'off';
      input.setAttribute('data-field', field.name);
      /* The film has its rolls to tap, so only these two suggest what the archive already holds. */
      if (field.name === 'cameraBody' || field.name === 'location') input.setAttribute('list', 'known-' + field.name);
      input.addEventListener('input', () => change(field.name, input.value));
      inputs[field.name] = input;
      label.append(el('span', '', field.label), input);
      if (field.name === 'filmStock') {
        const row = el('div', 'cans');
        row.setAttribute('role', 'group');
        row.setAttribute('aria-label', field.label);
        row.append(...cans.map(({ button }) => button));
        group.append(row);
      }
      group.append(label);
      parent.append(group);
    });

    return {
      inputs,
      /* values holds one text per field, or null where the photos differ. */
      show(values, locked) {
        FIELDS.forEach((field) => {
          const input = inputs[field.name];
          const text = values[field.name];
          /* Rewriting an unchanged value would move the caret. */
          if (input.value !== (text || '')) input.value = text || '';
          input.placeholder = text === null ? 'Several' : field.placeholder;
          input.readOnly = locked;
        });
        cans.forEach(({ button }) => { button.disabled = locked; });
        markCan();
      },
    };
  }`;
}
