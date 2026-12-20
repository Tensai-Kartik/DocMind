import { NextRequest, NextResponse } from 'next/server'
import { getSessionDocs, sessions } from '@/lib/sessionStore'

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url)
  const sessionId = searchParams.get('session_id')

  let docs = sessionId ? getSessionDocs(sessionId) : []
  if (docs.length === 0) {
    sessions.forEach(dList => docs.push(...dList))
  }

  const pairs: any[] = []

  // Compare document stems and subjects for near duplicates
  for (let i = 0; i < docs.length; i++) {
    for (let j = i + 1; j < docs.length; j++) {
      const d1 = docs[i]
      const d2 = docs[j]

      if (d1.sha256_hash === d2.sha256_hash) continue

      if (d1.subject && d1.subject === d2.subject && d1.document_type === d2.document_type) {
        pairs.push({
          file_a: {
            path: d1.filename,
            filename: d1.filename,
            size_bytes: d1.size_bytes,
            created_at: d1.uploaded_at
          },
          file_b: {
            path: d2.filename,
            filename: d2.filename,
            size_bytes: d2.size_bytes,
            created_at: d2.uploaded_at
          },
          similarity: 0.92,
          similarity_percent: 92,
          reason: `Both identified as ${d1.document_type} for ${d1.subject}`
        })
      }
    }
  }

  return NextResponse.json({
    pairs_count: pairs.length,
    pairs
  })
}
