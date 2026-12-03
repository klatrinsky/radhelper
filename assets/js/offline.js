(function () {
  const workers = navigator.serviceWorker;
  if (!workers) return;
  const script = new URL('../../sw.js', document.currentScript.src);
  const status = document.getElementById('offlineStatus');

  function showReadiness() {
    if (!status || !workers.controller) return;
    const channel = new MessageChannel();
    channel.port1.onmessage = event => {
      status.hidden = event.data !== true;
      channel.port1.close();
    };
    workers.controller.postMessage('offline-ready', [channel.port2]);
  }

  let checking = false;
  let lastCheck = 0;
  async function checkForUpdate() {
    if (checking || !navigator.onLine || document.hidden) return;
    checking = true;
    lastCheck = Date.now();
    try {
      const registration = await workers.register(script, { updateViaCache: 'none' });
      if (registration.active && !registration.installing) await registration.update();
    } catch {
      // A failed download leaves the current version active. Try again on a later check.
    } finally {
      checking = false;
    }
  }

  function start() {
    workers.addEventListener('controllerchange', showReadiness);
    showReadiness();
    void checkForUpdate();
    window.addEventListener('online', checkForUpdate);
    window.addEventListener('pageshow', event => {
      if (event.persisted) void checkForUpdate();
    });
    document.addEventListener('visibilitychange', () => {
      if (Date.now() - lastCheck >= 30_000) void checkForUpdate();
    });
    window.setInterval(checkForUpdate, 5 * 60_000);
  }

  if (document.readyState === 'complete') start();
  else window.addEventListener('load', start, { once: true });
})();
