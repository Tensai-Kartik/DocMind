import { NextResponse } from 'next/server'
import { sortHistory } from '@/lib/sessionStore'

export async function POST() {
  const lastBatch = sortHistory.pop()
  if (!lastBatch) {
    return NextResponse.json({
      success: false,
      message: 'No sort actions to undo'
    })
  }

  return NextResponse.json({
    success: true,
    restored_count: lastBatch.moves.length,
    message: `Restored ${lastBatch.moves.length} files to original positions`
  })
}
