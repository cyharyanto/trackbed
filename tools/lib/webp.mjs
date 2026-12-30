// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.

/** Packs a picture as WebP with the browser's own encoder. Runs in the page. */
async function pack({ png, quality }) {
  const blob = await (await fetch(`data:image/png;base64,${png}`)).blob();
  const bitmap = await createImageBitmap(blob);
  const canvas = document.createElement('canvas');
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  canvas.getContext('2d').drawImage(bitmap, 0, 0);
  return canvas.toDataURL('image/webp', quality).split(',')[1];
}

/** What a page shows now, as the bytes of a WebP file. quality: from 0 to 1. */
export async function webp(page, quality) {
  const png = (await page.screenshot({ type: 'png' })).toString('base64');
  return Buffer.from(await page.evaluate(pack, { png, quality }), 'base64');
}
