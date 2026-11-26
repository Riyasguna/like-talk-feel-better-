import 'dotenv/config';
import express from 'express';
import { createAgoraTokenRouter } from './src/utils/agoraTokenServerCore.ts';

const PORT = Number(process.env.PORT || process.env.TOKEN_SERVER_PORT || 3000);

const app = express();
app.use(express.json());
app.use(createAgoraTokenRouter(process.env));

app.get('/', (_req, res) => {
  res.json({
    service: 'LIKE Agora RTC Token Server',
    ok: true,
    endpoints: ['POST /get-token', 'POST /get-video-token', 'GET /api/agora/config'],
  });
});

app.get('/health', (_req, res) => {
  res.json({ ok: true });
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`LIKE Agora Token Server listening on port ${PORT}`);
});
