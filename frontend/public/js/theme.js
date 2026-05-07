(function() {
    const saved = localStorage.getItem('universe-theme') || 'light';
    document.documentElement.setAttribute('data-theme', saved);

    function updateIcon(theme) {
        const el = document.querySelector('.theme-icon');
        if (el) el.textContent = theme === 'dark' ? '☀️' : '🌙';
    }

    document.addEventListener('DOMContentLoaded', () => {
        updateIcon(saved);
        const btn = document.getElementById('theme-toggle');
        if (btn) {
            btn.addEventListener('click', () => {
                const cur = document.documentElement.getAttribute('data-theme');
                const next = cur === 'dark' ? 'light' : 'dark';
                document.documentElement.setAttribute('data-theme', next);
                localStorage.setItem('universe-theme', next);
                updateIcon(next);
            });
        }
    });
})();