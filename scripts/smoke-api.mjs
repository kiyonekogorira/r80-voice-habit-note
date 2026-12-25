import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import http from 'node:http';

const TEST_PORT = 3199;
const BASE_URL = `http://127.0.0.1:${TEST_PORT}`;

function postJson(path, payload) {
  return new Promise((resolve, reject) => {
    const bodyStr = JSON.stringify(payload);
    const req = http.request(
      `${BASE_URL}${path}`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(bodyStr),
        },
      },
      (res) => {
        let data = '';
        res.on('data', (chunk) => {
          data += chunk;
        });
        res.on('end', () => {
          let json = null;
          try {
            json = JSON.parse(data);
          } catch {
            json = { raw: data };
          }
          resolve({ status: res.statusCode, json });
        });
      },
    );
    req.on('error', reject);
    req.write(bodyStr);
    req.end();
  });
}

async function waitForServer(timeoutMs = 15000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const ok = await new Promise((resolve) => {
        const req = http.get(`${BASE_URL}/`, (res) => {
          res.resume();
          resolve(res.statusCode === 200);
        });
        req.on('error', () => resolve(false));
      });
      if (ok) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error('スモークテスト用サーバーの起動がタイムアウトしました。');
}

async function main() {
  const server = spawn(process.execPath, ['./node_modules/tsx/dist/cli.mjs', 'server.ts'], {
    env: {
      ...process.env,
      PORT: String(TEST_PORT),
      HOST: '127.0.0.1',
      GEMINI_API_KEY: '', // 実 API キーを使わずにガード動作だけ検証する
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  let stderr = '';
  server.stderr.on('data', (d) => {
    stderr += d.toString();
  });

  try {
    await waitForServer();

    // 1. 空ボディ -> HTTP 400
    const emptyRes = await postJson('/api/decide', {});
    assert.equal(emptyRes.status, 400, `空ボディは 400 であるべき: ${JSON.stringify(emptyRes)}`);
    console.log('PASS: 空ボディ -> HTTP 400');

    // 2. API キー未設定 -> HTTP 503（実キー不要で安全メッセージ確認）
    const validPayload = {
      text: '朝の音読で英語がすっと出てきた。なぜなら集中できたからだ。',
      patterns: [
        { id: 1, category: '基本', title: '標準・印象', guide: '印象を残す' },
        { id: 2, category: '実践', title: '明日の一歩', guide: '一歩を決める' },
      ],
    };
    const noKeyRes = await postJson('/api/decide', validPayload);
    assert.equal(
      noKeyRes.status,
      503,
      `API キー未設定時は 503 であるべき: ${JSON.stringify(noKeyRes)}`,
    );
    assert.ok(
      String(noKeyRes.json?.error || '').includes('GEMINI_API_KEY'),
      '未設定メッセージに GEMINI_API_KEY が含まれるべき',
    );
    console.log('PASS: API キー未設定 -> HTTP 503');

    // 3. レート制限超過（1分あたり最大20リクエスト -> 21回目で 429）
    let hit429 = false;
    for (let i = 0; i < 20; i += 1) {
      const res = await postJson('/api/decide', {});
      if (res.status === 429) {
        hit429 = true;
        break;
      }
    }
    assert.equal(hit429, true, '21リクエスト以内に HTTP 429 が返るべき');
    console.log('PASS: レート制限超過 -> HTTP 429');

    console.log('ALL API SMOKE TESTS PASSED');
  } finally {
    server.kill();
    if (stderr.trim()) {
      // 意図しないスタックトレースがないか確認できるように補足
      console.log('[server stderr summary]', stderr.trim().split('\n').slice(0, 5).join(' | '));
    }
  }
}

main().catch((err) => {
  console.error('FAIL:', err);
  process.exit(1);
});
