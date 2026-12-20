import { NextRequest, NextResponse } from 'next/server'
import { sortHistory, sessions } from '@/lib/sessionStore'

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({ moves: [] }))
  const moves = body.moves || []

  const batchId = 'sort_batch_' + Date.now()
  sortHistory.push({
    batch_id: batchId,
    timestamp: new Date().toISOString(),
    moves
  })

  return NextResponse.json({
    success: true,
    batch_id: batchId,
    success_count: moves.length,
    failed_count: 0
  })
}
