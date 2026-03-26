import { fetchModels } from './models.js';
import { loadModel, embed, isModelLoaded } from './embedder.js';
import { toJSON, toCSV, toTSV, toNPY, downloadFile } from './exporter.js';
import { log, updateProgress, populateDropdown, showSection, hideSection, getInputTexts } from './ui.js';

let currentResults = null;
let modelData = { verified: [], unverified: [] };

function getAllModels() {
  return [...modelData.verified, ...modelData.unverified];
}

function refreshDropdown() {
  const showUnverified = document.getElementById('show-unverified').checked;
  populateDropdown(modelData.verified, modelData.unverified, showUnverified);
}

// --- Init ---
async function init() {
  log('Initializing Embedding Witch...');
  log('Fetching compatible models from HuggingFace...');

  try {
    modelData = await fetchModels();
    refreshDropdown();
    const total = modelData.verified.length + modelData.unverified.length;
    log(`Found ${total} compatible models (${modelData.verified.length} verified).`, 'success');
  } catch (err) {
    log('Failed to fetch models: ' + err.message, 'error');
  }
}

// --- Show unverified toggle ---
document.getElementById('show-unverified').addEventListener('change', refreshDropdown);

// --- Load Model ---
document.getElementById('load-model-btn').addEventListener('click', async () => {
  const modelId = document.getElementById('model-select').value;
  if (!modelId) return;

  document.getElementById('load-model-btn').disabled = true;
  showSection('progress-section');
  hideSection('input-section');
  hideSection('export-section');
  currentResults = null;

  log(`Loading model: ${modelId}...`);

  // Find model config for potential custom subfolder
  const modelInfo = getAllModels().find(m => m.id === modelId);
  const options = {};
  if (modelInfo && modelInfo.onnxSubfolder !== undefined) {
    options.subfolder = modelInfo.onnxSubfolder;
  }

  try {
    await loadModel(modelId, (event) => {
      if (event.status === 'initiate') {
        log(`  Downloading: ${event.file}`);
      } else if (event.status === 'progress') {
        updateProgress(event.percent, event.file);
      } else if (event.status === 'done') {
        log(`  Complete: ${event.file}`, 'success');
      } else if (event.status === 'ready') {
        updateProgress(100, 'Ready');
      }
    }, options);

    log('Model loaded and ready!', 'success');
    hideSection('progress-section');
    showSection('input-section');
  } catch (err) {
    log('Failed to load model: ' + err.message, 'error');
    hideSection('progress-section');
  }

  document.getElementById('load-model-btn').disabled = false;
});

// --- Tab switching ---
document.querySelectorAll('.tab-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
    document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
    btn.classList.add('active');
    document.getElementById(btn.dataset.tab).classList.add('active');
  });
});

// --- File upload ---
document.getElementById('file-input').addEventListener('change', (e) => {
  const file = e.target.files[0];
  if (!file) return;

  document.getElementById('file-name').textContent = file.name;

  const reader = new FileReader();
  reader.onload = () => {
    e.target.dataset.content = reader.result;
    log(`File loaded: ${file.name} (${reader.result.length} chars)`);
  };
  reader.readAsText(file);
});

// --- Embed ---
document.getElementById('embed-btn').addEventListener('click', async () => {
  if (!isModelLoaded()) {
    log('No model loaded. Please load a model first.', 'error');
    return;
  }

  const splitMode = document.getElementById('split-mode').value;
  const texts = getInputTexts(splitMode);

  if (texts.length === 0) {
    log('No text to embed. Enter text or upload a file.', 'error');
    return;
  }

  log(`Embedding ${texts.length} text(s)...`);
  document.getElementById('embed-btn').disabled = true;
  hideSection('export-section');
  showSection('progress-section');
  updateProgress(0, `Embedding 0/${texts.length}`);

  try {
    currentResults = await embed(texts, (done, total) => {
      const pct = Math.round((done / total) * 100);
      updateProgress(pct, `Embedding ${done}/${total}`);
    });

    updateProgress(100, 'Done');
    hideSection('progress-section');
    log(`Complete! ${currentResults.length} embeddings generated (${currentResults[0].embedding.length} dimensions).`, 'success');
    showSection('export-section');
  } catch (err) {
    hideSection('progress-section');
    log('Embedding failed: ' + err.message, 'error');
  }

  document.getElementById('embed-btn').disabled = false;
});

// --- Export ---
document.querySelectorAll('.export-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    if (!currentResults || currentResults.length === 0) return;

    const format = btn.dataset.format;

    switch (format) {
      case 'json':
        downloadFile(toJSON(currentResults), 'embeddings.json', 'application/json');
        break;
      case 'csv':
        downloadFile(toCSV(currentResults), 'embeddings.csv', 'text/csv');
        break;
      case 'tsv':
        downloadFile(toTSV(currentResults), 'embeddings.tsv', 'text/tab-separated-values');
        break;
      case 'npy':
        downloadFile(toNPY(currentResults), 'embeddings.npy', 'application/octet-stream');
        break;
    }

    log(`Exported embeddings as ${format.toUpperCase()}.`, 'success');
  });
});

// --- Start ---
init();
