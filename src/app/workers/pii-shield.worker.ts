/// <reference lib="webworker" />

import { pipeline, env } from '@xenova/transformers';

// Configure transformers env
env.allowLocalModels = false;
env.useBrowserCache = true;

// Pipeline instance cache
const pipelines = new Map<string, any>();

async function getNERPipeline(language: string = 'en') {
  const modelName = (language === 'en' || language === 'English')
    ? 'Xenova/bert-base-NER' 
    : 'Xenova/bert-base-multilingual-cased-ner';

  if (!pipelines.has(modelName)) {
    console.log(`[PII Worker] Loading quantized model: ${modelName}`);
    const classifier = await pipeline('token-classification', modelName, { 
      quantized: true 
    });
    pipelines.set(modelName, classifier);
  }

  return pipelines.get(modelName);
}

self.addEventListener('message', async (event: MessageEvent) => {
  const { action, text, language, requestId } = event.data || {};

  if (action === 'extract_entities') {
    if (!text || !text.trim()) {
      self.postMessage({
        action: 'extract_entities_response',
        requestId,
        status: 'success',
        entities: []
      });
      return;
    }

    try {
      const classifier = await getNERPipeline(language);
      const output = await classifier(text, {
        aggregation_strategy: 'simple'
      });

      self.postMessage({
        action: 'extract_entities_response',
        requestId,
        status: 'success',
        entities: output || []
      });
    } catch (error: any) {
      console.warn('[PII Worker] NLP pipeline execution error:', error);
      self.postMessage({
        action: 'extract_entities_response',
        requestId,
        status: 'error',
        error: error?.message || String(error),
        entities: []
      });
    }
  }
});
