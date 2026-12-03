import express from 'express';
import cors from 'cors';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const STORAGE_DIR = path.join(__dirname, 'storage');
const SESSIONS_PATH = path.join(STORAGE_DIR, 'sessions.json');

export interface PersistedSession {
  id: string;
  startedAt: string;
  endedAt: string;
  filterLabel: string;
  reviewedCount: number;
  keptCount: number;
  markedDeleteCount: number;
  deletedCount: number;
  freedBytes: number;
}

function readSessions(): PersistedSession[] {
  fs.mkdirSync(STORAGE_DIR, { recursive: true });
  if (!fs.existsSync(SESSIONS_PATH)) {
    fs.writeFileSync(SESSIONS_PATH, '[]', 'utf-8');
    return [];
  }
  try {
    const raw = fs.readFileSync(SESSIONS_PATH, 'utf-8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as PersistedSession[]) : [];
  } catch {
    return [];
  }
}

function writeSessions(sessions: PersistedSession[]): void {
  fs.mkdirSync(STORAGE_DIR, { recursive: true });
  fs.writeFileSync(SESSIONS_PATH, JSON.stringify(sessions.slice(0, 30), null, 2), 'utf-8');
}

const app = express();
const PORT = Number(process.env.PORT ?? 3001);

app.use(cors());
app.use(express.json({ limit: '2mb' }));

app.get('/api/sessions', (_req, res) => {
  res.json({ sessions: readSessions() });
});

app.post('/api/sessions', (req, res) => {
  const body = req.body as Partial<PersistedSession>;
  if (!body || typeof body.id !== 'string' || typeof body.reviewedCount !== 'number') {
    res.status(400).json({ error: 'Sessão inválida.' });
    return;
  }

  const sessions = readSessions();
  const entry: PersistedSession = {
    id: body.id,
    startedAt: body.startedAt ?? new Date().toISOString(),
    endedAt: body.endedAt ?? new Date().toISOString(),
    filterLabel: body.filterLabel ?? 'Todas as fotos',
    reviewedCount: body.reviewedCount,
    keptCount: body.keptCount ?? 0,
    markedDeleteCount: body.markedDeleteCount ?? 0,
    deletedCount: body.deletedCount ?? 0,
    freedBytes: body.freedBytes ?? 0,
  };

  const filtered = sessions.filter((s) => s.id !== entry.id);
  const updated = [entry, ...filtered];
  writeSessions(updated);
  res.json({ sessions: updated });
});

app.delete('/api/sessions', (_req, res) => {
  writeSessions([]);
  res.json({ sessions: [] });
});

const distDir = path.join(__dirname, '..', 'dist');
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get('*', (_req, res) => {
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

app.listen(PORT, () => {
  readSessions();
  console.log(`SWIPE GALLERY running at http://localhost:${PORT}`);
});
