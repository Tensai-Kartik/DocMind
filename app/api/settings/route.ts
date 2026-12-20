import { NextRequest, NextResponse } from 'next/server'

export interface SettingsData {
  theme: string
  default_search_mode: string
  rename_template: string
  confirm_destructive: boolean
  auto_watch: boolean
  batch_size: number
  semantic_weight: number
  lexical_weight: number
  metadata_weight: number
  gemini_api_key?: string
  enable_cloud_booster?: boolean
}

declare global {
  var __docmind_settings: SettingsData | undefined
}

if (!global.__docmind_settings) {
  global.__docmind_settings = {
    theme: 'light',
    default_search_mode: 'hybrid',
    rename_template: '{subject}_{document_type}_{semester}_{year}',
    confirm_destructive: true,
    auto_watch: true,
    batch_size: 32,
    semantic_weight: 0.55,
    lexical_weight: 0.35,
    metadata_weight: 0.10,
    enable_cloud_booster: true
  }
}

export async function GET() {
  const { gemini_api_key, ...safeSettings } = global.__docmind_settings as SettingsData
  return NextResponse.json(safeSettings)
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json()
    const { gemini_api_key, ...safeUpdates } = body || {}
    global.__docmind_settings = {
      ...(global.__docmind_settings as SettingsData),
      ...safeUpdates
    }
    const { gemini_api_key: _ignored, ...safeSettings } = global.__docmind_settings as SettingsData
    return NextResponse.json({ success: true, settings: safeSettings })
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 400 })
  }
}
