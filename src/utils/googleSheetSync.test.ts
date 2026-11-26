import test from 'node:test';
import assert from 'node:assert/strict';
import {
  LIKE_DATA_GVIZ_URL,
  LIKE_DATA_SHEET_NAME,
  LIKE_DATA_SPREADSHEET_ID,
  buildSignupSheetUser,
  formatSheetDate,
  mergeSheetAndSignupUsers,
  parseGvizSheetUsers,
  readCachedSheetUsers,
  saveCachedSheetUsers,
} from './googleSheetSync';
import type { LikeUser } from './likeAppCore';

test('LIKE-DATA gviz URL targets requested spreadsheet and sheet name', () => {
  assert.equal(
    LIKE_DATA_SPREADSHEET_ID,
    '1_Icf2-LbU2owpkMKJoqvALAwMoCCQ2pwbTr4hV9Zf9I',
  );
  assert.equal(LIKE_DATA_SHEET_NAME, 'LIKE-DATA');
  assert.equal(
    LIKE_DATA_GVIZ_URL,
    'https://docs.google.com/spreadsheets/d/1_Icf2-LbU2owpkMKJoqvALAwMoCCQ2pwbTr4hV9Zf9I/gviz/tq?tqx=out:json&sheet=LIKE-DATA',
  );
});

test('parseGvizSheetUsers extracts NAME, AGE, BIO, DATE from gviz callback wrapper', () => {
  const sampleGviz =
    '/*O_o*/google.visualization.Query.setResponse({"version":"0.6","reqId":"0","status":"ok","table":{"cols":[{"id":"A","label":"NAME","type":"string"},{"id":"B","label":"AGE","type":"number"},{"id":"C","label":"BIO","type":"string"},{"id":"D","label":"DATE","type":"string"}],"rows":[{"c":[{"v":"Riyas"},{"v":21.0,"f":"21"},{"v":" I\\u0027M LIKE CEO"},{"v":"22.11.2026"}]},{"c":[{"v":"Kavya"},{"v":24},{"v":"Love talking about music"},{"v":"Date(2026,10,23)"}]},{"c":[null,null,null,null]}]}});';

  const users = parseGvizSheetUsers(sampleGviz);
  assert.equal(users.length, 2);

  assert.equal(users[0].name, 'Riyas');
  assert.equal(users[0].age, 21);
  assert.equal(users[0].bio, "I'M LIKE CEO");
  assert.equal(users[0].date, '22.11.2026');
  assert.equal(users[0].source, 'sheet');

  assert.equal(users[1].name, 'Kavya');
  assert.equal(users[1].age, 24);
  assert.equal(users[1].bio, 'Love talking about music');
  assert.equal(users[1].date, '23.11.2026');
});

test('parseGvizSheetUsers throws explicit error when gviz returns error status', () => {
  const errGviz =
    '/*O_o*/google.visualization.Query.setResponse({"version":"0.6","status":"error","errors":[{"message":"Invalid query","detailed_message":"Sheet not found"}]});';
  assert.throws(() => parseGvizSheetUsers(errGviz), /Sheet not found/);
});

test('mergeSheetAndSignupUsers appends newly signed-up completed users and avoids duplicates', () => {
  const sheetRows = parseGvizSheetUsers(
    '/*O_o*/google.visualization.Query.setResponse({"version":"0.6","status":"ok","table":{"cols":[{"label":"NAME"},{"label":"AGE"},{"label":"BIO"},{"label":"DATE"}],"rows":[{"c":[{"v":"Riyas"},{"v":21},{"v":"I\\u0027M LIKE CEO"},{"v":"22.11.2026"}]}]}});',
  );

  const nowMs = new Date(2026, 10, 22, 10, 0, 0).getTime();
  const incompleteUser: LikeUser = {
    id: 'usr_incomplete',
    name: 'User 9999',
    role: 'user',
    authProvider: 'phone',
    profileCompleted: false,
    bio: 'Placeholder',
    language: 'Tamil',
    balanceRs: 20,
    audioPackMinutes: 0,
    videoPackMinutes: 0,
    followingListenerIds: [],
    isBlocked: false,
    notifications: [],
    createdAtMs: nowMs,
    updatedAtMs: nowMs,
  };

  const newSignup: LikeUser = {
    id: 'usr_ananya',
    name: 'Ananya',
    age: 23,
    role: 'user',
    authProvider: 'phone',
    profileCompleted: true,
    bio: 'Happy to listen and share stories!',
    language: 'Tamil',
    balanceRs: 20,
    audioPackMinutes: 0,
    videoPackMinutes: 0,
    followingListenerIds: [],
    isBlocked: false,
    notifications: [],
    createdAtMs: nowMs,
    updatedAtMs: nowMs,
  };

  const riyasSameAccount: LikeUser = {
    ...newSignup,
    id: 'usr_riyas_app',
    name: 'Riyas',
    age: 21,
    photoUrl: 'https://example.com/riyas.png',
  };

  const merged = mergeSheetAndSignupUsers(sheetRows, [
    incompleteUser,
    newSignup,
    riyasSameAccount,
  ]);

  assert.equal(merged.length, 2);
  assert.equal(merged[0].name, 'Riyas');
  assert.equal(merged[0].photoUrl, 'https://example.com/riyas.png');
  assert.equal(merged[1].name, 'Ananya');
  assert.equal(merged[1].age, 23);
  assert.equal(merged[1].bio, 'Happy to listen and share stories!');
  assert.equal(merged[1].date, formatSheetDate(nowMs));
  assert.equal(merged[1].source, 'signup');

  const single = buildSignupSheetUser(newSignup);
  assert.equal(single.date, '22.11.2026');
});

test('saveCachedSheetUsers and readCachedSheetUsers persist and sanitize sheet rows', () => {
  const store = new Map<string, string>();
  const mockStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => {
      store.set(k, v);
    },
  };

  saveCachedSheetUsers(
    [
      {
        id: 'sheet_0_riyas',
        name: 'Riyas',
        age: 21,
        bio: "I'M LIKE CEO",
        date: '22.11.2026',
        source: 'sheet',
      },
    ],
    mockStorage,
  );

  const restored = readCachedSheetUsers(mockStorage);
  assert.equal(restored.length, 1);
  assert.equal(restored[0].name, 'Riyas');
  assert.equal(restored[0].bio, "I'M LIKE CEO");

  store.set('like_sheet_users_cache_v1', '{bad-json');
  assert.deepEqual(readCachedSheetUsers(mockStorage), []);
});
