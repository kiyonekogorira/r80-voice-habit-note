import dotenv from 'dotenv';
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';

// .env.local を優先し、フォールバックとして .env を読み込む
dotenv.config({ path: ['.env.local', '.env'] });

interface IncomingPattern {
  id: number;
  category: string;
  title: string;
  guide: string;
  isCustom?: boolean;
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const CATEGORY_META: Record<string, { label: string; description: string }> = {
  cat_basic: {
    label: '基本',
    description: '基本：印象・発見・キーワード・核心・具体例・全体像・つながり・数字・前提・場面の記録',
  },
  cat_practice: {
    label: '実践',
    description: '実践：明日の一歩・応用・やめること・工夫・手順化・最初の5分・仕組み化・環境・資源・失敗予防',
  },
  cat_update: {
    label: '更新',
    description: '更新：過去との対比・常識の逆転・視点切替・メリットと課題・共通点・違い・優先順位・短期と長期・量と質・理想と現実',
  },
  cat_question: {
    label: '疑問',
    description: '疑問：純粋な疑問・前提への問い・例外・背景・仮説・原因・反対立場・条件変化・次に調べること・たとえ',
  },
  cat_opinion: {
    label: '意見',
    description: '意見：強い共感・違和感・別角度の提案・自分の体験・誰かに伝えたい・納得根拠・説明のうまさ・足りない視点・立場・強み',
  },
  cat_minimal: {
    label: '省エネ',
    description: '省エネ：1行要約・気分感情・点数評価・好き苦手・次回メモ・今日のひとこと・1つ選ぶ・モヤモヤ・テンション変化・1週間後確認',
  },
};

const R80_QUALITY_CRITERIA = [
  '断片的な単語や感想のみで、要点も理由も読み取れない',
  '話題は分かるが、要点が曖昧または理由・接続語が欠けている',
  '要点と理由は伝わるが、2文構成から外れている・接続語が弱い・やや冗長である',
  '2文構成で2文目の先頭に接続詞が入り、80字以内（音声では70〜90字前後）に読みやすくまとまっている',
  '独自の視点と具体的な理由が80字以内の2文構成（目安1文40字前後・2文目先頭に接続詞）に凝縮され、振り返る価値が高いR80完成文である',
];

const SPECIFICITY_CRITERIA = [
  '抽象的な感想のみで、具体的な対象や根拠がほとんどない',
  '一部キーワードはあるが、状況や対象がぼやけている',
  '具体的な対象や背景が示されており、内容がはっきりイメージできる',
  '具体的な対象・比較・問い・行動が鮮明で、思考の解像度が非常に高い',
];

function getDecisionsClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    const err = new Error('サーバーに GEMINI_API_KEY が未設定です。.env.local を確認してください。') as Error & {
      status?: number;
    };
    err.status = 503;
    throw err;
  }
  return new GoogleGenAI({
    apiKey,
    apiVersion: 'v1beta',
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

// /api/decide 用の簡易レート制限（スライディングウィンドウ: 1分あたり最大20リクエスト）
const DECIDE_RATE_LIMIT_WINDOW_MS = 60_000;
const DECIDE_RATE_LIMIT_MAX_REQUESTS = 20;
const decideRequestTimestamps = new Map<string, number[]>();

function isDecideRateLimited(clientKey: string): boolean {
  const now = Date.now();
  const recent = (decideRequestTimestamps.get(clientKey) ?? []).filter(
    (ts) => now - ts < DECIDE_RATE_LIMIT_WINDOW_MS,
  );
  if (recent.length >= DECIDE_RATE_LIMIT_MAX_REQUESTS) {
    decideRequestTimestamps.set(clientKey, recent);
    return true;
  }
  recent.push(now);
  decideRequestTimestamps.set(clientKey, recent);
  return false;
}

async function createServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.post('/api/decide', async (req, res) => {
    try {
      const clientKey = req.ip || req.socket.remoteAddress || 'local';
      if (isDecideRateLimited(clientKey)) {
        return res.status(429).json({
          error:
            '短時間にAI判定のリクエストが集中しました。1分ほど待ってからもう一度お試しください。',
        });
      }

      const { text, patterns, selectedPattern } = req.body as {
        text?: unknown;
        patterns?: unknown;
        selectedPattern?: IncomingPattern | null;
      };

      if (typeof text !== 'string' || text.trim().length === 0) {
        return res.status(400).json({
          error: '判定するメモ本文を入力してください。',
        });
      }

      if (!Array.isArray(patterns) || patterns.length < 2) {
        return res.status(400).json({
          error: '型マスターデータが不足しています。',
        });
      }

      const validPatterns: IncomingPattern[] = patterns
        .filter(
          (p): p is IncomingPattern =>
            Boolean(p) &&
            typeof p === 'object' &&
            typeof (p as IncomingPattern).id === 'number' &&
            typeof (p as IncomingPattern).category === 'string' &&
            typeof (p as IncomingPattern).title === 'string',
        )
        .slice(0, 250);

      if (validPatterns.length < 2) {
        return res.status(400).json({
          error: '有効な型データが2件以上必要です。',
        });
      }

      const decisionsAi = getDecisionsClient();

      // Build category criteria map (6 built-in + custom categories + catch-all last)
      const categoryCriteria: Record<string, string> = {};
      const categoryKeyToLabel: Record<string, string> = {};
      for (const [key, meta] of Object.entries(CATEGORY_META)) {
        categoryCriteria[key] = meta.description;
        categoryKeyToLabel[key] = meta.label;
      }

      const builtinLabels = new Set(Object.values(CATEGORY_META).map((m) => m.label));
      const customCategoryNames = Array.from(
        new Set(validPatterns.map((p) => p.category).filter((c) => !builtinLabels.has(c))),
      );
      customCategoryNames.forEach((catName, idx) => {
        const key = `cat_custom_${String(idx + 1).padStart(2, '0')}`;
        const titles = validPatterns
          .filter((p) => p.category === catName)
          .map((p) => p.title)
          .join('・');
        categoryCriteria[key] = `カスタムカテゴリ「${catName}」：${titles}`;
        categoryKeyToLabel[key] = catName;
      });
      categoryCriteria.z_other = '既存のどのカテゴリにも当てはまらない新しい思考カテゴリが必要';
      categoryKeyToLabel.z_other = '新しい型候補';

      // Build pattern criteria map (all 60 built-in + custom + catch-all last)
      const patternCriteria: Record<string, string> = {};
      const patternKeyToObj = new Map<string, IncomingPattern>();
      for (const p of validPatterns) {
        const key = `p_${String(p.id).padStart(3, '0')}`;
        patternCriteria[key] = `[${p.category}] ${p.title}：${p.guide}`;
        patternKeyToObj.set(key, p);
      }
      patternCriteria.z_new_pattern =
        '既存のいずれの型にもしっくり当てはまらないため、新しいカスタム型を作成すべき';

      const questions: Record<string, unknown> = {
        category: {
          type: 'choice',
          instructions:
            'Which R80 thinking category best fits the user memo in `memo_text`?',
          criteria: categoryCriteria,
        },
        pattern: {
          type: 'choice',
          instructions:
            'Which single R80 thinking pattern best matches the structure, intent, and angle of `memo_text`? Choose `z_new_pattern` only if none of the existing patterns fit well.',
          criteria: patternCriteria,
        },
        has_reason: {
          type: 'noul',
          instructions:
            'Does `memo_text` explicitly include a reason, basis, or explanation of why the speaker noticed or felt this point?',
          criteria: {
            true_description:
              'States a clear reason, cause, background, or rationale (e.g., 理由は〜, だから, ため).',
            false_description:
              'Only states a topic, fact, or impression without explaining why.',
          },
        },
        is_own_words: {
          type: 'noul',
          instructions:
            'Does `memo_text` express the speaker’s own perspective, realization, question, opinion, or planned action rather than a flat generic summary?',
          criteria: {
            true_description:
              'Reflects personal takeaway, shift in view, critique, curiosity, or concrete next step.',
            false_description:
              'Generic objective restatement with no personal viewpoint.',
          },
        },
        r80_quality: {
          type: 'score',
          instructions:
            'Rate the overall quality of `memo_text` as an R80 (~80-character structured reflection memo) in Japanese, considering clarity of the core point, reason, and self-contained readability.',
          criteria: R80_QUALITY_CRITERIA,
        },
        specificity: {
          type: 'score',
          instructions:
            'Rate how concrete and specific `memo_text` is rather than vague or abstract.',
          criteria: SPECIFICITY_CRITERIA,
        },
      };

      const hasSelectedPattern =
        selectedPattern &&
        typeof selectedPattern.category === 'string' &&
        typeof selectedPattern.title === 'string';

      if (hasSelectedPattern) {
        questions.fits_selected_pattern = {
          type: 'noul',
          instructions: `Does \`memo_text\` align with the currently selected R80 pattern (${selectedPattern.category} / ${selectedPattern.title}: ${selectedPattern.guide})?`,
          criteria: {
            true_description:
              'The memo follows the angle and structure suggested by the selected pattern guide.',
            false_description:
              'The memo expresses a different angle that fits another pattern better.',
          },
        };
      }

      const payload = {
        memo_text: text.trim(),
        char_count_no_newlines: text.replace(/\r?\n/g, '').length,
        selected_pattern: hasSelectedPattern
          ? `${selectedPattern.category} / ${selectedPattern.title}：${selectedPattern.guide}`
          : 'フリー入力（型未選択）',
      };

      const result = await decisionsAi.decisions.create({
        model: 'gemini-decision-2',
        input: [{ type: 'text', text: JSON.stringify(payload) }],
        questions: questions as Parameters<typeof decisionsAi.decisions.create>[0]['questions'],
      });

      if (!result.answers) {
        const reason = result.prompt_feedback?.block_reason ?? 'NO_ANSWERS';
        return res.status(400).json({
          error: `AI判定結果を取得できませんでした（${reason}）。`,
          prompt_feedback: result.prompt_feedback,
        });
      }

      const categoryAns = result.answers.category;
      const patternAns = result.answers.pattern;
      const hasReasonAns = result.answers.has_reason;
      const isOwnWordsAns = result.answers.is_own_words;
      const fitsAns = result.answers.fits_selected_pattern;
      const qualityAns = result.answers.r80_quality;
      const specificityAns = result.answers.specificity;

      if (
        categoryAns?.type !== 'choice' ||
        patternAns?.type !== 'choice' ||
        hasReasonAns?.type !== 'noul' ||
        isOwnWordsAns?.type !== 'noul' ||
        qualityAns?.type !== 'score' ||
        specificityAns?.type !== 'score'
      ) {
        return res.status(502).json({
          error: 'Gemini Decision 2 から予期しない応答形式を受信しました。',
        });
      }

      const categoryProbabilities: Record<string, number> = {};
      for (const [k, prob] of Object.entries(categoryAns.probabilities ?? {})) {
        const label = categoryKeyToLabel[k] ?? k;
        categoryProbabilities[label] = prob;
      }

      const sortedPatternEntries = Object.entries(patternAns.probabilities ?? {})
        .sort(([, a], [, b]) => b - a)
        .slice(0, 3);

      const topCandidates = sortedPatternEntries.map(([key, probability]) => {
        if (key === 'z_new_pattern') {
          return {
            patternId: null,
            category: '新しい型候補',
            title: '既存60型にない新しい型',
            guide: 'AI用コピーで新しいカスタム型を作成するのがおすすめです',
            probability,
          };
        }
        const matched = patternKeyToObj.get(key);
        return {
          patternId: matched?.id ?? null,
          category: matched?.category ?? '不明',
          title: matched?.title ?? key,
          guide: matched?.guide ?? '',
          probability,
        };
      });

      const qualityTopKey = Object.entries(qualityAns.probabilities ?? {}).sort(
        ([, a], [, b]) => b - a,
      )[0]?.[0];
      const specificityTopKey = Object.entries(specificityAns.probabilities ?? {}).sort(
        ([, a], [, b]) => b - a,
      )[0]?.[0];

      const evaluation = {
        evaluatedAt: new Date().toISOString(),
        category: {
          choice: categoryKeyToLabel[categoryAns.choice] ?? categoryAns.choice,
          confidence: categoryAns.confidence,
          probabilities: categoryProbabilities,
        },
        pattern: {
          topCandidates,
          confidence: patternAns.confidence,
          suggestNewPattern:
            patternAns.choice === 'z_new_pattern' || patternAns.confidence < 0.25,
        },
        checks: {
          hasReason: {
            probability: hasReasonAns.noul,
            confidence: hasReasonAns.confidence,
            passed: hasReasonAns.noul >= 0.5,
          },
          isOwnWords: {
            probability: isOwnWordsAns.noul,
            confidence: isOwnWordsAns.confidence,
            passed: isOwnWordsAns.noul >= 0.5,
          },
          ...(fitsAns?.type === 'noul'
            ? {
                fitsSelectedPattern: {
                  probability: fitsAns.noul,
                  confidence: fitsAns.confidence,
                  passed: fitsAns.noul >= 0.5,
                },
              }
            : {}),
        },
        rubric: {
          r80Quality: {
            score: qualityAns.score,
            maxScore: R80_QUALITY_CRITERIA.length - 1,
            normalized: qualityAns.score / (R80_QUALITY_CRITERIA.length - 1),
            confidence: qualityAns.confidence,
            topLevelLabel:
              (qualityTopKey ? qualityAns.legend?.[qualityTopKey] : undefined) ??
              R80_QUALITY_CRITERIA[Math.round(qualityAns.score)] ??
              '',
            probabilities: qualityAns.probabilities ?? {},
          },
          specificity: {
            score: specificityAns.score,
            maxScore: SPECIFICITY_CRITERIA.length - 1,
            normalized: specificityAns.score / (SPECIFICITY_CRITERIA.length - 1),
            confidence: specificityAns.confidence,
            topLevelLabel:
              (specificityTopKey ? specificityAns.legend?.[specificityTopKey] : undefined) ??
              SPECIFICITY_CRITERIA[Math.round(specificityAns.score)] ??
              '',
            probabilities: specificityAns.probabilities ?? {},
          },
        },
      };

      return res.json({ evaluation });
    } catch (err: unknown) {
      const errorObj = err as { status?: number; message?: string };
      const status =
        typeof errorObj?.status === 'number' && errorObj.status >= 400 && errorObj.status < 600
          ? errorObj.status
          : 500;
      const rawMessage =
        typeof errorObj?.message === 'string' && errorObj.message.trim()
          ? errorObj.message
          : 'AI判定中にサーバーエラーが発生しました。';
      // 万一エラーメッセージに API キー文字列が含まれていてもマスクする
      const configuredKey = process.env.GEMINI_API_KEY?.trim();
      const safeMessage =
        configuredKey && configuredKey.length >= 6
          ? rawMessage.replaceAll(configuredKey, '[REDACTED]')
          : rawMessage;
      // エラーオブジェクト全体（ヘッダー・認証情報を含む可能性）は出力しない
      console.error(`[api/decide] status=${status} message=${safeMessage}`);
      return res.status(status).json({ error: safeMessage });
    }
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
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  const host = process.env.HOST || '127.0.0.1';
  app.listen(port, host, () => {
    console.log(`R80 server running on http://${host}:${port}`);
  });
}

createServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
