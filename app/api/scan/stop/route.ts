import { NextResponse } from 'next/server'

export async function POST() {
  if (!process.env.VERCEL) {
    try {
      const res = await fetch('http://127.0.0.1:8000/api/scan/stop', {
        method: 'POST',
        signal: AbortSignal.timeout(2000)
      })
      if (res.ok) {
        const data = await res.json()
        return NextResponse.json(data)
      }
    } catch {
      // In web-only mode without desktop backend
    }
  }

  return NextResponse.json({ success: true, message: 'Scan stopped.' })
}
