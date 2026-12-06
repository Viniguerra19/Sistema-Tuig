import { apiFetch } from './utils.js';
import './feedback.css';

export function renderFeedback(container, email) {
    container.innerHTML = `
        <section class="anonymous-feedback animate-fade-in" aria-labelledby="anonymous-feedback-title">
            <h3 id="anonymous-feedback-title">Espaço de escuta</h3>
            <p id="anonymous-feedback-description">Compartilhe sugestões, críticas ou ideias de melhoria sobre o terreiro, as aulas e a convivência.</p>
            <form>
                <label for="anonymous-feedback-message">Sua mensagem</label>
                <textarea id="anonymous-feedback-message" name="message" rows="4" maxlength="5000" required aria-describedby="anonymous-feedback-description"></textarea>
                <button type="submit">Enviar mensagem</button>
                <p class="anonymous-feedback-status" role="status"></p>
            </form>
        </section>
    `;

    const form = container.querySelector('form');
    const messageField = form.elements.namedItem('message');
    const button = form.querySelector('button');
    const status = form.querySelector('[role="status"]');

    form.addEventListener('submit', async (event) => {
        event.preventDefault();
        if (button.disabled) return;

        const message = messageField.value.trim();
        if (!message) {
            status.textContent = 'Escreva uma mensagem antes de enviar.';
            messageField.focus();
            return;
        }

        button.disabled = true;
        messageField.readOnly = true;
        status.textContent = 'Enviando…';
        try {
            const result = await apiFetch('saveFeedback', {
                method: 'POST',
                data: { actorEmail: email, message }
            });
            if (result.status !== 'success') throw new Error('Falha no envio');
            form.reset();
            status.textContent = 'Enviado com sucesso. Obrigado pela contribuição!';
        } catch {
            status.textContent = 'Não foi possível confirmar o envio. Sua mensagem continua no campo.';
        } finally {
            button.disabled = false;
            messageField.readOnly = false;
        }
    });
}
