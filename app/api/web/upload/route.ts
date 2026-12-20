import fs from 'fs'
import path from 'path'
import os from 'os'
import { execSync } from 'child_process'
import { NextRequest, NextResponse } from 'next/server'
import JSZip from 'jszip'
import { addSessionDoc, computeSha256, analyzeDocumentContent, UploadedDoc } from '@/lib/sessionStore'
import { getEmbedding } from '@/lib/localEmbeddings'
import { boostWithCloudAI } from '@/lib/cloudBooster'
import { saveUploadedFile } from '@/lib/fileStorage'

export const runtime = 'nodejs'

function decodeXmlEntities(str: string): string {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, dec) => String.fromCharCode(parseInt(dec, 10)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
}

async function extractPptxWithJSZip(buffer: Buffer): Promise<{ text: string; slidesCount: number; title?: string; subtitle?: string }> {
  const zip = await JSZip.loadAsync(buffer)
  const slidePaths = Object.keys(zip.files)
    .filter((p) => /^ppt\/slides\/slide\d+\.xml$/i.test(p))
    .sort((a, b) => {
      const na = parseInt(a.match(/slide(\d+)\.xml/i)?.[1] || '0', 10)
      const nb = parseInt(b.match(/slide(\d+)\.xml/i)?.[1] || '0', 10)
      return na - nb
    })

  const slideTexts: string[] = []
  let firstTitle = ''
  let firstSubtitle = ''

  for (let i = 0; i < slidePaths.length; i++) {
    const xml = await zip.files[slidePaths[i]].async('string')
    const paragraphMatches = xml.match(/<a:p\b[^>]*>[\s\S]*?<\/a:p>/g) || []
    const lines: string[] = []

    for (const pXml of paragraphMatches) {
      const textRuns = pXml.match(/<a:t\b[^>]*>([\s\S]*?)<\/a:t>/g) || []
      const joined = textRuns
        .map((t) => decodeXmlEntities(t.replace(/<a:t\b[^>]*>|<\/a:t>/g, '')))
        .join('')
        .trim()
      if (joined) lines.push(joined)
    }

    if (i === 0 && lines.length > 0) {
      firstTitle = lines[0]
      if (lines.length > 1) firstSubtitle = lines[1]
    }
    if (lines.length > 0) {
      slideTexts.push(lines.join('\n'))
    }
  }

  return {
    text: slideTexts.join('\n\n').trim(),
    slidesCount: Math.max(1, slidePaths.length),
    title: firstTitle || undefined,
    subtitle: firstSubtitle || undefined,
  }
}

export const dynamic = 'force-dynamic'
export const maxDuration = 60

