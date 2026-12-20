import crypto from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  AngularNodeAppEngine,
  createNodeRequestHandler,
  isMainModule,
  writeResponseToNodeResponse,
} from '@angular/ssr/node';
import express, { type Request, type Response, type NextFunction } from 'express';
import multer from 'multer';
import { extractTextFromBuffer, validateDocumentText } from './extract.js';
import {
  analyzeDocument,
  calculateOverallRiskScore,
  chunkText,
  detectRisks,
  generateSummary,
  semanticSearch,
} from './gemini.js';
import { generateDocxReport, generatePdfReport } from './reports.js';
import type { ContractRecord } from './types.js';

const serverDistFolder = dirname(fileURLToPath(import.meta.url));
const browserDistFolder = join(serverDistFolder, '../browser');

const app = express();
const angularApp = new AngularNodeAppEngine({
  allowedHosts: ['localhost', '127.0.0.1', '*.run.app', '*.googleusercontent.com', '*.vercel.app'],
});

app.use(express.json({ limit: '2mb' }));
app.use('/api', (_req: Request, res: Response, next: NextFunction) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  next();
});

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 20 * 1024 * 1024 },
});

function formatNow(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function formatErrorMessage(err: unknown): string {
  if (err instanceof Error) return err.message;
  return String(err);
}

// --- Contract Analysis Pipeline (Gemini + Extraction) ---
app.post('/api/analyze', upload.single('file'), async (req: Request, res: Response) => {
  try {
    const file = req.file;
    if (!file) {
      res.status(400).json({ error: 'Please upload a PDF, DOCX, or TXT document first.' });
      return;
    }

    const filename = (file.originalname || 'contract.txt')
      .replace(/[/\\]/g, '_')
      .slice(0, 200);
    const text = await extractTextFromBuffer(file.buffer, filename);
    validateDocumentText(text);

    const [analysis, risks, summary] = await Promise.all([
      analyzeDocument(text),
      detectRisks(text),
      generateSummary(text),
    ]);

    const riskScore = calculateOverallRiskScore(risks);
    const chunkCount = chunkText(text, 800, 100).slice(0, 25).length;

    res.json({
      id: crypto.randomUUID().slice(0, 12),
      filename,
      uploadDate: formatNow(),
      analysis,
      risks,
      riskScore,
      summary,
      rawText: text.slice(0, 15000),
      chunkCount,
    });
  } catch (err) {
    const message = formatErrorMessage(err);
    const isClientErr =
      message.includes('Unsupported file type') ||
      message.includes('empty or too short');
    res.status(isClientErr ? 400 : 500).json({ error: message });
  }
});

// --- Semantic Search / Mini-RAG ---
app.post('/api/search', async (req: Request, res: Response) => {
  try {
    const contractId =
      typeof req.body?.contractId === 'string'
        ? req.body.contractId.trim().slice(0, 128)
        : '';
    const rawText =
      typeof req.body?.rawText === 'string' ? req.body.rawText.slice(0, 15000) : '';
    const query =
      typeof req.body?.query === 'string' ? req.body.query.trim().slice(0, 1000) : '';

    if (!contractId || !rawText) {
      res.status(400).json({ error: 'Please select a contract with text to search.' });
      return;
    }
    if (!query) {
      res.status(400).json({ error: 'Please type a question.' });
      return;
    }

    const result = await semanticSearch(contractId, rawText, query, 3);
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: formatErrorMessage(err) });
  }
});

// --- Report Export (PDF / DOCX) ---
app.post('/api/reports/export', async (req: Request, res: Response) => {
  try {
    const doc = req.body?.doc as ContractRecord | undefined;
    if (!doc || typeof doc !== 'object' || !doc.filename) {
      res.status(400).json({ error: 'Missing contract record for report generation.' });
      return;
    }

    const format = String(req.body?.format || 'PDF').toUpperCase();
    const safeName = doc.filename
      .replace(/\.[^.]+$/, '')
      .replace(/[^a-zA-Z0-9_-]/g, '_');

    if (format === 'DOCX') {
      const buffer = await generateDocxReport(doc);
      res.setHeader(
        'Content-Type',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
      );
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="${safeName}_report.docx"`
      );
      res.send(buffer);
      return;
    }

    const buffer = await generatePdfReport(doc);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${safeName}_report.pdf"`
    );
    res.send(buffer);
  } catch (err) {
    res.status(500).json({ error: formatErrorMessage(err) });
  }
});

// --- Serve static assets ---
app.use(
  express.static(browserDistFolder, {
    maxAge: '1y',
    index: false,
    redirect: false,
  })
);

// --- Angular SSR catch-all (must remain LAST) ---
app.use((req: Request, res: Response, next: NextFunction) => {
  angularApp
    .handle(req)
    .then((response) =>
      response ? writeResponseToNodeResponse(response, res) : next()
    )
    .catch(next);
});

app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  console.error('[Server Error]', err.message);
  if (!res.headersSent) {
    res.status(500).json({ error: err.message || 'Internal server error' });
  }
});

if (isMainModule(import.meta.url) || process.env['pm_id']) {
  const port = Number(process.env['PORT'] || 3000);
  app.listen(port, '0.0.0.0', () => {
    console.log(`Contract Risk Analyzer listening on http://0.0.0.0:${port}`);
  });
}

export const reqHandler = createNodeRequestHandler(app);
