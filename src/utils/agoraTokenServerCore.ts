import crypto from 'node:crypto';
import cors from 'cors';
import express, { type Request, type Response, type Router } from 'express';
import agoraToken from 'agora-token';

const { RtcRole, RtcTokenBuilder } = agoraToken;

export const AGORA_TOKEN_EXPIRY_SECONDS = 7200; // 2 Hours
export const AGORA_TOKEN_REFRESH_BUFFER_SECONDS = 300; // Refresh 5 minutes before expiry

export interface AgoraTokenResponse {
  token: string;
  channelName: string;
  uid: string | number;
  expiry: number;
}

export interface AgoraTokenGenerationInput {
  appId: string | undefined;
  appCertificate: string | undefined;
  userId?: string;
  listenerId?: string;
  callId?: string;
  channelName?: string;
  uid?: string | number;
  expirySeconds?: number;
}

export function isPlaceholderAgoraCredential(value: string | undefined): boolean {
  const trimmed = (value ?? '').trim();
  if (!trimmed) return true;
  const lower = trimmed.toLowerCase();
  if (
    lower.includes('your_agora') ||
    lower.includes('my_agora') ||
    lower.includes('placeholder') ||
    lower.includes('dummy') ||
    lower.includes('example') ||
    lower === 'test'
  ) {
    return true;
  }
  return trimmed.length < 16;
}

/**
 * Builds a unique Agora-safe RTC channel name for a 1-to-1 call.
 * Format: UserID_ListenerID (plus optional callId suffix for per-call uniqueness),
 * sanitized to valid Agora ASCII characters and bounded strictly below 64 bytes.
 */
