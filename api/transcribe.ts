/* Vercel entry for lecture transcription (served at /api/transcribe; vercel.json maps
 * /.netlify/functions/transcribe here). Logic: server/transcribeProxy.ts. Set SARVAM_API_KEY in Vercel env vars. */
import { handleTranscribeRequest } from '../server/transcribeProxy.js'

function clientIp(req: Request): string {
  return req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || req.headers.get('x-real-ip') || 'unknown'
}

export function GET(req: Request): Promise<Response> {
  return handleTranscribeRequest(req, clientIp(req))
}

export function POST(req: Request): Promise<Response> {
  return handleTranscribeRequest(req, clientIp(req))
}
