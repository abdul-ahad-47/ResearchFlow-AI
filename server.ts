import 'dotenv/config';
import express from 'express';
import multer from 'multer';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  discoverAcademicLiterature,
  testAcademicApiConnection,
  verifyDoiWithCrossref,
} from './server/academicApis.ts';
import {
  extractUploadedPdfWithGemini,
  listAvailableGeminiModels,
  testGeminiConnection,
  transcribeVoiceAudio,
} from './server/agents.ts';
import {
  getWorkflowRun,
  startWorkflowRun,
  type StartWorkflowPayload,
} from './server/orchestrator.ts';
import type { AcademicApiSelection, GeminiModelId, IntegrationId, IntegrationSummary } from './src/types/research.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (
      file.mimetype === 'application/pdf' ||
      file.originalname.toLowerCase().endsWith('.pdf')
    ) {
      cb(null, true);
    } else {
      cb(new Error('Only PDF documents are supported for source upload.'));
    }
  },
});

const voiceUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (file.mimetype.startsWith('audio/')) {
      cb(null, true);
    } else {
      cb(new Error('Voice input must be uploaded as an audio recording.'));
    }
  },
});

async function startServer(): Promise<void> {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  app.use(express.json({ limit: '4mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      geminiConfigured: Boolean(
        process.env.GEMINI_API_KEY &&
          process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'
      ),
      semanticScholarKeyConfigured: Boolean(
        (process.env.SEMANTIC_SCHOLAR_API_KEY || '').trim()
      ),
    });
  });

  // Live Supported Gemini Models & Account Check
  app.get('/api/gemini/models', async (_req, res) => {
    try {
      const data = await listAvailableGeminiModels();
      res.json(data);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      res.status(500).json({ error: message });
    }
  });

  // Non-destructive server integration config summary (never exposes raw keys)
  app.get('/api/integrations/status', (req, res) => {
    const politeEmail = String(req.query.politeEmail || process.env.CONTACT_EMAIL || '').trim();
    const geminiConfigured = Boolean(
      process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'
    );
    const s2KeyConfigured = Boolean((process.env.SEMANTIC_SCHOLAR_API_KEY || '').trim());

    const integrations: IntegrationSummary[] = [
      {
        id: 'gemini',
        name: 'Google Gemini API',
        category: 'ai',
        status: geminiConfigured ? 'connected' : 'not_configured',
        keyStatus: geminiConfigured
          ? 'Configured via Server Secrets (AI Studio Settings → Secrets)'
          : 'Missing (Configure GEMINI_API_KEY in AI Studio Settings → Secrets)',
        tierInfo: 'Free tier available (Hydrogen / Flash-Lite) · Paid tiers require billing',
        freeTierAvailable: true,
        docsUrl: 'https://ai.google.dev/gemini-api/docs',
        lastCheckedAt: null,
        message: geminiConfigured
          ? 'Server secret detected. Click "Test Connection" to validate against Google Gemini API.'
          : 'GEMINI_API_KEY is missing in server secrets.',
        enabled: true,
      },
      {
        id: 'openalex',
        name: 'OpenAlex API',
        category: 'academic',
        status: 'connected',
        keyStatus: politeEmail ? `Keyless Polite Pool (${politeEmail})` : 'Keyless Public Pool',
        tierInfo: 'Free · 100,000 req/day polite pool (no API key required)',
        freeTierAvailable: true,
        docsUrl: 'https://docs.openalex.org/',
        lastCheckedAt: null,
        message: 'Ready for live academic literature queries.',
        enabled: true,
      },
      {
        id: 'crossref',
        name: 'Crossref REST API',
        category: 'academic',
        status: 'connected',
        keyStatus: politeEmail ? `Keyless Polite Pool (${politeEmail})` : 'Keyless Public Pool',
        tierInfo: 'Free · Public & Polite Pool (no API key required)',
        freeTierAvailable: true,
        docsUrl: 'https://api.crossref.org/swagger-ui/index.html',
        lastCheckedAt: null,
        message: 'Ready for bibliography retrieval and live DOI verification.',
        enabled: true,
      },
      {
        id: 'arxiv',
        name: 'arXiv Atom API',
        category: 'academic',
        status: 'connected',
        keyStatus: 'Keyless Public Endpoint',
        tierInfo: 'Free · Open access preprints (~1 req/3s)',
        freeTierAvailable: true,
        docsUrl: 'https://info.arxiv.org/help/api/index.html',
        lastCheckedAt: null,
        message: 'Ready for preprint discovery.',
        enabled: true,
      },
      {
        id: 'semantic_scholar',
        name: 'Semantic Scholar Graph API',
        category: 'academic',
        status: 'connected',
        keyStatus: s2KeyConfigured
          ? 'API Key Configured (Server Secret)'
          : 'Keyless Unauthenticated Tier',
        tierInfo: 'Free · Public shared quota (optional key increases rate limit)',
        freeTierAvailable: true,
        docsUrl: 'https://www.semanticscholar.org/product/api',
        lastCheckedAt: null,
        message: 'Available as optional academic discovery provider.',
        enabled: false,
      },
    ];

    res.json({ integrations });
  });

  // Live Connection Tests for Gemini and Academic APIs
  app.post('/api/integrations/test', async (req, res) => {
    try {
      const { target, modelId, politeEmail } = req.body as {
        target?: IntegrationId | 'all';
        modelId?: GeminiModelId;
        politeEmail?: string;
      };

      const targets: Array<'gemini' | 'openalex' | 'crossref' | 'arxiv' | 'semantic_scholar'> =
        !target || target === 'all'
          ? ['gemini', 'openalex', 'crossref', 'arxiv', 'semantic_scholar']
          : target === 'firebase'
            ? []
            : [target];

      const results = await Promise.all(
        targets.map((id) =>
          id === 'gemini'
            ? testGeminiConnection(modelId)
            : testAcademicApiConnection(id, politeEmail)
        )
      );

      res.json({ results });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      res.status(500).json({ error: message });
    }
  });

  // Standalone Academic Discovery across OpenAlex, Crossref, arXiv, Semantic Scholar
  app.post('/api/sources/search', async (req, res) => {
    try {
      const {
        query,
        includeArxiv = true,
        enabledApis,
        politeEmail,
      } = req.body as {
        query?: string;
        includeArxiv?: boolean;
        enabledApis?: AcademicApiSelection;
        politeEmail?: string;
      };
      if (!query || query.trim().length < 2) {
        res.status(400).json({ error: 'Search query must be at least 2 characters.' });
        return;
      }
      const result = await discoverAcademicLiterature({
        queries: [query.trim()],
        includeArxiv: Boolean(includeArxiv),
        enabledApis,
        politeEmail,
      });
      res.json(result);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      res.status(500).json({ error: message });
    }
  });

  // Standalone Crossref DOI Verification
  app.post('/api/sources/verify-doi', async (req, res) => {
    try {
      const { doi, title, politeEmail } = req.body as {
        doi?: string;
        title?: string;
        politeEmail?: string;
      };
      if (!doi || !doi.trim()) {
        res.status(400).json({ error: 'DOI is required.' });
        return;
      }
      const outcome = await verifyDoiWithCrossref(
        doi,
        title || '',
        politeEmail
      );
      res.json(outcome);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      res.status(500).json({ error: message });
    }
  });

  // PDF Source Upload & Gemini Multimodal Full-Text Extraction
  app.post('/api/sources/upload-pdf', upload.single('file'), async (req, res) => {
    try {
      const file = req.file;
      const { projectId, ownerId } = req.body as {
        projectId?: string;
        ownerId?: string;
      };
      if (!file) {
        res.status(400).json({ error: 'PDF file is required.' });
        return;
      }
      if (!projectId || !ownerId) {
        res.status(400).json({ error: 'projectId and ownerId are required.' });
        return;
      }

      const source = await extractUploadedPdfWithGemini({
        buffer: file.buffer,
        filename: file.originalname,
        projectId,
        ownerId,
      });
      res.json({ source });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/voice/transcribe', voiceUpload.single('audio'), async (req, res) => {
    try {
      const file = req.file;
      if (!file) {
        res.status(400).json({ error: 'Audio recording is required.' });
        return;
      }

      const language = String(req.body.language || 'English').trim().slice(0, 40);
      const transcript = await transcribeVoiceAudio({
        buffer: file.buffer,
        mimeType: file.mimetype,
        language: language || 'English',
      });
      res.json({ transcript });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      res.status(500).json({ error: message });
    }
  });

  // Start Multi-Agent Research Pipeline
  app.post('/api/workflow/start', (req, res) => {
    try {
      const body = req.body as Partial<StartWorkflowPayload>;
      if (!body.projectId || !body.ownerId || !body.topic || body.topic.trim().length < 3) {
        res.status(400).json({
          error: 'projectId, ownerId, and a research topic (min 3 characters) are required.',
        });
        return;
      }

      const run = startWorkflowRun({
        projectId: body.projectId,
        ownerId: body.ownerId,
        topic: body.topic.trim(),
        domain: (body.domain || 'Interdisciplinary').trim(),
        citationStyle: body.citationStyle || 'APA',
        methodologyPreference: (body.methodologyPreference || '').trim(),
        hasEmpiricalData: Boolean(body.hasEmpiricalData),
        empiricalDataSummary: (body.empiricalDataSummary || '').trim(),
        politeEmail: body.politeEmail,
        modelId: body.modelId,
        enabledApis: body.enabledApis,
        targetSourceCount: body.targetSourceCount,
        existingSources: Array.isArray(body.existingSources)
          ? body.existingSources
          : [],
        resumeFrom: body.resumeFrom,
      });

      res.json({ runId: run.runId, agentStates: run.agentStates });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      res.status(500).json({ error: message });
    }
  });

  // SSE Stream for Live Agent Monitoring
  app.get('/api/workflow/stream/:runId', (req, res) => {
    const run = getWorkflowRun(req.params.runId);
    if (!run) {
      res.status(404).json({ error: 'Workflow run not found or expired.' });
      return;
    }

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders();

    const send = (ev: unknown) => {
      res.write(`data: ${JSON.stringify(ev)}\n\n`);
    };

    // Replay past events for late subscribers
    for (const pastEvent of run.events) {
      send(pastEvent);
    }

    if (run.done) {
      res.end();
      return;
    }

    const listener = (ev: { type: string }) => {
      send(ev);
      if (ev.type === 'completed' || ev.type === 'error') {
        run.listeners.delete(listener);
        res.end();
      }
    };

    run.listeners.add(listener);

    req.on('close', () => {
      run.listeners.delete(listener);
    });
  });

  app.get('/api/workflow/status/:runId', (req, res) => {
    const run = getWorkflowRun(req.params.runId);
    if (!run) {
      res.status(404).json({ error: 'Workflow run not found.' });
      return;
    }
    res.json({
      runId: run.runId,
      projectId: run.projectId,
      done: run.done,
      error: run.error || null,
      agentStates: run.agentStates,
      eventCount: run.events.length,
    });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ResearchFlow AI server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start ResearchFlow AI server:', err);
  process.exit(1);
});
