const { test } = require('node:test');
const assert = require('node:assert/strict');
const mod = import('../src/library-search.js');
const response = data => ({ ok: true, json: async () => data });
test('busca: valida ISBN e recusa consultas vazias antes de acessar a rede', async () => {
    const { normalizeIsbn, searchBookCatalog } = await mod;
    assert.equal(normalizeIsbn('978-85-60280-53-7'), '9788560280537');
    assert.equal(normalizeIsbn('0-8044-2957-X'), '080442957X');
    assert.equal(normalizeIsbn('9788560280538'), '');
    await assert.rejects(searchBookCatalog({ title: '', fetcher: () => { throw Error('não deve chamar'); } }), /Informe o título/);
});
test('busca: usa Open Library quando Google está sem cota e preserva identificação da edição', async () => {
    const { searchBookCatalog, loadBookCandidate } = await mod;
    const fetcher = async url => url.includes('googleapis') ? { ok: false, status: 429 } : response({ docs: [{ title: 'Livro', author_name: ['Autora'], editions: { docs: [{ key: '/books/OL123M', title: 'Livro', language: ['por'], cover_i: 123 }] } }] });
    const result = await searchBookCatalog({ title: 'Livro', fetcher });
    assert.equal(result.candidates.length, 1);
    assert.equal(result.warnings.length, 1);
    const candidate = await loadBookCandidate(result.candidates[0], { fetcher: async () => response({ description: 'The story of her life and the family that she loved. '.repeat(4), covers: [456] }) });
    assert.equal(candidate.synopsis, '');
    assert.match(candidate.cover, /456-L.jpg/);
});
test('busca: mantém resultados estrangeiros identificados sem importar sua sinopse', async () => {
    const { searchBookCatalog } = await mod;
    const result = await searchBookCatalog({ title: 'Livro', fetcher: async url => response(url.includes('googleapis') ? { items: [{ id: 'en', volumeInfo: { title: 'Book', language: 'en', description: 'English text' } }, { id: 'pt', volumeInfo: { title: 'Livro', language: 'pt', description: 'Uma história que acompanha uma família, com sua rotina e com as escolhas que fazem parte de seu caminho.' } }] } : { docs: [] }) });
    assert.equal(result.candidates[0].id, 'google:pt');
    assert.equal(result.candidates[1].synopsis, '');
    const incorrect = await searchBookCatalog({ title: 'Livro', fetcher: async url => response(url.includes('googleapis') ? { items: [{ id: 'wrong', volumeInfo: { title: 'Livro', language: 'pt', description: 'The story of her family and their life. '.repeat(5) } }] } : { docs: [] }) });
    assert.equal(incorrect.candidates[0].synopsis, '');
});
test('busca: sinaliza falha total e cancelamento', async () => {
    const { searchBookCatalog } = await mod;
    await assert.rejects(searchBookCatalog({ title: 'Livro', fetcher: async () => { throw Error('rede'); } }), /catálogos estão indisponíveis/);
    const controller = new AbortController(); controller.abort();
    await assert.rejects(searchBookCatalog({ title: 'Livro', signal: controller.signal, fetcher: async () => response({}) }), { name: 'AbortError' });
});
