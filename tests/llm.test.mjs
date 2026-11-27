import {test} from 'node:test';
import assert from 'node:assert/strict';
import ts from 'typescript';
import {readFile} from 'node:fs/promises';
async function load(path) {const source=await readFile(new URL(path,import.meta.url),'utf8');const {outputText}=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}});return import('data:text/javascript;base64,'+Buffer.from(outputText).toString('base64'));}
const {streamChatDeltas,parseDelta}=await load('../lib/rag/llm.ts');
const config={llmBase:'http://127.0.0.1:11434/v1',llmModel:'qwen3',llmApiKey:'',embedBase:'http://127.0.0.1:11434/v1',embedModel:'e',embedApiKey:''};
const messages=[{role:'system',content:'sys'},{role:'user',content:'q'}];
const sseResponse=(chunks,status=200)=>new Response(new ReadableStream({start(c){const enc=new TextEncoder();for(const chunk of chunks)c.enqueue(enc.encode(chunk));c.close();}}),{status});
async function collect(fetchImpl,messagesArg=messages){const original=globalThis.fetch;try{globalThis.fetch=fetchImpl;const parts=[];for await(const part of streamChatDeltas(config,messagesArg)){parts.push(part);}return parts;}finally{globalThis.fetch=original;}}

test('parseDelta extracts content and reasoning from data lines',()=>{
  assert.deepEqual(parseDelta('data: {"choices":[{"delta":{"content":"при"}}]}'),{content:'при'});
  assert.deepEqual(parseDelta('data: {"choices":[{"delta":{"reasoning":"думаю"}}]}'),{reasoning:'думаю'});
  assert.deepEqual(parseDelta('data: {"choices":[{"delta":{"content":"а","reasoning":"р"}}]}'),{content:'а',reasoning:'р'});
  assert.equal(parseDelta('data: {"choices":[{"delta":{}}]}'),null);
  assert.equal(parseDelta('data: {"choices":[{"delta":{"content":""}}]}'),null);
  assert.equal(parseDelta('data: [DONE]'),null);
  assert.equal(parseDelta('data: not json'),null);
  assert.equal(parseDelta(': keep-alive'),null);
  assert.equal(parseDelta(''),null);
});

test('streamChatDeltas yields deltas across chunk boundaries',async()=>{
  const parts=await collect(()=>sseResponse([
    'data: {"choices":[{"delta":{"content":"При"}}]}\n\ndata: {"choices":[{"delta":{"content":"ве"}}]}\n\n',
    'data: {"choices":[{"delta":{"content":"т"}}]}\n\ndata: [DONE]\n\n',
  ]));
  assert.deepEqual(parts,[{content:'При'},{content:'ве'},{content:'т'}]);
});

test('streamChatDeltas passes reasoning through as separate parts',async()=>{
  const parts=await collect(()=>sseResponse([
    'data: {"choices":[{"delta":{"reasoning":"думает"}}]}\n\n',
    'data: {"choices":[{"delta":{"content":"Ответ"}}]}\n\ndata: [DONE]\n\n',
  ]));
  assert.deepEqual(parts,[{reasoning:'думает'},{content:'Ответ'}]);
});

test('streamChatDeltas reassembles SSE lines split across stream chunks',async()=>{
  const first='data: {"choices":[{"del';
  const second='ta":{"content":"Привет"}}]}\n\ndata: [DONE]\n\n';
  const parts=await collect(()=>sseResponse([first,second]));
  assert.deepEqual(parts,[{content:'Привет'}]);
});

test('streamChatDeltas sends the model and auth header, tolerates keep-alives',async()=>{
  let captured;
  const parts=await collect((url,init)=>{captured={url,init};return sseResponse([': ping\n\ndata: {"choices":[{"delta":{"content":"ok"}}]}\n\ndata: [DONE]\n\n']);});
  assert.deepEqual(parts,[{content:'ok'}]);
  assert.equal(captured.url,'http://127.0.0.1:11434/v1/chat/completions');
  assert.deepEqual(JSON.parse(captured.init.body),{model:'qwen3',messages,stream:true});
});

test('streamChatDeltas maps upstream errors to readable messages',async()=>{
  await assert.rejects(()=>collect(()=>sseResponse([],401)),error=>error.message.includes('LLM_API_KEY')&&error.status===401);
  await assert.rejects(()=>collect(()=>sseResponse([],429)),/Подождите/);
  await assert.rejects(()=>collect(()=>sseResponse([],500)),/недоступен/);
});

test('streamChatDeltas fails when the response has no body',async()=>{
  await assert.rejects(()=>collect(async()=>new Response(null,{status:200})),/поток/);
});
