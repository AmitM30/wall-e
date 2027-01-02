/**
 * Resolves once a newer version of the game is on the device while this one still runs.
 *
 * The service worker downloads a new version and takes it into use by itself, but the page
 * that is open stays as it is until the app is closed: a child may be in the middle of a level.
 * It does not hold the new version back until then, because iPadOS 15 can forget a version
 * that is held back when the app closes, and would never get to it (WebKit bug 199110).
 *
 * So an open page can outlive the files of its own version: nothing may be loaded by a hashed
 * name, such as with `import()`, after the game has started.
 */
export const newVersionReady = new Promise<void>((ready) => {
  // Missing in some private windows, and there is nothing to wait for there.
  const workers = navigator.serviceWorker;
  // On a first visit nothing was in charge, and the first worker to take over is this very version.
  let inCharge = Boolean(workers?.controller);
  workers?.addEventListener('controllerchange', () => {
    if (inCharge) ready();
    inCharge = true;
  });
});
