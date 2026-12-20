import { NextRequest, NextResponse } from 'next/server'
import { checkRateLimit } from '@/lib/rateLimiter'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

export async function POST(req: NextRequest) {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0].trim() ||
             req.headers.get('x-real-ip') ||
             '127.0.0.1'

  const rateCheck = checkRateLimit(`sum_${ip}`, 80, 86400) // 80 summaries/day per device
  if (!rateCheck.allowed) {
    return NextResponse.json(
      {
        error: 'Daily document summary quota reached for this device. Please try again tomorrow.',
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

  const apiKey = (process.env.GEMINI_API_KEY || '').trim()
  if (!apiKey) {
    return NextResponse.json(
      { error: 'Gemini API is not configured on this server.' },
      { status: 503 }
    )
  }

  try {
    const body = await req.json()
    const { filename, text_content, document_type, subject, base64_data } = body

    if (!filename && !text_content && !base64_data) {
      return NextResponse.json({ error: 'Missing document content or filename' }, { status: 400 })
    }

    const ext = filename?.includes('.') ? '.' + filename.split('.').pop()!.toLowerCase() : ''
    const cleanText = (text_content || '').replace(/\s+/g, ' ').slice(0, 14000)

    const prompt = `You are DocMind's Document Intelligence Summarizer.
Analyze this document and generate a structured, highly informative executive summary.

DOCUMENT CONTEXT:
- Filename: "${filename || 'Document'}"
- Extension: "${ext}"
- Suspected Type: "${document_type || 'Unknown'}"
- Suspected Subject: "${subject || 'General'}"
- Document Text Extract:
"${cleanText}"

INSTRUCTIONS:
1. Provide a clear, natural-sounding title for the document.
2. In 'executive_summary', write 2 to 3 well-written, informative paragraphs summarizing what this document is about, its context, purpose, and conclusions.
3. In 'key_takeaways', list 4 to 7 bullet points capturing key takeaways, topics tested, important provisions, or findings.
4. In 'document_insights':
   - If this is an Exam / Question Paper (PYQ): identify Subject, Semester, Exam Mode, Total Marks, duration, and list 3-5 major questions/topics asked.
   - If this is a Book / Novel / Literature: identify Author, Genre, core theme, and brief synopsis.
   - If this is a Project Report / Thesis: identify Project Title, Problem Solved, Tech Stack / Methodology, and Results.
   - If this is a Resume / CV: identify Candidate Name, Target Role, Top Skills, and Experience Summary.
   - If this is an Invoice / Financial Bill: identify Vendor, Total Amount, Date, and Category.
   - If this is a Certificate / ID: identify Recipient, Issuing Institution, and Credential Details.
   - Otherwise: provide notable specifics found in the text.
5. Estimate reading time in minutes.

Respond ONLY with valid JSON in this exact structure:
{
  "title": "Clean Document Title",
  "document_type": "string",
  "subject_or_category": "string",
  "reading_time_minutes": 2,
  "executive_summary": "Paragraph 1...\\n\\nParagraph 2...",
  "key_takeaways": [
    "Key point 1",
    "Key point 2",
    "Key point 3"
  ],
  "document_insights": {
    "key_topics": ["Topic A", "Topic B"],
    "highlights": "Specific notes about questions, marks, authors, or figures"
  }
}`

    const parts: any[] = [{ text: prompt }]

    if (base64_data && (!cleanText || cleanText.length < 50)) {
      let mimeType = 'application/pdf'
      if (['.png', '.jpg', '.jpeg', '.webp'].includes(ext)) {
        mimeType = ext === '.png' ? 'image/png' : 'image/jpeg'
      }
      parts.push({
        inline_data: {
          mime_type: mimeType,
          data: base64_data
        }
      })
    }

    const models = ['gemini-2.5-flash', 'gemini-1.5-flash', 'gemini-2.0-flash']
    let parsedSummary: any = null

    for (const model of models) {
      try {
        const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts }],
            generationConfig: {
              temperature: 0.2,
              maxOutputTokens: 1200,
              responseMimeType: 'application/json'
            }
          }),
          signal: AbortSignal.timeout(30000)
        })

        if (!res.ok) continue
        const data = await res.json()
        const rawJson = data?.candidates?.[0]?.content?.parts?.[0]?.text
        if (rawJson) {
          parsedSummary = JSON.parse(rawJson)
          break
        }
      } catch (e) {
        console.warn(`Summary attempt with ${model} failed:`, e)
      }
    }

    if (!parsedSummary) {
      // Heuristic fallback if Gemini API is unreachable or busy
      parsedSummary = {
        title: filename.replace(/\.[^/.]+$/, '').replace(/_/g, ' '),
        document_type: document_type || 'Document',
        subject_or_category: subject || 'General',
        reading_time_minutes: Math.max(1, Math.ceil(cleanText.split(' ').length / 200)),
        executive_summary: cleanText
          ? `This document appears to be a ${document_type || 'file'} regarding ${subject || 'its designated subject'}. It contains approximately ${cleanText.split(' ').length} words covering key references and structure.`
          : 'Document uploaded with minimal digital text. Visual examination suggested.',
        key_takeaways: [
          `Format: ${ext.toUpperCase() || 'File'}`,
          `Classification: ${document_type || 'General Document'}`,
          `Subject: ${subject || 'General'}`
        ],
        document_insights: {
          key_topics: [subject || 'Overview'],
          highlights: 'Summary generated with local heuristic fallback.'
        }
      }
    }

    return NextResponse.json(
      {
        success: true,
        summary: parsedSummary
      },
      {
        headers: {
          'X-RateLimit-Limit': String(rateCheck.limit),
          'X-RateLimit-Remaining': String(rateCheck.remaining)
        }
      }
    )
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Summarization failed' }, { status: 500 })
  }
}
