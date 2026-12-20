import { NextRequest, NextResponse } from 'next/server'
import { getSessionDocs, sessions } from '@/lib/sessionStore'
import { readUploadedFile, fileExistsOnDisk } from '@/lib/fileStorage'
import JSZip from 'jszip'

export const dynamic = 'force-dynamic'

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}))
    const type = body.type || 'renamed' // 'renamed' or 'sorted'
    const sessionId = body.session_id

    let docs = sessionId ? getSessionDocs(sessionId) : []
    if (docs.length === 0) {
      sessions.forEach(dList => docs.push(...dList))
    }
    if (docs.length === 0) {
      return NextResponse.json({ success: false, error: 'No documents in session' }, { status: 400 })
    }

    const zip = new JSZip()

    docs.forEach(doc => {
      // 1. Try disk-stored real original binary file
      let fileData: Buffer | null = null
      if (doc.file_path && fileExistsOnDisk(doc.file_path)) {
        fileData = readUploadedFile(doc.file_path)
      }

      // 2. Fallback to base64 buffer
      if (!fileData && doc.buffer_base64) {
        fileData = Buffer.from(doc.buffer_base64, 'base64')
      }

      // 3. Fallback to text content
      if (!fileData && doc.text_content) {
        fileData = Buffer.from(doc.text_content, 'utf-8')
      }

      if (!fileData) {
        fileData = Buffer.from(doc.filename, 'utf-8')
      }

      if (type === 'sorted') {
        const folder = `${doc.category}/${doc.subcategory}`
        zip.folder(folder)?.file(doc.suggested_filename || doc.filename, fileData)
      } else {
        // renamed
        const targetName = doc.suggested_filename || doc.filename
        zip.file(targetName, fileData)
      }
    })

    const zipBuffer = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' })

    return new Response(new Uint8Array(zipBuffer), {
      status: 200,
      headers: {
        'Content-Type': 'application/zip',
        'Content-Disposition': `attachment; filename="DocMind_${type}_documents.zip"`
      }
    })
  } catch (error: any) {
    console.error('ZIP generation error:', error)
    return NextResponse.json({ success: false, error: error.message }, { status: 500 })
  }
}
