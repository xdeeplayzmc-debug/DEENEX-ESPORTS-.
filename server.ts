import 'dotenv/config';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import express from 'express';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const voiceCache = new Map<string, Buffer>();
const MAX_CACHE_ENTRIES = 40;

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function setCachedVoice(key: string, wavBuffer: Buffer): void {
  if (voiceCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = voiceCache.keys().next().value;
    if (oldestKey) voiceCache.delete(oldestKey);
  }
  voiceCache.set(key, wavBuffer);
}

function mountStaticDist(app: express.Express): void {
  const distDir = path.resolve(__dirname, 'dist');
  app.use(express.static(distDir));
  app.get(/^(?!\/api\/).*/, (_req, res) => {
    const indexPath = path.join(distDir, 'index.html');
    if (fs.existsSync(indexPath)) {
      res.sendFile(indexPath);
    } else {
      res.status(404).send('Build output not found. Run npm run build first.');
    }
  });
}

async function startServer() {
  const app = express();

  app.get('/api/health', (_req, res) => {
    res.status(200).json({ ok: true });
  });

  app.get('/api/voice', async (req, res) => {
    const rawText = typeof req.query.text === 'string' ? req.query.text : 'Dee Nex Esports.';
    const text = rawText.trim().slice(0, 260) || 'Dee Nex Esports.';
    const cacheKey = `v2:${text.toLowerCase()}`;

    const cached = voiceCache.get(cacheKey);
    if (cached) {
      res.setHeader('Content-Type', 'audio/wav');
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.send(cached);
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({ error: 'GEMINI_API_KEY is not configured.' });
      return;
    }

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-3.8-flash-tts',
        contents: [
          {
            role: 'user',
            parts: [
              {
                text,
                speechMetadata: {
                  style:
                    'Extremely deep, dark, menacing, ultra-dominating robotic cyber-warlord trailer voice. Maximum bass chest rumble, hard gravelly punch, cold ruthless authority, slow heavy cadence.',
                },
              },
            ],
          },
        ],
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: 'Fenrir' },
            },
          },
        },
      });

      const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
      if (!base64Audio) {
        res.status(502).json({ error: 'TTS response returned no audio data.' });
        return;
      }

      const wavBuffer = Buffer.from(base64Audio, 'base64');
      setCachedVoice(cacheKey, wavBuffer);

      res.setHeader('Content-Type', 'audio/wav');
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.send(wavBuffer);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to synthesize voice.';
      console.error('TTS /api/voice error:', message);
      res.status(500).json({ error: message });
    }
  });

  const isProdRuntime =
    process.env.NODE_ENV === 'production' || Boolean(process.env.K_SERVICE);

  if (isProdRuntime) {
    mountStaticDist(app);
  } else {
    try {
      const { createServer: createViteServer } = await import('vite');
      const vite = await createViteServer({
        server: { middlewareMode: true },
        appType: 'spa',
      });
      app.use(vite.middlewares);
    } catch {
      mountStaticDist(app);
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`DEENEX ESPORTS server running on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