export function buildAgoraChannelName(params: {
  userId: string;
  listenerId: string;
  callId?: string;
}): string {
  const cleanUser = String(params.userId ?? '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '');
  const cleanListener = String(params.listenerId ?? '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '');
  const cleanCall = String(params.callId ?? '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '');

  if (!cleanUser || !cleanListener) {
    throw new Error('Both userId and listenerId are required to build channelName.');
  }

  const base = cleanCall
    ? `${cleanUser}_${cleanListener}_${cleanCall}`
    : `${cleanUser}_${cleanListener}`;

  if (Buffer.byteLength(base, 'utf8') <= 63) {
    return base;
  }

  // Deterministic short hash guarantees uniqueness while keeping length < 64 bytes
  const digest = crypto
    .createHash('sha256')
    .update(base)
    .digest('hex')
    .slice(0, 12);
  const compact = `${cleanUser.slice(0, 20)}_${cleanListener.slice(0, 20)}_${digest}`;
  return compact.slice(0, 63);
}

export function sanitizeAgoraChannelName(rawChannel: string): string {
  const cleaned = String(rawChannel ?? '')
    .trim()
    .replace(/[^a-zA-Z0-9_!#$%&()+\-:;<=.>?@[\]^{}|~, ]/g, '_');
  if (!cleaned) {
    throw new Error('channelName is required.');
  }
  if (Buffer.byteLength(cleaned, 'utf8') <= 63) {
    return cleaned;
  }
  const digest = crypto
    .createHash('sha256')
    .update(cleaned)
    .digest('hex')
    .slice(0, 10);
  return `${cleaned.slice(0, 52)}_${digest}`;
}

export function normalizeAgoraUid(rawUid: string | number | undefined): string | number {
  if (typeof rawUid === 'number') {
    if (!Number.isInteger(rawUid) || rawUid < 0 || rawUid > 4294967295) {
      throw new Error('Numeric uid must be an unsigned 32-bit integer (0..4294967295).');
    }
    return rawUid;
  }
  const strUid = String(rawUid ?? '').trim();
  if (!strUid) {
    throw new Error('uid (joining User ID) is required.');
  }
  if (/^\d+$/.test(strUid)) {
    const parsed = Number(strUid);
    if (Number.isSafeInteger(parsed) && parsed >= 0 && parsed <= 4294967295) {
      return parsed;
    }
  }
  return strUid.slice(0, 255);
}

/**
 * Generates an Agora RTC token with RtcRole.PUBLISHER and 2-hour (7200s) expiry.
 * Never returns or leaks appCertificate.
 */
export function generateAgoraRtcToken(
  input: AgoraTokenGenerationInput,
): AgoraTokenResponse {
  const appId = (input.appId ?? '').trim();
  const appCertificate = (input.appCertificate ?? '').trim();

  if (
    isPlaceholderAgoraCredential(appId) ||
    isPlaceholderAgoraCredential(appCertificate)
  ) {
    throw new Error(
      'Agora server credentials (AGORA_APP_ID and AGORA_APP_CERTIFICATE) must be configured in .env.',
    );
  }

  const channelName = input.channelName?.trim()
    ? sanitizeAgoraChannelName(input.channelName)
    : buildAgoraChannelName({
        userId: input.userId ?? '',
        listenerId: input.listenerId ?? '',
        callId: input.callId,
      });

  const uid = normalizeAgoraUid(
    input.uid !== undefined && input.uid !== '' ? input.uid : input.userId,
  );

  const expiry =
    typeof input.expirySeconds === 'number' &&
    Number.isFinite(input.expirySeconds) &&
    input.expirySeconds > 0
      ? Math.floor(input.expirySeconds)
      : AGORA_TOKEN_EXPIRY_SECONDS;

  const token =
    typeof uid === 'number'
      ? RtcTokenBuilder.buildTokenWithUid(
          appId,
          appCertificate,
          channelName,
          uid,
          RtcRole.PUBLISHER,
          expiry,
          expiry,
        )
      : RtcTokenBuilder.buildTokenWithUserAccount(
          appId,
          appCertificate,
          channelName,
          uid,
          RtcRole.PUBLISHER,
          expiry,
          expiry,
        );

  return {
    token,
    channelName,
    uid,
    expiry,
  };
}

export function buildCorsMiddleware(allowedOriginsRaw?: string) {
  const configured = (allowedOriginsRaw ?? '')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);

  return cors({
    origin: (origin, callback) => {
      if (!origin || configured.length === 0 || configured.includes('*')) {
        callback(null, true);
        return;
      }
      if (configured.includes(origin)) {
        callback(null, true);
        return;
      }
      callback(new Error(`Origin ${origin} not allowed by LIKE CORS policy`));
    },
    methods: ['GET', 'POST', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
    credentials: false,
  });
}

export function createAgoraTokenHandler(
  _callType: 'audio' | 'video',
  env: NodeJS.ProcessEnv = process.env,
) {
  return (req: Request, res: Response): void => {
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
        appId: env.AGORA_APP_ID,
        appCertificate: env.AGORA_APP_CERTIFICATE,
        userId: resolvedUserId,
        listenerId: body.listenerId,
        callId: body.callId,
        channelName: body.channelName,
        uid: body.uid ?? resolvedUserId,
        expirySeconds: body.expiry ?? AGORA_TOKEN_EXPIRY_SECONDS,
      });

      res.status(200).json({
        token: result.token,
        channelName: result.channelName,
        uid: result.uid,
        expiry: result.expiry,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to generate Agora token.';
      const status = msg.includes('.env') ? 503 : 400;
      res.status(status).json({ error: msg });
    }
  };
}

export function createAgoraTokenRouter(
  env: NodeJS.ProcessEnv = process.env,
): Router {
  const router = express.Router();
  const corsMiddleware = buildCorsMiddleware(env.ALLOWED_ORIGINS);

  router.use(corsMiddleware);
  router.options('/get-token', corsMiddleware);
  router.options('/get-video-token', corsMiddleware);

  // 1. Audio Call Token Endpoint
  router.post('/get-token', createAgoraTokenHandler('audio', env));

  // 2. Video Call Token Endpoint
  router.post('/get-video-token', createAgoraTokenHandler('video', env));

  // Safe public config (NEVER includes AGORA_APP_CERTIFICATE)
  router.get('/api/agora/config', (_req, res) => {
    const appId = (env.AGORA_APP_ID ?? '').trim();
    const appCert = (env.AGORA_APP_CERTIFICATE ?? '').trim();
    const configured =
      !isPlaceholderAgoraCredential(appId) &&
      !isPlaceholderAgoraCredential(appCert);
    res.json({
      configured,
      appId: configured ? appId : null,
      expirySeconds: AGORA_TOKEN_EXPIRY_SECONDS,
      refreshBufferSeconds: AGORA_TOKEN_REFRESH_BUFFER_SECONDS,
    });
  });

  return router;
}
