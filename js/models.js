import { VERIFIED_MODELS } from './model-config.js';

const HF_API = 'https://huggingface.co/api/models';

export async function fetchModels() {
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

  // Merge and deduplicate by model id
  const seen = new Set();
  const verified = [];
  const unverified = [];

  const MAX_PARAMS = 100_000_000; // 100M — reasonable limit for in-browser use

  for (const m of [...featureExtraction, ...sentenceSimilarity]) {
    if (seen.has(m.id)) continue;
    seen.add(m.id);

    const params = m.safetensors?.total ?? null;
    const config = VERIFIED_MODELS[m.id];

    // Verified models skip the size filter; unverified must have known params
    if (!config && (params === null || params > MAX_PARAMS)) {
      // Still include in unverified (shown when toggle is on)
      if (params !== null) {
        unverified.push({
          id: m.id,
          downloads: m.downloads ?? 0,
          likes: m.likes ?? 0,
          params,
          verified: false,
        });
      }
      continue;
    }

    const model = {
      id: m.id,
      downloads: m.downloads ?? 0,
      likes: m.likes ?? 0,
      params,
      verified: !!config,
      ...(config || {}),
    };

    if (config) {
      verified.push(model);
    } else {
      unverified.push(model);
    }
  }

  // Also add any verified models not returned by the API
  for (const [id, config] of Object.entries(VERIFIED_MODELS)) {
    if (!seen.has(id)) {
      verified.push({
        id,
        downloads: 0,
        likes: 0,
        params: null,
        verified: true,
        ...config,
      });
    }
  }

  // Sort each list by downloads descending
  verified.sort((a, b) => b.downloads - a.downloads);
  unverified.sort((a, b) => b.downloads - a.downloads);

  return { verified, unverified };
}
