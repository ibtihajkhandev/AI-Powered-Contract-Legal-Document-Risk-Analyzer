import { GoogleGenAI } from '@google/genai';
import type {
  ContractAnalysis,
  DocumentSummary,
  RiskItem,
  SearchSource,
} from './types.js';

const TEXT_MODEL = 'gemini-helium';
const EMBEDDING_MODEL = 'gemini-embedding-2';
const MAX_DOC_CHARS = 15000;

let cachedClient: GoogleGenAI | null = null;

function getClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY is not configured on the server. Please set it in your .env file or hosting environment variables.'
    );
  }
  if (!cachedClient) {
    cachedClient = new GoogleGenAI({ apiKey });
  }
  return cachedClient;
}

async function withRetry<T>(fn: () => Promise<T>, maxRetries = 2): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      const status =
        typeof err === 'object' && err !== null && 'status' in err
          ? Number((err as { status?: number }).status)
          : 0;
      const isRetryable = status === 429 || (status >= 500 && status < 600);
      if (!isRetryable || attempt === maxRetries) {
        throw err;
      }
      const delayMs = 600 * Math.pow(2, attempt);
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
  throw lastError;
}

function parseJsonResponse<T>(rawText: string | undefined): T {
  const text = (rawText ?? '').trim();
  if (!text) {
    throw new Error('The AI returned an empty response.');
  }
  const cleaned = text
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  return JSON.parse(cleaned) as T;
}

export async function analyzeDocument(documentText: string): Promise<ContractAnalysis> {
  const ai = getClient();
  const prompt = `You are a legal document analysis AI. Read the contract text below and extract the key information. If something is not mentioned in the document, use the value "Not specified".

CONTRACT TEXT:
"""
${documentText.slice(0, MAX_DOC_CHARS)}
"""`;

  const interaction = await withRetry(() =>
    ai.interactions.create({
      model: TEXT_MODEL,
      input: prompt,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            contract_type: { type: 'string' },
            parties_involved: { type: 'array', items: { type: 'string' } },
            effective_date: { type: 'string' },
            expiry_date: { type: 'string' },
            payment_terms: { type: 'string' },
            renewal_clause: { type: 'string' },
            confidentiality_clause: { type: 'string' },
            termination_clause: { type: 'string' },
            responsibilities: { type: 'array', items: { type: 'string' } },
          },
          required: [
            'contract_type',
            'parties_involved',
            'effective_date',
            'expiry_date',
            'payment_terms',
            'renewal_clause',
            'confidentiality_clause',
            'termination_clause',
            'responsibilities',
          ],
        },
      },
    })
  );

  return parseJsonResponse<ContractAnalysis>(interaction.output_text);
}

export async function detectRisks(documentText: string): Promise<RiskItem[]> {
  const ai = getClient();
  const prompt = `You are an AI legal risk analyst. Carefully review the contract text below and identify potential risks. Look specifically for:
- Missing clauses that a normal contract of this type should have
- High-risk conditions (e.g. one-sided obligations, unlimited liability)
- Ambiguous or vague statements
- Unusual payment terms
- Any other legal red flags

confidence_score must be an integer from 0 to 100 representing how sure you are that this is a real issue. If the contract looks completely fine with no issues, return an empty array [].

CONTRACT TEXT:
"""
${documentText.slice(0, MAX_DOC_CHARS)}
"""`;

  const interaction = await withRetry(() =>
    ai.interactions.create({
      model: TEXT_MODEL,
      input: prompt,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              risk_type: {
                type: 'string',
                enum: [
                  'Missing Clause',
                  'High-Risk Condition',
                  'Ambiguous Statement',
                  'Unusual Payment Terms',
                  'Legal Red Flag',
                ],
              },
              title: { type: 'string' },
              explanation: { type: 'string' },
              severity: { type: 'string', enum: ['Low', 'Medium', 'High'] },
              confidence_score: { type: 'integer' },
            },
            required: [
              'risk_type',
              'title',
              'explanation',
              'severity',
              'confidence_score',
            ],
          },
        },
      },
    })
  );

  const parsed = parseJsonResponse<RiskItem[]>(interaction.output_text);
  return Array.isArray(parsed) ? parsed.slice(0, 30) : [];
}

export function calculateOverallRiskScore(risks: RiskItem[]): number {
  if (!risks.length) return 0;

  const severityWeight: Record<string, number> = {
    Low: 1,
    Medium: 2,
    High: 3,
  };

  let totalWeighted = 0;
  let totalWeight = 0;

  for (const risk of risks) {
    const weight = severityWeight[risk.severity] ?? 1;
    const confidence = Number.isFinite(risk.confidence_score)
      ? Math.max(0, Math.min(100, risk.confidence_score))
      : 0;
    totalWeighted += weight * confidence;
    totalWeight += weight;
  }

  if (totalWeight === 0) return 0;
  return Math.round((totalWeighted / totalWeight) * 10) / 10;
}

