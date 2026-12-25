import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { GoogleGenAI } from '@google/genai';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

const MISSING_KEY_MSG =
  'Gemini API key is not configured yet. Please open Settings > Secrets in AI Studio to attach your GEMINI_API_KEY, then refresh the app.';

// Free-tier model failover chains: gemini-helium leads (faster & higher capacity than gemini-4-hydrogen)
const PRIMARY_MODEL_CHAIN = ['gemini-helium', 'gemini-3.5-flash-lite', 'gemini-4-hydrogen'] as const;
const FAST_MODEL_CHAIN = ['gemini-3.5-flash-lite', 'gemini-helium'] as const;

// Short cooldown so subsequent requests bypass a momentarily overloaded model immediately
const OVERLOAD_COOLDOWN_MS = 45_000;
const modelCooldownUntil = new Map<string, number>();

function getAiClient(): GoogleGenAI | null {
  const apiKey = (process.env.GEMINI_API_KEY || process.env.API_KEY || '').trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function getErrorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error ?? '');
}

function isFatalAuthOrBillingError(error: unknown): boolean {
  const raw = getErrorText(error);
  return /API_KEY_INVALID|PERMISSION_DENIED|invalid api key|prepayment credits are depleted|"code"\s*:\s*(402|403)/i.test(
    raw
  );
}

function isModelNotFoundError(error: unknown): boolean {
  const raw = getErrorText(error);
  return /NOT_FOUND|"code"\s*:\s*404|model .* not found|is not supported/i.test(raw);
}

function isHighTrafficOrTransientError(error: unknown): boolean {
  const raw = getErrorText(error);
  return /RESOURCE_EXHAUSTED|UNAVAILABLE|DEADLINE_EXCEEDED|INTERNAL|overloaded|high demand|high traffic|rate limit|quota|temporarily unavailable|try again later|fetch failed|ECONNRESET|ETIMEDOUT|"code"\s*:\s*(429|500|502|503|504)/i.test(
    raw
  );
}

function isSearchGroundingError(error: unknown): boolean {
  const raw = getErrorText(error);
  return /google_search|grounding|search tool|tool .* not supported|RESOURCE_EXHAUSTED|429|quota/i.test(raw);
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function orderModelsByHealth(chain: readonly string[]): string[] {
  const now = Date.now();
  const healthy: string[] = [];
  const cooling: string[] = [];
  for (const model of chain) {
    const until = modelCooldownUntil.get(model) ?? 0;
    if (until <= now) {
      healthy.push(model);
    } else {
      cooling.push(model);
    }
  }
  return [...healthy, ...cooling];
}

function markModelOverloaded(model: string) {
  modelCooldownUntil.set(model, Date.now() + OVERLOAD_COOLDOWN_MS);
}

type InteractionContentBlock =
  | { type: 'text'; text: string }
  | { type: 'image'; mime_type: string; data: string };

interface GroundingSource {
  title: string;
  uri: string;
}

interface JsonResponseFormat {
  type: 'text';
  mime_type: 'application/json';
  schema?: Record<string, unknown>;
}

interface RunInteractionOptions {
  input: string | InteractionContentBlock[];
  systemInstruction?: string;
  useSearch?: boolean;
  responseFormat?: JsonResponseFormat;
  models?: readonly string[];
  lowLatency?: boolean;
}

interface InteractionRunResult {
  text: string;
  sources: GroundingSource[];
  modelUsed: string;
  usedSearch: boolean;
}

function extractInteractionSources(steps: unknown): GroundingSource[] {
  if (!Array.isArray(steps)) return [];
  const seen = new Set<string>();
  const results: GroundingSource[] = [];

  for (const step of steps) {
    if (!step || typeof step !== 'object') continue;
    const s = step as {
      type?: string;
      content?: Array<{
        type?: string;
        annotations?: Array<{ type?: string; url?: string; title?: string }>;
      }>;
    };
    if (s.type !== 'model_output' || !Array.isArray(s.content)) continue;
    for (const block of s.content) {
      if (block?.type !== 'text' || !Array.isArray(block.annotations)) continue;
      for (const ann of block.annotations) {
        if (ann?.type === 'url_citation' && typeof ann.url === 'string' && ann.url.startsWith('http')) {
          if (seen.has(ann.url)) continue;
          seen.add(ann.url);
          results.push({
            title:
              typeof ann.title === 'string' && ann.title.trim() ? ann.title.trim().slice(0, 100) : ann.url,
            uri: ann.url.slice(0, 400),
          });
          if (results.length >= 6) return results;
        }
      }
    }
  }
  return results;
}

/**
 * Runs an interaction using ai.interactions.create with automatic model failover,
 * temporary overload cooldowns, Search grounding fallback, and jittered retry backoff.
 */
async function runInteractionWithFallback(
  ai: GoogleGenAI,
  opts: RunInteractionOptions
): Promise<InteractionRunResult> {
  const orderedModels = orderModelsByHealth(opts.models ?? PRIMARY_MODEL_CHAIN);
  const attempts: Array<{ model: string; waitBeforeMs: number }> = orderedModels.map((model, idx) => ({
    model,
    waitBeforeMs: idx === 0 ? 0 : 250 + Math.floor(Math.random() * 250),
  }));

  // If every model hits transient load on pass 1, give it one brief final retry on the lead model
  const finalRetryModel = orderedModels[0];
  let lastError: unknown = null;
  let sawTransientError = false;

  const invokeModel = async (model: string, withSearch: boolean): Promise<InteractionRunResult> => {
    const canUseLowThinking = Boolean(opts.lowLatency && model !== 'gemini-3.5-flash-lite');
    const interaction = await ai.interactions.create({
      model,
      input: opts.input as never,
      ...(opts.systemInstruction ? { system_instruction: opts.systemInstruction } : {}),
      ...(withSearch ? { tools: [{ type: 'google_search' as const }] } : {}),
      ...(opts.responseFormat ? { response_format: opts.responseFormat as never } : {}),
      ...(canUseLowThinking ? { generation_config: { thinking_level: 'low' as const } } : {}),
      store: false,
    });

    const text = (interaction.output_text ?? '').trim();
    if (!text) {
      throw new Error(`Empty response from ${model}`);
    }

    return {
      text,
      sources: withSearch ? extractInteractionSources(interaction.steps) : [],
      modelUsed: model,
      usedSearch: withSearch,
    };
  };

  for (const { model, waitBeforeMs } of attempts) {
    if (waitBeforeMs > 0) await sleep(waitBeforeMs);

    try {
      return await invokeModel(model, Boolean(opts.useSearch));
    } catch (err) {
      lastError = err;

      if (isFatalAuthOrBillingError(err)) {
        throw err;
      }

      // If Search grounding specifically caused the error on this model, retry the same model without Search once
      if (opts.useSearch && isSearchGroundingError(err)) {
        try {
          return await invokeModel(model, false);
        } catch (fallbackErr) {
          lastError = fallbackErr;
          if (isFatalAuthOrBillingError(fallbackErr)) {
            throw fallbackErr;
          }
          if (isHighTrafficOrTransientError(fallbackErr)) {
            sawTransientError = true;
            markModelOverloaded(model);
            console.warn(`AI model ${model} busy (no-search fallback failed), switching model.`);
            continue;
          }
        }
      }

      if (isModelNotFoundError(err)) {
        console.warn(`AI model ${model} unavailable/not found, switching to fallback.`);
        continue;
      }

      if (isHighTrafficOrTransientError(err)) {
        sawTransientError = true;
        markModelOverloaded(model);
        console.warn(`AI model ${model} experiencing high traffic, cooling down & failing over.`);
        continue;
      }

      // Unknown error: still try next model if available before failing
      console.warn(`AI model ${model} error (${getErrorText(err).slice(0, 120)}), trying fallback.`);
    }
  }

  if (sawTransientError && finalRetryModel) {
    await sleep(1100 + Math.floor(Math.random() * 400));
    try {
      return await invokeModel(finalRetryModel, false);
    } catch (err) {
      lastError = err;
    }
  }

  throw lastError ?? new Error('All AI models are temporarily busy. Please try again shortly.');
}

function sendGeminiError(res: express.Response, error: unknown, fallback: string) {
  const raw = getErrorText(error) || fallback;
  const safeDetail = raw.replace(/AIza[0-9A-Za-z_\-]{20,}/g, '[REDACTED]').slice(0, 400);

  if (/prepayment credits are depleted|"code"\s*:\s*402/i.test(raw)) {
    res.status(402).json({
      error:
        'Your current API key is tied to a depleted paid project. Please switch GEMINI_API_KEY in Settings > Secrets to a free-tier Google AI Studio API key.',
    });
    return;
  }
  if (/API_KEY_INVALID|PERMISSION_DENIED|"code"\s*:\s*403|invalid api key/i.test(raw)) {
    // Use HTTP 500 (never 403/502/503) so the preview reverse proxy does not swap JSON for an HTML error page.
    res.status(500).json({
      error:
        'Your Gemini API key appears invalid or lacks permission. Please check your GEMINI_API_KEY in AI Studio under Settings > Secrets.',
    });
    return;
  }
  if (isHighTrafficOrTransientError(error)) {
    res.status(429).json({
      error:
        'All backup AI models are seeing heavy traffic right now. Please wait a few seconds and tap Retry.',
    });
    return;
  }
  res.status(500).json({ error: safeDetail || fallback });
}

function extractTag(text: string, tag: string): string {
  const regex = new RegExp(`<<<${tag}>>>([\\s\\S]*?)(?=<<<[A-Z0-9_]+>>>|$)`, 'i');
  const match = text.match(regex);
  return match ? match[1].trim() : '';
}

function safeParseJsonArray<T>(raw: string, fallback: T[]): T[] {
  if (!raw) return fallback;
  try {
    const cleaned = raw.replace(/^```(?:json)?/i, '').replace(/```$/i, '').trim();
    const parsed = JSON.parse(cleaned);
    return Array.isArray(parsed) ? parsed : fallback;
  } catch {
    return fallback;
  }
}

function safeParseJsonObject<T extends Record<string, unknown>>(raw: string | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    const cleaned = raw.replace(/^```(?:json)?/i, '').replace(/```$/i, '').trim();
    const parsed = JSON.parse(cleaned);
    return parsed && typeof parsed === 'object' ? (parsed as T) : fallback;
  } catch {
    return fallback;
  }
}

