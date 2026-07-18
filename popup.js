// popup.js — token settings + achievement threshold settings
const DEFAULT_THRESHOLDS = {
  repoBuilder: 10,
  repoProlific: 50,
  starsRising: 10,
  starsCollector: 100,
  starsMagnet: 500,
  streakFire: 3,
  streakWeek: 7,
  streakUnstoppable: 30,
  forks: 10,
};

const tokenInput = document.getElementById('token');
const eyeBtn = document.getElementById('eye');
const saveBtn = document.getElementById('save');
const dot = document.getElementById('dot');
const status = document.getElementById('status');

const saveThresholdsBtn = document.getElementById('save-thresholds');
const resetThresholdsBtn = document.getElementById('reset-thresholds');

chrome.storage.sync.get({ githubToken: '', badgeThresholds: {} }, ({ githubToken, badgeThresholds }) => {
  if (githubToken) tokenInput.value = githubToken;
  updateStatus(!!githubToken);
  fillThresholdInputs(Object.assign({}, DEFAULT_THRESHOLDS, badgeThresholds));
});

eyeBtn.addEventListener('click', () => {
  const hidden = tokenInput.type === 'password';
  tokenInput.type = hidden ? 'text' : 'password';
  eyeBtn.textContent = hidden ? '🙈' : '👁';
});

saveBtn.addEventListener('click', () => {
  const token = tokenInput.value.trim();
  chrome.storage.sync.set({ githubToken: token }, () => {
    saveBtn.textContent = '✅ Saved!';
    saveBtn.classList.add('saved');
    updateStatus(!!token);
    setTimeout(() => {
      saveBtn.textContent = 'Save Token';
      saveBtn.classList.remove('saved');
    }, 2000);
  });
});

tokenInput.addEventListener('keydown', e => { if (e.key === 'Enter') saveBtn.click(); });

function updateStatus(hasToken) {
  dot.className = 'dot' + (hasToken ? '' : ' off');
  status.textContent = hasToken ? '✅ Token active — 5,000 req/hr' : '⚠️ No token — 60 req/hr limit';
}

function fillThresholdInputs(t) {
  for (const key of Object.keys(DEFAULT_THRESHOLDS)) {
    const el = document.getElementById(`t-${key}`);
    if (el) el.value = t[key];
  }
}

function readThresholdInputs() {
  const t = {};
  for (const key of Object.keys(DEFAULT_THRESHOLDS)) {
    const el = document.getElementById(`t-${key}`);
    const val = parseInt(el?.value, 10);
    t[key] = Number.isFinite(val) && val > 0 ? val : DEFAULT_THRESHOLDS[key];
  }
  return t;
}

saveThresholdsBtn.addEventListener('click', () => {
  const thresholds = readThresholdInputs();
  fillThresholdInputs(thresholds); // reflect any clamping back to the form
  chrome.storage.sync.set({ badgeThresholds: thresholds }, () => {
    saveThresholdsBtn.textContent = '✅ Saved!';
    saveThresholdsBtn.classList.add('saved');
    setTimeout(() => {
      saveThresholdsBtn.textContent = 'Save Thresholds';
      saveThresholdsBtn.classList.remove('saved');
    }, 2000);
  });
});

resetThresholdsBtn.addEventListener('click', () => {
  fillThresholdInputs(DEFAULT_THRESHOLDS);
  chrome.storage.sync.set({ badgeThresholds: DEFAULT_THRESHOLDS });
});
