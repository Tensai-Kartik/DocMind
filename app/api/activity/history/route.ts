import { NextRequest, NextResponse } from 'next/server'
import { getSessionDocs } from '@/lib/sessionStore'

export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url)
  const sessionId = searchParams.get('session_id')

  // Try Desktop Python FastAPI backend first (skip on Vercel serverless)
  if (!process.env.VERCEL) {
    try {
      const res = await fetch('http://127.0.0.1:8000/api/activity/history', {
        signal: AbortSignal.timeout(1500)
      })
      if (res.ok) {
        const data = await res.json()
        return NextResponse.json(data)
      }
    } catch {
      // Desktop backend not running, fallback to Web session memory
    }
  }

  const docs = sessionId ? getSessionDocs(sessionId) : []
  const history = docs.map((d, idx) => ({
    id: idx + 1,
    action_type: d.is_already_optimal ? 'index' : 'rename',
    target_path: d.filename,
    details: {
      original_filename: d.original_filename || d.filename,
      new_filename: d.suggested_filename,
      category: d.category,
      document_type: d.document_type,
      subject: d.subject
    },
    created_at: d.uploaded_at || new Date().toISOString()
  }))

  return NextResponse.json({ history })
}
