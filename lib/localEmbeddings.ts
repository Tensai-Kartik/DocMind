import os from 'os'
import path from 'path'

// Local Dense Vector Embeddings via ONNX / Transformers.js (all-MiniLM-L6-v2)
// Runs on local Node.js CPU; on Vercel serverless (read-only FS & native addon limits),
// falls back cleanly to a deterministic 384-D normalized token projection so uploads
// and search never crash with HTTP 500 / FUNCTION_INVOCATION_FAILED.

const EMBEDDING_DIM = 384
let pipelineInstance: any = null
let isInitializing = false
let initFailed = false
const embeddingCache = new Map<string, number[]>()

function fastHashEmbedding(text: string): number[] {
  const vec = new Array<number>(EMBEDDING_DIM).fill(0)
  const tokens = text.toLowerCase().slice(0, 4000).match(/[a-z0-9]{2,}/g) || []
  if (tokens.length === 0) return vec

  for (const tok of tokens) {
    // Deterministic FNV-1a style hash for zero-dependency cross-platform stability
    let h = 2166136261
    for (let i = 0; i < tok.length; i++) {
      h ^= tok.charCodeAt(i)
      h = Math.imul(h, 16777619)
    }
    const idx = Math.abs(h) % EMBEDDING_DIM
    const sign = ((h >>> 16) & 1) === 0 ? 1 : -1
    vec[idx] += sign
  }

  let normSq = 0
  for (let i = 0; i < EMBEDDING_DIM; i++) normSq += vec[i] * vec[i]
  const norm = Math.sqrt(normSq)
  if (norm > 0) {
    for (let i = 0; i < EMBEDDING_DIM; i++) vec[i] /= norm
  }
  return vec
}

async function getPipeline() {
  // Never load native onnxruntime-node / sharp inside Vercel Lambda serverless
  if (process.env.VERCEL || process.env.DISABLE_LOCAL_ONNX === '1') {
    return null
  }
  if (pipelineInstance) return pipelineInstance
  if (initFailed) return null
  if (isInitializing) {
    let waited = 0
    while (isInitializing && waited < 10000) {
      await new Promise(r => setTimeout(r, 50))
      waited += 50
    }
    return pipelineInstance
  }

  isInitializing = true
  try {
    const { pipeline, env } = await import('@xenova/transformers')
    env.allowLocalModels = true
    env.cacheDir = path.join(os.tmpdir(), 'docmind_transformers_cache')
    pipelineInstance = await pipeline('feature-extraction', 'Xenova/all-MiniLM-L6-v2')
    return pipelineInstance
  } catch (err) {
    console.warn('Transformers.js local ONNX unavailable, using hash fallback:', err)
    initFailed = true
    return null
  } finally {
    isInitializing = false
  }
}

/**
 * Generate 384-dimensional normalized vector for input text.
 */
export async function getEmbedding(text: string): Promise<number[] | null> {
  const clean = (text || '').trim().slice(0, 1200)
  if (!clean) return null

  if (embeddingCache.has(clean)) {
    return embeddingCache.get(clean)!
  }

  try {
    const pipe = await getPipeline()
    const vector = pipe
      ? (Array.from((await pipe(clean, { pooling: 'mean', normalize: true })).data) as number[])
      : fastHashEmbedding(clean)

    if (embeddingCache.size > 2000) {
      const firstKey = embeddingCache.keys().next().value
      if (firstKey) embeddingCache.delete(firstKey)
    }
    embeddingCache.set(clean, vector)
    return vector
  } catch (err) {
    console.warn('Embedding computation failed, using hash fallback:', err)
    return fastHashEmbedding(clean)
  }
}

/**
 * Computes cosine similarity between two normalized 384-dimensional vectors.
 */
export function cosineSimilarity(vecA: number[], vecB: number[]): number {
  if (!vecA || !vecB || vecA.length !== vecB.length) return 0
  let dotProduct = 0
  for (let i = 0; i < vecA.length; i++) {
    dotProduct += vecA[i] * vecB[i]
  }
  return Math.max(0, dotProduct)
}
