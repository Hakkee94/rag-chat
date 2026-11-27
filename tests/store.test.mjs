import {test} from 'node:test';
import assert from 'node:assert/strict';
import ts from 'typescript';
import {readFile} from 'node:fs/promises';
async function load(path) {const source=await readFile(new URL(path,import.meta.url),'utf8');const {outputText}=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}});return import('data:text/javascript;base64,'+Buffer.from(outputText).toString('base64'));}
const {createStore,addDocument,removeDocument,searchTopK,cosineSimilarity,serializeStore,parseStore}=await load('../lib/rag/store.ts');
const doc=(id,name)=>({id,name,chunkCount:2,indexedAt:1});
const chunk=(id,docId,vector,text='x')=>({chunkId:id,docId,text:`${text} ${id}`,vector});
const store=()=>{const s=createStore();return addDocument(s,doc('d1','Документ 1'),[{id:'d1:0',text:'первый фрагмент'},{id:'d1:1',text:'второй фрагмент'}],[[1,0],[0.9,0.1]]);};

test('cosineSimilarity: same, orthogonal, opposite and zero vectors',()=>{
  assert.equal(cosineSimilarity([1,0],[1,0]),1);
  assert.equal(cosineSimilarity([1,0],[0,1]),0);
  assert.equal(cosineSimilarity([1,0],[-1,0]),-1);
  assert.equal(cosineSimilarity([0,0],[1,0]),0);
  assert.throws(()=>cosineSimilarity([1,0],[1,0,0]),/Размерность/);
});

test('addDocument stores meta and chunks; reindexing replaces the old chunks',()=>{
  let s=store();
  assert.equal(s.docs.length,1);assert.equal(s.chunks.length,2);
  s=addDocument(s,doc('d1','Документ 1 v2'),[{id:'d1:0'}],[[0.5,0.5]]);
  assert.equal(s.docs.length,1);
  assert.equal(s.chunks.length,1,'old chunks of the same doc must be replaced');
  assert.equal(s.chunks[0].vector[0],0.5);
  assert.throws(()=>addDocument(s,doc('d2','x'),[{id:'d2:0'}],[[1],[2],[3]]),/не совпадает/);
});

test('searchTopK orders by similarity, resolves doc names and respects k',()=>{
  let s=addDocument(store(),doc('d2','Документ 2'),[{id:'d2:0'},{id:'d2:1'}],[[0,1],[0.2,0.98]]);
  const hits=searchTopK(s,[1,0],3);
  assert.deepEqual(hits.map(h=>h.chunkId),['d1:0','d1:1','d2:1']);
  assert.equal(hits[0].docName,'Документ 1');
  assert.equal(hits[0].score,1);
  assert.ok(hits[0].score>hits[1].score&&hits[1].score>hits[2].score);
  assert.equal(searchTopK(s,[1,0],1).length,1);
});

test('removeDocument drops both meta and chunks',()=>{
  let s=removeDocument(store(),'d1');
  assert.deepEqual(s.docs,[]);assert.deepEqual(s.chunks,[]);
  s=removeDocument(s,'no-such-doc');
  assert.deepEqual(s.docs,[]);
});

test('serialize/parse roundtrip keeps the index; broken json and dangling chunks are rejected',()=>{
  const s=store();
  const restored=parseStore(serializeStore(s));
  assert.deepEqual(restored,s);
  assert.equal(parseStore('not json{'),null);
  assert.equal(parseStore('{}'),null);
  const broken=JSON.stringify({docs:[doc('d1','Документ 1')],chunks:[chunk('x','d1',[1,0]),chunk('y','missing-doc',[1]),chunk('z','d1',[NaN,0])]});
  const fixed=parseStore(broken);
  assert.equal(fixed.chunks.length,1,'chunks without docs or with NaN vectors must be dropped');
  assert.equal(fixed.docs.length,1);
});
