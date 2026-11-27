import {test} from 'node:test';
import assert from 'node:assert/strict';
import ts from 'typescript';
import {readFile} from 'node:fs/promises';
async function load(path) {const source=await readFile(new URL(path,import.meta.url),'utf8');const {outputText}=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}});return import('data:text/javascript;base64,'+Buffer.from(outputText).toString('base64'));}
const {readRagConfig}=await load('../lib/rag/config.ts');

test('returns null when models are not configured',()=>{
  assert.equal(readRagConfig({}),null);
  assert.equal(readRagConfig({LLM_MODEL:'qwen3'}),null);
  assert.equal(readRagConfig({EMBED_MODEL:'nomic-embed-text'}),null);
});

test('defaults to local Ollama when only models are set',()=>{
  const config=readRagConfig({LLM_MODEL:'qwen3',EMBED_MODEL:'nomic-embed-text'});
  assert.equal(config.llmBase,'http://127.0.0.1:11434/v1');
  assert.equal(config.embedBase,'http://127.0.0.1:11434/v1');
  assert.equal(config.llmApiKey,'');
  assert.equal(config.llmModel,'qwen3');
});

test('custom bases are kept and trailing slashes are stripped',()=>{
  const config=readRagConfig({LLM_BASE:'https://api.z.ai/api/paas/v4/',LLM_API_KEY:'key',LLM_MODEL:'glm-5.4',EMBED_MODEL:'nomic-embed-text'});
  assert.equal(config.llmBase,'https://api.z.ai/api/paas/v4');
  assert.equal(config.llmApiKey,'key');
  assert.equal(config.embedBase,'https://api.z.ai/api/paas/v4','embed falls back to llm base');
  assert.equal(config.embedApiKey,'key','embed key falls back to llm key');
});

test('separate embed base and key are used when provided',()=>{
  const config=readRagConfig({LLM_BASE:'https://api.example.com/v1',LLM_MODEL:'m',EMBED_BASE:'http://127.0.0.1:11434/v1/',EMBED_API_KEY:'ek',EMBED_MODEL:'e'});
  assert.equal(config.embedBase,'http://127.0.0.1:11434/v1');
  assert.equal(config.embedApiKey,'ek');
  assert.equal(config.llmApiKey,'');
});

test('invalid or non-http bases make the config unusable',()=>{
  assert.equal(readRagConfig({LLM_BASE:'not a url',LLM_MODEL:'m',EMBED_MODEL:'e'}),null);
  assert.equal(readRagConfig({LLM_BASE:'ftp://x',LLM_MODEL:'m',EMBED_MODEL:'e'}),null);
  assert.equal(readRagConfig({EMBED_BASE:'javascript:alert(1)',LLM_MODEL:'m',EMBED_MODEL:'e'}),null);
});
