const installButton = document.querySelector('#install-app');
const installDialog = document.querySelector('#install-dialog');
const connectionStatus = document.querySelector('#connection-status');
let installPrompt;
let installed = false;
const standalone = matchMedia('(display-mode: standalone)');
function updateInstallState() {
  installButton.hidden = installed || standalone.matches || navigator.standalone === true;
  installButton.textContent = installPrompt ? '安裝 App' : '安裝方式';
}
updateInstallState();
standalone.addEventListener('change', updateInstallState);
function updateConnection() {
  connectionStatus.textContent = navigator.onLine ? '' : '目前離線，課表變更需連線後儲存';
}
updateConnection();
addEventListener('online', updateConnection);
addEventListener('offline', updateConnection);
document.querySelector('#local-install-note').hidden = !['localhost', '127.0.0.1'].includes(location.hostname);
addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault();
  installPrompt = event;
  updateInstallState();
});
addEventListener('appinstalled', () => {
  installed = true;
  installPrompt = null;
  installButton.hidden = true;
});
installButton.addEventListener('click', async () => {
  if (!installPrompt) { installDialog.showModal(); return; }
  const prompt = installPrompt;
  installPrompt = null;
  try { await prompt.prompt(); await prompt.userChoice; }
  catch { installDialog.showModal(); }
  updateInstallState();
});
// Only the public offline screen is cached. Account and course data stay network-only.
if ('serviceWorker' in navigator && window.isSecureContext) {
  navigator.serviceWorker.register('/semester-planner/sw.js').catch(() => {
    connectionStatus.textContent = '離線提示未啟用；仍可連線使用';
  });
}
