'use strict';

const TILE_CONFIG = [
  {
    key: 'items',
    title: 'Items',
    description: 'Sample Items maintenance — replace with your entity',
    href: '/items/index.html',
    roles: ['Admin', 'TemplateUser'],
  },
];

const DEV_ROLE_STORAGE = 'cap.template.launcher.devRole';

const isLocalHost = ['localhost', '127.0.0.1'].includes(window.location.hostname);

function renderTiles(activeRoles) {
  const container = document.getElementById('tiles');
  container.innerHTML = '';

  const visibleTiles = TILE_CONFIG.filter((tile) =>
    tile.roles.some((role) => activeRoles.includes(role)),
  );

  if (visibleTiles.length === 0) {
    container.innerHTML = '<p class="status">No tiles available for current role set.</p>';
    return;
  }

  for (const tile of visibleTiles) {
    const el = document.createElement(tile.disabled ? 'div' : 'a');
    el.className = `tile${tile.disabled ? ' disabled' : ''}`;
    if (!tile.disabled) el.href = tile.href;
    el.innerHTML = `
      <h2 class="tile-title">${tile.title}</h2>
      <p class="tile-desc">${tile.description}</p>
    `;
    container.appendChild(el);
  }
}

function setStatus(message) {
  document.getElementById('status').textContent = message;
}

function showDevPicker() {
  const container = document.getElementById('devPicker');
  container.style.display = 'block';
  container.innerHTML =
    `
    <h2>Dev role fallback</h2>
    <p>Local ` +
    '`authenticationMethod: none`' +
    ` mode detected. Pick a role for launcher filtering only.</p>
    <button data-role="Admin">Admin</button>
    <button data-role="TemplateUser">TemplateUser</button>
    <button class="clear" data-role="">Reset</button>
  `;

  container.querySelectorAll('button').forEach((button) => {
    button.addEventListener('click', () => {
      const role = button.getAttribute('data-role');
      if (role) {
        sessionStorage.setItem(DEV_ROLE_STORAGE, role);
        applyDevRole(role);
      } else {
        sessionStorage.removeItem(DEV_ROLE_STORAGE);
        renderTiles([]);
        setStatus('Select a dev role to show tiles.');
      }
    });
  });

  const existingRole = sessionStorage.getItem(DEV_ROLE_STORAGE);
  if (existingRole) applyDevRole(existingRole);
}

function applyDevRole(role) {
  renderTiles([role]);
  setStatus(`Local fallback role active: ${role}`);
}

async function boot() {
  try {
    const response = await fetch('/odata/v4/template/userContext()', {
      headers: { Accept: 'application/json' },
    });

    if (response.status === 401) {
      if (isLocalHost) {
        renderTiles([]);
        setStatus('User context is unauthorized in local mode.');
        showDevPicker();
        return;
      }
      setStatus('Unauthorized. Please sign in via IAS.');
      return;
    }

    if (!response.ok) {
      setStatus(`Cannot load user context (${response.status}).`);
      return;
    }

    const payload = await response.json();
    const roles = Array.isArray(payload?.roles) ? payload.roles : [];

    renderTiles(roles);
    document.getElementById('status').style.display = 'none';
  } catch (error) {
    setStatus('Error loading user context.');
    if (isLocalHost) showDevPicker();
    console.error(error);
  }
}

// POST + CSRF token as recommended by the approuter docs (logoutMethod: POST in xs-app.json).
async function logout() {
  const tokenResponse = await fetch('/do/logout', { headers: { 'X-CSRF-Token': 'fetch' } });
  const response = await fetch('/do/logout', {
    method: 'POST',
    headers: { 'X-CSRF-Token': tokenResponse.headers.get('X-CSRF-Token') },
  });
  if (!response.ok) throw new Error(`Logout failed (${response.status})`);
  window.location.href = await response.text();
}

if (!isLocalHost) {
  const button = document.getElementById('logout');
  button.hidden = false;
  button.addEventListener('click', () =>
    logout().catch((error) => {
      setStatus('Sign-out failed — please close the browser to end the session.');
      document.getElementById('status').style.display = '';
      console.error(error);
    }),
  );
}

boot();
