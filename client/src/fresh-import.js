/**
 * A module downloaded when first needed, that can be asked for again after a failed download: the browser remembers a
 * module it could not get, so the next try asks for it under another address (?r=). `fresh(() => import('./x.js'))` gives
 * the function to call; it rejects when the download failed (tell the player, let them press again).
 */
export function fresh(load) {
  let module = null, address = '', tries = 0;
  return async () => {
    if (module) return module;
    try {
      return (module = await (address ? import(/* @vite-ignore */ `${address}${address.includes('?') ? '&' : '?'}r=${++tries}`) : load()));
    } catch (e) {
      const named = /dynamically imported module: (\S+)/.exec((e && e.message) || ''); // (Safari names none, and does try again)
      if (named && !address) address = named[1];
      throw e;
    }
  };
}
