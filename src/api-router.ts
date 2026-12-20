import crypto from 'node:crypto';
import express, {
  type NextFunction,
  type Request,
  type Response,
  type Router,
} from 'express';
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

function getHttpStatusForError(err: unknown, message: string): number {
  const rawStatus =
    typeof err === 'object' && err !== null && 'status' in err
      ? Number((err as { status?: number }).status)
      : 0;
  if (rawStatus === 429 || message.includes('429 Rate limit exceeded')) {
    return 429;
  }
  if (
    message.includes('Unsupported file type') ||
    message.includes('empty or too short')
  ) {
    return 400;
  }
  return 500;
}

export function createApiRouter(): Router {
  const router = express.Router();

  router.use((_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    next();
  });

  // --- Lightweight health check ---
  router.get('/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  // --- Contract Analysis Pipeline (Gemini + Extraction) ---
  // Keep multipart upload route before express.json() so raw form-data stream stays untouched
  router.post(
    '/analyze',
    upload.single('file'),
    async (req: Request, res: Response) => {
      try {
        const file = req.file;
        if (!file) {
          res
            .status(400)
            .json({ error: 'Please upload a PDF, DOCX, or TXT document first.' });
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
        res.status(getHttpStatusForError(err, message)).json({ error: message });
      }
    }
  );

  // --- JSON API routes ---
  router.use(express.json({ limit: '2mb' }));

  // --- Semantic Search / Mini-RAG ---
  router.post('/search', async (req: Request, res: Response) => {
    try {
      const contractId =
        typeof req.body?.contractId === 'string'
          ? req.body.contractId.trim().slice(0, 128)
          : '';
      const rawText =
        typeof req.body?.rawText === 'string'
          ? req.body.rawText.slice(0, 15000)
          : '';
      const query =
        typeof req.body?.query === 'string'
          ? req.body.query.trim().slice(0, 1000)
          : '';

      if (!contractId || !rawText) {
        res
          .status(400)
          .json({ error: 'Please select a contract with text to search.' });
        return;
      }
      if (!query) {
        res.status(400).json({ error: 'Please type a question.' });
        return;
      }

      const result = await semanticSearch(contractId, rawText, query, 3);
      res.json(result);
    } catch (err) {
      const message = formatErrorMessage(err);
      res.status(getHttpStatusForError(err, message)).json({ error: message });
    }
  });

  // --- Report Export (PDF / DOCX) ---
  router.post('/reports/export', async (req: Request, res: Response) => {
    try {
      const doc = req.body?.doc as ContractRecord | undefined;
      if (!doc || typeof doc !== 'object' || !doc.filename) {
        res
          .status(400)
          .json({ error: 'Missing contract record for report generation.' });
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

  // --- Router-level JSON error handling (e.g. Multer size limit, bad JSON) ---
  router.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (res.headersSent) return;
    if (err instanceof multer.MulterError) {
      const status = err.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
      const message =
        err.code === 'LIMIT_FILE_SIZE'
          ? 'File is too large. Maximum supported size is 20 MB.'
          : err.message;
      res.status(status).json({ error: message });
      return;
    }
    const message = formatErrorMessage(err) || 'Internal server error';
    res.status(500).json({ error: message });
  });

  return router;
}
