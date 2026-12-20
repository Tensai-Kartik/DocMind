import { NextRequest, NextResponse } from 'next/server'
import { sessions } from '@/lib/sessionStore'

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({ items: [] }))
  const items = body.items || []

  let renamedCount = 0
  sessions.forEach(docs => {
    docs.forEach(d => {
      const match = items.find((it: any) => it.current_path === d.filename || it.current_path === d.original_filename)
      if (match) {
        d.filename = match.new_filename
        renamedCount++
      }
    })
  })

  return NextResponse.json({
    success: true,
    total_requested: items.length,
    successful_count: renamedCount,
    failed_count: 0
  })
}
