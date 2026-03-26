import { pipeline } from 'https://cdn.jsdelivr.net/npm/@huggingface/transformers';

let extractor = null;

export async function loadModel(modelId, onProgress, options = {}) {
  extractor = null;

  const progressCallback = (event) => {
    if (event.status === 'progress' && event.total) {
      const pct = Math.round((event.loaded / event.total) * 100);
      onProgress({ status: 'progress', percent: pct, file: event.file });
    } else if (event.status === 'done') {
      onProgress({ status: 'done', file: event.file });
    } else if (event.status === 'initiate') {
      onProgress({ status: 'initiate', file: event.file });
    } else if (event.status === 'ready') {
      onProgress({ status: 'ready' });
    }
  };

  // Try quantized (q8) first, then fp32 if unavailable
  const dtypes = ['q8', 'fp32'];
  for (let i = 0; i < dtypes.length; i++) {
    try {
      const pipelineOpts = {
        dtype: dtypes[i],
        progress_callback: progressCallback,
      };
      if (options.subfolder !== undefined) {
        pipelineOpts.subfolder = options.subfolder;
      }
      extractor = await pipeline('feature-extraction', modelId, pipelineOpts);
      break;
    } catch (e) {
      if (i < dtypes.length - 1) {
        onProgress({ status: 'initiate', file: `${dtypes[i]} not available, trying ${dtypes[i + 1]}...` });
      } else {
        throw e;
      }
    }
  }

  return extractor;
}

export async function embed(texts, onItem) {
  if (!extractor) throw new Error('No model loaded');

  const results = [];

  for (let i = 0; i < texts.length; i++) {
    // Yield to the event loop so the browser can repaint (progress bar, etc.)
    await new Promise(r => setTimeout(r, 0));

    const text = texts[i];
    const output = await extractor(text, { pooling: 'mean', normalize: true });
    const embedding = Array.from(output.data);

    results.push({ text, embedding });

    if (onItem) {
      onItem(i + 1, texts.length);
    }
  }

  return results;
}

export function isModelLoaded() {
  return extractor !== null;
}
