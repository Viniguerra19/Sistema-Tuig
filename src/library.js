/** Renderização compartilhada do acervo. Dados externos nunca entram como HTML ativo. */
export function escapeBookText(value) {
    return String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
}

export function normalizeSynopsis(value) {
    let text = typeof value === 'object' && value ? value.value : value;
    if (typeof text !== 'string') return '';
    // Fontes do catálogo podem entregar HTML, entidades escapadas ou texto simples.
    for (let pass = 0; pass < 2; pass++) {
        const doc = new DOMParser().parseFromString(text, 'text/html');
        doc.querySelectorAll('script, style, iframe, object, noscript').forEach(el => el.remove());
        doc.querySelectorAll('br').forEach(el => el.replaceWith('\n'));
        doc.querySelectorAll('p, div, li, h1, h2, h3, blockquote').forEach(el => el.append('\n\n'));
        text = doc.body.textContent || '';
        if (!/&(?:lt|gt|amp|quot|#\d+);|<\/?[a-z][^>]*>/i.test(text)) break;
    }
    text = text.replace(/\r\n?/g, '\n')
        .replace(/\n(?:Also contained in|Preceded by|Followed by|Contains):[\s\S]*$/i, '')
        .replace(/^\s*\[\d+\]:.*$/gm, '')
        .replace(/\[([^\]]*)\]\(https?:\/\/[^)]+\)/g, (_, label) => /pdf|download/i.test(label) ? '' : label)
        .replace(/\[([^\]]+)\]\[\d+\]/g, '$1')
        .replace(/^#{1,6}\s+/gm, '').replace(/\*\*([^*]+)\*\*/g, '$1').replace(/\*([^*\n]+)\*/g, '$1')
        .replace(/^[-_]{3,}\s*$/gm, '');
    return text.replace(/\r\n?/g, '\n').replace(/\u00a0/g, ' ')
        .replace(/[ \t]+/g, ' ').replace(/ *\n */g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}

export function normalizeCoverUrl(value) {
    try {
        const url = new URL(String(value || '').trim());
        if (!['https:', 'http:'].includes(url.protocol)) return '';
        // Links de compartilhamento do Drive não são arquivos de imagem.
        if (url.hostname === 'drive.google.com') {
            const id = url.pathname.match(/^\/file\/d\/([\w-]+)/)?.[1] || url.searchParams.get('id');
            if (!id || !/^[\w-]+$/.test(id)) return '';
            return `https://drive.google.com/thumbnail?id=${encodeURIComponent(id)}&sz=w600`;
        }
        if (url.hostname === 'covers.openlibrary.org') url.searchParams.set('default', 'false');
        if (url.hostname === 'books.google.com' || url.hostname === 'covers.openlibrary.org') url.protocol = 'https:';
        return url.href;
    } catch { return ''; }
}

export function bookCoverMarkup(book) {
    const title = escapeBookText(book.titulo || 'Livro sem título');
    const author = escapeBookText(book.autor || 'Autor não informado');
    const url = normalizeCoverUrl(book.capaUrl);
    const hue = [...String(book.titulo || '')].reduce((hash, char) => (hash * 31 + char.charCodeAt(0)) % 360, 0);
    return `<div class="book-cover-container" style="--book-hue:${hue}">
        <div class="book-cover-placeholder" ${url ? 'hidden' : ''}>
            <span class="book-cover-eyebrow">ACERVO TUIG</span>
            <span class="book-cover-placeholder-title">${title}</span>
            <span class="book-cover-placeholder-author">${author}</span>
        </div>
        ${url ? `<img src="${escapeBookText(url)}" class="book-cover-img" alt="Capa de ${title}" loading="lazy" decoding="async" referrerpolicy="no-referrer">` : ''}
        <span class="book-cover-unavailable" ${url ? 'hidden' : ''}>Capa não disponível</span>
    </div>`;
}

export function bindBookCovers(container) {
    container.querySelectorAll('.book-cover-img').forEach(img => {
        const fallback = () => {
            img.hidden = true;
            const cover = img.closest('.book-cover-container');
            cover.querySelector('.book-cover-placeholder').hidden = false;
            cover.querySelector('.book-cover-unavailable').hidden = false;
        };
        const check = () => {
            // Algumas fontes devolvem um pixel transparente em vez de um erro HTTP.
            if (img.naturalWidth < 20 || img.naturalHeight < 20) fallback();
        };
        img.addEventListener('error', fallback, { once: true });
        img.addEventListener('load', check, { once: true });
        if (img.complete) img.naturalWidth ? check() : fallback();
    });
}

export function bookSynopsisMarkup(value) {
    const text = normalizeSynopsis(value);
    if (!text) return '<p class="book-synopsis-empty">Sinopse ainda não cadastrada.</p>';
    const paragraphs = text.split(/\n\n+/).map(p => `<p>${escapeBookText(p)}</p>`).join('');
    return `<details class="book-synopsis"><summary>Sobre o livro <span aria-hidden="true">⌄</span></summary><div class="book-synopsis-content">${paragraphs}</div></details>`;
}
