import type { IncomingMessage, ServerResponse } from 'node:http';
import { generateAgoraRtcToken } from '../src/utils/agoraTokenServerCore';

interface VercelReq extends IncomingMessage {
  method?: string;
  body?: Record<string, unknown>;
  headers: Record<string, string | string[] | undefined>;
}

interface VercelRes extends ServerResponse {
  status: (code: number) => VercelRes;
  json: (payload: unknown) => void;
}

export default function handler(req: VercelReq, res: VercelRes): void {
  const allowedOrigins = (process.env.ALLOWED_ORIGINS ?? '*')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);
  const origin = String(req.headers.origin ?? '');
  const allowOrigin =
    allowedOrigins.includes('*') || !origin
      ? '*'
      : allowedOrigins.includes(origin)
        ? origin
        : '';

  if (allowOrigin) {
    res.setHeader('Access-Control-Allow-Origin', allowOrigin);
  }
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }

  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method Not Allowed. Use POST /get-video-token.' });
    return;
  }

  try {
    const body = (req.body ?? {}) as {
      userId?: string;
      callerUserId?: string;
      listenerId?: string;
      callId?: string;
      channelName?: string;
      uid?: string | number;
      expiry?: number;
    };
    const resolvedUserId = body.userId ?? body.callerUserId ?? '';
    const result = generateAgoraRtcToken({
      appId: process.env.AGORA_APP_ID,
      appCertificate: process.env.AGORA_APP_CERTIFICATE,
      userId: resolvedUserId,
      listenerId: body.listenerId,
      callId: body.callId,
      channelName: body.channelName,
      uid: body.uid ?? resolvedUserId,
      expirySeconds: body.expiry,
    });
    res.status(200).json({
      token: result.token,
      channelName: result.channelName,
      uid: result.uid,
      expiry: result.expiry,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unable to generate Video token.';
    res.status(msg.includes('.env') ? 503 : 400).json({ error: msg });
  }
}
