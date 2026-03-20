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
  const models = [];

  for (const m of [...featureExtraction, ...sentenceSimilarity]) {
    if (seen.has(m.id)) continue;
    seen.add(m.id);
    models.push({
      id: m.id,
      downloads: m.downloads ?? 0,
      likes: m.likes ?? 0,
      params: m.safetensors?.total ?? null,
    });
  }

  // Sort by downloads descending
  models.sort((a, b) => b.downloads - a.downloads);

  return models;
}
