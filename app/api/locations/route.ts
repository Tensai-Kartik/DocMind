import { NextResponse } from 'next/server'

export async function GET() {
  return NextResponse.json({
    locations: []
  })
}

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}))
  return NextResponse.json({
    success: true,
    location: {
      id: 1,
      path: body.path || 'C:\\IndexedFolder',
      label: body.label || 'Connected Folder',
      file_count: 0,
      last_scanned_at: new Date().toISOString()
    }
  })
}
