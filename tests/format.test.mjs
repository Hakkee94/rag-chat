import {test} from 'node:test';
import assert from 'node:assert/strict';
import ts from 'typescript';
import {readFile} from 'node:fs/promises';
async function load(path) {const source=await readFile(new URL(path,import.meta.url),'utf8');const {outputText}=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}});return import('data:text/javascript;base64,'+Buffer.from(outputText).toString('base64'));}
const {cn,formatDuration,formatDate}=await load('../components/rag/format.ts');

test('formatDuration prints seconds under a minute and minutes with a zero-padded tail',()=>{
  assert.equal(formatDuration(0),'0 с');
  assert.equal(formatDuration(12_400),'12 с');
  assert.equal(formatDuration(59_600),'1 мин 00 с');
  assert.equal(formatDuration(94_000),'1 мин 34 с');
  assert.equal(formatDuration(185_000),'3 мин 05 с');
  assert.equal(formatDuration(-500),'0 с');
});

test('cn joins non-empty class names',()=>{
  assert.equal(cn('chip',false&&'x',undefined,null,'is-open'),'chip is-open');
  assert.equal(cn(),'');
});

test('formatDate says today, yesterday and then the short date',()=>{
  // Полдень по местному времени, чтобы тест не зависел от часового пояса.
  const now=new Date(2026,11,3,12,0,0).getTime();
  const hour=60*60*1000;
  assert.equal(formatDate(now-3*hour,now),'сегодня');
  assert.equal(formatDate(now-25*hour,now),'вчера');
  assert.equal(formatDate(now-5*24*hour,now),'28 нояб.');
  assert.equal(formatDate(new Date(2026,0,2,9,0,0).getTime(),now),'2 янв.');
});
