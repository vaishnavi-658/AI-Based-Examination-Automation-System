import { GoogleGenAI } from '@google/genai';
import type { AiEvaluationReport, AttemptAnswerDetail, Difficulty, OptionKey, ProctorViolation } from '../src/types.ts';

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured. Please set it in Settings > Secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

export interface ProctorResult {
  status: 'CLEAR' | 'VIOLATION';
  violationType: string | null;
  detail: string;
  latencyMs: number;
}

export async function analyzeProctoringFrame(
  imageBase64: string,
  mimeType: string
): Promise<ProctorResult> {
  const startedAt = performance.now();
  const ai = getAiClient();

  const cleanBase64 = imageBase64.includes(',') ? imageBase64.split(',')[1] : imageBase64;

  const interaction = await ai.interactions.create({
    model: 'gemini-4-hydrogen',
    system_instruction:
      'You are a strict automated online exam proctoring vision engine. Inspect the webcam frame for exam integrity violations: (1) ANY smartphone, mobile phone, or handheld electronic screen visible anywhere in the frame (even partially held in hand or near the candidate) -> return status "VIOLATION" and violationType "PHONE DETECTED!", (2) multiple people visible -> return status "VIOLATION" and violationType "MULTIPLE FACES DETECTED!", or (3) no person visible in front of the camera -> return status "VIOLATION" and violationType "NO CANDIDATE DETECTED!". If the candidate is alone and no phone is visible, respond with status "CLEAR" and empty violationType.',
    input: [
      {
        type: 'image',
        mime_type: mimeType || 'image/jpeg',
        data: cleanBase64,
      },
      {
        type: 'text',
        text: 'Inspect this exam webcam frame carefully for any mobile phone or proctoring violation.',
      },
    ],
    generation_config: {
      thinking_level: 'low',
    },
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          status: {
            type: 'string',
            description: 'Either CLEAR or VIOLATION',
          },
          violationType: {
            type: 'string',
            description: 'Short uppercase label like PHONE DETECTED!, MULTIPLE FACES DETECTED!, or NO CANDIDATE DETECTED!, or empty string if CLEAR',
          },
          detail: {
            type: 'string',
            description: 'One-sentence factual observation from the webcam frame.',
          },
        },
        required: ['status', 'violationType', 'detail'],
      },
    },
  });

  const latencyMs = Number((performance.now() - startedAt).toFixed(2));
  const raw = interaction.output_text?.trim() || '{}';
  const parsed = JSON.parse(raw) as { status?: string; violationType?: string; detail?: string };

  const isViolation = parsed.status === 'VIOLATION' && Boolean(parsed.violationType?.trim());
  return {
    status: isViolation ? 'VIOLATION' : 'CLEAR',
    violationType: isViolation ? parsed.violationType!.trim() : null,
    detail: parsed.detail?.trim() || 'Candidate verified in frame.',
    latencyMs,
  };
}

export interface GeneratedQuestionDraft {
  question: string;
  optionA: string;
  optionB: string;
  optionC: string;
  optionD: string;
  correctOption: OptionKey;
  difficulty: Difficulty;
  subject: string;
}

export async function generateExamQuestions(
  topic: string,
  difficulty: Difficulty,
  count: number
): Promise<GeneratedQuestionDraft[]> {
  const ai = getAiClient();
  const safeCount = Math.min(Math.max(1, count), 5);

  const interaction = await ai.interactions.create({
    model: 'gemini-4-hydrogen',
    system_instruction:
      'You are an expert university examiner creating unambiguous multiple-choice exam questions. Every question must have 4 distinct options (A, B, C, D) and exactly one correct option letter.',
    input: `Generate ${safeCount} ${difficulty} level multiple-choice questions on the topic: "${topic}".`,
    generation_config: {
      thinking_level: 'low',
    },
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            question: { type: 'string' },
            optionA: { type: 'string' },
            optionB: { type: 'string' },
            optionC: { type: 'string' },
            optionD: { type: 'string' },
            correctOption: { type: 'string', description: 'A, B, C, or D' },
          },
          required: ['question', 'optionA', 'optionB', 'optionC', 'optionD', 'correctOption'],
        },
      },
    },
  });

  const raw = interaction.output_text?.trim() || '[]';
  const items = JSON.parse(raw) as Array<{
    question: string;
    optionA: string;
    optionB: string;
    optionC: string;
    optionD: string;
    correctOption: string;
  }>;

  return items.map((item) => {
    const opt = item.correctOption?.trim().toUpperCase();
    const validOpt: OptionKey = opt === 'A' || opt === 'B' || opt === 'C' || opt === 'D' ? opt : 'A';
    return {
      question: item.question.trim(),
      optionA: item.optionA.trim(),
      optionB: item.optionB.trim(),
      optionC: item.optionC.trim(),
      optionD: item.optionD.trim(),
      correctOption: validOpt,
      difficulty,
      subject: topic.trim(),
    };
  });
}

export async function evaluateExamAttempt(params: {
  examTitle: string;
  studentUsername: string;
  scorePercentage: number;
  passed: boolean;
  answers: AttemptAnswerDetail[];
  violations: ProctorViolation[];
}): Promise<AiEvaluationReport> {
  const ai = getAiClient();

  const summaryPayload = params.answers.map((a) => ({
    questionId: a.questionId,
    question: a.question,
    difficulty: a.difficulty,
    selected: a.selectedOption ?? 'Unanswered',
    correct: a.correctOption,
    correctText: a[`option${a.correctOption}`],
    isCorrect: a.isCorrect,
  }));

  const interaction = await ai.interactions.create({
    model: 'gemini-4-hydrogen',
    system_instruction:
      'You are an academic AI evaluator reviewing a student exam attempt. Provide concise, constructive evaluation, identify conceptual strengths and weak areas, and give a crisp 1-2 sentence explanation for every question.',
    input: JSON.stringify({
      examTitle: params.examTitle,
      studentUsername: params.studentUsername,
      scorePercentage: params.scorePercentage,
      passed: params.passed,
      proctoringViolationsCount: params.violations.length,
      proctoringViolations: params.violations.map((v) => v.type),
      answers: summaryPayload,
    }),
    generation_config: {
      thinking_level: 'low',
    },
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          overallVerdict: { type: 'string' },
          strengths: { type: 'array', items: { type: 'string' } },
          weakAreas: { type: 'array', items: { type: 'string' } },
          studyRecommendations: { type: 'array', items: { type: 'string' } },
          questionExplanations: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                questionId: { type: 'integer' },
                explanation: { type: 'string' },
              },
              required: ['questionId', 'explanation'],
            },
          },
        },
        required: [
          'overallVerdict',
          'strengths',
          'weakAreas',
          'studyRecommendations',
          'questionExplanations',
        ],
      },
    },
  });

  const raw = interaction.output_text?.trim() || '{}';
  const parsed = JSON.parse(raw) as Omit<AiEvaluationReport, 'generatedAt'>;
  return {
    overallVerdict: parsed.overallVerdict || 'Evaluation complete.',
    strengths: Array.isArray(parsed.strengths) ? parsed.strengths : [],
    weakAreas: Array.isArray(parsed.weakAreas) ? parsed.weakAreas : [],
    studyRecommendations: Array.isArray(parsed.studyRecommendations) ? parsed.studyRecommendations : [],
    questionExplanations: Array.isArray(parsed.questionExplanations) ? parsed.questionExplanations : [],
    generatedAt: new Date().toISOString(),
  };
}
