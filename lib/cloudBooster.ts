import { DocumentEvidence } from './evidenceExtractor'

// Tier 2: Strengthened Gemini Verification & Intelligence Layer
// Invoked ONLY when local engine has low confidence (< 85%), sparse/scanned text, or unclassified fallback
// Preserves quota by using lightweight gemini-3.1-flash-lite and Page-1 PNG thumbnails for scanned PDFs

export interface CloudAnalysisResult {
  category: string
  subcategory: string
  document_type: string
  subject: string
  semester?: string
  year?: string
  exam_season?: string
  exam_mode?: string
  suggested_filename: string
  confidence: number
  verified_brand?: string
  verified_person?: string
  verification_rationale?: string
}

export async function boostWithCloudAI(
  filename: string,
  extractedText: string,
  evidence: DocumentEvidence,
  base64Data?: string,
  apiKeyOverride?: string,
  firstPagePngBase64?: string
): Promise<CloudAnalysisResult | null> {
  const apiKey = (apiKeyOverride || process.env.GEMINI_API_KEY || '').trim()
  if (!apiKey) return null

  try {
    const ext = filename.includes('.') ? '.' + filename.split('.').pop()!.toLowerCase() : ''
    const isImage = ['.png', '.jpg', '.jpeg', '.webp', '.gif'].includes(ext)
    const isPdf = ext === '.pdf'

    const prompt = `You are DocMind's Document Verification & Intelligence Engine.
Analyze this file (visual pages/images attached via inline data) along with preliminary local evidence. Validate the true identity, document type, subject, and generate the canonical filename.

PRELIMINARY EVIDENCE:
- Filename: "${filename}"
- Extension: "${ext}"
- Preliminary Document Structure: "${evidence.documentStructure}"
- Suspected Brand / Project: "${evidence.brandOrProject || 'None detected'}"
- Suspected Person Name: "${evidence.personName || 'None detected'}"
- Top Headings: ${JSON.stringify(evidence.topHeadings.slice(0, 5))}
- Text Snippet: "${(extractedText || '').replace(/\s+/g, ' ').slice(0, 1200)}"

CRITICAL NOMENCLATURE & CLASSIFICATION RULES:
1. Academic Question Papers / PYQs (Exam Papers):
   - Read the top exam header VERY carefully (including scanned headers/stamps).
   - Extract ALL visible fields: Subject Name, Semester (e.g. Sem3, Sem4, Sem5, Sem6, Sem7, Sem8), Season (Winter or Summer; infer Winter for Nov/Dec, Summer for Apr/May/Jun), Mode (Regular, Supplementary, Backlog, Reappear, ATKT, Regular_Supplementary), and Year (e.g. 2023, 2024).
   - Mandatory Nomenclature: "[Subject]_[SemN]_[Winter/Summer]_[Regular/Supplementary]_[Year]_Question_Paper${ext}" (omit any field genuinely not present in the paper; NEVER invent fields).
   - Example: "Operating_Systems_Sem5_Winter_Regular_2024_Question_Paper.pdf" or "DBMS_Sem4_Summer_Supplementary_2023_Question_Paper.pdf".
   - Category: "Academic", subcategory: "Question Papers", verified_doc_type: "Question Paper".
2. Scanned Certificates & IDs (e.g. doc4358934.pdf):
   - Inspect visual headings/seals carefully.
   - Caste Certificate -> category: "Certificates", subcategory: "Category Certificates", suggested_filename: "[Person_Name_]Caste_Certificate${ext}".
   - Bonafide Certificate -> category: "Academic", subcategory: "Bonafide Certificates", suggested_filename: "[Student_Name_]Bonafide_Certificate${ext}".
   - Internship Completion Certificate -> category: "Certificates", subcategory: "Internship Certificates", suggested_filename: "[Company]_[Person]_Internship_Completion_Certificate${ext}".
   - Aadhaar / PAN / Passport -> category: "Identity & Personal", subcategory: "Government ID".
3. Presentations & Slide Decks (including PPT converted to PDF like doc123.pdf):
   - Identify the core PROJECT / BRAND name and topic from Slide 1 (e.g. "Kyra" project, "AI Assistant" topic).
   - Standard name: "[Project]_[Topic]_Presentation${ext}". Category: "Professional", subcategory: "Presentations".
4. Resumes / CVs:
   - Identify the CANDIDATE'S name at the top. Standard name: "[Candidate_Name]_Resume${ext}". Category: "Professional", subcategory: "Resumes".
5. Offer Letters:
   - Category: "Professional", subcategory: "Offer Letters", suggested_filename: "[Company]_[Person_]Offer_Letter${ext}".
6. Logos & Brand Assets:
   - Standard name: "[Brand]_[AssetType]${ext}" (e.g. "Kyra_Logo.png", "DigitalFrame_Logo.png"). Category: "Visual Assets", subcategory: "Logos & Branding".
7. Project Reports & Theses:
   - Extract project title from Page 1 Cover Page (ignore internal group member certificates). Standard name: "[Project_Title]_Project_Report${ext}".
8. DO NOT hallucinate. Ground every field strictly in visual or textual evidence.

Respond ONLY with valid JSON in this exact structure:
{
  "verified_brand_or_project": "string or empty",
  "verified_person_name": "string or empty",
  "verified_doc_type": "string",
  "verified_subject": "string",
  "semester": "single digit 1-8 or empty string",
  "year": "4-digit year like 2024 or empty string",
  "exam_season": "Winter | Summer | Spring | Autumn | empty string",
  "exam_mode": "Regular | Supplementary | Backlog | Reappear | Regular_Supplementary | empty string",
  "category": "Academic" | "Professional" | "Certificates" | "Identity & Personal" | "Financial" | "Books & Literature" | "Visual Assets" | "Media" | "Other",
  "subcategory": "string",
  "suggested_filename": "string with original extension using underscores",
  "confidence": number between 90 and 99,
  "verification_rationale": "one concise sentence explaining verified evidence"
}`

    const parts: any[] = [{ text: prompt }]

    // Quota-optimized visual payload:
    // Prefer lightweight Page-1 PNG for PDFs when rendered by PyMuPDF; else send image or PDF inline data
    if (isPdf && firstPagePngBase64) {
      parts.push({
        inline_data: {
          mime_type: 'image/png',
          data: firstPagePngBase64
        }
      })
    } else if ((isImage || isPdf) && base64Data) {
      let mimeType = 'application/pdf'
      if (isImage) {
        if (ext === '.png') mimeType = 'image/png'
        else if (ext === '.webp') mimeType = 'image/webp'
        else if (ext === '.gif') mimeType = 'image/gif'
        else mimeType = 'image/jpeg'
      }

      parts.push({
        inline_data: {
          mime_type: mimeType,
          data: base64Data
        }
      })
    }

    const modelsToTry = ['gemini-3.1-flash-lite', 'gemini-3.5-flash-lite']
    let parsed: any = null

    for (const model of modelsToTry) {
      try {
        const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts }],
            generationConfig: {
              temperature: 0.1,
              maxOutputTokens: 350,
              responseMimeType: 'application/json'
            }
          }),
          signal: AbortSignal.timeout(25000)
        })

        if (!res.ok) continue

        const data = await res.json()
        const rawJson = data?.candidates?.[0]?.content?.parts?.[0]?.text
        if (rawJson) {
          parsed = JSON.parse(rawJson)
          break
        }
      } catch (err) {
        console.warn(`Model ${model} attempt failed:`, err)
      }
    }

    if (!parsed) return null

    // Ensure valid extension on suggested filename
    let targetName = (parsed.suggested_filename || filename).trim()
    if (ext && !targetName.toLowerCase().endsWith(ext)) {
      targetName = targetName.replace(/\.[^/.]+$/, '') + ext
    }

    return {
      category: parsed.category || 'Other',
      subcategory: parsed.subcategory || 'General Documents',
      document_type: parsed.verified_doc_type || 'Document',
      subject: parsed.verified_subject || parsed.verified_brand_or_project || 'Document',
      semester: parsed.semester ? String(parsed.semester).replace(/[^1-8]/g, '') || undefined : undefined,
      year: parsed.year ? String(parsed.year).match(/20[1-3][0-9]/)?.[0] || undefined : undefined,
      exam_season: parsed.exam_season || undefined,
      exam_mode: parsed.exam_mode || undefined,
      suggested_filename: targetName,
      confidence: Math.max(90, Math.min(99, parsed.confidence || 96)),
      verified_brand: parsed.verified_brand_or_project || undefined,
      verified_person: parsed.verified_person_name || undefined,
      verification_rationale: parsed.verification_rationale || 'Verified by Gemini Multi-Modal Intelligence'
    }
  } catch (err) {
    console.warn('Gemini verification fallback skipped:', err)
    return null
  }
}
