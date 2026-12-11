/**
 * auth.js — Control de acceso de usuario único para CotizaPro.
 */
(function (global) {
  const SESSION_KEY = "cotizapro_auth_session_v1";

  const ALLOWED_USER = "admin";
  const ALLOWED_PASS = "Cotiza2026";

  function isAuthenticated() {
    try {
      return sessionStorage.getItem(SESSION_KEY) === ALLOWED_USER;
    } catch {
      return false;
    }
  }

  function login(username, password) {
    const cleanUser = String(username || "").trim();
    const cleanPass = String(password || "");
    if (!cleanUser || !cleanPass) return false;

    if (cleanUser === ALLOWED_USER && cleanPass === ALLOWED_PASS) {
      sessionStorage.setItem(SESSION_KEY, ALLOWED_USER);
      return true;
    }
    return false;
  }

  function logout() {
    sessionStorage.removeItem(SESSION_KEY);
    updateAuthUI();
  }

  function updateAuthUI() {
    const screen = document.getElementById("login-screen");
    const appShell = document.querySelector(".app-shell");
    const authed = isAuthenticated();

    if (screen) screen.hidden = authed;
    if (appShell) appShell.hidden = !authed;
  }

  function initAuth() {
    const form = document.getElementById("login-form");
    const userInput = document.getElementById("login-username");
    const passInput = document.getElementById("login-password");
    const errorBox = document.getElementById("login-error");
    const logoutBtn = document.getElementById("btn-logout");

    updateAuthUI();

    form?.addEventListener("submit", (e) => {
      e.preventDefault();
      if (errorBox) errorBox.hidden = true;

      const ok = login(userInput?.value, passInput?.value);
      if (ok) {
        if (passInput) passInput.value = "";
        updateAuthUI();
      } else {
        if (errorBox) {
          errorBox.textContent = "Usuario o contraseña incorrectos.";
          errorBox.hidden = false;
        }
        if (passInput) {
          passInput.value = "";
          passInput.focus();
        }
      }
    });

    logoutBtn?.addEventListener("click", () => {
      logout();
    });
  }

  document.addEventListener("DOMContentLoaded", initAuth);

  global.AppAuth = {
    isAuthenticated,
    login,
    logout
  };
})(window);