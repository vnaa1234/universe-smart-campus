let notifPollInterval = null;

async function loadNotifications() {
    if (!isAuthenticated()) return;
    try {
        const res = await authenticatedFetch(`${API_URL}/notifications`);
        if (!res) return;
        const data = await res.json();
        if (!data.success) return;

        const unread = data.notifications.filter(n => !n.is_read).length;
        const badge = document.getElementById('notificationBadge');
        if (badge) {
            badge.textContent = unread;
            badge.style.display = unread > 0 ? 'flex' : 'none';
        }

        const list = document.getElementById('notificationList');
        if (list) {
            if (!data.notifications.length) {
                list.innerHTML = '<div class="empty-state"><span class="empty-state-icon">🔔</span><p>No notifications yet</p></div>';
                return;
            }
            list.innerHTML = data.notifications.map(n => `
                <div class="notification-item ${n.is_read ? '' : 'unread'}" onclick="markNotifRead(${n.id}, this)">
                    <p>${escHtml(n.message)}</p>
                    <div class="notif-time">${formatDateTime(n.created_at)}</div>
                </div>
            `).join('');
        }
    } catch (e) { console.error('Notifications error:', e); }
}

async function markNotifRead(id, el) {
    try {
        await authenticatedFetch(`${API_URL}/notifications/${id}/read`, { method: 'PUT' });
        if (el) el.classList.remove('unread');
        loadNotifications();
    } catch (e) {}
}

async function markAllNotifsRead() {
    try {
        await authenticatedFetch(`${API_URL}/notifications/read-all`, { method: 'PUT' });
        loadNotifications();
    } catch (e) {}
}

function toggleNotificationPanel() {
    const panel = document.getElementById('notificationPanel');
    if (!panel) return;
    const isOpen = panel.style.display === 'flex';
    panel.style.display = isOpen ? 'none' : 'flex';
    if (!isOpen) loadNotifications();
}

function closeNotificationPanel() {
    const panel = document.getElementById('notificationPanel');
    if (panel) panel.style.display = 'none';
}

function escHtml(str) {
    return String(str).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

// Close panel on outside click
document.addEventListener('click', (e) => {
    const panel = document.getElementById('notificationPanel');
    const icon = document.getElementById('notificationIcon');
    if (panel && icon && !panel.contains(e.target) && !icon.contains(e.target)) {
        panel.style.display = 'none';
    }
});

// Wire up notification icon
document.addEventListener('DOMContentLoaded', () => {
    const icon = document.getElementById('notificationIcon');
    if (icon) icon.addEventListener('click', toggleNotificationPanel);

    if (isAuthenticated()) {
        loadNotifications();
        notifPollInterval = setInterval(loadNotifications, 30000);
    }
});