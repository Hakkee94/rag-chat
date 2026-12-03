import {test} from 'node:test';
import assert from 'node:assert/strict';
import ts from 'typescript';
import {readFile} from 'node:fs/promises';
async function load(path) {const source=await readFile(new URL(path,import.meta.url),'utf8');const {outputText}=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}});return import('data:text/javascript;base64,'+Buffer.from(outputText).toString('base64'));}
const {remarkCitations}=await load('../lib/rag/citations.ts');

const paragraph = (...children) => ({type: 'root', children: [{type: 'paragraph', children}]});
const citation = (number) => ({type: 'link', url: `citation:${number}`, children: [{type: 'text', value: `[${number}]`}]});
const text = (value) => ({type: 'text', value});

test('citation markers become link nodes that keep their [n] label', () => {
  const tree = paragraph(text('Кухня закрывается в 19:00 [1]. См. также [12].'));
  remarkCitations()(tree);
  assert.deepEqual(tree.children[0].children, [
    text('Кухня закрывается в 19:00 '),
    citation(1),
    text('. См. также '),
    citation(12),
    text('.'),
  ]);
});

test('numbers in square brackets that are too long or empty are left alone', () => {
  const tree = paragraph(text('Версия [123], пустые [] и одна скобка [1.'));
  remarkCitations()(tree);
  assert.deepEqual(tree.children[0].children, [text('Версия [123], пустые [] и одна скобка [1.')]);
});

test('inline code and real links are not touched', () => {
  const tree = paragraph(
    {type: 'inlineCode', value: 'arr[1]'},
    text(' и '),
    {type: 'link', url: 'https://example.com', children: [text('[1]')]},
  );
  remarkCitations()(tree);
  assert.deepEqual(tree.children[0].children, [
    {type: 'inlineCode', value: 'arr[1]'},
    text(' и '),
    {type: 'link', url: 'https://example.com', children: [text('[1]')]},
  ]);
});

test('markers are transformed inside list items but not inside code blocks', () => {
  const tree = {
    type: 'root',
    children: [
      {type: 'listItem', children: [{type: 'text', value: 'Пункт [2]'}]},
      {type: 'code', value: 'x[1] = y;'},
    ],
  };
  remarkCitations()(tree);
  assert.deepEqual(tree.children[0].children, [text('Пункт '), citation(2)]);
  assert.deepEqual(tree.children[1], {type: 'code', value: 'x[1] = y;'});
});
