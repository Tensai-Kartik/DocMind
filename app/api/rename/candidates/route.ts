import { NextRequest, NextResponse } from 'next/server'
import { getSessionDocs, sessions } from '@/lib/sessionStore'

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url)
  const sessionId = searchParams.get('session_id')

  let docs = sessionId ? getSessionDocs(sessionId) : []
  if (docs.length === 0) {
    sessions.forEach(dList => docs.push(...dList))
  }

  // Filter candidates whose current name is different from suggested name or looks like a generic name
  const candidates = docs.map(doc => ({
    current_path: doc.filename,
    current_filename: doc.filename,
    suggested_filename: doc.suggested_filename,
    confidence: doc.rename_confidence,
    is_already_optimal: doc.is_already_optimal || (doc.suggested_filename === doc.filename),
    has_collision: false,
    reason: `Identified as ${doc.document_type} with subject ${doc.subject}`,
    detected_entities: doc.detected_entities
  }))

  const highConfidenceCount = candidates.filter(c => c.confidence >= 80).length
  const needReviewCount = candidates.filter(c => c.confidence < 80).length

  return NextResponse.json({
    total_candidates: candidates.length,
    high_confidence_count: highConfidenceCount,
    need_review_count: needReviewCount,
    candidates
  })
}
