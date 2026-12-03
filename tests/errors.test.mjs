import {test} from 'node:test';
import assert from 'node:assert/strict';
import ts from 'typescript';
import {readFile} from 'node:fs/promises';
async function load(path) {const source=await readFile(new URL(path,import.meta.url),'utf8');const {outputText}=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}});return import('data:text/javascript;base64,'+Buffer.from(outputText).toString('base64'));}
const {describeUpstreamError}=await load('../lib/rag/errors.ts');

const LOCAL='http://127.0.0.1:11434/v1';
const CLOUD='https://api.example.com/v1';

test('errors already translated by embed.ts and llm.ts are passed through',()=>{
  const error=new Error('Модель генерации не найдена. Проверьте LLM_MODEL и адрес LLM_BASE.');
  error.name='ChatError';
  assert.equal(describeUpstreamError(error,'генерации',LOCAL),error.message);
});

test('a stopped request and a timeout get distinct readable messages',async()=>{
  const stopped=new Error('aborted');
  stopped.name='AbortError';
  assert.equal(describeUpstreamError(stopped,'генерации',LOCAL),'Запрос остановлен.');

  const signal=AbortSignal.timeout(1);
  await new Promise((resolve)=>setTimeout(resolve,10));
  assert.equal(signal.reason.name,'TimeoutError');
  assert.match(describeUpstreamError(signal.reason,'генерации',LOCAL),/CHAT_TIMEOUT_MS/);
  assert.match(describeUpstreamError(signal.reason,'эмбеддингов',LOCAL),/Модель эмбеддингов не успела/);
});

test('a network failure names the service address and hints about Ollama for localhost',()=>{
  const failure=new TypeError('fetch failed');
  const message=describeUpstreamError(failure,'эмбеддингов',LOCAL);
  assert.match(message,/Сервис эмбеддингов недоступен по адресу http:\/\/127\.0\.0\.1:11434\/v1/);
  assert.match(message,/ollama serve/);

  const cloud=describeUpstreamError(failure,'генерации',CLOUD);
  assert.match(cloud,/https:\/\/api\.example\.com\/v1/);
  assert.match(cloud,/ключ API/);
  assert.doesNotMatch(cloud,/Ollama/);
});

test('unknown errors keep their original message',()=>{
  const error=new RangeError('Размерность векторов не совпадает: 768 и 1024.');
  assert.equal(
    describeUpstreamError(error,'эмбеддингов',LOCAL),
    'Ошибка сервиса эмбеддингов: Размерность векторов не совпадает: 768 и 1024.',
  );
  assert.equal(describeUpstreamError('строка','генерации',LOCAL),'Ошибка сервиса генерации: строка');
});
