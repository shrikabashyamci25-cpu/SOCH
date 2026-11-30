/* Vercel entry for the Gemini proxy (served at /api/gemini; vercel.json maps /.netlify/functions/gemini here).
 * Logic: server/geminiProxy.ts. Set GEMINI_API_KEY in Vercel → Project → Settings → Environment Variables. */
import { handleGeminiRequest } from '../server/geminiProxy.js'

/** Vercel puts the caller's address first in x-forwarded-for. */
function clientIp(req: Request): string {
  return req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || req.headers.get('x-real-ip') || 'unknown'
}

export function GET(req: Request): Promise<Response> {
  return handleGeminiRequest(req, clientIp(req))
}

export function POST(req: Request): Promise<Response> {
  return handleGeminiRequest(req, clientIp(req))
}
