// APIs públicas; nenhum dado do leitor ou credencial é enviado na pesquisa.
export function normalizeBookQuery(value) {
    return String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

export function normalizeIsbn(value) {
    const isbn = String(value || '').replace(/[\s-]/g, '').toUpperCase();
    if (/^\d{13}$/.test(isbn)) {
        return [...isbn].reduce((sum, c, i) => sum + Number(c) * (i % 2 ? 3 : 1), 0) % 10 === 0 ? isbn : '';
    }
    if (/^\d{9}[\dX]$/.test(isbn)) {
        return [...isbn].reduce((sum, c, i) => sum + (c === 'X' ? 10 : Number(c)) * (10 - i), 0) % 11 === 0 ? isbn : '';
    }
    return '';
}

function portugueseSynopsis(value) {
    const description = typeof value === 'string' ? value : '';
    const words = normalizeBookQuery(description.replace(/<[^>]*>/g, ' ')).split(' ');
    const pt = words.filter(w => ['uma', 'que', 'com', 'para', 'sua', 'seu', 'livro', 'historia', 'dos', 'das', 'nao'].includes(w)).length;
    const en = words.filter(w => ['the', 'and', 'with', 'this', 'his', 'her', 'their'].includes(w)).length;
    return pt >= 4 && pt > en * 2 ? description : '';
}

async function readJson(url, fetcher, signal) {
    const controller = new AbortController();
    const abort = () => controller.abort();
    if (signal?.aborted) controller.abort();
    signal?.addEventListener('abort', abort, { once: true });
    const timeout = setTimeout(abort, 15000);
    try {
        const response = await fetcher(url, { signal: controller.signal });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        return await response.json();
    } finally {
        clearTimeout(timeout);
        signal?.removeEventListener('abort', abort);
    }
}

export async function searchBookCatalog({ title = '', author = '', isbn = '', signal, fetcher = fetch }) {
    const identifier = isbn.trim() ? normalizeIsbn(isbn) : '';
    if (isbn.trim() && !identifier) throw new Error('Confira o ISBN: informe os 10 ou 13 caracteres da edição.');
    if (!identifier && title.trim().length < 2) throw new Error('Informe o título ou um ISBN válido para pesquisar.');
    const q = identifier ? `isbn:${identifier}` : `${title.trim()} ${author.trim()}`.trim();
    const googleUrl = `https://www.googleapis.com/books/v1/volumes?${new URLSearchParams({ q, maxResults: '8', printType: 'books' })}`;
    const olParams = identifier ? { q: `isbn:${identifier}` } : { title: title.trim(), ...(author.trim() ? { author: author.trim() } : {}) };
    const openUrl = `https://openlibrary.org/search.json?${new URLSearchParams({ ...olParams, lang: 'pt', limit: '8', fields: 'key,title,author_name,editions,editions.key,editions.title,editions.language,editions.cover_i,editions.isbn,editions.publish_date' })}`;
    const responses = await Promise.allSettled([readJson(googleUrl, fetcher, signal), readJson(openUrl, fetcher, signal)]);
    if (signal?.aborted) throw new DOMException('Pesquisa cancelada', 'AbortError');
    const candidates = [];
    if (responses[0].status === 'fulfilled') {
        for (const item of responses[0].value.items || []) {
            const v = item.volumeInfo || {};
            if (!v.title || !item.id) continue;
            candidates.push({ id: `google:${item.id}`, source: 'Google Books', title: v.title, authors: v.authors || [], publisher: v.publisher || '', year: v.publishedDate || '', language: v.language || '', isbn: (v.industryIdentifiers || []).map(i => i.identifier).join(' / '), synopsis: /^pt\b/.test(v.language || '') ? portugueseSynopsis(v.description) : '', cover: v.imageLinks?.thumbnail || '', url: `https://books.google.com/books?id=${encodeURIComponent(item.id)}` });
        }
    }
    if (responses[1].status === 'fulfilled') {
        for (const work of responses[1].value.docs || []) {
            for (const edition of work.editions?.docs || []) {
                if (!/^\/books\/OL\d+M$/.test(edition.key || '')) continue;
                const language = (edition.language || []).includes('por') ? 'pt' : (edition.language || []).join(', ');
                candidates.push({ id: `open:${edition.key}`, source: 'Open Library', title: edition.title || work.title, authors: work.author_name || [], language, year: edition.publish_date || '', isbn: (edition.isbn || []).slice(0, 2).join(' / '), synopsis: '', cover: edition.cover_i > 0 ? `https://covers.openlibrary.org/b/id/${edition.cover_i}-L.jpg?default=false` : '', url: `https://openlibrary.org${edition.key}`, editionKey: edition.key });
            }
        }
    }
    const warnings = responses.flatMap((r, i) => r.status === 'rejected' ? [`${i === 0 ? 'Google Books' : 'Open Library'} indisponível no momento.`] : []);
    if (warnings.length === 2) throw new Error('Os catálogos estão indisponíveis. Tente novamente em alguns instantes.');
    const unique = [...new Map(candidates.map(c => [c.id, c])).values()];
    unique.sort((a, b) => (b.language === 'pt') - (a.language === 'pt') || (normalizeBookQuery(b.title) === normalizeBookQuery(title)) - (normalizeBookQuery(a.title) === normalizeBookQuery(title)));
    return { candidates: unique.slice(0, 12), warnings };
}

export async function loadBookCandidate(candidate, { fetcher = fetch, signal } = {}) {
    if (!candidate.editionKey) return candidate;
    const edition = await readJson(`https://openlibrary.org${candidate.editionKey}.json`, fetcher, signal);
    const description = typeof edition.description === 'string' ? edition.description : edition.description?.value || '';
    // Edições portuguesas às vezes contêm a descrição inglesa da obra.
    const cover = (edition.covers || []).find(id => Number.isInteger(id) && id > 0);
    return { ...candidate, synopsis: candidate.language === 'pt' ? portugueseSynopsis(description) : '', cover: cover ? `https://covers.openlibrary.org/b/id/${cover}-L.jpg?default=false` : candidate.cover, publisher: (edition.publishers || []).join(', '), year: edition.publish_date || candidate.year };
}
