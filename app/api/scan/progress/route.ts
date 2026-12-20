import { NextResponse } from 'next/server'

export const dynamic = 'force-dynamic'

export async function GET() {
  return NextResponse.json({
    status: 'completed',
    discovered: 0,
    processed: 0,
    skipped: 0,
    updated: 0,
    errors: 0
  })
}