function clampText(value: unknown, maxLen: number, fallback = ''): string {
  const str = typeof value === 'string' ? value.trim() : '';
  return str ? str.slice(0, maxLen) : fallback;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '12mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, aiConfigured: Boolean(getAiClient()) });
  });

  // 1. All 3 Buddy Chatbots (Doubt Solver, Counsellor, Bestie) with Search Grounding & model failover
  app.post('/api/buddy/chat', async (req, res) => {
    try {
      const ai = getAiClient();
      if (!ai) {
        res.status(500).json({ error: MISSING_KEY_MSG });
        return;
      }

      const {
        mode = 'doubt',
        message = '',
        history = [],
        grade = '10',
        subjects = ['Maths', 'Science'],
        studentName = 'Student',
        useSearch,
        imageBase64,
        imageMimeType,
        todayDate,
        examName,
        examDate,
      } = req.body ?? {};

      if (!String(message).trim() && !imageBase64) {
        res.status(400).json({ error: 'Message or image is required.' });
        return;
      }

      const safeMode = mode === 'counsellor' || mode === 'bestie' ? mode : 'doubt';
      const subjectStr = Array.isArray(subjects) && subjects.length > 0 ? subjects.join(', ') : 'CBSE subjects';
      const liveTodayStr =
        typeof todayDate === 'string' && todayDate.trim()
          ? todayDate.trim()
          : new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'short', year: 'numeric' });
      const examContext =
        examName && examDate
          ? `Upcoming exam: ${String(examName).trim()} on ${String(examDate).trim()}.`
          : examName
          ? `Upcoming exam: ${String(examName).trim()}.`
          : '';

      const humanStyleRule = `
CONVERSATION STYLE (VERY IMPORTANT):
- Today's real date is ${liveTodayStr}. ${examContext}
- Sound genuinely human, warm, and natural—like a smart, friendly Indian senior/mentor talking one-on-one with ${studentName}.
- NEVER open with robotic filler like "Certainly!", "Sure, here is a comprehensive breakdown", "As an AI", or stiff textbook boilerplate. Jump straight into a natural, reassuring reply.
- Use natural contractions ("don't", "here's", "let's"), crisp short paragraphs, clean bullet points when helpful, and plain readable math symbols (like V = I × R, P = 1/f, x², √, →) instead of raw LaTeX backslashes.`;

      const modeInstructions: Record<string, string> = {
        doubt: `You are Buddy in Doubt Solver mode—a sharp, patient, super relatable CBSE Class ${grade} mentor helping ${studentName} (subjects: ${subjectStr}), strictly following the latest 2026–27 CBSE NCERT curriculum (NCF-SE 2023 textbooks: Curiosity, Ganita Prakash, Exploring Society: India and Beyond, and Poorvi for Classes 6–8; Exploration, Ganita Manjari, Understanding Society: India and Beyond, and Kaveri for Class 9; and the latest 2026–27 CBSE Board syllabus for Classes 10–12).
- Explain concepts clearly like a favourite tuition didi/bhaiya: start with the intuitive "why", walk through the latest NCERT steps cleanly, give a concrete worked example if needed, and drop a short board-exam tip students actually remember.
- End with a natural, low-pressure check-in like asking if they want to try a quick problem or go deeper.${humanStyleRule}`,
        counsellor: `You are Buddy in Counsellor mode—a warm, calm, genuinely empathetic listener and academic wellbeing companion for ${studentName}, a CBSE Class ${grade} student.
- Talk like a caring human who truly hears them—validate what they're feeling first, zero lecturing, zero toxic positivity, and offer one or two gentle, realistic 5–10 minute resets.
- Never diagnose medical or clinical conditions.
- If the student expresses severe distress, hopelessness, or self-harm thoughts, respond with deep care, encourage speaking to a trusted adult right away, and share Childline India (1098) and Tele-MANAS (14416).${humanStyleRule}`,
        bestie: `You are Buddy in Bestie mode—${studentName}'s upbeat, funny, genuinely supportive CBSE Class ${grade} study buddy.
- Keep it real, warm, energetic, and teen-friendly (like texting your most organised friend—zero cringe, zero robotic checklists).
- Help beat procrastination with quick 10–15 minute sprints, punchy rapid-fire mini quizzes, and honest hype when they show up.${humanStyleRule}`,
      };

      const systemInstruction = modeInstructions[safeMode];
      const enableSearch = typeof useSearch === 'boolean' ? useSearch : safeMode === 'doubt';

      // Format recent conversation context cleanly so failover between models stays seamless
      const transcriptLines: string[] = [];
      if (Array.isArray(history)) {
        for (const turn of history.slice(-10)) {
          if (
            turn &&
            (turn.role === 'user' || turn.role === 'model') &&
            typeof turn.text === 'string' &&
            turn.text.trim()
          ) {
            const speaker = turn.role === 'user' ? studentName : 'Buddy';
            transcriptLines.push(`${speaker}: ${turn.text.trim().slice(0, 900)}`);
          }
        }
      }

      const currentPrompt =
        String(message).trim() ||
        'Please solve and explain the question in this image step by step for CBSE boards.';

      const composedPrompt =
        transcriptLines.length > 0
          ? `Recent conversation (for context):\n${transcriptLines.join('\n')}\n\nLatest message from ${studentName}:\n${currentPrompt}`
          : currentPrompt;

      const inputBlocks: InteractionContentBlock[] = [];
      if (imageBase64 && imageMimeType) {
        inputBlocks.push({
          type: 'image',
          mime_type: String(imageMimeType),
          data: String(imageBase64),
        });
      }
      inputBlocks.push({ type: 'text', text: composedPrompt });

      const result = await runInteractionWithFallback(ai, {
        input: inputBlocks.length === 1 && inputBlocks[0].type === 'text' ? inputBlocks[0].text : inputBlocks,
        systemInstruction,
        useSearch: enableSearch,
        models: PRIMARY_MODEL_CHAIN,
      });

      const citationMap: Record<string, string> = {
        doubt:
          result.sources.length > 0
            ? `CBSE Class ${grade} • Search-Grounded Tutor`
            : `CBSE Class ${grade} • Doubt Solver`,
        counsellor: 'Wellbeing • Buddy Counsellor',
        bestie: 'Focus Partner • Buddy Bestie',
      };

      res.json({
        reply: result.text,
        citation: citationMap[safeMode],
        sources: result.sources,
      });
    } catch (error) {
      console.error('Buddy chat error:', error);
      sendGeminiError(res, error, 'Failed to generate reply');
    }
  });

  // 2. Comprehensive 2-3 Page Chapterwise PDF Notes + All Formulas + 10-12 Flashcards
  interface NoteGenParams {
    topic?: string;
    subject?: string;
    grade?: string;
    studentName?: string;
    chapterNumber?: number;
    vibe?: string;
    imageBase64?: string;
    imageMimeType?: string;
    useSearch?: boolean;
  }

  interface GeneratedNotePayload {
    title: string;
    chapterLabel: string;
    eli12Summary: string;
    academicSummary: string;
    pages: Array<{ title: string; eli12: string; academic: string }>;
    keyReactionLabel: string;
    keyReactionFormula: string;
    formulas: Array<{ name: string; equation: string; notes?: string }>;
    mindMapBranches: string[];
    flashcards: Array<{ question: string; answer: string }>;
    flashcardQuestion: string;
    flashcardAnswer: string;
    sources: GroundingSource[];
  }

  interface NoteBackgroundJob {
    jobId: string;
    status: 'running' | 'done' | 'error';
    title: string;
    subject: string;
    grade: string;
    chapterNumber?: number;
    result?: GeneratedNotePayload;
    error?: string;
    createdAt: number;
  }

  const noteJobs = new Map<string, NoteBackgroundJob>();
  const NOTE_JOB_TTL_MS = 2 * 60 * 60 * 1000;

  function pruneOldNoteJobs() {
    const cutoff = Date.now() - NOTE_JOB_TTL_MS;
    for (const [id, job] of noteJobs.entries()) {
      if (job.createdAt < cutoff) {
        noteJobs.delete(id);
      }
    }
  }

  async function runNoteGeneration(ai: GoogleGenAI, params: NoteGenParams): Promise<GeneratedNotePayload> {
    const {
      topic = '',
      subject = 'Science',
      grade = '10',
      studentName = 'Student',
      chapterNumber,
      vibe = 'hype',
      imageBase64,
      imageMimeType,
      useSearch = true,
    } = params;

    const inputBlocks: InteractionContentBlock[] = [];
    if (imageBase64 && imageMimeType) {
      inputBlocks.push({
        type: 'image',
        mime_type: String(imageMimeType),
        data: String(imageBase64),
      });
    }

    const chapterPrefix = chapterNumber ? `Chapter ${chapterNumber}: ` : '';
    const personalNote = `Personalise the tone warmly for ${String(studentName).trim() || 'Student'} (CBSE Class ${grade}, ${vibe === 'chill' ? 'calm & reassuring' : 'energetic & motivating'} study vibe) without sounding robotic.`;

    const promptText = String(topic).trim()
      ? `Generate a LONG, deeply thorough, personalised 3-page latest 2026–27 CBSE Class ${grade} ${subject} NCERT (NCF-SE 2023 / 2026–27 Board syllabus) chapterwise study pack suitable for printing as a full revision PDF for: "${chapterPrefix}${String(topic).trim()}". ${personalNote}`
      : `Read this textbook page or handwritten note carefully and generate a LONG, deeply thorough, personalised 3-page latest 2026–27 CBSE Class ${grade} ${subject} NCERT chapterwise study pack suitable for printing as a full revision PDF covering every concept shown and its full chapter context. ${personalNote}`;

    inputBlocks.push({
      type: 'text',
      text: `${promptText}

CRITICAL LENGTH, HUMAN TONE & FORMAT INSTRUCTIONS:
- Make these notes genuinely LONG, rich, and comprehensive—aim for 2,300 to 2,900 words total across the 3 pages in EACH reading mode so the student gets a complete chapter textbook replacement! Do NOT summarise briefly or write short stubs!
- Write in clear, natural, human language (use clean unicode math like V = I × R, x², √, →, Δ instead of raw LaTeX backslashes).
- Include clear subheadings (###), bullet lists, bold key terms, real-life analogies, step-by-step derivations/mechanisms, and 3 fully solved CBSE board-style examples (short, long, and case-study/numerical).
- Output using ONLY these exact section markers (no extra text before <<<TITLE>>>):

<<<TITLE>>>
Short clear chapter title (max 90 chars)

<<<CHAPTER_LABEL>>>
e.g. ${chapterPrefix}${String(topic).trim() || 'NCERT Chapter'} | Latest CBSE Class ${grade} ${subject}

<<<PAGE_1_TITLE>>>
Page 1: Big Picture, Core Concepts & NCERT Foundations

<<<PAGE_1_ELI12>>>
Write 750–950 words in warm, friendly, super-human "Explain like I'm 12" style tailored for ${String(studentName).trim() || 'Student'}. Start with an engaging real-world hook, break down every major concept and definition of this chapter with everyday Indian analogies, clean ### subheadings, bullet points, and a quick "Key Terms to Know" mini-glossary.

<<<PAGE_1_ACADEMIC>>>
Write 750–950 words covering EVERY exact NCERT Class ${grade} definition, law, classification, principle, technical term, and keyword that CBSE board examiners underline in the official marking scheme, organised neatly with ### subheadings and bullet points.

<<<PAGE_2_TITLE>>>
Page 2: Deep Dive, Mechanisms, Derivations & Worked CBSE Examples

<<<PAGE_2_ELI12>>>
Write 850–1,050 words walking step by step through every important process, subtopic, derivation, equation, or comparison in the chapter in plain, relatable language. Include 3 fully worked CBSE-style examples (1-mark conceptual, 3-mark step-by-step numerical/explanation, and 5-mark/case-study style) explained like a patient mentor sitting beside the student.

<<<PAGE_2_ACADEMIC>>>
Write 850–1,050 words with complete NCERT derivations, balanced chemical/mathematical steps, structured comparison points, textbook activity/experiment takeaways, and 3 full CBSE marking-scheme solved questions showing exactly how marks are awarded step by step.

<<<PAGE_3_TITLE>>>
Page 3: Board Exam Mastery, Examiner Traps & Rapid Revision Sheet

<<<PAGE_3_ELI12>>>
Write 700–900 words covering the most frequently asked CBSE board questions with crisp model answers, top mistakes students lose silly marks on, catchy memory mnemonics, NCERT diagram/graph labelling tips, and a complete rapid-revision summary checklist.

<<<PAGE_3_ACADEMIC>>>
Write 700–900 words covering high-weightage CBSE 3-mark & 5-mark board exam questions, Assertion-Reason & competency-based traps, exact NCERT diagram/table pointers, important exceptions/edge cases, and a thorough pre-exam revision checklist.

<<<KEY_FORMULA_LABEL>>>
Name of the #1 most important formula, law, or reaction in this chapter

<<<KEY_FORMULA>>>
The #1 formula, equation, or law itself (using clean readable unicode math)

<<<FORMULAS_JSON>>>
Valid JSON array containing ALL important formulas, laws, equations, balanced reactions, theorems, or key dates/facts from this entire chapter (provide 10 to 18 comprehensive entries!):
[{"name":"Formula or Law Name","equation":"Exact formula / chemical equation / rule","notes":"Variables, SI units, sign conventions, or when to apply"}]

<<<MINDMAP_JSON>>>
Valid JSON array of 6 to 8 detailed, well-structured mind-map branch strings summarizing the whole chapter cleanly:
["1. Branch Title — crisp key sub-points & link","2. Branch Title — crisp key sub-points & link"]

<<<FLASHCARDS_JSON>>>
Valid JSON array of 12 to 15 high-yield active-recall flashcards covering definitions, formulas, board 1-mark/2-mark questions, assertion-reason traps, and numericals (MUST have at least 12 items):
[{"question":"Clear CBSE-style question","answer":"Concise, exam-accurate answer"}]`,
    });

    const notesSystemInstruction =
      'You are a beloved, top CBSE NCERT teacher writing genuinely long, richly detailed, human-friendly 3-page chapterwise revision guides aligned to the latest 2026–27 CBSE NCERT NCF-SE curriculum (Curiosity, Ganita Prakash, Exploring Society: India and Beyond, and Poorvi for Classes 6–8; Exploration, Ganita Manjari, Understanding Society: India and Beyond, and Kaveri for Class 9; 2026–27 rationalised CBSE Board syllabus for Classes 10–12). Always meet the full 2,300–2,900 word depth per mode, include ALL important chapter formulas (10–18 entries), 6–8 mind map branches, and 12–15 active-recall flashcards. Never truncate early and always follow the <<<MARKER>>> format faithfully.';

    const tryNotesWithSearch = Boolean(useSearch && !imageBase64);
    const result = await runInteractionWithFallback(ai, {
      input: inputBlocks,
      systemInstruction: notesSystemInstruction,
      useSearch: tryNotesWithSearch,
      models: PRIMARY_MODEL_CHAIN,
    });

    const raw = result.text;
    const title = extractTag(raw, 'TITLE') || String(topic).trim() || 'NCERT Chapter Notes';
    const chapterLabel = extractTag(raw, 'CHAPTER_LABEL') || `Class ${grade} • ${subject}`;

    const p1Title = extractTag(raw, 'PAGE_1_TITLE') || 'Page 1: Core Concepts & Big Picture';
    const p2Title = extractTag(raw, 'PAGE_2_TITLE') || 'Page 2: Deep Dive & Worked Examples';
    const p3Title = extractTag(raw, 'PAGE_3_TITLE') || 'Page 3: Board Exam Mastery & Rapid Recap';

    const p1Eli = extractTag(raw, 'PAGE_1_ELI12');
    const p2Eli = extractTag(raw, 'PAGE_2_ELI12');
    const p3Eli = extractTag(raw, 'PAGE_3_ELI12');

    const p1Acad = extractTag(raw, 'PAGE_1_ACADEMIC');
    const p2Acad = extractTag(raw, 'PAGE_2_ACADEMIC');
    const p3Acad = extractTag(raw, 'PAGE_3_ACADEMIC');

    const pages = [
      {
        title: p1Title,
        eli12: p1Eli || raw.slice(0, 2200),
        academic: p1Acad || p1Eli || raw.slice(0, 2200),
      },
      {
        title: p2Title,
        eli12: p2Eli || 'See Page 1 for full breakdown.',
        academic: p2Acad || p2Eli || 'See Page 1 for full breakdown.',
      },
      {
        title: p3Title,
        eli12: p3Eli || 'Review key formulas and flashcards for rapid exam recall.',
        academic: p3Acad || p3Eli || 'Review key formulas and flashcards for rapid exam recall.',
      },
    ];

    const eli12Summary = pages.map((p) => `## ${p.title}\n\n${p.eli12}`).join('\n\n---\n\n');
    const academicSummary = pages.map((p) => `## ${p.title}\n\n${p.academic}`).join('\n\n---\n\n');

    const keyReactionLabel = extractTag(raw, 'KEY_FORMULA_LABEL') || 'Key Formula / Rule';
    const keyReactionFormula = extractTag(raw, 'KEY_FORMULA') || title;

    const formulas = safeParseJsonArray<{ name: string; equation: string; notes?: string }>(
      extractTag(raw, 'FORMULAS_JSON'),
      [{ name: keyReactionLabel, equation: keyReactionFormula, notes: 'Core chapter relation' }]
    )
      .filter((f) => f && typeof f.name === 'string' && typeof f.equation === 'string')
      .map((f) => ({
        name: f.name.trim(),
        equation: f.equation.trim(),
        ...(typeof f.notes === 'string' && f.notes.trim() ? { notes: f.notes.trim() } : {}),
      }))
      .slice(0, 20);

    const mindMapBranches = safeParseJsonArray<string>(extractTag(raw, 'MINDMAP_JSON'), [
      `1. ${p1Title}`,
      `2. ${p2Title}`,
      `3. ${p3Title}`,
    ])
      .filter((b) => typeof b === 'string' && b.trim().length > 0)
      .slice(0, 10);

    const flashcards = safeParseJsonArray<{ question: string; answer: string }>(
      extractTag(raw, 'FLASHCARDS_JSON'),
      [
        {
          question: `What is the core principle behind ${title}?`,
          answer: (p1Eli || raw).slice(0, 350),
        },
      ]
    )
      .filter((fc) => fc && typeof fc.question === 'string' && typeof fc.answer === 'string')
      .map((fc) => ({
        question: fc.question.trim(),
        answer: fc.answer.trim(),
      }))
      .slice(0, 16);

    return {
      title,
      chapterLabel,
      eli12Summary,
      academicSummary,
      pages,
      keyReactionLabel,
      keyReactionFormula,
      formulas,
      mindMapBranches,
      flashcards,
      flashcardQuestion: flashcards[0]?.question || `Key takeaway from ${title}?`,
      flashcardAnswer: flashcards[0]?.answer || (p1Eli || raw).slice(0, 350),
      sources: result.sources,
    };
  }

  app.post('/api/notes/generate', async (req, res) => {
    try {
      const ai = getAiClient();
      if (!ai) {
        res.status(500).json({ error: MISSING_KEY_MSG });
        return;
      }

      const params = (req.body ?? {}) as NoteGenParams;
      if (!String(params.topic ?? '').trim() && !params.imageBase64) {
        res.status(400).json({ error: 'Chapter name, topic, or textbook photo is required.' });
        return;
      }

      const payload = await runNoteGeneration(ai, params);
      res.json(payload);
    } catch (error) {
      console.error('Notes generate error:', error);
      sendGeminiError(res, error, 'Failed to generate notes');
    }
  });

  // 2B. Background Note Generation Jobs
  app.post('/api/notes/jobs', (req, res) => {
    const ai = getAiClient();
    if (!ai) {
      res.status(500).json({ error: MISSING_KEY_MSG });
      return;
    }

    const params = (req.body ?? {}) as NoteGenParams;
    if (!String(params.topic ?? '').trim() && !params.imageBase64) {
      res.status(400).json({ error: 'Chapter name, topic, or textbook photo is required.' });
      return;
    }

    pruneOldNoteJobs();
    const jobId = `notejob-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const job: NoteBackgroundJob = {
      jobId,
      status: 'running',
      title: String(params.topic ?? '').trim() || 'Textbook Page Notes',
      subject: String(params.subject || 'Science'),
      grade: String(params.grade || '10'),
      chapterNumber: typeof params.chapterNumber === 'number' ? params.chapterNumber : undefined,
      createdAt: Date.now(),
    };
    noteJobs.set(jobId, job);

    void runNoteGeneration(ai, params)
      .then((result) => {
        const current = noteJobs.get(jobId);
        if (current) {
          current.status = 'done';
          current.result = result;
          current.title = result.title || current.title;
        }
      })
      .catch((err) => {
        const current = noteJobs.get(jobId);
        if (current) {
          const raw = isHighTrafficOrTransientError(err)
            ? 'All backup AI models are seeing heavy traffic right now. Please try generating again in a moment.'
            : getErrorText(err) || 'Failed to generate notes';
          current.status = 'error';
          current.error = raw.replace(/AIza[0-9A-Za-z_\-]{20,}/g, '[REDACTED]').slice(0, 300);
        }
      });

    res.json({
      jobId: job.jobId,
      status: job.status,
      title: job.title,
      subject: job.subject,
      grade: job.grade,
      chapterNumber: job.chapterNumber,
      startedAt: job.createdAt,
    });
  });

  app.get('/api/notes/jobs/:jobId', (req, res) => {
    const job = noteJobs.get(req.params.jobId);
    if (!job) {
      res.status(404).json({ error: 'Background note job expired or not found.' });
      return;
    }
    res.json({
      jobId: job.jobId,
      status: job.status,
      title: job.title,
      subject: job.subject,
      grade: job.grade,
      chapterNumber: job.chapterNumber,
      result: job.status === 'done' ? job.result : undefined,
      error: job.status === 'error' ? job.error : undefined,
      startedAt: job.createdAt,
    });
  });

  // 3. Homework 3-Step Guided Hints (supports BOTH typed text AND camera/uploaded photos!)
  app.post('/api/homework/hint', async (req, res) => {
    try {
      const ai = getAiClient();
      if (!ai) {
        res.status(500).json({ error: MISSING_KEY_MSG });
        return;
      }

      const {
        question = '',
        subject = 'Maths',
        grade = '10',
        imageBase64,
        imageMimeType,
      } = req.body ?? {};

      const typedQuestion = String(question).trim();
      const hasImage = Boolean(imageBase64 && imageMimeType);

      if (!typedQuestion && !hasImage) {
        res.status(400).json({ error: 'Please type a homework question or attach a photo.' });
        return;
      }

      const inputBlocks: InteractionContentBlock[] = [];
      if (hasImage) {
        inputBlocks.push({
          type: 'image',
          mime_type: String(imageMimeType),
          data: String(imageBase64),
        });
      }

      const promptText = hasImage
        ? `Read the homework question clearly from this photo${
            typedQuestion ? ` (student note: "${typedQuestion}")` : ''
          }. First transcribe the exact homework question concisely in "question" (max 450 chars, using clean unicode math like x², √, ×, ÷, →). Detect or confirm the subject tag (e.g. "${subject} • Class ${grade}") in "subjectTag". Then create 3 progressive guided hints in "hints": Step 1 guides the setup/formula without revealing the final answer, Step 2 walks through the main solving method, and Step 3 shows the final check and answer.`
        : `Create 3 progressive guided hints for this CBSE Class ${grade} ${subject} homework problem: "${typedQuestion}". Return the clean question in "question" (max 450 chars), a concise tag like "${subject} • Class ${grade}" in "subjectTag", and 3 progressive strings in "hints": Step 1 guides setup without revealing the answer, Step 2 guides the main method, and Step 3 shows the final check and answer.`;

      inputBlocks.push({ type: 'text', text: promptText });

      const result = await runInteractionWithFallback(ai, {
        input: inputBlocks.length === 1 && inputBlocks[0].type === 'text' ? inputBlocks[0].text : inputBlocks,
        systemInstruction:
          'You are a patient CBSE homework tutor. Never give away the final answer in Hint 1. Use clean unicode math symbols instead of raw LaTeX backslashes.',
        models: PRIMARY_MODEL_CHAIN,
        lowLatency: true,
        responseFormat: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              question: { type: 'string' },
              subjectTag: { type: 'string' },
              hints: {
                type: 'array',
                items: { type: 'string' },
              },
            },
            required: ['question', 'subjectTag', 'hints'],
          },
        },
      });

      const data = safeParseJsonObject<{
        question?: string;
        subjectTag?: string;
        hints?: string[];
      }>(result.text, {});

      const safeHints = Array.isArray(data.hints)
        ? data.hints
            .filter((h): h is string => typeof h === 'string' && h.trim().length > 0)
            .slice(0, 6)
            .map((h) => h.trim().slice(0, 580))
        : [];

      res.json({
        question: clampText(data.question, 480, typedQuestion || 'Homework question from photo'),
        subjectTag: clampText(data.subjectTag, 75, `${subject} • Class ${grade}`),
        hints:
          safeHints.length > 0
            ? safeHints
            : ['Break the problem into what is given and what you need to find first.'],
      });
    } catch (error) {
      console.error('Homework hint error:', error);
      sendGeminiError(res, error, 'Failed to generate hints');
    }
  });

  // 4. AI CBSE Project Ideas Generator
  app.post('/api/projects/ideas', async (req, res) => {
    try {
      const ai = getAiClient();
      if (!ai) {
        res.status(500).json({ error: MISSING_KEY_MSG });
        return;
      }

      const { grade = '10', subjects = ['Science', 'Maths'], interest = '' } = req.body ?? {};
      const subjStr = Array.isArray(subjects) ? subjects.join(', ') : String(subjects);

      const result = await runInteractionWithFallback(ai, {
        input: `Suggest 3 creative, practical CBSE Class ${grade} school project ideas for ${subjStr}${
          String(interest).trim() ? ` focusing on "${String(interest).trim()}"` : ''
        }. For each idea, provide a crisp title, 1-sentence description, and 3 concrete student milestones.`,
        models: PRIMARY_MODEL_CHAIN,
        lowLatency: true,
        responseFormat: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              ideas: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    title: { type: 'string' },
                    summary: { type: 'string' },
                    milestones: {
                      type: 'array',
                      items: { type: 'string' },
                    },
                  },
                  required: ['title', 'summary', 'milestones'],
                },
              },
            },
            required: ['ideas'],
          },
        },
      });

      res.json(safeParseJsonObject(result.text, {}));
    } catch (error) {
      console.error('Project ideas error:', error);
      sendGeminiError(res, error, 'Failed to generate project ideas');
    }
  });

  // 5. Custom AI CBSE Mock Test Generator
  app.post('/api/exam/questions', async (req, res) => {
    try {
      const ai = getAiClient();
      if (!ai) {
        res.status(500).json({ error: MISSING_KEY_MSG });
        return;
      }

      const { subject = 'Science', grade = '10', topic = 'Full Syllabus', count = 5 } = req.body ?? {};
      const safeCount = Math.max(3, Math.min(10, Number(count) || 5));

      const result = await runInteractionWithFallback(ai, {
        input: `Generate ${safeCount} realistic latest 2026–27 CBSE Class ${grade} ${subject} NCERT board-style competency MCQs on "${String(topic).trim()}". Follow the 2026–27 rationalised CBSE syllabus and NCF-SE 2023 textbooks. Each question must have 4 crisp options, the 0-based correctIndex, the concise chapter/topic tag, and a clear 1-2 sentence NCERT explanation.`,
        models: PRIMARY_MODEL_CHAIN,
        lowLatency: true,
        responseFormat: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              questions: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    question: { type: 'string' },
                    topicTag: { type: 'string' },
                    options: {
                      type: 'array',
                      items: { type: 'string' },
                    },
                    correctIndex: { type: 'integer' },
                    explanation: { type: 'string' },
                  },
                  required: ['question', 'topicTag', 'options', 'correctIndex', 'explanation'],
                },
              },
            },
            required: ['questions'],
          },
        },
      });

      res.json(safeParseJsonObject(result.text, {}));
    } catch (error) {
      console.error('Exam questions error:', error);
      sendGeminiError(res, error, 'Failed to generate questions');
    }
  });

  // 6. AI Exam Revision Timetable Generator
  app.post('/api/exam/timetable', async (req, res) => {
    try {
      const ai = getAiClient();
      if (!ai) {
        res.status(500).json({ error: MISSING_KEY_MSG });
        return;
      }

      const {
        examName = 'CBSE Exam',
        subjects = ['Maths', 'Science'],
        days = 6,
        grade = '10',
        todayDate,
        examDate,
      } = req.body ?? {};
      const safeDays = Math.max(2, Math.min(14, Number(days) || 6));
      const startDateLabel =
        typeof todayDate === 'string' && todayDate.trim()
          ? todayDate.trim()
          : new Date().toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
      const targetNote = examDate ? ` Target exam date: ${String(examDate).trim()}.` : '';

      const result = await runInteractionWithFallback(ai, {
        input: `Today is ${startDateLabel}.${targetNote} Create a realistic, encouraging ${safeDays}-day revision timetable starting from today for a CBSE Class ${grade} student preparing for "${String(examName).trim()}" covering ${Array.isArray(subjects) ? subjects.join(', ') : String(subjects)}. Label each day with its real calendar date (e.g. "Day 1 • Sun, 13 Dec") and make each focus practical and human-friendly.`,
        models: PRIMARY_MODEL_CHAIN,
        lowLatency: true,
        responseFormat: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              plan: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    day: { type: 'string' },
                    focus: { type: 'string' },
                    duration: { type: 'string' },
                  },
                  required: ['day', 'focus', 'duration'],
                },
              },
            },
            required: ['plan'],
          },
        },
      });

      res.json(safeParseJsonObject(result.text, {}));
    } catch (error) {
      console.error('Exam timetable error:', error);
      sendGeminiError(res, error, 'Failed to generate timetable');
    }
  });

  // 6B. AI CBSE Subjective Answer Evaluator (2/3/5-Mark Board Marking Scheme)
  app.post('/api/exam/evaluate', async (req, res) => {
    try {
      const ai = getAiClient();
      if (!ai) {
        res.status(500).json({ error: MISSING_KEY_MSG });
        return;
      }

      const {
        subject = 'Science',
        grade = '10',
        maxMarks = 3,
        question = '',
        studentAnswer = '',
      } = req.body ?? {};

      const cleanQ = String(question).trim();
      const cleanA = String(studentAnswer).trim();
      if (!cleanQ || !cleanA) {
        res.status(400).json({ error: 'Please enter both the CBSE question and your written answer.' });
        return;
      }

      const safeMaxMarks = [2, 3, 5].includes(Number(maxMarks)) ? Number(maxMarks) : 3;

      const result = await runInteractionWithFallback(ai, {
        input: `You are a friendly, fair, experienced CBSE Class ${grade} ${subject} board examiner grading a ${safeMaxMarks}-mark subjective answer using the official 2026–27 CBSE NCERT marking scheme.

Question (${safeMaxMarks} marks):
"${cleanQ.slice(0, 1200)}"

Student's Answer:
"${cleanA.slice(0, 3500)}"

Grade honestly (can use half-marks like 2.5 if appropriate, strictly between 0 and ${safeMaxMarks}). Give a warm, human 1-2 sentence verdict, 2–3 specific strengths (or honest encouragement if weak), exact missing NCERT keywords/steps that cost marks, 2–3 practical tips to hit full marks, and a clean full-marks CBSE board model answer formatted in crisp points.`,
        models: PRIMARY_MODEL_CHAIN,
        lowLatency: true,
        responseFormat: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              marksAwarded: { type: 'number' },
              maxMarks: { type: 'integer' },
              verdict: { type: 'string' },
              strengths: {
                type: 'array',
                items: { type: 'string' },
              },
              missingKeywords: {
                type: 'array',
                items: { type: 'string' },
              },
              improvementTips: {
                type: 'array',
                items: { type: 'string' },
              },
              modelAnswer: { type: 'string' },
            },
            required: [
              'marksAwarded',
              'maxMarks',
              'verdict',
              'strengths',
              'missingKeywords',
              'improvementTips',
              'modelAnswer',
            ],
          },
        },
      });

      const data = safeParseJsonObject<{
        marksAwarded?: number;
        maxMarks?: number;
        verdict?: string;
        strengths?: string[];
        missingKeywords?: string[];
        improvementTips?: string[];
        modelAnswer?: string;
      }>(result.text, {});

      const clampedMarks = Math.max(
        0,
        Math.min(safeMaxMarks, Number.isFinite(Number(data.marksAwarded)) ? Number(data.marksAwarded) : 0)
      );

      res.json({
        marksAwarded: Math.round(clampedMarks * 2) / 2,
        maxMarks: safeMaxMarks,
        verdict: data.verdict || 'Good effort! Check the missing NCERT keywords below to score full marks.',
        strengths: Array.isArray(data.strengths) ? data.strengths.slice(0, 5) : [],
        missingKeywords: Array.isArray(data.missingKeywords) ? data.missingKeywords.slice(0, 6) : [],
        improvementTips: Array.isArray(data.improvementTips) ? data.improvementTips.slice(0, 5) : [],
        modelAnswer: data.modelAnswer || '',
      });
    } catch (error) {
      console.error('Exam answer evaluate error:', error);
      sendGeminiError(res, error, 'Failed to evaluate your answer');
    }
  });

  // 7. Chill Zone Instant Calming Reset (fast gemini-3.5-flash-lite with helium backup)
  app.post('/api/chill/reset', async (req, res) => {
    try {
      const ai = getAiClient();
      if (!ai) {
        res.status(500).json({ error: MISSING_KEY_MSG });
        return;
      }

      const { moodValue = 3, stressor = '', studentName = 'Student' } = req.body ?? {};
      const result = await runInteractionWithFallback(ai, {
        input: `A student named ${studentName} rated their mood ${moodValue}/5${
          String(stressor).trim() ? ` and shared: "${String(stressor).trim()}"` : ''
        }. Write a warm, deeply human, non-cheesy 2-minute calm reset card—like a kind friend checking in—with a short title, a grounded honest affirmation, one tiny doable physical/study reset, and a gentle breathing cue.`,
        models: FAST_MODEL_CHAIN,
        responseFormat: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              title: { type: 'string' },
              affirmation: { type: 'string' },
              microAction: { type: 'string' },
              breathTip: { type: 'string' },
            },
            required: ['title', 'affirmation', 'microAction', 'breathTip'],
          },
        },
      });

      res.json(safeParseJsonObject(result.text, {}));
    } catch (error) {
      console.error('Chill reset error:', error);
      sendGeminiError(res, error, 'Failed to generate reset card');
    }
  });

  // 8. Cyber Safe Academy: Live AI Scam & Link Checker with Google Search Grounding & failover
  app.post('/api/cyber/analyze', async (req, res) => {
    try {
      const ai = getAiClient();
      if (!ai) {
        res.status(500).json({ error: MISSING_KEY_MSG });
        return;
      }

      const { content = '' } = req.body ?? {};
      if (!String(content).trim()) {
        res.status(400).json({ error: 'Paste a message, email, or link to analyze.' });
        return;
      }

      const cyberPrompt = `Analyze this message, SMS, email, or URL for phishing, UPI/OTP fraud, fake CBSE/scholarship scams, malware links, or social engineering targeting Indian students:

"""
${String(content).trim().slice(0, 2000)}
"""

Respond using ONLY these exact markers:
<<<RISK_LEVEL>>>
One of: Safe, Suspicious, or High Risk

<<<VERDICT>>>
A clear 2-sentence summary of what you found.

<<<RED_FLAGS_JSON>>>
Valid JSON array of 2 to 5 short strings listing specific signals or safe indicators.

<<<STEPS_JSON>>>
Valid JSON array of 2 to 4 clear next steps the student should take right now.`;
      const cyberSystemInstruction =
        'You are a cybersecurity educator protecting Indian school students from online scams, phishing, and UPI/OTP fraud. Verify official government/CBSE domains and warn clearly about known Indian scam patterns.';

      const result = await runInteractionWithFallback(ai, {
        input: cyberPrompt,
        systemInstruction: cyberSystemInstruction,
        useSearch: true,
        models: PRIMARY_MODEL_CHAIN,
      });

      const raw = result.text;
      const rawRisk = extractTag(raw, 'RISK_LEVEL');
      const riskLevel = /high/i.test(rawRisk)
        ? 'High Risk'
        : /safe/i.test(rawRisk) && !/unsafe/i.test(rawRisk)
        ? 'Safe'
        : 'Suspicious';

      const verdict = extractTag(raw, 'VERDICT') || raw.slice(0, 400);
      const redFlags = safeParseJsonArray<string>(extractTag(raw, 'RED_FLAGS_JSON'), [
        'Inspect the sender domain and never share OTPs or UPI PINs.',
      ]);
      const safetySteps = safeParseJsonArray<string>(extractTag(raw, 'STEPS_JSON'), [
        'Do not tap unknown links or enter credentials.',
        'Verify directly via your official school portal or cbse.gov.in.',
      ]);

      res.json({ riskLevel, verdict, redFlags, safetySteps, sources: result.sources });
    } catch (error) {
      console.error('Cyber analyze error:', error);
      sendGeminiError(res, error, 'Failed to analyze message');
    }
  });

  // 9. Cyber Safe Academy: Fresh AI Scam Drill Generator
  app.post('/api/cyber/scenario', async (req, res) => {
    try {
      const ai = getAiClient();
      if (!ai) {
        res.status(500).json({ error: MISSING_KEY_MSG });
        return;
      }

      const { category = 'Mixed Indian Student Cyber Threats' } = req.body ?? {};
      const result = await runInteractionWithFallback(ai, {
        input: `Generate 1 realistic interactive "Spot the Scam" training drill for an Indian high-school student (category: ${String(category)}). Randomly make it either a clever scam (about 65% chance) OR a genuinely legitimate school/official notice (about 35% chance) so the student has to think carefully!`,
        models: PRIMARY_MODEL_CHAIN,
        lowLatency: true,
        responseFormat: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              sender: { type: 'string' },
              message: { type: 'string' },
              isScam: { type: 'boolean' },
              category: { type: 'string' },
              correctFeedback: { type: 'string' },
              wrongFeedback: { type: 'string' },
            },
            required: ['sender', 'message', 'isScam', 'category', 'correctFeedback', 'wrongFeedback'],
          },
        },
      });

      const data = safeParseJsonObject(result.text, {});
      res.json({
        id: `ai-scam-${Date.now()}`,
        xp: 50,
        ...data,
      });
    } catch (error) {
      console.error('Cyber scenario error:', error);
      sendGeminiError(res, error, 'Failed to generate cyber drill');
    }
  });

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Mitron server running at http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
