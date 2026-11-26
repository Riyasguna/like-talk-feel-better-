export const LOW_LATENCY_RTC_CONFIG: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ],
  iceCandidatePoolSize: 10,
  bundlePolicy: 'max-bundle',
  rtcpMuxPolicy: 'require',
};

export const LOW_LATENCY_AUDIO_CONSTRAINTS: MediaTrackConstraints = {
  echoCancellation: true,
  noiseSuppression: true,
  autoGainControl: true,
  channelCount: 1,
  sampleRate: 48000,
  sampleSize: 16,
  ...({
    latency: 0,
    googMinPlayoutDelay: 0,
  } as Record<string, unknown>),
};

export interface LowLatencyReceiver extends RTCRtpReceiver {
  playoutDelayHint?: number;
  jitterBufferTarget: number | null;
  googMinPlayoutDelay?: number;
}

/**
 * Optimizes WebRTC SDP for <300ms real-time voice latency:
 * - Prioritizes Opus (48kHz) payload type first on m=audio
 * - Configures low packetization delay (minptime=10, ptime=10, maxptime=20)
 * - Enables in-band FEC (useinbandfec=1) and DTX (usedtx=1) with mono 32kbps cap
 */
export function optimizeSdpForLowLatency(sdp: string): string {
  if (!sdp || typeof sdp !== 'string') return sdp;

  const lineEnding = sdp.includes('\r\n') ? '\r\n' : '\n';
  const lines = sdp.split(/\r?\n/);

  // 1. Find Opus payload type(s)
  const opusPts: string[] = [];
  for (const line of lines) {
    const match = /^a=rtpmap:(\d+)\s+opus\/48000(?:\/2)?/i.exec(line.trim());
    if (match) {
      opusPts.push(match[1]);
    }
  }
  if (opusPts.length === 0) return sdp;

  const primaryOpusPt = opusPts[0];
  let inAudioSection = false;
  let sawFmtpForOpus = false;
  let sawPtime = false;
  let sawMaxPtime = false;
  let audioSectionEndIdx = lines.length;

  const updated: string[] = [];

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];

    if (line.startsWith('m=')) {
      if (inAudioSection) {
        audioSectionEndIdx = updated.length;
      }
      inAudioSection = line.startsWith('m=audio ');
      if (inAudioSection) {
        const parts = line.trim().split(/\s+/);
        if (parts.length > 3) {
          const header = parts.slice(0, 3);
          const pts = parts.slice(3);
          const prioritized = [
            ...opusPts.filter((pt) => pts.includes(pt)),
            ...pts.filter((pt) => !opusPts.includes(pt)),
          ];
          updated.push([...header, ...prioritized].join(' '));
          continue;
        }
      }
    }

    if (inAudioSection) {
      const fmtpMatch = new RegExp(`^a=fmtp:${primaryOpusPt}\\s+(.+)$`).exec(
        line.trim(),
      );
      if (fmtpMatch) {
        sawFmtpForOpus = true;
        const existingParams = fmtpMatch[1]
          .split(';')
          .map((p) => p.trim())
          .filter(Boolean);
        const paramMap = new Map<string, string>();
        for (const kv of existingParams) {
          const eqIdx = kv.indexOf('=');
          if (eqIdx > 0) {
            paramMap.set(kv.slice(0, eqIdx).trim(), kv.slice(eqIdx + 1).trim());
          } else {
            paramMap.set(kv, '');
          }
        }
        paramMap.set('minptime', '10');
        paramMap.set('ptime', '10');
        paramMap.set('maxptime', '20');
        paramMap.set('useinbandfec', '1');
        paramMap.set('usedtx', '1');
        paramMap.set('stereo', '0');
        paramMap.set('sprop-stereo', '0');
        paramMap.set('maxaveragebitrate', '32000');

        const serialized = Array.from(paramMap.entries())
          .map(([k, v]) => (v ? `${k}=${v}` : k))
          .join(';');
        updated.push(`a=fmtp:${primaryOpusPt} ${serialized}`);
        continue;
      }

      if (/^a=ptime:/i.test(line.trim())) {
        sawPtime = true;
        updated.push('a=ptime:10');
        continue;
      }
      if (/^a=maxptime:/i.test(line.trim())) {
        sawMaxPtime = true;
        updated.push('a=maxptime:20');
        continue;
      }
    }

    updated.push(line);
  }

  if (inAudioSection) {
    audioSectionEndIdx = updated.length;
  }

  const additions: string[] = [];
  if (!sawFmtpForOpus) {
    additions.push(
      `a=fmtp:${primaryOpusPt} minptime=10;ptime=10;maxptime=20;useinbandfec=1;usedtx=1;stereo=0;sprop-stereo=0;maxaveragebitrate=32000`,
    );
  }
  if (!sawPtime) {
    additions.push('a=ptime:10');
  }
  if (!sawMaxPtime) {
    additions.push('a=maxptime:20');
  }

  if (additions.length > 0) {
    const insertAt = Math.min(
      audioSectionEndIdx,
      updated.length > 0 && updated[updated.length - 1] === ''
        ? updated.length - 1
        : updated.length,
    );
    updated.splice(insertAt, 0, ...additions);
  }

  return updated.join(lineEnding);
}

/**
 * Sets receiver jitter/playout buffer delay to 0 for immediate real-time audio playout.
 */
export function applyLowLatencyReceiverSettings(
  receiver: RTCRtpReceiver | null | undefined,
): void {
  if (!receiver) return;
  const target = receiver as LowLatencyReceiver;
  try {
    if ('playoutDelayHint' in target) {
      target.playoutDelayHint = 0;
    }
  } catch {
    // Ignore unsupported browser property
  }
  try {
    if ('jitterBufferTarget' in target) {
      target.jitterBufferTarget = 0;
    }
  } catch {
    // Ignore unsupported browser property
  }
  try {
    target.googMinPlayoutDelay = 0;
  } catch {
    // Ignore unsupported browser property
  }
}

/**
 * Prioritizes outgoing audio packets with tight voice bitrate for fast transport.
 */
export async function applyLowLatencyAudioSenderSettings(
  sender: RTCRtpSender | null | undefined,
): Promise<void> {
  if (!sender || typeof sender.getParameters !== 'function') return;
  try {
    const params = sender.getParameters();
    if (!params.encodings || params.encodings.length === 0) {
      params.encodings = [{}];
    }
    params.encodings[0] = {
      ...params.encodings[0],
      maxBitrate: 32000,
      priority: 'high',
      networkPriority: 'high',
    };
    await sender.setParameters(params);
  } catch {
    // Some headless/older browsers reject setParameters overrides safely
  }
}
