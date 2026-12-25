import { API_URL } from './config.js';
import { renderAdminDashboard } from './admin.js';
import { renderStudentDashboard } from './student.js';

import './style.css';
import './portal.css'; // Importa estilos via Vite

// Inicialização do Web App

document.addEventListener('DOMContentLoaded', () => {
  initApp();
});

async function initApp() {
  const savedEmail = localStorage.getItem('tuig_email');
  if (savedEmail) {
    console.log("Auto-login: Verificado e-mail salvo", savedEmail);
    await login(savedEmail);
  } else {
    renderLogin();
  }
}

function renderLogin() {
  const app = document.getElementById('app');
  app.innerHTML = `
    <form id="login-form">
      <img class="portal-logo" src="./logo.png" alt="TUIG">
      <h1>Sistema TUIG</h1>
      <p>Terreiro de Umbanda Irmãos de Gandra</p>
      <label for="email-input">E-mail cadastrado</label>
      <input type="email" id="email-input" autocomplete="email" required placeholder="voce@exemplo.com">
      <div id="login-button-container">
        <button id="btn-login" type="submit">Entrar <span aria-hidden="true">→</span></button>
      </div>
      <div class="loader" id="loader" role="status" aria-label="Entrando"></div>
      <div id="error-msg" role="alert"></div>
    </form>
  `;

  app.querySelector('form').addEventListener('submit', event => {
    event.preventDefault();
    if (!document.getElementById('loader').classList.contains('active')) {
      login(document.getElementById('email-input').value.trim());
    }
  });
}

async function login(email) {
  if (!email) {
    const errorMsg = document.getElementById('error-msg');
    if (errorMsg) errorMsg.innerText = "Por favor, digite seu e-mail.";
    return;
  }

  const errorMsg = document.getElementById('error-msg');
  const loader = document.getElementById('loader');
  const btnContainer = document.getElementById('login-button-container');

  if (errorMsg) errorMsg.innerText = "";
  if (loader) loader.classList.add('active');
  if (btnContainer) btnContainer.classList.add('hidden');

  try {
    const res = await fetch(`${API_URL}?action=login&email=${encodeURIComponent(email)}`, {
      redirect: 'follow',
      headers: { 'Accept': 'application/json' }
    });

    const text = await res.text();
    console.log("Resposta bruta do servidor:", text.substring(0, 200));

    let json;
    try {
      json = JSON.parse(text);
    } catch (parseErr) {
      console.error("Resposta não é JSON válido:", text.substring(0, 300));
      handleLoginError("Servidor retornou resposta inválida. Tente novamente.");
      return;
    }

    if (json.status === "success") {
      const userRole = json.data ? json.data.role : json.role; // Suporta tanto o formato antigo quanto o novo

      localStorage.setItem('tuig_email', email);
      localStorage.setItem('tuig_role', userRole);

      // Associa o e-mail do usuário ao OneSignal para envio de Push segmentado
      if (window.OneSignalDeferred) {
        window.OneSignalDeferred.push(async function (OneSignal) {
          await OneSignal.login(email);
        });
      }

      const emailClean = email.toLowerCase().trim();
      const isAllowedSpecial = emailClean === "andreiaandy07@gmail.com" || emailClean === "albertofit7@gmail.com";

      if (userRole === "master_admin" || userRole === "admin" || isAllowedSpecial) {
        await renderAdminDashboard(email);
      } else {
        await renderStudentDashboard(email);
      }
    } else {
      handleLoginError(json.message);
    }
  } catch (e) {
    console.error("Erro no login:", e);
    handleLoginError("Erro na conexão com o servidor.");
  }
}

function handleLoginError(msg) {
  localStorage.removeItem('tuig_email');
  localStorage.removeItem('tuig_role');
  const app = document.getElementById('app');

  // Se o login falhar durante o auto-login, a tela pode estar em branco, então recarregamos o form
  if (!document.getElementById('login-form')) {
    renderLogin();
  }

  const loader = document.getElementById('loader');
  const errorMsg = document.getElementById('error-msg');
  const btnContainer = document.getElementById('login-button-container');

  if (loader) loader.classList.remove('active');
  if (errorMsg) errorMsg.innerText = msg;
  if (btnContainer) btnContainer.classList.remove('hidden');
}
