/* Netlify entry for the Sarvam voice proxy (served at /.netlify/functions/sarvam). Logic: server/sarvamProxy.ts */
import type { Context } from '@netlify/functions'
import { handleSarvamRequest } from '../../server/sarvamProxy.ts'

export default function handler(req: Request, context: Context): Promise<Response> {
  return handleSarvamRequest(req, context.ip || req.headers.get('x-nf-client-connection-ip') || 'unknown')
}
