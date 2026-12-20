import { NextRequest, NextResponse } from 'next/server'
import { getSessionDocs, sessions } from '@/lib/sessionStore'
import { getEmbedding, cosineSimilarity } from '@/lib/localEmbeddings'

export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url)
  const q = (searchParams.get('q') || '').trim()
  const mode = searchParams.get('mode') || 'hybrid'
  const sessionId = searchParams.get('session_id')
  const extensionFilter = (searchParams.get('extension') || '').toLowerCase().trim()

  // Gather documents to search (from session or all uploaded documents)
  let allDocs = sessionId ? getSessionDocs(sessionId) : []
  if (allDocs.length === 0) {
    sessions.forEach(docs => {
      allDocs.push(...docs)
    })
  }

  const matchesExtension = (docExt: string, filter: string) => {
    if (!filter) return true
    const dExt = (docExt || '').toLowerCase()
    if (filter === 'pdf' || filter === '.pdf') return dExt === '.pdf'
    if (['word', 'docx', '.docx', '.doc'].includes(filter)) return ['.docx', '.doc'].includes(dExt)
    if (['slides', 'pptx', '.pptx', '.ppt'].includes(filter)) return ['.pptx', '.ppt'].includes(dExt)
    if (['sheets', 'csv', 'xlsx', '.xlsx', '.csv', '.xls'].includes(filter)) return ['.xlsx', '.xls', '.csv'].includes(dExt)
    if (['images', 'image', 'img', '.png', '.jpg', '.jpeg', '.webp'].includes(filter)) return ['.png', '.jpg', '.jpeg', '.webp', '.gif'].includes(dExt)
    if (['text', 'txt', '.txt', '.md'].includes(filter)) return ['.txt', '.md'].includes(dExt)
    const normalized = filter.startsWith('.') ? filter : `.${filter}`
    return dExt === normalized
  }

  // Filter by extension first
  if (extensionFilter) {
    allDocs = allDocs.filter(d => matchesExtension(d.extension || (d.filename.includes('.') ? '.' + d.filename.split('.').pop() : ''), extensionFilter))
  }

  if (!q) {
    // If no query string, return all matching docs sorted by recency
    const formatted = allDocs.map(doc => ({
      id: doc.id,
      path: doc.filename,
      filename: doc.filename,
      original_filename: doc.original_filename,
      suggested_filename: doc.suggested_filename,
      extension: doc.extension,
      size_bytes: doc.size_bytes,
      sha256_hash: doc.sha256_hash,
      document_type: doc.document_type,
      category: doc.category,
      subcategory: doc.subcategory,
      subject: doc.subject,
      semester: doc.semester !== '—' ? doc.semester : null,
      academic_year: doc.academic_year !== '—' ? doc.academic_year : null,
      text_snippet: doc.text_snippet || doc.text_content?.slice(0, 200) || '',
      text_content: doc.text_content,
      buffer_base64: doc.buffer_base64,
      is_already_optimal: doc.is_already_optimal,
      rename_confidence: doc.rename_confidence,
      is_locked: doc.is_locked,
      score: 100,
      explanation: {
        final_score: 1.0,
        reasons: ['Cataloged document']
      }
    }))

    return NextResponse.json({ query: '', total_hits: formatted.length, results: formatted })
  }

  // 1. Compute Dense Vector Embedding for search query via local ONNX (all-MiniLM-L6-v2)
  let queryEmbedding: number[] | null = null
  try {
    queryEmbedding = await getEmbedding(q)
  } catch (err) {
    console.warn('Query embedding generation error:', err)
  }

  const queryLower = q.toLowerCase()
  const queryTerms = queryLower.split(/\s+/).filter(t => t.length > 1)

  const rankedResults = allDocs.map(doc => {
    let score = 0
    const reasons: string[] = []
    
    const bodyText = (doc.text_content || '').toLowerCase()
    const fileName = (doc.filename || '').toLowerCase()
    const subject = (doc.subject || '').toLowerCase()
    const docType = (doc.document_type || '').toLowerCase()
    const category = (doc.category || '').toLowerCase()
    const subcategory = (doc.subcategory || '').toLowerCase()

    // 0. Dense Semantic Vector Cosine Similarity (Local ONNX)
    if (queryEmbedding && doc.embedding) {
      const cosSim = cosineSimilarity(queryEmbedding, doc.embedding)
      if (cosSim >= 0.20) {
        const denseBoost = Math.round(cosSim * 50)
        score += denseBoost
        reasons.push(`Dense Semantic Match (ONNX Local): ${(cosSim * 100).toFixed(0)}% similarity`)
      }
    }

    // 1. Full phrase match inside document content
    if (bodyText.includes(queryLower)) {
      score += 55
      reasons.push(`Direct phrase match inside document content: "${q}"`)
    }

    // 2. Individual search term matches inside document body
    let bodyTermsMatched: string[] = []
    queryTerms.forEach(term => {
      if (bodyText.includes(term)) {
        bodyTermsMatched.push(term)
      }
    })

    if (bodyTermsMatched.length > 0) {
      const termRatio = bodyTermsMatched.length / queryTerms.length
      score += termRatio * 40
      reasons.push(`Found keywords inside document: ${bodyTermsMatched.slice(0, 4).map(t => `"${t}"`).join(', ')}`)
    }

    // 3. Subject / Category / Document Type semantic match
    if (subject.includes(queryLower) || queryTerms.some(t => subject.includes(t))) {
      score += 25
      reasons.push(`Matches detected subject: ${doc.subject}`)
    }
    if (docType.includes(queryLower) || queryTerms.some(t => docType.includes(t))) {
      score += 20
      reasons.push(`Matches document classification: ${doc.document_type}`)
    }
    if (category.includes(queryLower) || subcategory.includes(queryLower)) {
      score += 15
      reasons.push(`Matches category: ${doc.category} (${doc.subcategory})`)
    }

    // 4. Filename match
    if (fileName.includes(queryLower) || queryTerms.some(t => fileName.includes(t))) {
      score += 15
      reasons.push('Matches filename')
    }

    // 5. Semester / Year match
    if (doc.semester && doc.semester !== '—' && (queryLower.includes(`sem ${doc.semester}`) || queryLower.includes(`semester ${doc.semester}`) || queryLower.includes(`sem${doc.semester}`))) {
      score += 15
      reasons.push(`Matches Semester: ${doc.semester}`)
    }
    if (doc.academic_year && doc.academic_year !== '—' && queryLower.includes(doc.academic_year.toLowerCase())) {
      score += 15
      reasons.push(`Matches Academic Year: ${doc.academic_year}`)
    }

    const finalScore = Math.min(100, Math.round(score))

    // Snippet context around query
    let snippet = doc.text_snippet || ''
    if (bodyTermsMatched.length > 0) {
      const firstTerm = bodyTermsMatched[0]
      const termIdx = bodyText.indexOf(firstTerm)
      if (termIdx !== -1) {
        const start = Math.max(0, termIdx - 40)
        const end = Math.min(doc.text_content.length, termIdx + 120)
        snippet = '...' + doc.text_content.slice(start, end).replace(/\s+/g, ' ') + '...'
      }
    }

    return {
      id: doc.id,
      path: doc.filename,
      filename: doc.filename,
      original_filename: doc.original_filename,
      suggested_filename: doc.suggested_filename,
      extension: doc.extension,
      size_bytes: doc.size_bytes,
      sha256_hash: doc.sha256_hash,
      document_type: doc.document_type,
      category: doc.category,
      subcategory: doc.subcategory,
      subject: doc.subject,
      semester: doc.semester !== '—' ? doc.semester : null,
      academic_year: doc.academic_year !== '—' ? doc.academic_year : null,
      text_snippet: snippet,
      text_content: doc.text_content,
      buffer_base64: doc.buffer_base64,
      is_already_optimal: doc.is_already_optimal,
      rename_confidence: doc.rename_confidence,
      is_locked: doc.is_locked,
      score: finalScore,
      explanation: {
        final_score: finalScore / 100,
        reasons: reasons.length > 0 ? reasons : ['Content relevance match']
      }
    }
  })
  .filter(r => r.score > 12)
  .sort((a, b) => b.score - a.score)

  return NextResponse.json({
    query: q,
    mode,
    total_hits: rankedResults.length,
    results: rankedResults
  })
}
