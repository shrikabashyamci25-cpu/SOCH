/* Netlify entry for lecture transcription (served at /.netlify/functions/transcribe). Logic: server/transcribeProxy.ts */
import type { Context } from '@netlify/functions'
import { handleTranscribeRequest } from '../../server/transcribeProxy.ts'

export default function handler(req: Request, context: Context): Promise<Response> {
  return handleTranscribeRequest(req, context.ip || req.headers.get('x-nf-client-connection-ip') || 'unknown')
}
