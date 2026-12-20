import { NextResponse } from 'next/server'
import { sessions } from '@/lib/sessionStore'

export const dynamic = 'force-dynamic'

export async function GET() {
  let docCount = 0
  sessions.forEach(docs => {
    docCount += docs.length
  })

  return NextResponse.json({
    status: 'online',
    app_name: 'DocMind',
    tagline: 'Find anything. Even if you forgot its name.',
    indexed_documents_count: docCount,
    connected_locations_count: 0,
    is_scanning: false,
    scan_progress: {
      status: 'idle',
      current_location: '',
      discovered: 0,
      processed: 0,
      skipped: 0,
      updated: 0,
      errors: 0,
      total: 0
    }
  })
}
