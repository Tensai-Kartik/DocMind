import { NextRequest, NextResponse } from 'next/server'
import { checkRateLimit } from '@/lib/rateLimiter'
import { boostWithCloudAI } from '@/lib/cloudBooster'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

export async function POST(req: NextRequest) {
  // Extract client IP address for rate limiting
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0].trim() ||
             req.headers.get('x-real-ip') ||
             '127.0.0.1'

  const rateCheck = checkRateLimit(`verify_${ip}`, 60, 86400) // 60 calls/day per client IP
  if (!rateCheck.allowed) {
    return NextResponse.json(
      {
        error: 'Daily Cloud AI verification quota exceeded for this device.',
        reset_in_seconds: rateCheck.resetInSeconds
      },
      {
        status: 429,
        headers: {
          'X-RateLimit-Limit': String(rateCheck.limit),
          'X-RateLimit-Remaining': '0',
          'Retry-After': String(rateCheck.resetInSeconds)
        }
      }
    )
  }

  try {
    const body = await req.json()
    const { filename, extracted_text, evidence, base64_data, first_page_png_base64 } = body

    if (!filename) {
      return NextResponse.json({ error: 'Missing filename' }, { status: 400 })
    }

    const result = await boostWithCloudAI(
      filename,
      extracted_text || '',
      evidence || {
        brandOrProject: null,
        personName: null,
        topHeadings: [],
        detectedYear: null,
        detectedSemester: null,
        documentStructure: 'Unknown'
      },
      base64_data,
      undefined, // strictly reads process.env.GEMINI_API_KEY from Vercel
      first_page_png_base64
    )

    return NextResponse.json(
      {
        success: Boolean(result),
        result
      },
      {
        headers: {
          'X-RateLimit-Limit': String(rateCheck.limit),
          'X-RateLimit-Remaining': String(rateCheck.remaining)
        }
      }
    )
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Internal verification error' }, { status: 500 })
  }
}
