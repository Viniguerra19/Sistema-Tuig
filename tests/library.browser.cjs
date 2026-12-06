// Dados fictícios e APIs interceptadas: este teste não altera o acervo real.
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
async function main() {
  const base = process.env.TEST_BASE_URL || 'http://127.0.0.1:3000/sistema/';
  const origin = new URL(base).origin;
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
    const errors = [];
    page.on('pageerror', e => errors.push(e.stack || e.message));
    const book = { id: 'one', titulo: 'Um título longo com "aspas" & caracteres especiais <livro>', autor: 'Autora Exemplo', categoria: 'Estudos', localizacao: 'Estante principal', qtdDisponivel: 1, capaUrl: 'https://covers.test/missing.jpg', sinopse: '&lt;p&gt;Primeiro parágrafo &amp;amp; contexto.&lt;/p&gt;&lt;p&gt;Segundo parágrafo.&lt;/p&gt;&lt;script&gt;window.injected=true&lt;/script&gt;' };
    const books = [book, { ...book, id: 'two', titulo: 'Capa válida', capaUrl: 'https://covers.test/valid.svg', sinopse: '' }, { ...book, id: 'three', titulo: 'Sem capa', capaUrl: '', sinopse: { value: 'Texto de uma sinopse em objeto.' } }, { ...book, id: 'four', titulo: 'Imagem vazia', capaUrl: 'https://covers.test/pixel.svg', sinopse: '## Um resumo\n\nTexto com **ênfase** e [referência](https://example.com).\n\nAlso contained in:\nLixo de catálogo' }];
    await page.route('**/*', async route => {
      const url = new URL(route.request().url());
      if (url.origin === origin) return route.continue();
      if (url.hostname === 'covers.test') {
        if (url.pathname === '/missing.jpg') return route.fulfill({ status: 404, body: '' });
        const size = url.pathname === '/pixel.svg' ? [1, 1] : [160, 240];
        return route.fulfill({ contentType: 'image/svg+xml', body: `<svg xmlns="http://www.w3.org/2000/svg" width="${size[0]}" height="${size[1]}"><rect width="100%" height="100%" fill="#725744"/></svg>` });
      }
      if (!url.hostname.includes('script.google')) return route.abort();
      const payload = route.request().postDataJSON();
      const action = url.searchParams.get('action') || payload?.action;
      const response = action === 'getBooksData' ? { status: 'success', books, loans: [] } : action === 'getUserData' ? { status: 'success', data: {} } : { status: 'error', message: 'Teste isolado' };
      return route.fulfill({ contentType: 'application/json', body: JSON.stringify(response) });
    });
    await page.goto(base);
    await page.evaluate(async () => {
      localStorage.setItem('tuig_email', 'teste@example.com');
      const { renderStudentDashboard } = await import('./src/student.js');
      await renderStudentDashboard('teste@example.com');
    });
    await page.locator('#btn-open-library').click();
    await page.locator('.book-card').first().waitFor();
    const cards = page.locator('.book-card');
    assert.equal(await cards.count(), 4);
    assert.equal(await cards.first().locator('.book-info-title').textContent(), book.titulo);
    const summary = cards.first().locator('summary');
    await summary.click();
    const content = cards.first().locator('.book-synopsis-content');
    assert.equal(await content.locator('p').count(), 2);
    assert.equal(await content.locator('p').first().textContent(), 'Primeiro parágrafo & contexto.');
    assert.equal(await content.locator('script').count(), 0);
    assert.equal(await page.evaluate(() => window.injected), undefined);
    await summary.focus(); await page.keyboard.press('Enter');
    assert.equal(await cards.first().locator('details').getAttribute('open'), null);
    await summary.click();
    await cards.nth(3).scrollIntoViewIfNeeded();
    await cards.nth(3).locator('summary').click();
    assert.equal(await cards.nth(3).locator('.book-synopsis-content').textContent(), 'Um resumoTexto com ênfase e referência.');
    await page.waitForFunction(() => [...document.querySelectorAll('.book-cover-img')].every(img => img.complete));
    assert.equal(await cards.first().locator('.book-cover-placeholder').isVisible(), true);
    assert.equal(await cards.nth(1).locator('.book-cover-img').isVisible(), true);
    assert.equal(await cards.nth(2).locator('.book-cover-placeholder').isVisible(), true);
    assert.equal(await cards.nth(3).locator('.book-cover-placeholder').isVisible(), true);
    assert.equal(await cards.nth(1).locator('.book-synopsis-empty').textContent(), 'Sinopse ainda não cadastrada.');
    for (const width of [320, 375, 390, 600, 768, 1440]) {
      await page.setViewportSize({ width, height: 844 });
      const overflow = await page.evaluate(() => {
        const body = document.querySelector('.library-dialog-body');
        return body.scrollWidth > body.clientWidth || document.documentElement.scrollWidth > innerWidth;
      });
      assert.equal(overflow, false, `sem transbordamento horizontal em ${width}px`);
    }
    await page.setViewportSize({ width: 390, height: 844 });
    await page.evaluate(() => document.querySelector('.library-dialog-body').scrollTop = 350);
    fs.mkdirSync(path.join(__dirname, '../artifacts'), { recursive: true });
    await page.screenshot({ path: path.join(__dirname, '../artifacts/library-mobile.png') });
    await page.getByRole('button', { name: 'Fechar biblioteca' }).click();
    assert.equal(await page.locator('#library-modal').isVisible(), false);
    assert.equal(await page.locator('#btn-open-library').evaluate(el => el === document.activeElement), true);
    await page.waitForLoadState('networkidle');
    await page.evaluate(async () => {
      localStorage.setItem('tuig_role', 'master_admin');
      const { renderAdminDashboard } = await import('./src/admin.js');
      await renderAdminDashboard('teste@example.com');
    });
    await page.locator('#btn-tab-library').click();
    await page.locator('#btn-lib-subtab-books').click();
    await page.locator('.btn-edit-book').first().click();
    assert.equal(await page.locator('#book-form-title').inputValue(), book.titulo);
    await page.locator('#book-form-preview summary').click();
    assert.equal(await page.locator('#book-form-preview .book-synopsis-content p').count(), 2);
    await page.locator('#book-form-cover').fill('javascript:alert(1)');
    await page.locator('#btn-save-book').click();
    assert.match(await page.locator('#book-form-feedback').textContent(), /endereço de imagem válido/);
    await page.route('https://www.googleapis.com/books/v1/volumes?**', route => route.fulfill({ contentType: 'application/json', body: JSON.stringify({ items: [{ id: 'fixture', volumeInfo: { title: 'Edição encontrada', authors: ['Autora Exemplo'], language: 'pt', description: '<p>Uma sinopse confirmada para a edição consultada. Uma história que acompanha sua família, com desafios para enfrentar e escolhas para transformar o seu caminho.</p>', imageLinks: { thumbnail: 'https://covers.test/valid.svg' } } }] }) }));
    await page.route('https://openlibrary.org/search.json?**', route => route.fulfill({ status: 503, contentType: 'application/json', body: '{}' }));
    await page.locator('#btn-search-book').click();
    await page.locator('.book-search-result').waitFor();
    assert.match(await page.locator('#book-search-status').textContent(), /Open Library indisponível/);
    await page.getByRole('button', { name: 'Usar capa', exact: true }).click();
    await page.waitForFunction(() => document.getElementById('book-form-cover').value.includes('valid.svg'));
    await page.getByRole('button', { name: 'Usar sinopse', exact: true }).click();
    await page.waitForFunction(() => document.getElementById('book-form-synopsis').value.startsWith('Uma sinopse confirmada'));
    assert.equal(await page.locator('#book-form-title').inputValue(), book.titulo);
    assert.equal(await page.locator('#book-form-author').inputValue(), book.autor);
    await page.setViewportSize({ width: 320, height: 844 });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.locator('.book-search-result').scrollIntoViewIfNeeded();
    await page.screenshot({ path: path.join(__dirname, '../artifacts/library-search-mobile.png') });
    await page.locator('#book-search-isbn').fill('123');
    await page.locator('#btn-search-book').click();
    await page.waitForFunction(() => document.getElementById('book-search-status').textContent.includes('Confira o ISBN'));
    assert.equal(await page.locator('.book-search-result').count(), 0);
    await page.locator('#book-search-isbn').fill('');
    await page.locator('#btn-search-book').click();
    await page.locator('.book-search-result').waitFor();
    await page.locator('#book-form-title').fill('Outra obra');
    assert.equal(await page.locator('.book-search-result').count(), 0);
    assert.deepEqual(errors, []);
    console.log('Biblioteca: sinopses, capas ausentes/quebradas/válidas, teclado e seis larguras aprovados.');
  } finally { await browser.close(); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
