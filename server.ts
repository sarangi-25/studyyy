import 'dotenv/config';
import express from 'express';
import type { Request, Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProduction = process.env.NODE_ENV === 'production';

const DEFAULT_SUPABASE_URL = 'https://pwdwuqhbzkkzawxdneqm.supabase.co';
const SUPABASE_TABLE_PATH = '/rest/v1/study%20planner';
const FETCH_TIMEOUT_MS = 12000;

const ALLOWED_PRIORITIES = new Set(['Low', 'Normal', 'High']);
const ALLOWED_STATUSES = new Set(['not started', 'in progress', 'done']);
const SAFE_ROW_ID_PATTERN = /^[a-zA-Z0-9_-]{1,80}$/;
const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const TIME_PATTERN = /^(\d{2}):(\d{2})(?::(\d{2}))?$/;

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

interface IncomingTask {
  title: string;
  subject: string;
  dueDate: string;
  dueTime?: string;
  estimatedMinutes?: number;
  priority: string;
  taskStatus?: string;
  done: boolean;
}

interface IncomingHistoryItem {
  role: 'user' | 'helper';
  text: string;
}

interface SupabaseTaskPayload {
  topic: string;
  subject: string;
  due_date: string;
  due_time: string | null;
  estimated_minutes: number;
  priority: 'Low' | 'Normal' | 'High' | null;
  notes: string | null;
  task_status: 'not started' | 'in progress' | 'done';
}

function sanitizeText(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

function normalizeDate(value: unknown): string | null {
  const cleaned = sanitizeText(value, 10);
  if (!cleaned || !ISO_DATE_PATTERN.test(cleaned)) return null;
  const parts = cleaned.split('-').map(Number);
  const check = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
  if (
    check.getUTCFullYear() !== parts[0] ||
    check.getUTCMonth() !== parts[1] - 1 ||
    check.getUTCDate() !== parts[2]
  ) {
    return null;
  }
  return cleaned;
}

function normalizeTime(value: unknown): string | null {
  const cleaned = sanitizeText(value, 8);
  if (!cleaned) return null;
  const match = cleaned.match(TIME_PATTERN);
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  const seconds = match[3] ? Number(match[3]) : 0;
  if (hours > 23 || minutes > 59 || seconds > 59) return null;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

function normalizeMinutes(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const num = Number(value);
  if (!Number.isFinite(num) || !Number.isInteger(num) || num <= 0 || num > 600) {
    return null;
  }
  return num;
}

function normalizeOptionalPriority(value: unknown): 'Low' | 'Normal' | 'High' | null {
  if (value === null || value === undefined || value === '') return null;
  const cleaned = sanitizeText(value, 16);
  if (!cleaned) return null;
  const capitalized = cleaned.charAt(0).toUpperCase() + cleaned.slice(1).toLowerCase();
  if (ALLOWED_PRIORITIES.has(capitalized)) {
    return capitalized as 'Low' | 'Normal' | 'High';
  }
  return 'Normal';
}

function normalizeStatus(value: unknown): 'not started' | 'in progress' | 'done' {
  const cleaned = sanitizeText(value, 24).toLowerCase();
  if (ALLOWED_STATUSES.has(cleaned)) {
    return cleaned as 'not started' | 'in progress' | 'done';
  }
  return 'not started';
}

function getSupabaseConfig(): { tableUrl: string; key: string; host: string } | null {
  const rawKey = (
    process.env.SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    ''
  ).trim();
  const lowerKey = rawKey.toLowerCase();
  if (
    !rawKey ||
    lowerKey === 'your_supabase_publishable_key' ||
    lowerKey === 'your_publishable_key' ||
    lowerKey === 'my_supabase_publishable_key'
  ) {
    return null;
  }

  const rawBaseUrl = (
    process.env.SUPABASE_URL ||
    process.env.NEXT_PUBLIC_SUPABASE_URL ||
    DEFAULT_SUPABASE_URL
  ).trim();
  let parsed: URL;
  try {
    parsed = new URL(rawBaseUrl);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'https:' || !parsed.hostname.endsWith('.supabase.co')) {
    return null;
  }

  return {
    tableUrl: `${parsed.origin}${SUPABASE_TABLE_PATH}`,
    key: rawKey,
    host: parsed.hostname,
  };
}

function supabaseHeaders(key: string, includeJson = false): Record<string, string> {
  const headers: Record<string, string> = {
    apikey: key,
    Accept: 'application/json',
  };
  // Modern sb_publishable_ / sb_secret_ keys are not JWTs; only send Bearer for legacy JWT anon keys.
  if (key.startsWith('eyJ') && key.split('.').length === 3) {
    headers.Authorization = `Bearer ${key}`;
  }
  if (includeJson) {
    headers['Content-Type'] = 'application/json';
    headers.Prefer = 'return=representation';
  }
  return headers;
}

function validateAndBuildCreatePayload(
  body: Record<string, unknown>
): { payload?: SupabaseTaskPayload; error?: string } {
  const topic = sanitizeText(body.topic ?? body.title, 200);
  const subject = sanitizeText(body.subject, 100);
  const rawDueDate = body.due_date ?? body.dueDate;
  const dueDate = normalizeDate(rawDueDate);
  const rawDueTime = body.due_time ?? body.dueTime;
  const dueTime = rawDueTime ? normalizeTime(rawDueTime) : null;
  const rawMinutes = body.estimated_minutes ?? body.estimatedMinutes;
  const estimatedMinutes = normalizeMinutes(
    typeof rawMinutes === 'string' && rawMinutes.trim() !== ''
      ? Math.round(Number(rawMinutes))
      : typeof rawMinutes === 'number'
        ? Math.round(rawMinutes)
        : rawMinutes
  );

  const missing: string[] = [];
  if (!topic) missing.push('topic');
  if (!subject) missing.push('subject');
  if (!dueDate) missing.push('due_date (YYYY-MM-DD)');
  if (estimatedMinutes === null) missing.push('estimated_minutes (1–600)');

  if (missing.length > 0) {
    return {
      error: `Please provide valid required fields: ${missing.join(', ')}.`,
    };
  }

  if (rawDueTime !== undefined && rawDueTime !== null && rawDueTime !== '' && !dueTime) {
    return { error: 'Please provide a valid due_time (HH:MM or HH:MM:SS).' };
  }

  const notesClean = sanitizeText(body.notes, 1000);

  return {
    payload: {
      topic,
      subject,
      due_date: dueDate!,
      due_time: dueTime,
      estimated_minutes: estimatedMinutes!,
      priority: normalizeOptionalPriority(body.priority),
      notes: notesClean || null,
      task_status: normalizeStatus(body.task_status ?? body.taskStatus),
    },
  };
}

function validateAndBuildPatchPayload(
  body: Record<string, unknown>
): { patch?: Partial<SupabaseTaskPayload>; error?: string } {
  const patch: Partial<SupabaseTaskPayload> = {};

  if ('topic' in body || 'title' in body) {
    const topic = sanitizeText(body.topic ?? body.title, 200);
    if (!topic) return { error: 'Topic is required and cannot be empty.' };
    patch.topic = topic;
  }
  if ('subject' in body) {
    const subject = sanitizeText(body.subject, 100);
    if (!subject) return { error: 'Subject is required and cannot be empty.' };
    patch.subject = subject;
  }
  if ('due_date' in body || 'dueDate' in body) {
    const dueDate = normalizeDate(body.due_date ?? body.dueDate);
    if (!dueDate) return { error: 'Due date is required (YYYY-MM-DD).' };
    patch.due_date = dueDate;
  }
  if ('due_time' in body || 'dueTime' in body) {
    const rawTime = body.due_time ?? body.dueTime;
    if (rawTime === null || rawTime === undefined || rawTime === '') {
      patch.due_time = null;
    } else {
      const normalized = normalizeTime(rawTime);
      if (!normalized) return { error: 'Please provide a valid due_time (HH:MM or HH:MM:SS).' };
      patch.due_time = normalized;
    }
  }
  if ('estimated_minutes' in body || 'estimatedMinutes' in body) {
    const rawMin = body.estimated_minutes ?? body.estimatedMinutes;
    const mins = normalizeMinutes(
      typeof rawMin === 'string' && rawMin.trim() !== ''
        ? Math.round(Number(rawMin))
        : typeof rawMin === 'number'
          ? Math.round(rawMin)
          : rawMin
    );
    if (mins === null) {
      return { error: 'Estimated minutes is required and must be between 1 and 600.' };
    }
    patch.estimated_minutes = mins;
  }
  if ('priority' in body) {
    patch.priority = normalizeOptionalPriority(body.priority);
  }
  if ('notes' in body) {
    const notesClean = sanitizeText(body.notes, 1000);
    patch.notes = notesClean || null;
  }
  if ('task_status' in body || 'taskStatus' in body) {
    patch.task_status = normalizeStatus(body.task_status ?? body.taskStatus);
  }

  if (Object.keys(patch).length === 0) {
    return { error: 'No valid fields provided to update.' };
  }

  return { patch };
}

function parseSupabaseError(
  status: number,
  text: string
): { error: string; code?: string; details?: string; hint?: string } {
  let code = '';
  let message = '';
  let details = '';
  let hint = '';

  try {
    const parsed = JSON.parse(text) as {
      code?: string;
      message?: string;
      details?: string;
      hint?: string;
    };
    if (typeof parsed.code === 'string') code = parsed.code.trim();
    if (typeof parsed.message === 'string') message = parsed.message.trim();
    if (typeof parsed.details === 'string') details = parsed.details.trim();
    if (typeof parsed.hint === 'string') hint = parsed.hint.trim();
  } catch {
    const plain = text.trim().slice(0, 240);
    if (plain) message = plain;
  }

  const parts: string[] = [];
  if (code) parts.push(`[${code}]`);
  if (message) {
    parts.push(message);
  } else if (status === 401 || status === 403) {
    parts.push('Supabase rejected the request (check API key and RLS policies).');
  } else if (status === 404) {
    parts.push('The table public."study planner" was not found in Supabase.');
  } else {
    parts.push(`Supabase returned HTTP ${status}.`);
  }

  if (details) parts.push(`Details: ${details}`);
  if (hint) parts.push(`Hint: ${hint}`);

  if (
    code === '42501' ||
    message.toLowerCase().includes('row-level security') ||
    message.toLowerCase().includes('permission denied')
  ) {
    parts.push(
      'Check Row Level Security (RLS) policies on public."study planner" for the anon/public role.'
    );
  }

  return {
    error: parts.join(' '),
    code: code || undefined,
    details: details || undefined,
    hint: hint || undefined,
  };
}

function formatTasksForContext(tasks: IncomingTask[]): string {
  if (tasks.length === 0) {
    return 'The student currently has no tasks saved in their planner.';
  }
  const openTasks = tasks.filter((t) => !t.done).slice(0, 20);
  const doneCount = tasks.filter((t) => t.done).length;
  const lines = openTasks.map((t, i) => {
    const dueParts: string[] = [];
    if (t.dueDate) dueParts.push(`due ${t.dueDate}`);
    if (t.dueTime) dueParts.push(`at ${t.dueTime.slice(0, 5)}`);
    const due = dueParts.length > 0 ? dueParts.join(' ') : 'no due date';
    const subj = t.subject ? t.subject : 'General';
    const est = t.estimatedMinutes ? `, about ${t.estimatedMinutes} min` : '';
    const status = t.taskStatus ? `, status: ${t.taskStatus}` : '';
    return `${i + 1}. ${t.title} (${subj}, ${due}${est}, ${t.priority} priority${status})`;
  });
  return [
    `Open tasks (${openTasks.length}):`,
    lines.length > 0 ? lines.join('\n') : 'None right now — all tasks are marked done.',
    `Completed tasks: ${doneCount}.`,
  ].join('\n');
}

function extractGeminiErrorMessage(err: unknown): { status: number; message: string } {
  const errObj = err as { status?: number; code?: number; message?: string } | null;
  const rawMessage = typeof errObj?.message === 'string' ? errObj.message : '';
  const status = typeof errObj?.status === 'number'
    ? errObj.status
    : typeof errObj?.code === 'number'
      ? errObj.code
      : 500;

  if (!process.env.GEMINI_API_KEY) {
    return {
      status: 500,
      message: 'The study helper is not configured yet. Please check the API key in Settings > Secrets.',
    };
  }
  if (status === 403 || rawMessage.includes('PERMISSION_DENIED') || rawMessage.includes('API_KEY_INVALID')) {
    return {
      status: 403,
      message: 'The study helper could not connect. Please check your API key in Settings > Secrets.',
    };
  }
  if (status === 429 || rawMessage.includes('RESOURCE_EXHAUSTED')) {
    return {
      status: 429,
      message: 'The study helper is busy right now or has reached its quota. Please wait a moment and try again.',
    };
  }
  return {
    status: status >= 400 && status < 600 ? status : 500,
    message: 'Something went wrong reaching the study helper. Please try again in a moment.',
  };
}

const MISSING_KEY_ERROR =
  'Supabase key is not set on the server yet. Add SUPABASE_PUBLISHABLE_KEY (or NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY) in Settings > Secrets, then retry.';

const app = express();
app.use(express.json({ limit: '100kb' }));

app.get('/api/tasks/health', async (_req: Request, res: Response) => {
  const cfg = getSupabaseConfig();
  if (!cfg) {
    res.status(503).json({
      configured: false,
      table: 'public."study planner"',
      error: MISSING_KEY_ERROR,
    });
    return;
  }

  try {
    const response = await fetch(`${cfg.tableUrl}?select=id&limit=1`, {
      method: 'GET',
      headers: supabaseHeaders(cfg.key),
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });

    if (!response.ok) {
      const errText = await response.text().catch(() => '');
      const parsed = parseSupabaseError(response.status, errText);
      res.status(response.status).json({
        configured: true,
        reachable: false,
        table: 'public."study planner"',
        host: cfg.host,
        ...parsed,
      });
      return;
    }

    res.json({
      configured: true,
      reachable: true,
      table: 'public."study planner"',
      host: cfg.host,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Network error';
    res.status(502).json({
      configured: true,
      reachable: false,
      table: 'public."study planner"',
      host: cfg.host,
      error: `Could not connect to Supabase: ${msg}`,
    });
  }
});

app.get('/api/tasks', async (_req: Request, res: Response) => {
  const cfg = getSupabaseConfig();
  if (!cfg) {
    res.status(503).json({
      configured: false,
      error: MISSING_KEY_ERROR,
    });
    return;
  }

  try {
    const url = `${cfg.tableUrl}?select=*&order=due_date.asc.nullslast,created_at.desc`;
    const response = await fetch(url, {
      method: 'GET',
      headers: supabaseHeaders(cfg.key),
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });

    if (!response.ok) {
      const errText = await response.text().catch(() => '');
      console.error('Supabase GET error:', response.status, errText);
      const parsed = parseSupabaseError(response.status, errText);
      res.status(response.status).json({
        configured: true,
        ...parsed,
      });
      return;
    }

    const rows = (await response.json()) as unknown[];
    res.json({ configured: true, tasks: Array.isArray(rows) ? rows : [] });
  } catch (err) {
    console.error('Supabase GET network error:', err);
    const msg = err instanceof Error ? err.message : 'Network error';
    res.status(502).json({
      configured: true,
      error: `Could not connect to Supabase: ${msg}`,
    });
  }
});

app.post('/api/tasks', async (req: Request, res: Response) => {
  const cfg = getSupabaseConfig();
  if (!cfg) {
    res.status(503).json({
      configured: false,
      error: MISSING_KEY_ERROR,
    });
    return;
  }

  const { payload, error: validationError } = validateAndBuildCreatePayload(
    (req.body ?? {}) as Record<string, unknown>
  );
  if (validationError || !payload) {
    res.status(400).json({
      configured: true,
      error: validationError || 'Invalid task data.',
    });
    return;
  }

  try {
    const response = await fetch(cfg.tableUrl, {
      method: 'POST',
      headers: supabaseHeaders(cfg.key, true),
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });

    if (!response.ok) {
      const errText = await response.text().catch(() => '');
      console.error('Supabase POST error:', response.status, errText);
      const parsed = parseSupabaseError(response.status, errText);
      res.status(response.status).json({
        configured: true,
        ...parsed,
      });
      return;
    }

    const data = (await response.json().catch(() => [])) as unknown;
    const created = Array.isArray(data) ? data[0] : data;
    if (!created || typeof created !== 'object' || !('id' in created)) {
      res.status(502).json({
        configured: true,
        error:
          'Supabase accepted the request but did not return the saved row. Check that SELECT permission is enabled on public."study planner".',
      });
      return;
    }

    res.status(201).json({ configured: true, task: created });
  } catch (err) {
    console.error('Supabase POST network error:', err);
    const msg = err instanceof Error ? err.message : 'Network error';
    res.status(502).json({
      configured: true,
      error: `Could not save this task to Supabase: ${msg}`,
    });
  }
});

app.patch('/api/tasks/:id', async (req: Request, res: Response) => {
  const cfg = getSupabaseConfig();
  if (!cfg) {
    res.status(503).json({
      configured: false,
      error: MISSING_KEY_ERROR,
    });
    return;
  }

  const rawId = typeof req.params.id === 'string' ? req.params.id.trim() : '';
  if (!SAFE_ROW_ID_PATTERN.test(rawId)) {
    res.status(400).json({ configured: true, error: 'Invalid task ID.' });
    return;
  }

  const { patch, error: validationError } = validateAndBuildPatchPayload(
    (req.body ?? {}) as Record<string, unknown>
  );
  if (validationError || !patch) {
    res.status(400).json({
      configured: true,
      error: validationError || 'No valid fields provided to update.',
    });
    return;
  }

  try {
    const url = `${cfg.tableUrl}?id=eq.${encodeURIComponent(rawId)}`;
    const response = await fetch(url, {
      method: 'PATCH',
      headers: supabaseHeaders(cfg.key, true),
      body: JSON.stringify(patch),
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });

    if (!response.ok) {
      const errText = await response.text().catch(() => '');
      console.error('Supabase PATCH error:', response.status, errText);
      const parsed = parseSupabaseError(response.status, errText);
      res.status(response.status).json({
        configured: true,
        ...parsed,
      });
      return;
    }

    const data = (await response.json().catch(() => [])) as unknown;
    const rows = Array.isArray(data) ? data : data ? [data] : [];
    if (rows.length === 0) {
      res.status(403).json({
        configured: true,
        error:
          'No row was updated in Supabase. The task may not exist or your Row Level Security (RLS) UPDATE policy on public."study planner" is blocking it.',
      });
      return;
    }

    res.json({ configured: true, task: rows[0] });
  } catch (err) {
    console.error('Supabase PATCH network error:', err);
    const msg = err instanceof Error ? err.message : 'Network error';
    res.status(502).json({
      configured: true,
      error: `Could not update this task in Supabase: ${msg}`,
    });
  }
});

app.delete('/api/tasks/:id', async (req: Request, res: Response) => {
  const cfg = getSupabaseConfig();
  if (!cfg) {
    res.status(503).json({
      configured: false,
      error: MISSING_KEY_ERROR,
    });
    return;
  }

  const rawId = typeof req.params.id === 'string' ? req.params.id.trim() : '';
  if (!SAFE_ROW_ID_PATTERN.test(rawId)) {
    res.status(400).json({ configured: true, error: 'Invalid task ID.' });
    return;
  }

  try {
    const url = `${cfg.tableUrl}?id=eq.${encodeURIComponent(rawId)}`;
    const response = await fetch(url, {
      method: 'DELETE',
      headers: supabaseHeaders(cfg.key, true),
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });

    if (!response.ok) {
      const errText = await response.text().catch(() => '');
      console.error('Supabase DELETE error:', response.status, errText);
      const parsed = parseSupabaseError(response.status, errText);
      res.status(response.status).json({
        configured: true,
        ...parsed,
      });
      return;
    }

    const data = (await response.json().catch(() => [])) as unknown;
    const rows = Array.isArray(data) ? data : data ? [data] : [];
    if (rows.length === 0) {
      res.status(403).json({
        configured: true,
        error:
          'No row was deleted in Supabase. The task may not exist or your Row Level Security (RLS) DELETE policy on public."study planner" is blocking it.',
      });
      return;
    }

    res.json({ configured: true, deleted: true, id: rawId });
  } catch (err) {
    console.error('Supabase DELETE network error:', err);
    const msg = err instanceof Error ? err.message : 'Network error';
    res.status(502).json({
      configured: true,
      error: `Could not delete this task from Supabase: ${msg}`,
    });
  }
});

app.post('/api/helper', async (req: Request, res: Response) => {
  try {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const question = sanitizeText(body.question, 1200);
    if (!question) {
      res.status(400).json({ error: 'Please write a question before sending.' });
      return;
    }

    const rawTasks = Array.isArray(body.tasks) ? body.tasks : [];
    const tasks: IncomingTask[] = rawTasks.slice(0, 30).map((item) => {
      const t = (item ?? {}) as Record<string, unknown>;
      return {
        title: sanitizeText(t.title ?? t.topic, 120),
        subject: sanitizeText(t.subject, 60),
        dueDate: sanitizeText(t.dueDate ?? t.due_date, 30),
        dueTime: sanitizeText(t.dueTime ?? t.due_time, 12),
        estimatedMinutes: normalizeMinutes(t.estimatedMinutes ?? t.estimated_minutes) ?? undefined,
        priority: normalizeOptionalPriority(t.priority) ?? 'Normal',
        taskStatus: normalizeStatus(t.taskStatus ?? t.task_status),
        done: Boolean(t.done) || normalizeStatus(t.taskStatus ?? t.task_status) === 'done',
      };
    }).filter((t) => t.title.length > 0);

    const rawHistory = Array.isArray(body.history) ? body.history : [];
    const history: IncomingHistoryItem[] = rawHistory
      .slice(-8)
      .map((item) => {
        const h = (item ?? {}) as Record<string, unknown>;
        const role: 'user' | 'helper' = h.role === 'helper' ? 'helper' : 'user';
        return { role, text: sanitizeText(h.text, 1200) };
      })
      .filter((h) => h.text.length > 0);

    const includeTasks = body.includeTasks !== false;
    const todayIso = sanitizeText(body.today, 20) || new Date().toISOString().slice(0, 10);

    const systemInstruction = [
      'You are the calm, encouraging Study Helper inside Steady Study, a personal study planner for students.',
      'Your tone is warm, steady, patient, and easy to read. Never overwhelm the student.',
      'Write in short, clear paragraphs and simple bullet points or numbered steps.',
      'Keep replies focused and practical (around 80 to 220 words unless the student asks for more detail).',
      'Do not suggest group chats, study chat rooms, or paid services.',
      'When giving a study plan or breakdown, use concrete time blocks (for example 20–25 minutes with short breaks).',
      'Never use markdown headings larger than bold labels or complicated tables.',
      `Today is ${todayIso}.`,
      includeTasks ? formatTasksForContext(tasks) : 'Task sharing is turned off for this question.',
    ].join('\n\n');

    const conversationLines = history.map((item) =>
      `${item.role === 'user' ? 'Student' : 'Helper'}: ${item.text}`
    );

    const promptInput = conversationLines.length > 0
      ? [
          'Earlier conversation:',
          conversationLines.join('\n\n'),
          `Student's new question: ${question}`,
        ].join('\n\n')
      : question;

    if (!process.env.GEMINI_API_KEY) {
      res.status(500).json({
        error: 'The study helper is not configured yet. Please check the API key in Settings > Secrets.',
      });
      return;
    }

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: promptInput,
      system_instruction: systemInstruction,
      generation_config: {
        thinking_level: 'low',
      },
      store: false,
    });

    const reply = (interaction.output_text ?? '').trim();
    if (!reply) {
      res.status(502).json({
        error: 'The study helper sent back an empty reply. Please try asking in a slightly different way.',
      });
      return;
    }

    res.json({ reply });
  } catch (err) {
    console.error('Helper API error:', err);
    const { status, message } = extractGeminiErrorMessage(err);
    res.status(status).json({ error: message });
  }
});

async function startServer() {
  if (!isProduction) {
    const { createServer } = await import('vite');
    const vite = await createServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.use((req: Request, res: Response) => {
      if (req.method === 'GET' && !req.path.startsWith('/api')) {
        res.sendFile(path.join(distPath, 'index.html'));
        return;
      }
      res.status(404).json({ error: 'Not found' });
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Steady Study server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
