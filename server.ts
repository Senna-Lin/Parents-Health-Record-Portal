import express from 'express';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI } from '@google/genai';
import dotenv from 'dotenv';

dotenv.config();

const app = express();
const PORT = 3000;

app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ limit: '10mb', extended: true }));

// Request logging middleware to diagnose API routes vs Vite fallbacks
app.use((req, res, next) => {
  console.log(`[Express Server] ${req.method} ${req.path}`);
  next();
});

// Initialize Gemini SDK with lazy check to prevent startup crash if API key is missing
let aiClient: GoogleGenAI | null = null;
function getAiClient() {
  if (!aiClient) {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      console.warn('Warning: GEMINI_API_KEY environment variable is not set. AI features will be disabled.');
      return null;
    }
    aiClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return aiClient;
}

app.get('/api/gemini/status', (_req, res) => {
  res.set('Cache-Control', 'no-store').json({ configured: !!process.env.GEMINI_API_KEY?.trim() });
});

// API endpoint: Analyze blood pressure records with Gemini
app.post('/api/gemini/analyze', async (req, res) => {
  try {
    const { records } = req.body;
    
    if (!records || !Array.isArray(records) || records.length === 0 || records.length > 100) {
      return res.status(400).json({ error: '請提供有效的血壓記錄進行分析。' });
    }

    const ai = getAiClient();
    if (!ai) {
      return res.status(503).json({ 
        error: 'AI 服務尚未配置。請在後台設定中填寫 GEMINI_API_KEY。' 
      });
    }

    // Prepare history data string for Gemini prompt
    const recordsSummary = records
      .map(
        (r) =>
          `時間: ${r.date}, 收縮壓: ${r.systolic} mmHg, 舒張壓: ${r.diastolic} mmHg, 心率: ${r.heartRate} bpm`
      )
      .join('\n');

    const prompt = `
請用繁體中文 Markdown 摘要下列量測，僅描述數據。比較前後期的血壓與心率平均值、
範圍與早晚波動，指出資料不足之處。不要推斷病因、診斷、提供用藥建議或聲稱已發送通知。
${recordsSummary}
`;

    const response = await ai.models.generateContent({
      model: 'gemini-3.5-flash',
      contents: prompt,
    });

    res.json({ analysis: response.text });
  } catch (err: any) {
    console.error('Gemini analysis failed');
    res.status(500).json({ error: 'AI 分析失敗，請稍後再試。' });
  }
});

// Serve compiled build or mount Vite dev middleware
async function startServer() {
  const isProduction = 
    process.env.NODE_ENV === 'production' || 
    (typeof __filename !== 'undefined' && (__filename.endsWith('server.cjs') || __filename.includes('dist'))) ||
    (typeof __dirname !== 'undefined' && __dirname.endsWith('dist'));
  
  if (!isProduction) {
    console.log('[BP Notifications] Starting Vite development server...');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    console.log('[BP Notifications] Running in production mode, serving static files...');
    const distPath = path.join(process.cwd(), 'dist');
    console.log(`[BP Notifications] Serving assets from directory: ${distPath}`);
    app.use('/Parents-Health-Record-Portal/', express.static(distPath));
    app.get('/', (_req, res) => res.redirect('/Parents-Health-Record-Portal/'));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, process.env.HOST || '127.0.0.1', () => {
    console.log(`[BP Notifications] Server running on http://${process.env.HOST || '127.0.0.1'}:${PORT} in ${isProduction ? 'production' : 'development'} mode`);
  });
}

startServer();