export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData()
    const file = formData.get('file') as File | null
    const sessionId = (formData.get('session_id') as string) || 'default_session'

    if (!file) {
      return NextResponse.json({ success: false, error: 'No file provided' }, { status: 400 })
    }

    const filename = file.name
    const sizeBytes = file.size
    const arrayBuffer = await file.arrayBuffer()
    const buffer = Buffer.from(arrayBuffer)
    const sha256 = computeSha256(buffer)
    const ext = filename.includes('.') ? '.' + filename.split('.').pop()!.toLowerCase() : ''

    const docId = Date.now() + Math.floor(Math.random() * 1000)

    // Save actual binary file buffer to persistent disk cache for direct download and media streaming
    const savedFilePath = saveUploadedFile(sessionId, docId, filename, buffer)

    // Multi-Signal Evidence and Content Extraction
    let extractedText = ''
    let isLocked = false
    let pageCount = 1
    let pdfTitle = ''
    let pdfAuthor = ''
    let aspectRatio = 0.77
    let firstPagePng = ''
    let pptxMeta: { pptxTitle?: string; pptxSubtitle?: string } | undefined

    if (ext === '.pdf') {
      // 1. PyMuPDF (fitz) Primary Deterministic Extractor (local dev only; skipped on Vercel Node runtime)
      let pymupdfSuccess = false
      if (!process.env.VERCEL) {
        try {
          const tmpPath = path.join(os.tmpdir(), `docmind_${Date.now()}_${Math.random().toString(36).substring(7)}.pdf`)
          const tmpOut = path.join(os.tmpdir(), `docmind_out_${Date.now()}_${Math.random().toString(36).substring(7)}.json`)
          fs.writeFileSync(tmpPath, buffer)
          try {
            const pyScript = path.join(process.cwd(), 'lib', 'extractPdf.py')
            execSync(`python "${pyScript}" "${tmpPath}" "${tmpOut}"`, { timeout: 35000, encoding: 'utf-8' })
            if (fs.existsSync(tmpOut)) {
              const parsed = JSON.parse(fs.readFileSync(tmpOut, 'utf-8'))
              if (parsed.success) {
                extractedText = (parsed.text || '').trim()
                isLocked = !!parsed.is_locked
                pageCount = parsed.pages || 1
                pdfTitle = parsed.title || ''
                pdfAuthor = parsed.author || ''
                aspectRatio = parsed.aspect_ratio || 0.77
                firstPagePng = parsed.first_page_png || ''
                pymupdfSuccess = true
              } else if (parsed.is_locked) {
                extractedText = '[Password Protected PDF Document - Secured File]'
                isLocked = true
                pageCount = parsed.pages || 1
                pymupdfSuccess = true
              }
            }
          } finally {
            try { if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath) } catch (e) {}
            try { if (fs.existsSync(tmpOut)) fs.unlinkSync(tmpOut) } catch (e) {}
          }
        } catch (fitzErr) {
          console.warn(`PyMuPDF fitz fallback for ${filename}:`, fitzErr)
        }
      }

      // 2. High-speed pdf-parse fallback if PyMuPDF wasn't used or returned empty on unlocked PDF
      if (!pymupdfSuccess || (!extractedText && !isLocked)) {
        try {
          const pdfParseMod = await import('pdf-parse')
          const PDFParse = pdfParseMod.PDFParse || (pdfParseMod as any).default?.PDFParse
          if (typeof PDFParse === 'function') {
            const parser = new PDFParse({ data: buffer })
            const pdfData = await parser.getText()
            extractedText = pdfData?.text || extractedText || ''
            if (pdfData?.numpages) pageCount = pdfData.numpages
            await parser.destroy()
          }
        } catch (pdfErr: any) {
          console.warn(`PDFParse error for ${filename}:`, pdfErr?.message || pdfErr)
          if (pdfErr?.message?.toLowerCase().includes('password') || filename.toLowerCase().includes('locked')) {
            extractedText = '[Password Protected PDF Document - Secured File]'
            isLocked = true
          }
        }
      }
    } else if (ext === '.pptx' || ext === '.ppt') {
      let pptxPythonSuccess = false
      if (!process.env.VERCEL) {
        try {
          const tmpPptxPath = path.join(os.tmpdir(), `docmind_${Date.now()}_${Math.random().toString(36).substring(7)}.pptx`)
          const tmpPptxOut = path.join(os.tmpdir(), `docmind_out_${Date.now()}_${Math.random().toString(36).substring(7)}.json`)
          fs.writeFileSync(tmpPptxPath, buffer)
          try {
            const pyPptxScript = path.join(process.cwd(), 'lib', 'extractPptx.py')
            execSync(`python "${pyPptxScript}" "${tmpPptxPath}" "${tmpPptxOut}"`, { timeout: 25000, encoding: 'utf-8' })
            if (fs.existsSync(tmpPptxOut)) {
              const parsed = JSON.parse(fs.readFileSync(tmpPptxOut, 'utf-8'))
              if (parsed.success) {
                extractedText = (parsed.text || '').trim()
                pageCount = parsed.slides_count || 1
                pptxMeta = {
                  pptxTitle: parsed.title,
                  pptxSubtitle: parsed.subtitle
                }
                pptxPythonSuccess = true
              }
            }
          } finally {
            try { if (fs.existsSync(tmpPptxPath)) fs.unlinkSync(tmpPptxPath) } catch (e) {}
            try { if (fs.existsSync(tmpPptxOut)) fs.unlinkSync(tmpPptxOut) } catch (e) {}
          }
        } catch (pptxErr) {
          console.warn(`PPTX python extraction fallback for ${filename}:`, pptxErr)
        }
      }

      // Pure-JS JSZip PPTX extractor (works 100% natively on Vercel Serverless!)
      if (!pptxPythonSuccess && ext === '.pptx') {
        try {
          const jsPptx = await extractPptxWithJSZip(buffer)
          extractedText = jsPptx.text
          pageCount = jsPptx.slidesCount
          pptxMeta = {
            pptxTitle: jsPptx.title,
            pptxSubtitle: jsPptx.subtitle
          }
        } catch (jsPptxErr) {
          console.warn(`PPTX JSZip extraction error for ${filename}:`, jsPptxErr)
        }
      }
    } else if (ext === '.docx') {
      try {
        const mammoth = await import('mammoth')
        const extractRawText = mammoth.extractRawText || (mammoth as any).default?.extractRawText
        const docxResult = await extractRawText({ buffer })
        extractedText = docxResult.value || ''
        const lines = extractedText.split('\n').filter((l: string) => l.trim().length > 0)
        pageCount = Math.max(1, Math.ceil(lines.length / 30))
      } catch (docxErr) {
        console.warn(`Mammoth fallback for ${filename}:`, docxErr)
      }
    } else if (ext === '.xlsx' || ext === '.xls') {
      try {
        const xlsxMod = await import('xlsx')
        const xlsx = (xlsxMod as any).default || xlsxMod
        const wb = xlsx.read(buffer, { type: 'buffer' })
        extractedText = wb.SheetNames.map((sheetName: string) => {
          const sheet = wb.Sheets[sheetName]
          return xlsx.utils.sheet_to_txt(sheet)
        }).join('\n')
      } catch (xlsxErr) {
        console.warn(`XLSX fallback for ${filename}:`, xlsxErr)
      }
    } else if (['.txt', '.csv', '.json', '.md', '.rtf', '.html', '.xml', '.log', '.tsv', '.py', '.js', '.ts'].includes(ext)) {
      try {
        extractedText = buffer.toString('utf-8')
      } catch (txtErr) {
        extractedText = buffer.toString('ascii')
      }
    } else {
      // Media / Binary files (video, audio, images, archives)
      extractedText = ''
    }

    const isVideo = ['.webm', '.mp4', '.mov', '.mkv', '.avi', '.flv', '.wmv', '.m4v'].includes(ext)
    const isAudio = ['.mp3', '.wav', '.aac', '.m4a', '.ogg', '.flac'].includes(ext)
    const isImage = ['.png', '.jpg', '.jpeg', '.webp', '.svg', '.gif'].includes(ext)

    // Multi-Signal Evidence Analysis & Grounded Classification
    let analysis = analyzeDocumentContent(filename, extractedText, {
      pageCount,
      pptxTitle: pptxMeta?.pptxTitle,
      pptxSubtitle: pptxMeta?.pptxSubtitle,
      pdfTitle,
      pdfAuthor,
      aspectRatio
    })

    // Clean human snippet
    const cleanSnippet = isVideo
      ? `Video recording file (${ext.replace('.', '').toUpperCase()})`
      : isAudio
      ? `Audio track file (${ext.replace('.', '').toUpperCase()})`
      : isImage
      ? `${analysis.docType} (${ext.replace('.', '').toUpperCase()})`
      : extractedText.replace(/\s+/g, ' ').trim().slice(0, 300) || `${analysis.docType} content`

    // Base64 serialization: include for visual preview only if <= 4MB and is image or small doc (never for large videos)
    const includeBase64 = (sizeBytes <= 4 * 1024 * 1024 && !isVideo && !isAudio) || isImage
    const base64Data = includeBase64 ? buffer.toString('base64') : undefined

    // TIER 2: Strengthened Gemini Verification & Intelligence Layer
    // Flow: Local analysis -> structured evidence -> confidence check -> Gemini verification when needed -> validated final classification/name.
    let verificationRationale: string | undefined
    const currentSettings = global.__docmind_settings
    const apiKey = (process.env.GEMINI_API_KEY || '').trim()
    const cloudBoosterEnabled = currentSettings?.enable_cloud_booster !== false && !!apiKey

    const isGenericOrCryptic = /^(?:doc|document|scan|file|item|img|image|pic|photo|temp|untitled)\d*$/i.test(filename.replace(/\.[^/.]+$/, '').trim())
    const isSparseText = extractedText.trim().length < 100 && !isLocked && !isVideo && !isAudio
    const isGeneralFallback = analysis.category === 'Other' || analysis.docType === 'General Document'
    const isLowConfidence = analysis.confidence < 85

    // Quota-optimized: Preserves API calls. Only triggers when local model is uncertain, fails to classify, or has sparse text/scanned images
    const needsVerification = 
      !analysis.isAlreadyOptimal && (
        isLowConfidence || 
        isGeneralFallback || 
        isSparseText || 
        (isGenericOrCryptic && (!analysis.evidence?.hasDirectContentProof || analysis.confidence < 95)) ||
        (isImage && !analysis.evidence?.hasDirectContentProof)
      )

    if (cloudBoosterEnabled && apiKey && needsVerification) {
      try {
        const geminiPdfPayload = !firstPagePng && ext === '.pdf' && sizeBytes <= 8 * 1024 * 1024
          ? (base64Data || buffer.toString('base64'))
          : base64Data
        const boosted = await boostWithCloudAI(filename, extractedText, analysis.evidence!, geminiPdfPayload, apiKey, firstPagePng || undefined)
        if (boosted) {
          const baseName = filename.split(/[/\\]/).pop() || filename
          const nextSuggested = boosted.suggested_filename || analysis.suggestedName
          analysis = {
            ...analysis,
            category: boosted.category || analysis.category,
            subcategory: boosted.subcategory || analysis.subcategory,
            docType: boosted.document_type || analysis.docType,
            subject: boosted.subject || analysis.subject,
            semester: boosted.semester || analysis.semester,
            year: boosted.year || analysis.year,
            suggestedName: nextSuggested,
            confidence: Math.max(analysis.confidence, boosted.confidence || 96),
            isAlreadyOptimal: nextSuggested.toLowerCase() === baseName.toLowerCase()
          }
          verificationRationale = boosted.verification_rationale
        }
      } catch (boostErr) {
        console.warn('Gemini verification fallback skipped:', boostErr)
      }
    }

    // Local 384-dimensional dense vector embeddings via ONNX (all-MiniLM-L6-v2)
    let docEmbedding: number[] | undefined
    try {
      const textToEmbed = `${filename} ${analysis.docType} ${analysis.category} ${analysis.subcategory} ${analysis.subject} ${cleanSnippet}`.slice(0, 1000)
      const vec = await getEmbedding(textToEmbed)
      if (vec) docEmbedding = vec
    } catch (embErr) {
      console.warn('Local embedding computation error:', embErr)
    }

    const doc: UploadedDoc = {
      id: docId,
      session_id: sessionId,
      filename: filename,
      original_filename: filename,
      file_path: savedFilePath,
      extension: ext,
      size_bytes: sizeBytes,
      sha256_hash: sha256,
      uploaded_at: new Date().toISOString(),
      text_content: extractedText,
      text_snippet: cleanSnippet || 'Extracted document content',
      document_type: analysis.docType,
      category: analysis.category,
      subcategory: analysis.subcategory,
      subject: analysis.subject,
      semester: analysis.semester,
      academic_year: analysis.year,
      organization: analysis.organization,
      suggested_filename: analysis.suggestedName,
      rename_confidence: analysis.confidence,
      is_already_optimal: analysis.isAlreadyOptimal,
      is_locked: isLocked,
      evidence: analysis.evidence,
      verification_rationale: verificationRationale,
      detected_entities: {
        Subject: analysis.subject,
        Type: analysis.docType,
        Semester: analysis.semester,
        Year: analysis.year,
        Keywords: analysis.keywords
      },
      buffer_base64: base64Data,
      embedding: docEmbedding
    }

    addSessionDoc(sessionId, doc)

    return NextResponse.json({
      success: true,
      doc: {
        ...doc,
        path: filename
      }
    })
  } catch (error: any) {
    console.error('Upload handler error:', error)
    return NextResponse.json({ success: false, error: error.message }, { status: 500 })
  }
}