export async function generateSummary(documentText: string): Promise<DocumentSummary> {
  const ai = getClient();
  const prompt = `You are an AI assistant helping a busy business owner understand a contract without reading the whole thing. Read the contract below and produce a concise, plain-English business summary.

CONTRACT TEXT:
"""
${documentText.slice(0, MAX_DOC_CHARS)}
"""`;

  const interaction = await withRetry(() =>
    ai.interactions.create({
      model: TEXT_MODEL,
      input: prompt,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            executive_summary: { type: 'string' },
            key_obligations: { type: 'array', items: { type: 'string' } },
            important_dates: { type: 'array', items: { type: 'string' } },
            important_clauses: { type: 'array', items: { type: 'string' } },
            recommended_actions: { type: 'array', items: { type: 'string' } },
          },
          required: [
            'executive_summary',
            'key_obligations',
            'important_dates',
            'important_clauses',
            'recommended_actions',
          ],
        },
      },
    })
  );

  return parseJsonResponse<DocumentSummary>(interaction.output_text);
}

export function chunkText(text: string, chunkSize = 800, overlap = 100): string[] {
  const chunks: string[] = [];
  const step = Math.max(1, chunkSize - overlap);
  let start = 0;
  while (start < text.length) {
    const end = start + chunkSize;
    const chunk = text.slice(start, end).trim();
    if (chunk.length > 0) {
      chunks.push(chunk);
    }
    if (end >= text.length) break;
    start += step;
  }
  return chunks;
}

export async function embedText(text: string): Promise<number[]> {
  const ai = getClient();
  const result = await withRetry(() =>
    ai.models.embedContent({
      model: EMBEDDING_MODEL,
      contents: [text],
    })
  );

  const values = result.embeddings?.[0]?.values;
  if (!values || values.length === 0) {
    throw new Error('Embedding API returned an empty vector.');
  }
  return values;
}

export function cosineSimilarity(vecA: number[], vecB: number[]): number {
  const len = Math.min(vecA.length, vecB.length);
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < len; i++) {
    const a = vecA[i] ?? 0;
    const b = vecB[i] ?? 0;
    dot += a * b;
    normA += a * a;
    normB += b * b;
  }
  return dot / (Math.sqrt(normA) * Math.sqrt(normB) + 1e-10);
}

// Bounded in-memory embedding cache so repeat questions against a contract stay fast
const embeddingCache = new Map<string, { chunks: string[]; embeddings: number[][] }>();
const inFlightIndexes = new Map<string, Promise<{ chunks: string[]; embeddings: number[][] }>>();
const MAX_CACHE_ENTRIES = 30;
const EMBED_BATCH_SIZE = 5;

export async function getOrBuildSearchIndex(
  cacheKey: string,
  documentText: string
): Promise<{ chunks: string[]; embeddings: number[][] }> {
  const existing = embeddingCache.get(cacheKey);
  if (existing) {
    return existing;
  }
  const pending = inFlightIndexes.get(cacheKey);
  if (pending) {
    return pending;
  }

  const buildPromise = (async () => {
    const chunks = chunkText(documentText, 800, 100).slice(0, 25);
    const embeddings: number[][] = [];
    for (let i = 0; i < chunks.length; i += EMBED_BATCH_SIZE) {
      const batch = chunks.slice(i, i + EMBED_BATCH_SIZE);
      const batchVectors = await Promise.all(batch.map((chunk) => embedText(chunk)));
      embeddings.push(...batchVectors);
    }
    if (embeddingCache.size >= MAX_CACHE_ENTRIES) {
      const firstKey = embeddingCache.keys().next().value;
      if (firstKey) embeddingCache.delete(firstKey);
    }
    const index = { chunks, embeddings };
    embeddingCache.set(cacheKey, index);
    return index;
  })();

  inFlightIndexes.set(cacheKey, buildPromise);
  try {
    return await buildPromise;
  } finally {
    inFlightIndexes.delete(cacheKey);
  }
}

export async function semanticSearch(
  cacheKey: string,
  documentText: string,
  query: string,
  topK = 3
): Promise<{ answer: string; sources: SearchSource[] }> {
  const { chunks, embeddings } = await getOrBuildSearchIndex(cacheKey, documentText);
  if (chunks.length === 0 || embeddings.length === 0) {
    return {
      answer: 'This document has no searchable text index.',
      sources: [],
    };
  }

  const queryVector = await embedText(query);
  const scored = embeddings.map((vec, index) => ({
    index,
    similarity: cosineSimilarity(queryVector, vec),
  }));
  scored.sort((a, b) => b.similarity - a.similarity);

  const top = scored.slice(0, Math.min(topK, scored.length));
  const relevantChunks = top.map((item) => chunks[item.index] ?? '');
  const context = relevantChunks.join('\n---\n');

  const ai = getClient();
  const prompt = `Answer the user's question using ONLY the context below, which is taken from a legal contract. If the answer isn't in the context, say so honestly.

CONTEXT:
"""
${context}
"""

QUESTION: ${query}

Give a clear, direct answer in plain English.`;

  const interaction = await withRetry(() =>
    ai.interactions.create({
      model: TEXT_MODEL,
      input: prompt,
      store: false,
    })
  );

  const answer = (interaction.output_text ?? '').trim() || 'No answer could be generated.';
  const sources: SearchSource[] = top.map((item) => ({
    chunk_index: item.index + 1,
    similarity: Math.round(item.similarity * 1000) / 1000,
    excerpt: chunks[item.index] ?? '',
  }));

  return { answer, sources };
}
