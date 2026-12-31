/* FormPilot welcome page (shown once, on install). */
document.getElementById('start').addEventListener('click', function () {
  chrome.runtime.openOptionsPage();
  window.close();
});

document.getElementById('skip').addEventListener('click', function () {
  window.close();
});
