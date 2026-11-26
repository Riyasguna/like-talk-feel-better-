import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import express from 'express';
import {
  AGORA_TOKEN_EXPIRY_SECONDS,
  AGORA_TOKEN_REFRESH_BUFFER_SECONDS,
  buildAgoraChannelName,
  createAgoraTokenRouter,
  generateAgoraRtcToken,
} from './agoraTokenServerCore';
import {
  computeTokenRefreshDelayMs,
  createAgoraTokenAutoRefresher,
  fetchAgoraTokenFromServer,
  getAgoraTokenEndpoint,
} from './agoraTokenClient';

const SAMPLE_ENV_APP_ID = '11223344556677889900aabbccddeeff';
const SAMPLE_ENV_APP_CERT = 'ffeeddccbbaa00998877665544332211';

test('generateAgoraRtcToken requires real .env AGORA_APP_ID and AGORA_APP_CERTIFICATE (rejects missing/dummy)', () => {
  assert.throws(
    () =>
      generateAgoraRtcToken({
        appId: '',
        appCertificate: '',
        userId: 'usr_1',
        listenerId: 'lst_1',
        uid: 'usr_1',
      }),
    /AGORA_APP_ID and AGORA_APP_CERTIFICATE/,
  );

  assert.throws(
    () =>
      generateAgoraRtcToken({
        appId: 'your_agora_app_id',
        appCertificate: 'dummy_certificate_value',
        userId: 'usr_1',
        listenerId: 'lst_1',
        uid: 'usr_1',
      }),
    /AGORA_APP_ID and AGORA_APP_CERTIFICATE/,
  );
});

test('buildAgoraChannelName formats UserID_ListenerID uniquely and bounds length below 64 bytes', () => {
  const ch = buildAgoraChannelName({
    userId: 'usr_101',
    listenerId: 'lst_202',
  });
  assert.equal(ch, 'usr_101_lst_202');
  assert.ok(Buffer.byteLength(ch, 'utf8') <= 63);

  const longCh = buildAgoraChannelName({
    userId: 'usr_very_long_identifier_1234567890_abcdef',
    listenerId: 'lst_very_long_identifier_0987654321_ghijkl',
    callId: 'call_1795081234567_abcd',
  });
  assert.ok(Buffer.byteLength(longCh, 'utf8') <= 63);
});

test('generateAgoraRtcToken creates 2-hour Publisher RTC tokens for both User and Listener', () => {
  const userToken = generateAgoraRtcToken({
    appId: SAMPLE_ENV_APP_ID,
    appCertificate: SAMPLE_ENV_APP_CERT,
    userId: 'usr_100',
    listenerId: 'lst_200',
    callId: 'call_abc',
    uid: 'usr_100',
  });

  const listenerToken = generateAgoraRtcToken({
    appId: SAMPLE_ENV_APP_ID,
    appCertificate: SAMPLE_ENV_APP_CERT,
    userId: 'usr_100',
    listenerId: 'lst_200',
    callId: 'call_abc',
    uid: 'usr_listener_200',
  });

  assert.equal(userToken.channelName, 'usr_100_lst_200_call_abc');
  assert.equal(listenerToken.channelName, 'usr_100_lst_200_call_abc');
  assert.equal(userToken.expiry, 7200);
  assert.equal(listenerToken.expiry, 7200);
  assert.equal(userToken.uid, 'usr_100');
  assert.equal(listenerToken.uid, 'usr_listener_200');
  assert.ok(userToken.token.length > 32);
  assert.ok(listenerToken.token.length > 32);
  assert.notEqual(userToken.token, listenerToken.token);

  // Numeric uint32 UID path also works cleanly
  const numericUidToken = generateAgoraRtcToken({
    appId: SAMPLE_ENV_APP_ID,
    appCertificate: SAMPLE_ENV_APP_CERT,
    userId: 'usr_100',
    listenerId: 'lst_200',
    uid: 4242,
  });
  assert.equal(numericUidToken.uid, 4242);
  assert.equal(numericUidToken.expiry, AGORA_TOKEN_EXPIRY_SECONDS);
  assert.ok(numericUidToken.token.length > 32);
});

