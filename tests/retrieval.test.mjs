import {test} from 'node:test';
import assert from 'node:assert/strict';
import ts from 'typescript';
import {readFile} from 'node:fs/promises';
async function load(path) {const source=await readFile(new URL(path,import.meta.url),'utf8');const {outputText}=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}});return import('data:text/javascript;base64,'+Buffer.from(outputText).toString('base64'));}
const {buildContext,buildPromptMessages}=await load('../lib/rag/retrieval.ts');
const match=(n,docName='Doc')=>({docName,text:`Фрагмент ${n} `.repeat(20).trim(),score:0.9});

test('buildContext numbers fragments and names their documents',()=>{
  const context=buildContext([match(1,'Отчёт'),match(2,'Инструкция')]);
  assert.match(context,/\[1\] \(Отчёт\) Фрагмент 1/);
  assert.match(context,/\[2\] \(Инструкция\) Фрагмент 2/);
  assert.ok(context.indexOf('[1]')<context.indexOf('[2]'));
});

test('buildContext stops when the character budget is exhausted',()=>{
  const big=match(1,'Doc');
  big.text='x'.repeat(500);
  const context=buildContext([big,big,big],600);
  assert.match(context,/^\[1\]/);
  assert.ok(!context.includes('[2]'),'second fragment must not fit the budget');
});

test('buildContext returns an empty string without matches',()=>{assert.equal(buildContext([]),'');});

test('buildPromptMessages embeds the context and the question into roles',()=>{
  const messages=buildPromptMessages('Что такое RAG?','[1] (Doc) RAG — поиск + генерация');
  assert.equal(messages[0].role,'system');
  assert.equal(messages[1].role,'user');
  assert.match(messages[0].content,/русском/);
  assert.match(messages[0].content,/\[1\]/);
  assert.match(messages[1].content,/Контекст:\n\[1\]/);
  assert.match(messages[1].content,/Вопрос: Что такое RAG\?/);
});

test('buildPromptMessages handles the empty context explicitly',()=>{
  const messages=buildPromptMessages('Привет','');
  assert.match(messages[1].content,/Контекст пуст/);
  assert.match(messages[1].content,/Вопрос: Привет/);
});
