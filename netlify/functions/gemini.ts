/* Netlify entry for the Gemini proxy (served at /.netlify/functions/gemini). Logic: server/geminiProxy.ts */
import type { Context } from '@netlify/functions'
import { handleGeminiRequest } from '../../server/geminiProxy.ts'

export default function handler(req: Request, context: Context): Promise<Response> {
  return handleGeminiRequest(req, context.ip || req.headers.get('x-nf-client-connection-ip') || 'unknown')
}
