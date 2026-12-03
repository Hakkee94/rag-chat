import {test} from 'node:test';
import assert from 'node:assert/strict';
import ts from 'typescript';
import {readFile} from 'node:fs/promises';
async function load(path) {const source=await readFile(new URL(path,import.meta.url),'utf8');const {outputText}=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}});return import('data:text/javascript;base64,'+Buffer.from(outputText).toString('base64'));}
const {fileExtension,isSupportedFile,partitionBySupport,pluralRu,MAX_DOC_CHARS}=await load('../lib/rag/upload.ts');

test('fileExtension lowercases the extension and ignores a trailing dot in the name',()=>{
  assert.equal(fileExtension('Заметки.MD'),'.md');
  assert.equal(fileExtension('readme.markdown'),'.markdown');
  assert.equal(fileExtension('archive.tar.gz'),'.gz');
  assert.equal(fileExtension('без расширения'),'');
  assert.equal(fileExtension('  '),'');
});

test('only text and markdown files are supported',()=>{
  assert.equal(isSupportedFile('правила.txt'),true);
  assert.equal(isSupportedFile('шпаргалка.Md'),true);
  assert.equal(isSupportedFile('отчёт.pdf'),false);
  assert.equal(isSupportedFile('доклад.docx'),false);
  assert.equal(isSupportedFile('README'),false);
  assert.equal(MAX_DOC_CHARS,200000);
});

test('partitionBySupport splits a selection before any file is read',()=>{
  const files=[{name:'a.txt'},{name:'b.pdf'},{name:'c.md'},{name:'d.png'}];
  assert.deepEqual(partitionBySupport(files),{
    accepted:[{name:'a.txt'},{name:'c.md'}],
    rejected:[{name:'b.pdf'},{name:'d.png'}],
  });
  assert.deepEqual(partitionBySupport([]),{accepted:[],rejected:[]});
});

test('pluralRu follows the Russian plural rules',()=>{
  const forms=['фрагмент','фрагмента','фрагментов'];
  assert.equal(pluralRu(1,forms),'1 фрагмент');
  assert.equal(pluralRu(2,forms),'2 фрагмента');
  assert.equal(pluralRu(5,forms),'5 фрагментов');
  assert.equal(pluralRu(11,forms),'11 фрагментов');
  assert.equal(pluralRu(21,forms),'21 фрагмент');
  assert.equal(pluralRu(112,forms),'112 фрагментов');
  assert.equal(pluralRu(0,forms),'0 фрагментов');
});
