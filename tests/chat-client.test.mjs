import {test} from 'node:test';
import assert from 'node:assert/strict';
import ts from 'typescript';
import {readFile} from 'node:fs/promises';
async function load(path) {const source=await readFile(new URL(path,import.meta.url),'utf8');const {outputText}=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}});return import('data:text/javascript;base64,'+Buffer.from(outputText).toString('base64'));}
const {readChatStream}=await load('../lib/rag/chat-client.ts');
const sseResponse=(chunks,status=200)=>new Response(new ReadableStream({start(c){const enc=new TextEncoder();for(const chunk of chunks)c.enqueue(enc.encode(chunk));c.close();}}),{status});
async function run(response){const events={sources:null,deltas:[],thinking:[],errors:[]};await readChatStream(response,{onSources:s=>{events.sources=s;},onDelta:d=>{events.deltas.push(d);},onThinking:t=>{events.thinking.push(t);},onError:e=>{events.errors.push(e);}});return events;}

test('readChatStream routes sources, thinking, deltas and errors from the stream',async()=>{
  const events=await run(sseResponse([
    'data: {"sources":[{"docName":"Отчёт","score":0.93}]}\n\n',
    'data: {"thinking":"смотрю "}\n\ndata: {"delta":"RAG — это "}\n\n',
    'data: {"delta":"поиск + генерация"}\n\ndata: [DONE]\n\n',
  ]));
  assert.deepEqual(events.sources,[{docName:'Отчёт',score:0.93}]);
  assert.deepEqual(events.thinking,['смотрю ']);
  assert.deepEqual(events.deltas,['RAG — это ','поиск + генерация']);
  assert.deepEqual(events.errors,[]);
});

test('readChatStream reassembles lines split across stream chunks',async()=>{
  const events=await run(sseResponse([
    'data: {"sources":[{"docName":"Инстр',
    'укция","score":0.5}]}\n\ndata: {"delta":"ок"}\n\ndata: [DONE]\n\n',
  ]));
  assert.deepEqual(events.sources,[{docName:'Инструкция',score:0.5}]);
  assert.deepEqual(events.deltas,['ок']);
});

test('readChatStream surfaces in-stream errors and ignores junk lines',async()=>{
  const events=await run(sseResponse([
    ': keep-alive\n\ngarbage\n\ndata: {"error":"Модель недоступна"}\n\ndata: [DONE]\n\n',
  ]));
  assert.deepEqual(events.errors,['Модель недоступна']);
  assert.deepEqual(events.deltas,[]);
  assert.equal(events.sources,null);
});

test('readChatStream reports JSON errors from failed responses',async()=>{
  const events=await run(new Response(JSON.stringify({error:'Сначала загрузите документы.'}),{status:409}));
  assert.deepEqual(events.errors,['Сначала загрузите документы.']);
});

test('readChatStream falls back to a generic message on unreadable errors',async()=>{
  const events=await run(new Response('oops',{status:500}));
  assert.deepEqual(events.errors,['Ошибка сервера (HTTP 500).']);
});
