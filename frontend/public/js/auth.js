const API_URL = 'http://localhost:5000/api';

function getToken() { return localStorage.getItem('token'); }
function getUser() {
    const u = localStorage.getItem('user');
    return u ? JSON.parse(u) : null;
}
function isAuthenticated() { return !!getToken(); }

function logout() {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    window.location.href = '/login';
}

async function authenticatedFetch(url, options = {}) {
    const token = getToken();
    if (!token) { window.location.href = '/login'; return null; }

    const headers = { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}`, ...options.headers };
    // Remove Content-Type for FormData
    if (options.body instanceof FormData) delete headers['Content-Type'];

    try {
        const response = await fetch(url, { ...options, headers });
        if (response.status === 401) { logout(); return null; }
        return response;
    } catch (err) {
        console.error('API Error:', err);
        throw err;
    }
}

function protectPage() {
    if (!isAuthenticated()) { window.location.href = '/login'; }
}

function checkRole(allowedRoles) {
    const user = getUser();
    if (!user || !allowedRoles.includes(user.role)) {
        if (user) {
            const redirects = { student: '/student-dashboard', faculty: '/faculty-dashboard', admin: '/admin-dashboard' };
            window.location.href = redirects[user.role] || '/login';
        } else {
            window.location.href = '/login';
        }
    }
}

function formatDate(d) {
    if (!d) return '';
    return new Date(d).toLocaleDateString('en-IN', { year: 'numeric', month: 'long', day: 'numeric' });
}

function formatDateTime(d) {
    if (!d) return '';
    return new Date(d).toLocaleString('en-IN', { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

function formatDateShort(d) {
    if (!d) return '';
    return new Date(d).toLocaleDateString('en-IN', { month: 'short', day: 'numeric', year: 'numeric' });
}

function showNotification(message, type = 'info') {
    // Remove existing notifications
    document.querySelectorAll('.toast-notification').forEach(n => n.remove());

    const colors = { success: '#34c759', error: '#ff3b30', info: '#007aff', warning: '#ff9500' };
    const icons = { success: '✓', error: '✕', info: 'ℹ', warning: '⚠' };

    const el = document.createElement('div');
    el.className = 'toast-notification';
    el.innerHTML = `<span class="toast-icon">${icons[type]}</span><span class="toast-msg">${message}</span><button onclick="this.parentElement.remove()">×</button>`;

    Object.assign(el.style, {
        position: 'fixed', top: '20px', right: '20px',
        background: colors[type] || colors.info,
        color: 'white', padding: '14px 18px', borderRadius: '12px',
        boxShadow: '0 8px 24px rgba(0,0,0,0.18)', zIndex: '99999',
        display: 'flex', alignItems: 'center', gap: '10px', maxWidth: '380px',
        fontSize: '14px', fontWeight: '500', animation: 'toastIn 0.3s ease',
        fontFamily: '-apple-system, BlinkMacSystemFont, sans-serif'
    });
    el.querySelector('button').style.cssText = 'background:none;border:none;color:white;font-size:20px;cursor:pointer;margin-left:8px;line-height:1;opacity:0.8;padding:0;';

    document.body.appendChild(el);
    setTimeout(() => { if (el.parentElement) el.remove(); }, 5000);
}

// Inject toast animation
const toastStyle = document.createElement('style');
toastStyle.textContent = `
@keyframes toastIn { from { transform: translateX(120%); opacity: 0; } to { transform: translateX(0); opacity: 1; } }
@keyframes toastOut { from { transform: translateX(0); opacity: 1; } to { transform: translateX(120%); opacity: 0; } }
.toast-icon { font-size: 16px; font-weight: 700; }
`;
document.head.appendChild(toastStyle);