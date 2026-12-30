// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Finds three.js for Node.js where index.html's import map finds it for the page.

const vendor = new URL('../../web/vendor/three/', import.meta.url).href;
export function resolve(name, context, next) {
  if (name === 'three') {
    return { url: vendor + 'three.module.min.js', format: 'module', shortCircuit: true };
  }
  if (name.startsWith('three/addons/')) {
    return { url: vendor + 'addons/' + name.slice(13), format: 'module', shortCircuit: true };
  }
  return next(name, context);
}
export async function load(url, context, next) {
  return url.startsWith(vendor) ? next(url, { ...context, format: 'module' }) : next(url, context);
}
