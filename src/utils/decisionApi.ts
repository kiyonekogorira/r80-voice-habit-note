import type { DecisionEvaluation, R80Pattern } from '../types';

export async function evaluateNoteWithDecisionApi(params: {
  text: string;
  patterns: R80Pattern[];
  selectedPattern: R80Pattern | null;
}): Promise<DecisionEvaluation> {
  const response = await fetch('/api/decide', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });

  const data = (await response.json().catch(() => ({}))) as {
    evaluation?: DecisionEvaluation;
    error?: string;
  };

  if (!response.ok || !data.evaluation) {
    throw new Error(data.error || `AI判定に失敗しました（HTTP ${response.status}）`);
  }

  return data.evaluation;
}
