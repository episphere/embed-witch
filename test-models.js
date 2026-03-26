import { pipeline } from '@huggingface/transformers';
import { writeFileSync } from 'fs';

const HF_API = 'https://huggingface.co/api/models';
const MAX_PARAMS = 100_000_000;
const TIMEOUT_MS = 120_000;
const TEST_TEXT = 'Hello world';

async function fetchModels() {
  const params = new URLSearchParams({
    library: 'transformers.js',
    sort: 'downloads',
    direction: '-1',
    limit: '50',
  });

  const expand = '&expand[]=safetensors';
  const [featureExtraction, sentenceSimilarity] = await Promise.all([
    fetch(`${HF_API}?${params}&pipeline_tag=feature-extraction${expand}`)
      .then(r => r.ok ? r.json() : []),
    fetch(`${HF_API}?${params}&pipeline_tag=sentence-similarity${expand}`)
      .then(r => r.ok ? r.json() : []),
  ]);

  const seen = new Set();
  const models = [];

  for (const m of [...featureExtraction, ...sentenceSimilarity]) {
    if (seen.has(m.id)) continue;
    seen.add(m.id);

    const p = m.safetensors?.total ?? null;
    if (p === null || p > MAX_PARAMS) continue;

    models.push({
      id: m.id,
      downloads: m.downloads ?? 0,
      params: p,
    });
  }

  models.sort((a, b) => b.downloads - a.downloads);
  return models;
}

function withTimeout(promise, ms) {
  return Promise.race([
    promise,
    new Promise((_, reject) => setTimeout(() => reject(new Error('Timeout')), ms)),
  ]);
}

async function testModel(modelId) {
  let dtype = 'q8';
  let pipe;

  try {
    pipe = await withTimeout(
      pipeline('feature-extraction', modelId, { dtype }),
      TIMEOUT_MS,
    );
  } catch {
    // Fall back to fp32
    dtype = 'fp32';
    try {
      pipe = await withTimeout(
        pipeline('feature-extraction', modelId, { dtype }),
        TIMEOUT_MS,
      );
    } catch (e) {
      return { modelId, status: 'FAIL', stage: 'load', dtype, error: e.message };
    }
  }

  try {
    const output = await withTimeout(
      pipe(TEST_TEXT, { pooling: 'mean', normalize: true }),
      TIMEOUT_MS,
    );

    const embedding = Array.from(output.data);
    if (!embedding.length || typeof embedding[0] !== 'number' || Number.isNaN(embedding[0])) {
      return { modelId, status: 'FAIL', stage: 'validate', dtype, error: 'Non-numeric or empty output' };
    }

    return { modelId, status: 'PASS', dtype, dimensions: embedding.length };
  } catch (e) {
    return { modelId, status: 'FAIL', stage: 'embed', dtype, error: e.message };
  } finally {
    try { await pipe.dispose(); } catch {}
  }
}

async function main() {
  console.log('Fetching model list from HuggingFace...');
  const models = await fetchModels();
  console.log(`Found ${models.length} models with ≤${MAX_PARAMS / 1e6}M params\n`);

  const results = [];

  for (const model of models) {
    const paramStr = `${(model.params / 1e6).toFixed(1)}M`;
    process.stdout.write(`Testing ${model.id} (${paramStr})... `);

    const result = await testModel(model.id);
    results.push({ ...model, ...result });

    if (result.status === 'PASS') {
      console.log(`PASS (${result.dtype}, ${result.dimensions}d)`);
    } else {
      console.log(`FAIL @ ${result.stage}: ${result.error}`);
    }
  }

  // Summary table
  console.log('\n=== SUMMARY ===');
  console.log('Status | Dtype | Dims | Params   | Model');
  console.log('-------|-------|------|----------|------');
  for (const r of results) {
    const paramStr = `${(r.params / 1e6).toFixed(1)}M`.padEnd(8);
    const dims = r.status === 'PASS' ? String(r.dimensions).padEnd(4) : '—'.padEnd(4);
    const dtype = (r.dtype ?? '—').padEnd(5);
    console.log(`${r.status.padEnd(6)} | ${dtype} | ${dims} | ${paramStr} | ${r.modelId}`);
  }

  const passed = results.filter(r => r.status === 'PASS').length;
  console.log(`\n${passed}/${results.length} models passed`);

  writeFileSync('test-results.json', JSON.stringify(results, null, 2));
  console.log('Results saved to test-results.json');
}

main().catch(e => {
  console.error('Fatal error:', e);
  process.exit(1);
});
