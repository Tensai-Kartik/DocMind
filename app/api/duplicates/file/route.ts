import { NextRequest, NextResponse } from 'next/server'
import { sessions } from '@/lib/sessionStore'

export async function DELETE(req: NextRequest) {
  const body = await req.json().catch(() => ({}))
  const filePath = body.file_path

  sessions.forEach((docs, sid) => {
    const filtered = docs.filter(d => d.filename !== filePath)
    sessions.set(sid, filtered)
  })

  return NextResponse.json({
    success: true,
    message: `File ${filePath} removed`
  })
}
