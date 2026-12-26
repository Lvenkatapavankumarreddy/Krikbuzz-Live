import { getGeminiClient } from './geminiClient.js';

export interface CommentaryInput {
  over: number;
  ball: number;
  runs: number;
  extras: number;
  extraType: 'WIDE' | 'NO_BALL' | null;
  wicket: boolean;
  dismissalType: string | null;
  batter: string;
  bowler: string;
  score: string;
}

export interface CommentaryResult {
  text: string;
  source: 'AI' | 'FALLBACK';
}

export function buildFallbackCommentary(input: CommentaryInput): string {
  const overLabel = `${Math.max(0, input.over - 1)}.${input.ball}`;
  if (input.wicket) {
    const how = input.dismissalType ? ` (${input.dismissalType})` : '';
    return `${overLabel}: WICKET! ${input.bowler} dismisses ${input.batter}${how}. Score moves to ${input.score}.`;
  }
  if (input.extraType === 'WIDE') {
    return `${overLabel}: Wide ball from ${input.bowler}, adding ${input.extras} extra. Score is ${input.score}.`;
  }
  if (input.extraType === 'NO_BALL') {
    const total = input.runs + input.extras;
    const batNote = input.runs > 0 ? ` with ${input.runs} off ${input.batter}'s bat` : '';
    return `${overLabel}: No-ball from ${input.bowler}, adding ${total} to the total${batNote}. Score is ${input.score}.`;
  }
  if (input.runs === 6) {
    return `${overLabel}: SIX! ${input.batter} clears the boundary off ${input.bowler}. Score moves to ${input.score}.`;
  }
  if (input.runs === 4) {
    return `${overLabel}: FOUR! ${input.batter} finds the boundary off ${input.bowler}. Score is ${input.score}.`;
  }
  if (input.runs === 0) {
    return `${overLabel}: Dot ball. ${input.bowler} concedes no run to ${input.batter}. Score remains ${input.score}.`;
  }
  if (input.runs === 1) {
    return `${overLabel}: ${input.batter} takes a single off ${input.bowler}. Score is ${input.score}.`;
  }
  return `${overLabel}: ${input.batter} adds ${input.runs} runs off ${input.bowler}. Score moves to ${input.score}.`;
}

export async function generateBallCommentary(
  input: CommentaryInput,
  maxAttempts = 2,
): Promise<CommentaryResult> {
  const client = getGeminiClient();
  if (!client.isConfigured()) {
    return { text: buildFallbackCommentary(input), source: 'FALLBACK' };
  }

  const overLabel = `${Math.max(0, input.over - 1)}.${input.ball}`;
  const systemInstruction = [
    'You are a concise, factual cricket commentator.',
    'Write EXACTLY ONE engaging sentence describing the delivery using ONLY the JSON facts supplied.',
    'STRICT RULES:',
    '- Do NOT invent shot types (cover drive, pull, sweep, etc.), field positions, bowling speeds, pitch conditions, injuries, crowd reactions, or unprovided statistics.',
    '- When mentioning the over/ball, use the exact "overLabel" value (e.g., "3.5" means 3.5 overs).',
    '- Mention the batter, bowler, outcome, and score accurately.',
    '- Keep it under 28 words.',
    '- Return plain text only with no quotes or markdown.',
  ].join('\n');

  const prompt = JSON.stringify({
    overLabel,
    overNumber: input.over,
    ballInOver: input.ball,
    runs: input.runs,
    extras: input.extras,
    extraType: input.extraType,
    wicket: input.wicket,
    dismissalType: input.dismissalType,
    batter: input.batter,
    bowler: input.bowler,
    score: input.score,
  });

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      const raw = await client.generateText({
        systemInstruction,
        prompt,
        temperature: 0.35,
        maxOutputTokens: 90,
        timeoutMs: 6000,
      });
      const cleaned = raw.replace(/\s+/g, ' ').replace(/^["']|["']$/g, '').trim();
      if (cleaned.length >= 10 && cleaned.length <= 280) {
        return { text: cleaned, source: 'AI' };
      }
    } catch {
      // Retry up to maxAttempts, then fall back cleanly
    }
  }

  return { text: buildFallbackCommentary(input), source: 'FALLBACK' };
}
