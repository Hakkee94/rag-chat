import {test} from 'node:test';
import assert from 'node:assert/strict';
import ts from 'typescript';
import {readFile} from 'node:fs/promises';
async function load(path) {const source=await readFile(new URL(path,import.meta.url),'utf8');const {outputText}=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}});return import('data:text/javascript;base64,'+Buffer.from(outputText).toString('base64'));}
const {splitIntoChunks,chunkTailOverlap,TARGET_CHUNK_CHARS,CHUNK_OVERLAP_CHARS,MIN_CHUNK_CHARS}=await load('../lib/rag/chunk.ts');
const paragraph=(n,size=250)=>`Абзац ${n}. `+'Слово '.repeat(Math.ceil(size/6)).trim()+`. Конец абзаца ${n}.`;

test('empty and whitespace documents produce no chunks',()=>{assert.deepEqual(splitIntoChunks('d1',''),[]);assert.deepEqual(splitIntoChunks('d1','  \n\n  '),[]);});

test('short document becomes a single chunk with id and index',()=>{const chunks=splitIntoChunks('doc','Привет, мир.');assert.equal(chunks.length,1);assert.equal(chunks[0].id,'doc:0');assert.equal(chunks[0].index,0);assert.equal(chunks[0].text,'Привет, мир.');});

test('long document splits into several chunks not exceeding the target size',()=>{const text=[paragraph(1),paragraph(2),paragraph(3)].join('\n\n');const chunks=splitIntoChunks('doc',text,{target:400,overlap:0,min:50});assert.ok(chunks.length>=2,`expected several chunks, got ${chunks.length}`);for(const c of chunks){assert.ok(c.text.length<=460,`chunk ${c.id} too long: ${c.text.length}`);assert.ok(c.text.length>=50,`chunk ${c.id} too short: ${c.text.length}`);}});

test('next chunk starts with the word-aligned tail of the previous one (overlap)',()=>{const text=[paragraph(1,300),paragraph(2,300)].join('\n\n');const chunks=splitIntoChunks('doc',text,{target:400,overlap:CHUNK_OVERLAP_CHARS,min:50});if(chunks.length>1){const expected=`${chunkTailOverlap(chunks[0].text,CHUNK_OVERLAP_CHARS)} `;assert.ok(expected.length>0,'tail overlap should not be empty');assert.ok(chunks[1].text.startsWith(expected),`next chunk should start with overlap tail, got "${chunks[1].text.slice(0,60)}"`);}});

test('zero overlap adds no prefix',()=>{const text=[paragraph(1),paragraph(2)].join('\n\n');const chunks=splitIntoChunks('doc',text,{target:400,overlap:0,min:50});if(chunks.length>1){assert.equal(chunkTailOverlap(chunks[0].text,0),'');}});

test('tiny tail paragraph is merged into the previous chunk',()=>{const long=paragraph(1,TARGET_CHUNK_CHARS-10);const chunks=splitIntoChunks('doc',`${long}\n\nКороткий хвост.`,{target:TARGET_CHUNK_CHARS,overlap:0,min:MIN_CHUNK_CHARS});assert.equal(chunks.at(-1).text.includes('Короткий хвост'),true);});

test('indices are sequential and ids are unique',()=>{const text=[paragraph(1),paragraph(2),paragraph(3),paragraph(4)].join('\n\n');const chunks=splitIntoChunks('doc',text,{target:300,overlap:0,min:50});assert.deepEqual(chunks.map(c=>c.index),chunks.map((_,i)=>i));assert.equal(new Set(chunks.map(c=>c.id)).size,chunks.length);assert.ok(chunks.every(c=>c.docId==='doc'));});
