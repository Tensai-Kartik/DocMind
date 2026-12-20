import { NextRequest, NextResponse } from 'next/server'
import { getSessionDocs, sessions } from '@/lib/sessionStore'

export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url)
  const sessionId = searchParams.get('session_id')

  // Try Desktop Python FastAPI backend first (skip on Vercel serverless)
  if (!process.env.VERCEL) {
    try {
      const res = await fetch('http://127.0.0.1:8000/api/activity/stats', {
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

  let docs = sessionId ? getSessionDocs(sessionId) : []
  if (docs.length === 0) {
    sessions.forEach(dList => docs.push(...dList))
  }

  const categories: Record<string, number> = {}
  const extensions: Record<string, number> = {}
  let renamedCount = 0

  docs.forEach(d => {
    const cat = d.category || 'Other'
    categories[cat] = (categories[cat] || 0) + 1
    const ext = d.extension || (d.filename.includes('.') ? '.' + d.filename.split('.').pop() : '.file')
    extensions[ext] = (extensions[ext] || 0) + 1
    if (!d.is_already_optimal && d.suggested_filename !== d.filename) {
      renamedCount += 1
    }
  })

  return NextResponse.json({
    total_documents: docs.length,
    renamed_count: renamedCount,
    sorted_count: docs.length > 0 ? docs.length : 0,
    duplicates_resolved: 0,
    categories,
    extensions
  })
}
