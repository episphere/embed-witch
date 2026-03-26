const logOutput = () => document.getElementById('log-output');

export function log(msg, type = 'info') {
  const el = logOutput();
  const time = new Date().toLocaleTimeString('en-US', { hour12: false });
  const line = document.createElement('div');
  line.className = 'log-line';

  if (type === 'error') {
    line.classList.add('log-error');
  } else if (type === 'success') {
    line.classList.add('log-success');
  }

  const timeSpan = document.createElement('span');
  timeSpan.className = 'log-time';
  timeSpan.textContent = `[${time}] `;
  line.appendChild(timeSpan);
  line.appendChild(document.createTextNode(msg));

  el.appendChild(line);
  el.scrollTop = el.scrollHeight;
}

export function updateProgress(pct, label = '') {
  const barEl = document.getElementById('progress-bar');
  const labelEl = document.getElementById('progress-label');

  const width = 40;
  const filled = Math.round((pct / 100) * width);
  const empty = width - filled;
  const bar = '[' + '='.repeat(filled) + (filled < width ? '>' : '') + ' '.repeat(Math.max(0, empty - (filled < width ? 1 : 0))) + '] ' + pct + '%';

  barEl.textContent = bar;
  labelEl.textContent = label;
}

export function populateDropdown(verified, unverified, showUnverified) {
  const select = document.getElementById('model-select');
  select.innerHTML = '';

  const models = showUnverified ? [...verified, ...unverified] : verified;

  for (const m of models) {
    const opt = document.createElement('option');
    opt.value = m.id;
    const dl = m.downloads >= 1000
      ? Math.round(m.downloads / 1000) + 'k'
      : m.downloads;
    let size = '';
    if (m.params != null) {
      if (m.params >= 1e9) size = (m.params / 1e9).toFixed(1) + 'B';
      else if (m.params >= 1e6) size = Math.round(m.params / 1e6) + 'M';
      else if (m.params >= 1e3) size = Math.round(m.params / 1e3) + 'K';
      else size = m.params + '';
    }
    const sizeLabel = size ? ` | ${size} params` : '';
    const prefix = (!m.verified && showUnverified) ? '[?] ' : '';
    opt.textContent = `${prefix}${m.id} (${dl} downloads${sizeLabel})`;
    if (!m.verified) opt.classList.add('unverified-option');
    select.appendChild(opt);
  }

  select.disabled = false;
  document.getElementById('load-model-btn').disabled = false;
}

export function showSection(id) {
  document.getElementById(id).classList.remove('hidden');
}

export function hideSection(id) {
  document.getElementById(id).classList.add('hidden');
}

export function getInputTexts(splitMode) {
  // Determine active tab
  const textTab = document.getElementById('text-tab');
  let raw = '';

  if (textTab.classList.contains('active')) {
    raw = document.getElementById('text-input').value;
  } else {
    // File content stored on the input element
    const fileInput = document.getElementById('file-input');
    raw = fileInput.dataset.content || '';
  }

  if (!raw.trim()) return [];

  switch (splitMode) {
    case 'lines':
      return raw.split('\n').map(s => s.trim()).filter(Boolean);
    case 'paragraphs':
      return raw.split(/\n\s*\n/).map(s => s.trim()).filter(Boolean);
    case 'whole':
      return [raw.trim()];
    default:
      return [raw.trim()];
  }
}
