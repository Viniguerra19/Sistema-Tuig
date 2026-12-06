const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ctx = vm.createContext({});
vm.runInContext(fs.readFileSync('Code.gs', 'utf8'), ctx);
const doc = (title = 'O livro dos médiuns', author = 'Allan Kardec', language = 'por') => ({ author_name: [author], editions: { docs: [{ key: '/books/OL123M', title, language: [language] }] } });
test('biblioteca: exige título, autor e edição portuguesa; rejeita resultados ambíguos', () => {
  assert.ok(ctx.selectLibraryEdition([doc()], 'O LIVRO DOS MEDIUNS', 'ALLAN KARDEC'));
  assert.equal(ctx.selectLibraryEdition([doc('O que é o espiritismo?')], 'O livro dos médiuns', 'Allan Kardec'), null);
  assert.equal(ctx.selectLibraryEdition([doc()], 'O livro dos médiuns', 'Outro Autor'), null);
  assert.equal(ctx.selectLibraryEdition([doc()], 'O livro dos médiuns', ''), null);
  assert.equal(ctx.selectLibraryEdition([doc(undefined, undefined, 'eng')], 'O livro dos médiuns', 'Allan Kardec'), null);
  assert.equal(ctx.selectLibraryEdition([doc(), doc()], 'O livro dos médiuns', 'Allan Kardec'), null);
});
test('biblioteca: não importa descrições estrangeiras nem rótulos genéricos como sinopse', () => {
  assert.equal(ctx.libraryPortugueseDescription('Papers presented at various conferences.'), '');
  assert.equal(ctx.libraryPortugueseDescription('This is the story of a young woman and her family. '.repeat(4)), '');
  const pt = 'Uma história que acompanha uma família em sua jornada, com reflexões sobre os desafios da vida e sobre como lidar com as mudanças que fazem parte de seu caminho.';
  assert.equal(ctx.libraryPortugueseDescription({value:pt}), pt);
});
test('biblioteca: limita tentativas sem resultado e continua do próximo livro', () => {
  const props = new Map();
  const requests = [];
  const rows = [Array(10).fill('')];
  for (let i = 0; i < 40; i++) rows.push([`book-${i}`, `Livro ${i}`, 'Autor Exemplo', '', '', '', 1, 1, true, 'Geral']);
  const local = vm.createContext({
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => props.get(k), setProperty: (k, v) => props.set(k, v) }) },
    SpreadsheetApp: { openById: () => ({}) },
    UrlFetchApp: { fetch: url => { requests.push(url); return { getResponseCode: () => 200, getContentText: () => '{"docs":[]}' }; } },
    Utilities: { sleep() {} }, Logger: { log() {} }
  });
  vm.runInContext(fs.readFileSync('Code.gs', 'utf8'), local);
  local.checkAndInitLibrarySheets = () => ({ livrosSheet: { getDataRange: () => ({ getValues: () => rows }) } });
  local.showAlert = () => {};
  local.enrichBookDetails();
  assert.equal(requests.length, 25);
  assert.equal(props.get('LIBRARY_ENRICH_CURSOR'), '25');
  local.enrichBookDetails();
  assert.match(requests[25], /title=Livro%2025/);
  assert.equal(requests.length, 50);
});
