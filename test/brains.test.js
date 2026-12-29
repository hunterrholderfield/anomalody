import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { compose } from '../src/brains/index.js';
import { housePlan, sanitizeBrief } from '../src/music/plan.js';

const brief = sanitizeBrief({ minutes: 6, genres: ['country', 'electro'], seed: 'b', words: 'say "hi"' });
const score = JSON.stringify({ ...housePlan(brief), title: 'From The Machine' });

async function server(handler, fn) {
  const seen = [];
  const s = http.createServer((q, r) => { let b = ''; q.on('data', (d) => (b += d)); q.on('end', () => { seen.push({ url: q.url, headers: q.headers, body: b && JSON.parse(b) }); handler(q, r); }); });
  await new Promise((ok) => s.listen(0, '127.0.0.1', ok));
  try { await fn(`http://127.0.0.1:${s.address().port}`, seen); } finally { s.close(); s.closeAllConnections(); }
}

test('Claude API key: sends a structured request and reads the streamed score', () => server((q, r) => {
  r.writeHead(200, { 'content-type': 'text/event-stream' });
  const send = (e) => r.write(`event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`);
  send({ type: 'message_start', message: { id: 'm', type: 'message', role: 'assistant', model: 'claude-opus-5-6', content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 } } });
  send({ type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } });
  for (let i = 0; i < score.length; i += 700) send({ type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: score.slice(i, i + 700) } });
  send({ type: 'content_block_stop', index: 0 }); send({ type: 'message_delta', delta: { stop_reason: 'end_turn', stop_sequence: null }, usage: { output_tokens: 9 } }); send({ type: 'message_stop' }); r.end();
}, async (baseURL, seen) => {
  const plan = await compose(brief, 'claude-key', { apiKey: 'k', baseURL });
  assert.equal(plan.title, 'From The Machine');
  assert.equal(seen[0].headers.authorization ?? seen[0].headers['x-api-key'], seen[0].headers.authorization ? 'Bearer k' : 'k');
  assert.equal(seen[0].body.model, 'claude-opus-5-6');
  assert.equal(seen[0].body.output_config.format.type, 'json_schema');
}));

test('OpenAI API key: sends a structured request and reads the score', () => server((q, r) => {
  r.writeHead(200, { 'content-type': 'application/json' });
  r.end(JSON.stringify({ id: 'r', object: 'response', status: 'completed', model: 'm', output: [{ type: 'message', id: 'x', role: 'assistant', status: 'completed', content: [{ type: 'output_text', text: score, annotations: [] }] }] }));
}, async (baseURL, seen) => {
  const plan = await compose(brief, 'chatgpt-key', { apiKey: 'k', baseURL });
  assert.equal(plan.title, 'From The Machine');
  assert.equal(seen[0].body.text.format.strict, true);
}));

test('A rejected key becomes a plain sentence', () => server((q, r) => { r.writeHead(401, { 'content-type': 'application/json' }); r.end('{"type":"error","error":{"type":"authentication_error","message":"bad"}}'); }, async (baseURL) => {
  await assert.rejects(compose(brief, 'claude-key', { apiKey: 'k', baseURL }), /did not accept that API key/);
  await assert.rejects(compose(brief, 'chatgpt-key', { apiKey: 'k', baseURL }), /did not accept that API key/);
}));

test('Plans go through the installed command line tool, without API keys and outside user folders', { skip: process.platform === 'win32' }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fakecli-')), old = process.env.PATH;
  const fake = (name, body) => fs.writeFileSync(path.join(dir, name), `#!${process.execPath}\nlet i='';process.stdin.on('data',d=>i+=d).on('end',()=>{const fs=require('fs');fs.writeFileSync(${JSON.stringify(path.join(dir, name + '.log'))},JSON.stringify({args:process.argv.slice(2),i,cwd:process.cwd(),key:process.env.ANTHROPIC_API_KEY??process.env.OPENAI_API_KEY??null}));${body}})`, { mode: 0o755 });
  const s = JSON.stringify(score);
  fake('claude', `console.log(JSON.stringify({type:'result',is_error:false,result:'Here you go: '+${s}}))`); fake('codex', `console.log(${s})`);
  process.env.PATH = dir + path.delimiter + old; process.env.ANTHROPIC_API_KEY = 'leak'; process.env.OPENAI_API_KEY = 'leak';
  try {
    for (const [brain, name] of [['claude-plan', 'claude'], ['chatgpt-plan', 'codex']]) {
      assert.equal((await compose(brief, brain)).title, 'From The Machine');
      const log = JSON.parse(fs.readFileSync(path.join(dir, name + '.log')));
      assert.equal(log.key, null); assert.match(log.cwd, /compose-/); assert.match(log.i, /say "hi"/); assert.ok(!log.args.join(' ').includes('hi"'));
    }
    fake('claude', `console.log(JSON.stringify({type:'result',is_error:true,result:'Please run /login'}));process.exitCode=1`);
    await assert.rejects(compose(brief, 'claude-plan'), /Please run \/login/);
  } finally { process.env.PATH = old; delete process.env.ANTHROPIC_API_KEY; delete process.env.OPENAI_API_KEY; fs.rmSync(dir, { recursive: true }); }
});