test('Express Token Server exposes POST /get-token, POST /get-video-token, CORS, and never leaks App Certificate', async () => {
  const app = express();
  app.use(express.json());
  app.use(
    createAgoraTokenRouter({
      AGORA_APP_ID: SAMPLE_ENV_APP_ID,
      AGORA_APP_CERTIFICATE: SAMPLE_ENV_APP_CERT,
      ALLOWED_ORIGINS: 'https://likeapp.example.com',
    } as unknown as NodeJS.ProcessEnv),
  );

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  assert.ok(address && typeof address === 'object');
  const baseUrl = `http://127.0.0.1:${address.port}`;

  try {
    // 1. CORS Preflight on /get-token
    const preflight = await fetch(`${baseUrl}/get-token`, {
      method: 'OPTIONS',
      headers: {
        Origin: 'https://likeapp.example.com',
        'Access-Control-Request-Method': 'POST',
      },
    });
    assert.equal(preflight.status, 204);
    assert.equal(
      preflight.headers.get('access-control-allow-origin'),
      'https://likeapp.example.com',
    );

    // 2. Audio Token endpoint POST /get-token
    const audioRes = await fetch(`${baseUrl}/get-token`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'https://likeapp.example.com',
      },
      body: JSON.stringify({
        userId: 'usr_caller_1',
        listenerId: 'lst_divya_1',
        uid: 'usr_caller_1',
      }),
    });
    assert.equal(audioRes.status, 200);
    const audioBodyText = await audioRes.text();
    assert.equal(audioBodyText.includes(SAMPLE_ENV_APP_CERT), false);
    const audioJson = JSON.parse(audioBodyText) as Record<string, unknown>;
    assert.deepEqual(Object.keys(audioJson).sort(), [
      'channelName',
      'expiry',
      'token',
      'uid',
    ]);
    assert.equal(audioJson.channelName, 'usr_caller_1_lst_divya_1');
    assert.equal(audioJson.uid, 'usr_caller_1');
    assert.equal(audioJson.expiry, 7200);

    // 3. Video Token endpoint POST /get-video-token
    const videoRes = await fetch(`${baseUrl}/get-video-token`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'https://likeapp.example.com',
      },
      body: JSON.stringify({
        userId: 'usr_caller_1',
        listenerId: 'lst_divya_1',
        uid: 'usr_listener_1',
      }),
    });
    assert.equal(videoRes.status, 200);
    const videoBodyText = await videoRes.text();
    assert.equal(videoBodyText.includes(SAMPLE_ENV_APP_CERT), false);
    const videoJson = JSON.parse(videoBodyText) as Record<string, unknown>;
    assert.deepEqual(Object.keys(videoJson).sort(), [
      'channelName',
      'expiry',
      'token',
      'uid',
    ]);
    assert.equal(videoJson.channelName, 'usr_caller_1_lst_divya_1');
    assert.equal(videoJson.uid, 'usr_listener_1');
    assert.equal(videoJson.expiry, 7200);

    // 4. Public /api/agora/config exposes only configured + appId (NEVER appCertificate)
    const cfgRes = await fetch(`${baseUrl}/api/agora/config`);
    const cfgText = await cfgRes.text();
    assert.equal(cfgText.includes(SAMPLE_ENV_APP_CERT), false);
    const cfgJson = JSON.parse(cfgText) as { configured: boolean; appId: string };
    assert.equal(cfgJson.configured, true);
    assert.equal(cfgJson.appId, SAMPLE_ENV_APP_ID);

    // 5. Client fetch helper routes audio -> /get-token and video -> /get-video-token
    assert.equal(getAgoraTokenEndpoint('audio', baseUrl), `${baseUrl}/get-token`);
    assert.equal(getAgoraTokenEndpoint('video', baseUrl), `${baseUrl}/get-video-token`);
    const fetchedVideo = await fetchAgoraTokenFromServer({
      baseUrl,
      callType: 'video',
      userId: 'usr_caller_1',
      listenerId: 'lst_divya_1',
      uid: 'usr_caller_1',
    });
    assert.equal(fetchedVideo.expiry, 7200);
    assert.ok(fetchedVideo.token.length > 32);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test('Auto-Refresh schedules renewal 5 minutes before 2-hour expiry and renews without cutting call', async () => {
  // 7200s expiry -> refresh 300s (5 mins) prior = 6900s = 6,900,000ms
  assert.equal(
    computeTokenRefreshDelayMs(AGORA_TOKEN_EXPIRY_SECONDS, AGORA_TOKEN_REFRESH_BUFFER_SECONDS),
    6900 * 1000,
  );
  // Short-lived expiry <= 300s refreshes cleanly halfway through
  assert.equal(computeTokenRefreshDelayMs(120, 300), 60_000);

  let scheduledDelay = -1;
  let scheduledCallback: (() => void) | null = null;
  let clearedCount = 0;
  const renewedTokens: string[] = [];
  let seq = 0;

  const refresher = createAgoraTokenAutoRefresher({
    fetchToken: async () => {
      seq += 1;
      return {
        token: `fresh_token_${seq}`,
        channelName: 'usr_1_lst_1',
        uid: 'usr_1',
        expiry: 7200,
      };
    },
    onTokenRenewed: (data) => {
      renewedTokens.push(data.token);
    },
    timers: {
      setTimeoutFn: (fn, ms) => {
        scheduledDelay = ms;
        scheduledCallback = fn;
        return 1 as unknown as ReturnType<typeof setTimeout>;
      },
      clearTimeoutFn: () => {
        clearedCount += 1;
      },
    },
  });

  refresher.scheduleNext(7200);
  assert.equal(scheduledDelay, 6900 * 1000);
  assert.ok(scheduledCallback);

  // Trigger simulated 5-min pre-expiry timer callback
  (scheduledCallback as () => void)();
  await new Promise((r) => setTimeout(r, 15));

  assert.deepEqual(renewedTokens, ['fresh_token_1']);
  assert.equal(refresher.getRefreshCount(), 1);
  // Rescheduled cleanly for next 2-hour window
  assert.equal(scheduledDelay, 6900 * 1000);

  // Simulate Agora token-privilege-will-expire event
  await refresher.refreshNow();
  assert.deepEqual(renewedTokens, ['fresh_token_1', 'fresh_token_2']);
  assert.equal(refresher.getRefreshCount(), 2);

  refresher.stop();
  assert.ok(clearedCount >= 1);
});
