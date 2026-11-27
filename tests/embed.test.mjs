import {test} from 'node:test';
import assert from 'node:assert/strict';
import ts from 'typescript';
import {readFile} from 'node:fs/promises';
async function load(path) {const source=await readFile(new URL(path,import.meta.url),'utf8');const {outputText}=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}});return import('data:text/javascript;base64,'+Buffer.from(outputText).toString('base64'));}
const {embedTexts}=await load('../lib/rag/embed.ts');
const config={llmBase:'http://127.0.0.1:11434/v1',llmModel:'m',llmApiKey:'',embedBase:'http://127.0.0.1:11434/v1',embedModel:'nomic-embed-text',embedApiKey:''};

test('embedTexts posts model and input to the embeddings endpoint',async()=>{
  const original=globalThis.fetch;let captured;
  try{
    globalThis.fetch=async(url,init)=>{captured={url,init};return Response.json({data:[{embedding:[0.1,0.2],index:0},{embedding:[0.3,0.4],index:1}]});};
    const vectors=await embedTexts(['один','два'],config);
    assert.deepEqual(vectors,[[0.1,0.2],[0.3,0.4]]);
    assert.equal(captured.url,'http://127.0.0.1:11434/v1/embeddings');
    assert.deepEqual(JSON.parse(captured.init.body),{model:'nomic-embed-text',input:['один','два']});
    assert.equal(captured.init.headers.Authorization,undefined,'local Ollama needs no auth header');
  }finally{globalThis.fetch=original;}
});

test('embedTexts sends the bearer token when a key is configured',async()=>{
  const original=globalThis.fetch;let captured;
  try{
    globalThis.fetch=async(url,init)=>{captured={url,init};return Response.json({data:[{embedding:[1],index:0}]});};
    await embedTexts(['x'],{...config,embedApiKey:'secret'});
    assert.equal(captured.init.headers.Authorization,'Bearer secret');
  }finally{globalThis.fetch=original;}
});

test('embedTexts rejects an empty input without calling the API',async()=>{
  const original=globalThis.fetch;let called=false;
  try{
    globalThis.fetch=async()=>{called=true;return Response.json({data:[]});};
    assert.deepEqual(await embedTexts([],config),[]);
    assert.equal(called,false);
  }finally{globalThis.fetch=original;}
});

test('embedTexts maps upstream auth and rate limit errors',async()=>{
  const original=globalThis.fetch;
  try{
    globalThis.fetch=async()=>new Response('denied',{status:401});
    await assert.rejects(()=>embedTexts(['x'],config),error=>error.message.includes('EMBED_API_KEY')&&error.status===401);
    globalThis.fetch=async()=>new Response('slow down',{status:429});
    await assert.rejects(()=>embedTexts(['x'],config),/Подождите/);
  }finally{globalThis.fetch=original;}
});

test('embedTexts rejects malformed or non-numeric embeddings',async()=>{
  const original=globalThis.fetch;
  try{
    globalThis.fetch=async()=>Response.json({data:[{embedding:[1],index:0}]});
    await assert.rejects(()=>embedTexts(['a','b'],config),/неожиданный формат/);
    globalThis.fetch=async()=>Response.json({data:[{embedding:['NaN-ish'],index:0}]});
    await assert.rejects(()=>embedTexts(['a'],config),/нечисловой вектор/);
    globalThis.fetch=async()=>Response.json({data:[]});
    await assert.rejects(()=>embedTexts(['a'],config),/неожиданный формат/);
  }finally{globalThis.fetch=original;}
});
