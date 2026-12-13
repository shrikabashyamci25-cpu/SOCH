/* Vercel entry for the Sarvam voice proxy (served at /api/sarvam; vercel.json maps /.netlify/functions/sarvam here).
 * Logic: server/sarvamProxy.ts. Set SARVAM_API_KEY in Vercel → Project → Settings → Environment Variables. */
import { handleSarvamRequest } from '../server/sarvamProxy.js'

/** Vercel puts the caller's address first in x-forwarded-for. */
function clientIp(req: Request): string {
  return req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || req.headers.get('x-real-ip') || 'unknown'
}

export function GET(req: Request): Promise<Response> {
  return handleSarvamRequest(req, clientIp(req))
}

export function POST(req: Request): Promise<Response> {
  return handleSarvamRequest(req, clientIp(req))
}
