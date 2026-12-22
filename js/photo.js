// The "choose a photo" field of a sheet. The picture goes to IndexedDB and online like the vision board ones;
// the item itself keeps only the short reference.
import { imageUrl, putImage } from './images.js';
import { readImage, toast } from './ui.js';

export function photoField(image) {
  let picked = image || '';
  const url = imageUrl(picked);
  return {
    html: `
      <div class="photo-field">
        <label class="img-pick ${url ? '' : 'g0'}" style="${url ? `background-image:url(${url})` : ''}">
          <span>${url ? '' : 'Alege o poză (opțional)'}</span>
          <input type="file" accept="image/*" data-change="photo-pick" aria-label="Poză">
        </label>
        <button type="button" class="btn small soft" data-act="photo-clear" ${picked ? '' : 'hidden'}>Scoate poza</button>
      </div>`,
    actions: {
      'photo-pick': async input => {
        const f = input.files[0];
        if (!f) return;
        try {
          picked = await readImage(f, 1200, 0.8);
          const lab = input.closest('.img-pick');
          lab.classList.remove('g0');
          lab.style.backgroundImage = `url(${picked})`;
          lab.querySelector('span').textContent = '';
          lab.parentElement.querySelector('[data-act=photo-clear]').hidden = false;
        } catch { toast('Nu am putut citi poza'); }
      },
      'photo-clear': el => {
        picked = '';
        const lab = el.parentElement.querySelector('.img-pick');
        lab.classList.add('g0');
        lab.style.backgroundImage = '';
        lab.querySelector('span').textContent = 'Alege o poză (opțional)';
        lab.querySelector('input').value = '';
        el.hidden = true;
      },
    },
    /** The reference to keep on the item. Throws when the picture could not be stored. */
    save: async () => picked.startsWith('data:') ? (picked = await putImage(picked)) : picked,
  };
}
