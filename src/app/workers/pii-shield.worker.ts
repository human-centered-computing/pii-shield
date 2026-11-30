/// <reference lib="webworker" />

import { pipeline, env } from '@xenova/transformers';

// Configure transformers env for browser-only execution
env.allowLocalModels = false;
env.useBrowserCache = true;

interface RawNerToken {
  entity: string;
  score: number;
  index: number;
  word: string;
}

export interface AggregatedNerEntity {
  entity_group: 'PER' | 'ORG' | 'LOC' | 'MISC';
  word: string;
  score: number;
}

const pipelines = new Map<string, any>();

async function getNERPipeline(language: string = 'en', requestId?: string) {
  const modelName =
    language === 'en' || language === 'English'
      ? 'Xenova/bert-base-NER'
      : 'Xenova/bert-base-multilingual-cased-ner-hrl';

  if (!pipelines.has(modelName)) {
    const classifier = await pipeline('token-classification', modelName, {
      quantized: true,
      progress_callback: (progress: any) => {
        if (progress && typeof progress.progress === 'number') {
          self.postMessage({
            action: 'ner_progress',
            requestId,
            modelName,
            status: progress.status || 'loading',
            progress: Math.round(progress.progress)
          });
        }
      }
    });
    pipelines.set(modelName, classifier);
  }

  return pipelines.get(modelName);
}

/**
 * Splits long documents into chunks under ~900 chars on line/sentence boundaries
 * so BERT's 512-token context limit never truncates later pages.
 */
function splitIntoChunks(text: string, maxLen: number = 900): string[] {
  if (text.length <= maxLen) return [text];
  const chunks: string[] = [];
  let cursor = 0;

  while (cursor < text.length) {
    if (text.length - cursor <= maxLen) {
      chunks.push(text.slice(cursor));
      break;
    }

    let splitAt = text.lastIndexOf('\n', cursor + maxLen);
    if (splitAt <= cursor + 200) {
      splitAt = text.lastIndexOf('. ', cursor + maxLen);
    }
    if (splitAt <= cursor + 200) {
      splitAt = text.lastIndexOf(' ', cursor + maxLen);
    }
    if (splitAt <= cursor) {
      splitAt = cursor + maxLen;
    }

    chunks.push(text.slice(cursor, splitAt + 1));
    cursor = splitAt + 1;
  }

  return chunks;
}

/**
 * Merges raw BIO + WordPiece (##) tokens returned by @xenova/transformers v2
 * into clean entity phrases.
 */
function aggregateBioTokens(tokens: RawNerToken[]): AggregatedNerEntity[] {
  const entities: AggregatedNerEntity[] = [];
  let currentGroup: 'PER' | 'ORG' | 'LOC' | 'MISC' | null = null;
  let currentWord = '';
  let scoreSum = 0;
  let count = 0;
  let lastIndex = -10;

  const flush = () => {
    const cleaned = currentWord
      .replace(/\s+([.,'’”-])/g, '$1')
      .replace(/(['’”-])\s+/g, '$1')
      .trim();
    if (currentGroup && cleaned.length >= 2) {
      entities.push({
        entity_group: currentGroup,
        word: cleaned,
        score: count > 0 ? scoreSum / count : 0
      });
    }
    currentGroup = null;
    currentWord = '';
    scoreSum = 0;
    count = 0;
  };

  for (const tok of tokens) {
    if (!tok || !tok.entity || !tok.word) continue;

    const dashIdx = tok.entity.indexOf('-');
    const prefix = dashIdx !== -1 ? tok.entity.slice(0, dashIdx) : 'B';
    const rawGroup = (dashIdx !== -1 ? tok.entity.slice(dashIdx + 1) : tok.entity).toUpperCase();
    const group: 'PER' | 'ORG' | 'LOC' | 'MISC' =
      rawGroup === 'PER' || rawGroup === 'ORG' || rawGroup === 'LOC' ? rawGroup : 'MISC';

    const isSubword = tok.word.startsWith('##');
    const tokenText = isSubword ? tok.word.slice(2) : tok.word;
    const isAdjacent = tok.index === lastIndex + 1;

    const shouldContinue =
      currentGroup === group &&
      isAdjacent &&
      (prefix === 'I' || isSubword);

    if (shouldContinue) {
      currentWord += isSubword ? tokenText : ' ' + tokenText;
      scoreSum += tok.score ?? 0;
      count += 1;
    } else {
      flush();
      // Do not start a new entity from an orphan subword fragment
      if (!isSubword) {
        currentGroup = group;
        currentWord = tokenText;
        scoreSum = tok.score ?? 0;
        count = 1;
      }
    }

    lastIndex = tok.index;
  }

  flush();
  return entities;
}

self.addEventListener('message', async (event: MessageEvent) => {
  const { action, text, language, requestId } = event.data || {};

  if (action === 'warmup') {
    try {
      await getNERPipeline(language, requestId);
      self.postMessage({
        action: 'warmup_response',
        requestId,
        status: 'success'
      });
    } catch (error: any) {
      self.postMessage({
        action: 'warmup_response',
        requestId,
        status: 'error',
        error: error?.message || String(error)
      });
    }
    return;
  }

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
      const classifier = await getNERPipeline(language, requestId);
      const chunks = splitIntoChunks(text, 900);
      const allEntities: AggregatedNerEntity[] = [];
      const seen = new Set<string>();

      for (const chunk of chunks) {
        if (!chunk.trim()) continue;
        const rawTokens: RawNerToken[] = await classifier(chunk);
        const aggregated = aggregateBioTokens(Array.isArray(rawTokens) ? rawTokens : []);
        for (const ent of aggregated) {
          if (ent.score < 0.72) continue;
          const key = `${ent.entity_group}::${ent.word.toLowerCase()}`;
          if (!seen.has(key)) {
            seen.add(key);
            allEntities.push(ent);
          }
        }
      }

      self.postMessage({
        action: 'extract_entities_response',
        requestId,
        status: 'success',
        entities: allEntities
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
