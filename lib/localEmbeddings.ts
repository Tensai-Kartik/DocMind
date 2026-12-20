// Local Dense Vector Embeddings via ONNX / Transformers.js (all-MiniLM-L6-v2)
// $0 Cost, 0 API Calls, 100% Offline, Runs entirely on CPU

let pipelineInstance: any = null
let isInitializing = false
const embeddingCache = new Map<string, number[]>()

async function getPipeline() {
  if (pipelineInstance) return pipelineInstance
  if (isInitializing) {
    // Wait for in-flight init
    while (isInitializing) {
      await new Promise(r => setTimeout(r, 50))
    }
    return pipelineInstance
  }

  isInitializing = true
  try {
    const { pipeline, env } = await import('@xenova/transformers')
    // Configure cache directory
    env.allowLocalModels = true
    pipelineInstance = await pipeline('feature-extraction', 'Xenova/all-MiniLM-L6-v2')
    return pipelineInstance
  } catch (err) {
    console.warn('Transformers.js local ONNX embedding initialization error:', err)
    return null
  } finally {
    isInitializing = false
  }
}

/**
 * Generate 384-dimensional dense semantic vector for input text.
 * Truncates to first 1200 characters for BERT token window.
 */
export async function getEmbedding(text: string): Promise<number[] | null> {
  const clean = (text || '').trim().slice(0, 1200)
  if (!clean) return null

  if (embeddingCache.has(clean)) {
    return embeddingCache.get(clean)!
  }

  try {
    const pipe = await getPipeline()
    if (!pipe) return null

    const output = await pipe(clean, { pooling: 'mean', normalize: true })
    const vector = Array.from(output.data) as number[]
    
    // Cache up to 2,000 vectors in memory
    if (embeddingCache.size > 2000) {
      const firstKey = embeddingCache.keys().next().value
      if (firstKey) embeddingCache.delete(firstKey)
    }
    embeddingCache.set(clean, vector)
    
    return vector
  } catch (err) {
    console.warn('Embedding computation failed:', err)
    return null
  }
}

/**
 * Computes cosine similarity between two normalized 384-dimensional vectors.
 * Returns score between 0.0 and 1.0 (or -1.0 to 1.0).
 */
export function cosineSimilarity(vecA: number[], vecB: number[]): number {
  if (!vecA || !vecB || vecA.length !== vecB.length) return 0
  let dotProduct = 0
  for (let i = 0; i < vecA.length; i++) {
    dotProduct += vecA[i] * vecB[i]
  }
  return Math.max(0, dotProduct)
}
