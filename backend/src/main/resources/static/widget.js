(function () {
  "use strict";

  if (typeof window === "undefined" || typeof document === "undefined") return;
  if (document.getElementById("agentra-widget-host")) return;

  var scriptEl =
    document.currentScript ||
    document.querySelector('script[data-embed-key][src*="widget.js"]') ||
    document.querySelector("script[data-embed-key]");

  if (!scriptEl) {
    console.warn("[Agentra] Could not locate widget <script> element.");
    return;
  }

  var embedKey = (scriptEl.getAttribute("data-embed-key") || "").trim();
  if (!embedKey) {
    console.warn("[Agentra] Missing required data-embed-key attribute on widget <script>.");
    return;
  }

  var apiBaseAttr = (scriptEl.getAttribute("data-api-base") || "").trim();
  var apiBase = apiBaseAttr
    ? apiBaseAttr.replace(/\/+$/, "")
    : (function () {
        try {
          return new URL(scriptEl.src, window.location.href).origin;
        } catch (_) {
          return window.location.origin;
        }
      })();

  var positionAttr = (scriptEl.getAttribute("data-position") || "bottom-right").trim().toLowerCase();
  var position = positionAttr === "bottom-left" ? "bottom-left" : "bottom-right";

  var accentAttr = (scriptEl.getAttribute("data-accent") || "#2563eb").trim();
  var accent = /^#[0-9a-fA-F]{3,8}$/.test(accentAttr) ? accentAttr : "#2563eb";

  var STORAGE_KEY = "agentra_widget_auth_" + embedKey;
  var VISITOR_KEY = "agentra_widget_visitor_" + embedKey;
  var SESSION_KEY = "agentra_widget_session_" + embedKey;

  function generateVisitorToken() {
    try {
      if (window.crypto && typeof window.crypto.randomUUID === "function") {
        return "v_" + window.crypto.randomUUID();
      }
    } catch (_) {}
    return "v_" + Math.random().toString(36).slice(2) + Date.now().toString(36);
  }

  function getOrCreateVisitorToken() {
    try {
      var existing = window.sessionStorage.getItem(VISITOR_KEY);
      if (existing && existing.trim()) return existing.trim();
      var created = generateVisitorToken();
      window.sessionStorage.setItem(VISITOR_KEY, created);
      return created;
    } catch (_) {
      return generateVisitorToken();
    }
  }

  function loadStoredSessionId() {
    try {
      var val = window.sessionStorage.getItem(SESSION_KEY);
      return val && val.trim() ? val.trim() : null;
    } catch (_) {
      return null;
    }
  }

  function saveStoredSessionId(sessionId) {
    try {
      if (sessionId) {
        window.sessionStorage.setItem(SESSION_KEY, String(sessionId));
      }
    } catch (_) {}
  }

  function clearStoredSessionId() {
    try {
      window.sessionStorage.removeItem(SESSION_KEY);
    } catch (_) {}
  }

  function loadStoredAuth() {
    try {
      var raw = window.sessionStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      var parsed = JSON.parse(raw);
      if (parsed && typeof parsed.token === "string" && parsed.token) {
        return {
          token: parsed.token,
          email: parsed.email || "",
          name: parsed.name || parsed.email || "User",
          role: parsed.role || "EMPLOYEE"
        };
      }
    } catch (_) {}
    return null;
  }

  function saveStoredAuth(auth) {
    try {
      window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(auth));
    } catch (_) {}
  }

  function clearStoredAuth() {
    try {
      window.sessionStorage.removeItem(STORAGE_KEY);
    } catch (_) {}
  }

  function escapeHtml(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function formatReplyHtml(text) {
    var safe = escapeHtml(text || "");
    safe = safe.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
    return safe.replace(/\r?\n/g, "<br>");
  }

  function onBodyReady(fn) {
    if (document.body) {
      fn();
    } else {
      document.addEventListener("DOMContentLoaded", fn, { once: true });
    }
  }

  function fetchConfig() {
    return fetch(apiBase + "/api/widget/" + encodeURIComponent(embedKey) + "/config", {
      method: "GET",
      headers: { Accept: "application/json" }
    })
      .then(function (res) {
        return res
          .json()
          .catch(function () {
            return {};
          })
          .then(function (data) {
            if (!res.ok) {
              throw new Error(data.message || "HTTP " + res.status);
            }
            return data;
          });
      });
  }

  function buildStyles(pos, accentColor) {
    var sideRule = pos === "bottom-left" ? "left: 20px; right: auto;" : "right: 20px; left: auto;";
    return (
      ":host {" +
      "  all: initial;" +
      "  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;" +
      "  color: #0f172a;" +
      "  --ag-accent: " + accentColor + ";" +
      "  --ag-dark: #0f172a;" +
      "  --ag-border: #e2e8f0;" +
      "  --ag-bg: #ffffff;" +
      "  --ag-muted: #64748b;" +
      "}" +
      "*, *::before, *::after { box-sizing: border-box; }" +
      ".ag-launcher {" +
      "  position: fixed; bottom: 20px; " + sideRule +
      "  z-index: 2147483000;" +
      "  display: inline-flex; align-items: center; gap: 8px;" +
      "  background: var(--ag-accent); color: #ffffff;" +
      "  border: none; border-radius: 9999px;" +
      "  padding: 12px 18px; font-family: inherit; font-size: 14px; font-weight: 600;" +
      "  line-height: 1.2; cursor: pointer;" +
      "  box-shadow: 0 10px 25px rgba(15, 23, 42, 0.22);" +
      "  transition: transform 0.15s ease, filter 0.15s ease;" +
      "}" +
      ".ag-launcher:hover { transform: translateY(-2px); filter: brightness(0.95); }" +
      ".ag-launcher:focus-visible { outline: 2px solid var(--ag-accent); outline-offset: 2px; }" +
      ".ag-drawer {" +
      "  position: fixed; bottom: 78px; " + sideRule +
      "  z-index: 2147483000;" +
      "  width: 380px; max-width: calc(100vw - 24px);" +
      "  height: 560px; max-height: calc(100vh - 100px);" +
      "  background: var(--ag-bg); border: 1px solid var(--ag-border); border-radius: 16px;" +
      "  box-shadow: 0 20px 50px rgba(15, 23, 42, 0.2);" +
      "  display: none; flex-direction: column; overflow: hidden;" +
      "  font-family: inherit; font-size: 14px; color: #0f172a;" +
      "}" +
      ".ag-drawer.open { display: flex; }" +
      ".ag-header {" +
      "  background: var(--ag-dark); color: #ffffff; padding: 13px 16px;" +
      "  display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-shrink: 0;" +
      "}" +
      ".ag-title { display: flex; align-items: center; gap: 8px; font-weight: 600; font-size: 15px; min-width: 0; }" +
      ".ag-title-text { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }" +
      ".ag-dot { width: 8px; height: 8px; border-radius: 50%; background: #22c55e; flex-shrink: 0; }" +
      ".ag-header-actions { display: flex; align-items: center; gap: 4px; flex-shrink: 0; }" +
      ".ag-icon-btn {" +
      "  background: transparent; border: none; color: #cbd5e1; line-height: 1;" +
      "  cursor: pointer; padding: 5px 7px; border-radius: 6px; display: inline-flex; align-items: center; justify-content: center;" +
      "}" +
      ".ag-icon-btn:hover { color: #ffffff; background: rgba(255,255,255,0.12); }" +
      ".ag-icon-btn:disabled { opacity: 0.45; cursor: not-allowed; }" +
      ".ag-close {" +
      "  background: transparent; border: none; color: #cbd5e1; font-size: 20px; line-height: 1;" +
      "  cursor: pointer; padding: 2px 6px; border-radius: 6px;" +
      "}" +
      ".ag-close:hover { color: #ffffff; background: rgba(255,255,255,0.1); }" +
      ".ag-auth-bar {" +
      "  display: none; align-items: center; justify-content: space-between; gap: 8px;" +
      "  padding: 8px 14px; background: #f8fafc; border-bottom: 1px solid var(--ag-border);" +
      "  font-size: 12px; color: #334155; flex-shrink: 0;" +
      "}" +
      ".ag-auth-bar.visible { display: flex; }" +
      ".ag-auth-info { display: flex; align-items: center; gap: 6px; min-width: 0; overflow: hidden; }" +
      ".ag-role-badge {" +
      "  font-size: 10px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.04em;" +
      "  padding: 2px 7px; border-radius: 999px; background: #e2e8f0; color: #334155; flex-shrink: 0;" +
      "}" +
      ".ag-role-badge.signed-in { background: #dbeafe; color: #1d4ed8; }" +
      ".ag-auth-name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }" +
      ".ag-auth-btn {" +
      "  background: #ffffff; border: 1px solid #cbd5e1; color: #0f172a; border-radius: 6px;" +
      "  padding: 4px 10px; font-family: inherit; font-size: 11px; font-weight: 600; cursor: pointer; flex-shrink: 0;" +
      "}" +
      ".ag-auth-btn:hover { background: #f1f5f9; border-color: #94a3b8; }" +
      ".ag-login-panel {" +
      "  display: none; flex-direction: column; gap: 10px;" +
      "  padding: 14px; background: #ffffff; border-bottom: 1px solid var(--ag-border); flex-shrink: 0;" +
      "}" +
      ".ag-login-panel.open { display: flex; }" +
      ".ag-login-panel.full { flex: 1; justify-content: center; border-bottom: none; padding: 24px; }" +
      ".ag-login-heading { font-size: 15px; font-weight: 600; color: #0f172a; margin: 0; }" +
      ".ag-login-sub { font-size: 12px; color: var(--ag-muted); margin: 0; line-height: 1.4; }" +
      ".ag-login-form { display: flex; flex-direction: column; gap: 8px; }" +
      ".ag-input {" +
      "  width: 100%; padding: 9px 11px; border: 1px solid #cbd5e1; border-radius: 8px;" +
      "  font-family: inherit; font-size: 13px; color: #0f172a; background: #ffffff; outline: none;" +
      "}" +
      ".ag-input:focus { border-color: var(--ag-accent); }" +
      ".ag-login-actions { display: flex; gap: 8px; }" +
      ".ag-btn-primary {" +
      "  flex: 1; background: var(--ag-accent); color: #ffffff; border: none; border-radius: 8px;" +
      "  padding: 9px 12px; font-family: inherit; font-size: 13px; font-weight: 600; cursor: pointer;" +
      "}" +
      ".ag-btn-primary:disabled { background: #94a3b8; cursor: not-allowed; }" +
      ".ag-btn-secondary {" +
      "  background: #f1f5f9; color: #334155; border: 1px solid #cbd5e1; border-radius: 8px;" +
      "  padding: 9px 12px; font-family: inherit; font-size: 13px; font-weight: 600; cursor: pointer;" +
      "}" +
      ".ag-login-error {" +
      "  display: none; font-size: 12px; color: #b91c1c; background: #fef2f2;" +
      "  border: 1px solid #fecaca; border-radius: 8px; padding: 8px 10px; line-height: 1.4;" +
      "}" +
      ".ag-login-error.show { display: block; }" +
      ".ag-divider {" +
      "  display: flex; align-items: center; gap: 8px; font-size: 11px; color: #94a3b8; text-transform: uppercase;" +
      "}" +
      ".ag-divider::before, .ag-divider::after { content: ''; flex: 1; height: 1px; background: #e2e8f0; }" +
      ".ag-google-wrap { display: flex; justify-content: center; min-height: 40px; }" +
      ".ag-messages {" +
      "  flex: 1; padding: 14px; overflow-y: auto; background: #f8fafc;" +
      "  display: flex; flex-direction: column; gap: 10px;" +
      "}" +
      ".ag-messages.hidden { display: none; }" +
      ".ag-msg {" +
      "  max-width: 88%; padding: 10px 13px; border-radius: 12px;" +
      "  font-size: 13.5px; line-height: 1.5; word-wrap: break-word;" +
      "}" +
      ".ag-msg.user { align-self: flex-end; background: var(--ag-accent); color: #ffffff; border-bottom-right-radius: 4px; }" +
      ".ag-msg.bot { align-self: flex-start; background: #ffffff; color: #0f172a; border: 1px solid var(--ag-border); border-bottom-left-radius: 4px; }" +
      ".ag-msg.error { align-self: flex-start; background: #fef2f2; color: #991b1b; border: 1px solid #fecaca; border-bottom-left-radius: 4px; }" +
      ".ag-typing { display: inline-flex; align-items: center; gap: 4px; padding: 2px 0; }" +
      ".ag-typing span {" +
      "  width: 6px; height: 6px; border-radius: 50%; background: #94a3b8;" +
      "  animation: ag-bounce 1.2s infinite ease-in-out;" +
      "}" +
      ".ag-typing span:nth-child(2) { animation-delay: 0.15s; }" +
      ".ag-typing span:nth-child(3) { animation-delay: 0.3s; }" +
      ".ag-stream-status { font-size: 12px; color: var(--ag-muted); font-style: italic; margin-bottom: 4px; }" +
      "@keyframes ag-bounce { 0%, 80%, 100% { transform: scale(0.7); opacity: 0.5; } 40% { transform: scale(1); opacity: 1; } }" +
      ".ag-sources {" +
      "  display: flex; flex-wrap: wrap; gap: 5px; margin-top: 8px; padding-top: 7px; border-top: 1px solid #f1f5f9;" +
      "}" +
      ".ag-source-pill {" +
      "  font-size: 11px; background: #f1f5f9; color: #334155;" +
      "  padding: 2px 8px; border-radius: 999px; border: 1px solid #e2e8f0;" +
      "}" +
      ".ag-composer {" +
      "  display: flex; gap: 8px; padding: 11px 12px; background: #ffffff;" +
      "  border-top: 1px solid var(--ag-border); flex-shrink: 0;" +
      "}" +
      ".ag-composer.hidden { display: none; }" +
      ".ag-composer input {" +
      "  flex: 1; padding: 9px 12px; border: 1px solid #cbd5e1; border-radius: 8px;" +
      "  font-family: inherit; font-size: 13.5px; color: #0f172a; outline: none;" +
      "}" +
      ".ag-composer input:focus { border-color: var(--ag-accent); }" +
      ".ag-composer button {" +
      "  background: var(--ag-accent); color: #ffffff; border: none; border-radius: 8px;" +
      "  padding: 0 15px; font-family: inherit; font-size: 13.5px; font-weight: 600; cursor: pointer;" +
      "}" +
      ".ag-composer button:disabled { background: #94a3b8; cursor: not-allowed; }"
    );
  }

  function mountWidget(config) {
    if (document.getElementById("agentra-widget-host")) return;

    var agentName = config.agentName || "AI Assistant";
    var authMode = (config.authMode || "HYBRID").toUpperCase();
    var googleClientId = config.googleClientId ? String(config.googleClientId).trim() : "";

    var host = document.createElement("div");
    host.id = "agentra-widget-host";
    var shadow = host.attachShadow({ mode: "open" });

    var styleEl = document.createElement("style");
    styleEl.textContent = buildStyles(position, accent);
    shadow.appendChild(styleEl);

    var container = document.createElement("div");
    container.innerHTML =
      '<button type="button" class="ag-launcher" id="ag-launcher" aria-label="Open chat">' +
      '  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '    <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path>' +
      "  </svg>" +
      '  <span id="ag-launcher-label">Ask ' + escapeHtml(agentName) + "</span>" +
      "</button>" +
      '<div class="ag-drawer" id="ag-drawer" role="dialog" aria-label="' + escapeHtml(agentName) + '">' +
      '  <div class="ag-header">' +
      '    <div class="ag-title"><span class="ag-dot"></span><span class="ag-title-text">' + escapeHtml(agentName) + "</span></div>" +
      '    <div class="ag-header-actions">' +
      '      <button type="button" class="ag-icon-btn" id="ag-clear" title="Clear Chat" aria-label="Clear chat">' +
      '        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '          <polyline points="3 6 5 6 21 6"></polyline>' +
      '          <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"></path>' +
      '          <path d="M10 11v6"></path><path d="M14 11v6"></path>' +
      '          <path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"></path>' +
      "        </svg>" +
      "      </button>" +
      '      <button type="button" class="ag-close" id="ag-close" aria-label="Close chat">&times;</button>' +
      "    </div>" +
      "  </div>" +
      '  <div class="ag-auth-bar" id="ag-auth-bar">' +
      '    <div class="ag-auth-info">' +
      '      <span class="ag-role-badge" id="ag-role-badge">Visitor</span>' +
      '      <span class="ag-auth-name" id="ag-auth-name">Anonymous</span>' +
      "    </div>" +
      '    <button type="button" class="ag-auth-btn" id="ag-auth-btn">Employee Sign In</button>' +
      "  </div>" +
      '  <div class="ag-login-panel" id="ag-login-panel">' +
      '    <p class="ag-login-heading" id="ag-login-heading">Employee Sign In</p>' +
      '    <p class="ag-login-sub" id="ag-login-sub">Sign in with your company account for role-based access.</p>' +
      '    <div class="ag-login-error" id="ag-login-error"></div>' +
      '    <form class="ag-login-form" id="ag-login-form">' +
      '      <input class="ag-input" id="ag-login-email" type="email" placeholder="Work email" required autocomplete="email" />' +
      '      <input class="ag-input" id="ag-login-password" type="password" placeholder="Password" required autocomplete="current-password" />' +
      '      <div class="ag-login-actions">' +
      '        <button type="submit" class="ag-btn-primary" id="ag-login-submit">Sign In</button>' +
      '        <button type="button" class="ag-btn-secondary" id="ag-login-cancel">Cancel</button>' +
      "      </div>" +
      "    </form>" +
      '    <div class="ag-divider" id="ag-google-divider" style="display:none;"><span>or</span></div>' +
      '    <div class="ag-google-wrap" id="ag-google-wrap" style="display:none;"></div>' +
      "  </div>" +
      '  <div class="ag-messages" id="ag-messages"></div>' +
      '  <form class="ag-composer" id="ag-composer">' +
      '    <input type="text" id="ag-input" placeholder="Ask a question..." autocomplete="off" />' +
      '    <button type="submit" id="ag-send">Send</button>' +
      "  </form>" +
      "</div>";

    shadow.appendChild(container);
    document.body.appendChild(host);

    var launcher = shadow.getElementById("ag-launcher");
    var drawer = shadow.getElementById("ag-drawer");
    var clearBtn = shadow.getElementById("ag-clear");
    var closeBtn = shadow.getElementById("ag-close");
    var authBar = shadow.getElementById("ag-auth-bar");
    var roleBadge = shadow.getElementById("ag-role-badge");
    var authNameEl = shadow.getElementById("ag-auth-name");
    var authBtn = shadow.getElementById("ag-auth-btn");
    var loginPanel = shadow.getElementById("ag-login-panel");
    var loginHeading = shadow.getElementById("ag-login-heading");
    var loginSub = shadow.getElementById("ag-login-sub");
    var loginError = shadow.getElementById("ag-login-error");
    var loginForm = shadow.getElementById("ag-login-form");
    var loginEmail = shadow.getElementById("ag-login-email");
    var loginPassword = shadow.getElementById("ag-login-password");
    var loginSubmit = shadow.getElementById("ag-login-submit");
    var loginCancel = shadow.getElementById("ag-login-cancel");
    var googleDivider = shadow.getElementById("ag-google-divider");
    var googleWrap = shadow.getElementById("ag-google-wrap");
    var messagesEl = shadow.getElementById("ag-messages");
    var composer = shadow.getElementById("ag-composer");
    var chatInput = shadow.getElementById("ag-input");
    var sendBtn = shadow.getElementById("ag-send");

    var authState = authMode === "PUBLIC" ? null : loadStoredAuth();
    var visitorToken = getOrCreateVisitorToken();
    var sessionId = loadStoredSessionId();
    var loginOpen = false;
    var sending = false;
    var googleRendered = false;
    var activeStreamController = null;

    function abortActiveStream() {
      if (activeStreamController) {
        try {
          activeStreamController.abort();
        } catch (_) {}
        activeStreamController = null;
      }
      sending = false;
      chatInput.disabled = false;
      sendBtn.disabled = false;
    }

    function showLoginError(msg) {
      if (!msg) {
        loginError.textContent = "";
        loginError.classList.remove("show");
        return;
      }
      loginError.textContent = msg;
      loginError.classList.add("show");
    }

    function appendMessage(kind, text, sources) {
      var div = document.createElement("div");
      div.className = "ag-msg " + kind;
      if (kind === "user") {
        div.textContent = text;
      } else {
        var html = "<div>" + formatReplyHtml(text) + "</div>";
        if (Array.isArray(sources) && sources.length > 0) {
          html += '<div class="ag-sources">';
          for (var i = 0; i < sources.length; i++) {
            var s = sources[i];
            var label = escapeHtml(s.fileName || "Document");
            if (s.pageNumber != null) {
              label += " &middot; p. " + escapeHtml(s.pageNumber);
            }
            html += '<span class="ag-source-pill">' + label + "</span>";
          }
          html += "</div>";
        }
        div.innerHTML = html;
      }
      messagesEl.appendChild(div);
      messagesEl.scrollTop = messagesEl.scrollHeight;
      return div;
    }

    function appendTyping() {
      var div = document.createElement("div");
      div.className = "ag-msg bot";
      div.innerHTML = '<div class="ag-typing" aria-label="Thinking"><span></span><span></span><span></span></div>';
      messagesEl.appendChild(div);
      messagesEl.scrollTop = messagesEl.scrollHeight;
      return div;
    }

    function resetMessages() {
      messagesEl.innerHTML = "";
      if (authState) {
        appendMessage("bot", "Hi **" + authState.name + "**! Ask me anything from your accessible company documents.");
      } else if (authMode === "PUBLIC" || authMode === "HYBRID") {
        appendMessage("bot", "Hi! I'm **" + agentName + "**. Ask me anything!");
      }
    }

    function ensureGoogleButton() {
      if (!googleClientId || googleRendered) return;
      googleDivider.style.display = "flex";
      googleWrap.style.display = "flex";

      function initGsi() {
        if (googleRendered || !window.google || !window.google.accounts || !window.google.accounts.id) {
          return;
        }
        googleRendered = true;
        window.google.accounts.id.initialize({
          client_id: googleClientId,
          callback: handleGoogleCredential
        });
        window.google.accounts.id.renderButton(googleWrap, {
          theme: "outline",
          size: "large",
          width: 300,
          text: "signin_with"
        });
      }

      if (window.google && window.google.accounts && window.google.accounts.id) {
        initGsi();
        return;
      }

      var existing = document.querySelector('script[src="https://accounts.google.com/gsi/client"]');
      if (existing) {
        existing.addEventListener("load", initGsi);
        return;
      }

      var gsi = document.createElement("script");
      gsi.src = "https://accounts.google.com/gsi/client";
      gsi.async = true;
      gsi.defer = true;
      gsi.addEventListener("load", initGsi);
      document.head.appendChild(gsi);
    }

    function renderUI() {
      clearBtn.style.display = authMode === "EMPLOYEE_ONLY" && !authState ? "none" : "inline-flex";

      if (authMode === "PUBLIC") {
        authBar.classList.remove("visible");
        loginPanel.classList.remove("open", "full");
        messagesEl.classList.remove("hidden");
        composer.classList.remove("hidden");
        return;
      }

      authBar.classList.add("visible");

      if (authState) {
        roleBadge.textContent = authState.role;
        roleBadge.classList.add("signed-in");
        authNameEl.textContent = authState.name || authState.email;
        authBtn.textContent = "Sign Out";
        loginOpen = false;
        loginPanel.classList.remove("open", "full");
        messagesEl.classList.remove("hidden");
        composer.classList.remove("hidden");
      } else if (authMode === "EMPLOYEE_ONLY") {
        roleBadge.textContent = "Locked";
        roleBadge.classList.remove("signed-in");
        authNameEl.textContent = "Sign in required";
        authBtn.textContent = "Sign In";
        loginHeading.textContent = "Employee Sign In Required";
        loginSub.textContent = "Sign in with your company account to chat with " + agentName + ".";
        loginCancel.style.display = "none";
        loginPanel.classList.add("open", "full");
        messagesEl.classList.add("hidden");
        composer.classList.add("hidden");
        ensureGoogleButton();
      } else {
        // HYBRID
        roleBadge.textContent = "Visitor";
        roleBadge.classList.remove("signed-in");
        authNameEl.textContent = "Public docs";
        authBtn.textContent = loginOpen ? "Close" : "Employee Sign In";
        loginHeading.textContent = "Employee Sign In";
        loginSub.textContent = "Sign in to access internal or department-restricted documents.";
        loginCancel.style.display = "inline-block";
        loginPanel.classList.remove("full");
        if (loginOpen) {
          loginPanel.classList.add("open");
          ensureGoogleButton();
        } else {
          loginPanel.classList.remove("open");
        }
        messagesEl.classList.remove("hidden");
        composer.classList.remove("hidden");
      }
    }

    function buildAuthHeaders(includeContentType) {
      var headers = { Accept: "application/json", "X-Agentra-Visitor-Token": visitorToken };
      if (includeContentType) {
        headers["Content-Type"] = "application/json";
      }
      if (authState && authState.token) {
        headers.Authorization = "Bearer " + authState.token;
      }
      return headers;
    }

    function clearSessionState() {
      sessionId = null;
      clearStoredSessionId();
    }

    function completeAuth(data) {
      abortActiveStream();
      var user = data.user || {};
      authState = {
        token: data.accessToken,
        email: user.email || "",
        name: user.name || user.email || "User",
        role: user.role || "EMPLOYEE"
      };
      saveStoredAuth(authState);
      clearSessionState();
      loginPassword.value = "";
      showLoginError("");
      loginOpen = false;
      renderUI();
      resetMessages();
      chatInput.focus();
    }

    function rateLimitNotice(res, data, prefix) {
      var retryHeader = res.headers && res.headers.get ? res.headers.get("Retry-After") : null;
      var waitSeconds = retryHeader
        ? parseInt(retryHeader, 10)
        : data && data.retryAfterSeconds
          ? data.retryAfterSeconds
          : 0;
      if (waitSeconds && waitSeconds > 0) {
        return prefix + " Please wait " + waitSeconds + " seconds and try again.";
      }
      return (data && data.message) || prefix + " Please wait a few seconds and try again.";
    }

    function handleGoogleCredential(response) {
      if (!response || !response.credential) return;
      showLoginError("");
      loginSubmit.disabled = true;

      fetch(apiBase + "/api/widget/" + encodeURIComponent(embedKey) + "/auth/oauth/google", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ idToken: response.credential })
      })
        .then(function (res) {
          return res
            .json()
            .catch(function () {
              return {};
            })
            .then(function (data) {
              if (res.status === 429) {
                throw new Error(rateLimitNotice(res, data, "Too many sign-in attempts."));
              }
              if (!res.ok) throw new Error(data.message || "Google sign-in failed (" + res.status + ").");
              return data;
            });
        })
        .then(completeAuth)
        .catch(function (err) {
          showLoginError(err.message || "Google sign-in failed.");
        })
        .finally(function () {
          loginSubmit.disabled = false;
        });
    }

    launcher.addEventListener("click", function () {
      var willOpen = !drawer.classList.contains("open");
      drawer.classList.toggle("open");
      if (willOpen) {
        if (authMode === "EMPLOYEE_ONLY" && !authState) {
          loginEmail.focus();
        } else {
          chatInput.focus();
        }
      }
    });

    closeBtn.addEventListener("click", function () {
      drawer.classList.remove("open");
    });

    clearBtn.addEventListener("click", function () {
      abortActiveStream();
      var activeSessionId = sessionId;
      clearSessionState();
      resetMessages();

      if (activeSessionId) {
        fetch(
          apiBase +
            "/api/widget/" +
            encodeURIComponent(embedKey) +
            "/sessions/" +
            encodeURIComponent(activeSessionId),
          {
            method: "DELETE",
            headers: buildAuthHeaders(false)
          }
        ).catch(function () {});
      }
    });

    authBtn.addEventListener("click", function () {
      if (authState) {
        abortActiveStream();
        authState = null;
        clearStoredAuth();
        clearSessionState();
        loginOpen = authMode === "EMPLOYEE_ONLY";
        renderUI();
        resetMessages();
        return;
      }
      if (authMode === "EMPLOYEE_ONLY") {
        loginEmail.focus();
        return;
      }
      showLoginError("");
      loginOpen = !loginOpen;
      renderUI();
      if (loginOpen) loginEmail.focus();
    });

    loginCancel.addEventListener("click", function () {
      showLoginError("");
      loginOpen = false;
      renderUI();
    });

    loginForm.addEventListener("submit", function (e) {
      e.preventDefault();
      if (loginSubmit.disabled) return;
      showLoginError("");
      loginSubmit.disabled = true;
      loginSubmit.textContent = "Signing In...";

      fetch(apiBase + "/api/widget/" + encodeURIComponent(embedKey) + "/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({
          email: loginEmail.value.trim(),
          password: loginPassword.value
        })
      })
        .then(function (res) {
          return res
            .json()
            .catch(function () {
              return {};
            })
            .then(function (data) {
              if (res.status === 429) {
                throw new Error(rateLimitNotice(res, data, "Too many sign-in attempts."));
              }
              if (!res.ok) throw new Error(data.message || "Sign-in failed (" + res.status + ").");
              return data;
            });
        })
        .then(completeAuth)
        .catch(function (err) {
          showLoginError(err.message || "Sign-in failed.");
        })
        .finally(function () {
          loginSubmit.disabled = false;
          loginSubmit.textContent = "Sign In";
        });
    });

    function createStreamingBotBubble() {
      var div = document.createElement("div");
      div.className = "ag-msg bot";
      var statusEl = document.createElement("div");
      statusEl.className = "ag-stream-status";
      statusEl.textContent = "Thinking...";
      var bodyEl = document.createElement("div");
      var sourcesEl = document.createElement("div");
      sourcesEl.className = "ag-sources";
      sourcesEl.style.display = "none";

      div.appendChild(statusEl);
      div.appendChild(bodyEl);
      div.appendChild(sourcesEl);
      messagesEl.appendChild(div);
      messagesEl.scrollTop = messagesEl.scrollHeight;

      return {
        root: div,
        statusEl: statusEl,
        bodyEl: bodyEl,
        sourcesEl: sourcesEl
      };
    }

    function renderBubbleSources(sourcesEl, sources) {
      if (!Array.isArray(sources) || sources.length === 0) return;
      var html = "";
      for (var i = 0; i < sources.length; i++) {
        var s = sources[i];
        var label = escapeHtml(s.fileName || "Document");
        if (s.pageNumber != null) {
          label += " &middot; p. " + escapeHtml(s.pageNumber);
        }
        html += '<span class="ag-source-pill">' + label + "</span>";
      }
      sourcesEl.innerHTML = html;
      sourcesEl.style.display = "flex";
    }

    function parseSseFrame(frameText) {
      var eventName = "message";
      var dataLines = [];
      var lines = frameText.split(/\r?\n/);
      for (var i = 0; i < lines.length; i++) {
        var line = lines[i];
        if (!line || line.charAt(0) === ":") continue;
        if (line.indexOf("event:") === 0) {
          eventName = line.slice(6).trim();
        } else if (line.indexOf("data:") === 0) {
          dataLines.push(line.slice(5).trim());
        }
      }
      if (dataLines.length === 0) return null;
      var rawData = dataLines.join("\n");
      var parsed = {};
      try {
        parsed = JSON.parse(rawData);
      } catch (_) {
        parsed = { message: rawData };
      }
      return { event: eventName, data: parsed };
    }

    composer.addEventListener("submit", function (e) {
      e.preventDefault();
      if (sending) return;
      var text = chatInput.value.trim();
      if (!text) return;
      if (authMode === "EMPLOYEE_ONLY" && !authState) return;

      appendMessage("user", text);
      chatInput.value = "";
      sending = true;
      chatInput.disabled = true;
      sendBtn.disabled = true;

      var controller = typeof AbortController !== "undefined" ? new AbortController() : null;
      activeStreamController = controller;

      var bubble = createStreamingBotBubble();
      var rawReply = "";
      var headers = buildAuthHeaders(true);
      headers.Accept = "text/event-stream";

      var payload = {
        message: text,
        visitorToken: visitorToken
      };
      if (sessionId) {
        payload.sessionId = sessionId;
      }

      fetch(apiBase + "/api/widget/" + encodeURIComponent(embedKey) + "/chat/stream", {
        method: "POST",
        headers: headers,
        body: JSON.stringify(payload),
        signal: controller ? controller.signal : undefined
      })
        .then(function (res) {
          if (!res.ok) {
            return res
              .json()
              .catch(function () {
                return {};
              })
              .then(function (data) {
                bubble.root.remove();
                if (res.status === 429) {
                  appendMessage(
                    "error",
                    rateLimitNotice(res, data, "You're sending messages too fast.")
                  );
                  return;
                }
                if (res.status === 401 && authState) {
                  authState = null;
                  clearStoredAuth();
                  clearSessionState();
                  loginOpen = true;
                  renderUI();
                  resetMessages();
                  showLoginError("Your session expired. Please sign in again.");
                  return;
                }
                if (res.status === 404 && sessionId) {
                  clearSessionState();
                }
                appendMessage("error", data.message || "Request failed (" + res.status + ").");
              });
          }

          if (!res.body || typeof res.body.getReader !== "function") {
            throw new Error("Streaming is not supported by this browser.");
          }

          var reader = res.body.getReader();
          var decoder = new TextDecoder("utf-8");
          var buffer = "";

          function handleFrame(frame) {
            if (!frame) return;
            if (frame.event === "status") {
              bubble.statusEl.style.display = "block";
              bubble.statusEl.textContent = (frame.data && frame.data.message) || "Working...";
              messagesEl.scrollTop = messagesEl.scrollHeight;
            } else if (frame.event === "token") {
              var delta = (frame.data && frame.data.text) || "";
              if (delta) {
                bubble.statusEl.style.display = "none";
                rawReply += delta;
                bubble.bodyEl.innerHTML = formatReplyHtml(rawReply);
                messagesEl.scrollTop = messagesEl.scrollHeight;
              }
            } else if (frame.event === "done") {
              bubble.statusEl.style.display = "none";
              if (frame.data && frame.data.sessionId) {
                sessionId = String(frame.data.sessionId);
                saveStoredSessionId(sessionId);
              }
              renderBubbleSources(bubble.sourcesEl, (frame.data && frame.data.sources) || []);
              messagesEl.scrollTop = messagesEl.scrollHeight;
            } else if (frame.event === "error") {
              bubble.statusEl.style.display = "none";
              bubble.root.className = "ag-msg error";
              bubble.bodyEl.textContent =
                (frame.data && frame.data.message) || "Unable to complete response.";
              messagesEl.scrollTop = messagesEl.scrollHeight;
            }
          }

          function readNext() {
            return reader.read().then(function (chunk) {
              if (chunk.done) {
                buffer += decoder.decode();
                var trailing = buffer.trim();
                if (trailing) {
                  handleFrame(parseSseFrame(trailing));
                }
                return;
              }
              buffer += decoder.decode(chunk.value, { stream: true });
              var parts = buffer.split(/\r?\n\r?\n/);
              buffer = parts.pop() || "";
              for (var i = 0; i < parts.length; i++) {
                if (parts[i].trim()) {
                  handleFrame(parseSseFrame(parts[i]));
                }
              }
              return readNext();
            });
          }

          return readNext();
        })
        .catch(function (err) {
          if (err && err.name === "AbortError") {
            bubble.root.remove();
            return;
          }
          bubble.root.remove();
          appendMessage("error", "Network error: " + (err && err.message ? err.message : "Could not reach Agentra."));
        })
        .finally(function () {
          if (activeStreamController === controller) {
            activeStreamController = null;
          }
          sending = false;
          chatInput.disabled = false;
          sendBtn.disabled = false;
          chatInput.focus();
        });
    });

    function restoreSessionHistory() {
      if (!sessionId) return;
      if (authMode === "EMPLOYEE_ONLY" && !authState) return;

      fetch(
        apiBase +
          "/api/widget/" +
          encodeURIComponent(embedKey) +
          "/sessions/" +
          encodeURIComponent(sessionId) +
          "/messages",
        {
          method: "GET",
          headers: buildAuthHeaders(false)
        }
      )
        .then(function (res) {
          if (res.status === 404 || res.status === 403) {
            clearSessionState();
            return null;
          }
          if (res.status === 401 && authState) {
            authState = null;
            clearStoredAuth();
            clearSessionState();
            renderUI();
            resetMessages();
            return null;
          }
          if (!res.ok) return null;
          return res.json();
        })
        .then(function (messages) {
          if (!Array.isArray(messages) || messages.length === 0) return;
          messagesEl.innerHTML = "";
          for (var i = 0; i < messages.length; i++) {
            var msg = messages[i];
            var kind = String(msg.role || "").toUpperCase() === "USER" ? "user" : "bot";
            appendMessage(kind, msg.content || "", kind === "bot" ? msg.sources || [] : []);
          }
        })
        .catch(function () {});
    }

    renderUI();
    resetMessages();
    restoreSessionHistory();
  }

  onBodyReady(function () {
    fetchConfig()
      .then(function (config) {
        if (!config || !config.active) {
          console.warn("[Agentra] Widget is inactive and will not be mounted.");
          return;
        }
        mountWidget(config);
      })
      .catch(function (err) {
        console.warn("[Agentra] Widget failed to initialize:", err && err.message ? err.message : err);
      });
  });
})();
