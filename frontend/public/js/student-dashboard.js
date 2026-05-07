protectPage();
checkRole(['student']);

let dashData = null;

async function loadDashboard() {
    try {
        const res = await authenticatedFetch(`${API_URL}/student/dashboard`);
        if (!res) return;
        dashData = await res.json();
        if (!dashData.success) return showNotification('Failed to load dashboard', 'error');
        renderDashboard(dashData);
        loadResources();
        loadLeaderboard();
        loadMySubmissions();
    } catch (e) {
        console.error('Dashboard error:', e);
        showNotification('Failed to connect to server', 'error');
    }
}

function renderDashboard(data) {
    const user = getUser();
    document.getElementById('studentName').textContent = data.student.name || user?.name || 'Student';

    document.getElementById('totalSubjects').textContent = data.subjects.length;
    document.getElementById('overallAttendance').textContent = data.overallAttendance + '%';
    document.getElementById('totalPoints').textContent = data.student.points;
    document.getElementById('totalBadges').textContent = data.student.badges.length;

    // Color overall attendance
    const ovEl = document.getElementById('overallAttendance');
    if (ovEl) ovEl.className = data.overallAttendance < 75 ? 'text-error' : 'text-success';

    // Attendance overview
    const attDiv = document.getElementById('attendanceOverview');
    if (data.subjects.length === 0) {
        attDiv.innerHTML = '<div class="empty-state"><span class="empty-state-icon">📊</span><p>No subjects assigned yet</p></div>';
    } else {
        attDiv.innerHTML = data.subjects.map(s => `
            <div class="attendance-item">
                <div style="min-width:160px">
                    <strong>${s.name}</strong>
                    <div class="text-secondary" style="font-size:12px;margin-top:2px">${s.presentCount}/${s.totalClasses} classes</div>
                </div>
                <div class="attendance-progress">
                    <div class="progress-bar">
                        <div class="progress-fill ${s.attendancePercentage < 75 ? 'low' : ''}" style="width:${s.attendancePercentage}%"></div>
                    </div>
                </div>
                <div class="attendance-pct ${s.attendancePercentage < 75 ? 'text-error' : 'text-success'}">
                    ${s.attendancePercentage}%
                </div>
            </div>
        `).join('');
    }

    // Low attendance alert
    const alertDiv = document.getElementById('lowAttendanceAlert');
    if (data.lowAttendanceSubjects.length > 0) {
        alertDiv.style.display = 'block';
        document.getElementById('lowAttendanceList').innerHTML =
            data.lowAttendanceSubjects.map(s => `<p>• <strong>${s.name}</strong>: ${s.attendancePercentage}% (need ${Math.ceil((0.75 * s.totalClasses - s.presentCount))} more classes)</p>`).join('');
    }

    // Notices
    const noticesDiv = document.getElementById('noticesList');
    if (!data.notices.length) {
        noticesDiv.innerHTML = '<div class="empty-state"><span class="empty-state-icon">📢</span><p>No notices yet</p></div>';
    } else {
        noticesDiv.innerHTML = data.notices.map(n => `
            <div class="notice-item">
                <div class="notice-header">
                    <h4>${n.title}</h4>
                    <span class="notice-date">${formatDateShort(n.created_at)}</span>
                </div>
                <p class="notice-content">${n.content}</p>
                <div class="notice-meta">Posted by: ${n.posted_by_name || 'Admin'} ${n.course ? `• ${n.course}${n.branch ? ` - ${n.branch}` : ''}` : ''}</div>
            </div>
        `).join('');
    }

    // Deadlines
    const dlDiv = document.getElementById('deadlinesList');
    if (!data.upcomingDeadlines.length) {
        dlDiv.innerHTML = '<div class="empty-state"><span class="empty-state-icon">📅</span><p>No upcoming deadlines</p></div>';
    } else {
        dlDiv.innerHTML = data.upcomingDeadlines.map(d => {
            const due = new Date(d.deadline);
            const now = new Date();
            const diff = Math.ceil((due - now) / (1000 * 60 * 60 * 24));
            const urgency = diff <= 1 ? 'text-error' : diff <= 3 ? 'text-warning' : 'text-success';
            return `
                <div class="notice-item">
                    <div class="notice-header">
                        <h4>${d.title}</h4>
                        <span class="notice-date ${urgency}">${diff <= 0 ? 'Today!' : `${diff}d left`}</span>
                    </div>
                    <p class="notice-content"><strong>Subject:</strong> ${d.subject_name}</p>
                    <p class="notice-content"><strong>Due:</strong> ${formatDateTime(d.deadline)}</p>
                </div>
            `;
        }).join('');
    }

    // Timetable
    renderTimetable(data.timetable, 'timetableView');

    // Subject dropdown for assignment
    const sel = document.getElementById('assignmentSubject');
    sel.innerHTML = '<option value="">-- Select Subject --</option>' +
        data.subjects.map(s => `<option value="${s.id}">${s.name}</option>`).join('');
}

function renderTimetable(timetable, containerId) {
    const days = ['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
    const byDay = {};
    days.forEach(d => byDay[d] = []);
    timetable.forEach(slot => { if (byDay[slot.day]) byDay[slot.day].push(slot); });

    document.getElementById(containerId).innerHTML = days.map(day => `
        <div class="timetable-day">
            <h4>${day}</h4>
            ${byDay[day].length ? byDay[day].map(slot => `
                <div class="timetable-slot">
                    <strong>${slot.time_slot}</strong> — ${slot.subject_name || 'Free'}
                    ${slot.faculty_name ? `<br><span class="text-secondary" style="font-size:12px">👤 ${slot.faculty_name}</span>` : ''}
                    ${slot.room ? `<span class="text-secondary" style="font-size:12px"> • 🚪 ${slot.room}</span>` : ''}
                </div>
            `).join('') : '<p class="text-secondary" style="font-size:13px;padding:8px 0">No classes</p>'}
        </div>
    `).join('');
}

async function loadResources() {
    const search = document.getElementById('resourceSearch')?.value || '';
    try {
        const res = await authenticatedFetch(`${API_URL}/student/resources?search=${encodeURIComponent(search)}`);
        if (!res) return;
        const data = await res.json();
        const div = document.getElementById('resourcesList');
        if (!data.success || !data.resources.length) {
            div.innerHTML = '<div class="empty-state"><span class="empty-state-icon">📚</span><p>No resources available</p></div>';
            return;
        }
        div.innerHTML = data.resources.map(r => `
            <div class="resource-item">
                <div class="resource-info">
                    <h4>${r.title}</h4>
                    <p>${r.description || ''}</p>
                    <p style="font-size:12px;color:var(--text-secondary);margin-top:4px">
                        ${r.uploaded_by_name || 'Faculty'} • ${formatDateShort(r.created_at)}
                        ${r.course ? `• ${r.course}${r.branch ? ` - ${r.branch}` : ''}` : ''}
                    </p>
                </div>
                <div class="resource-actions">
                    <a href="http://localhost:5000${r.file_path}" download="${r.file_name || r.title}" target="_blank">⬇ Download</a>
                </div>
            </div>
        `).join('');
    } catch (e) { console.error('loadResources error:', e); }
}

async function loadLeaderboard() {
    try {
        const res = await authenticatedFetch(`${API_URL}/student/leaderboard`);
        if (!res) return;
        const data = await res.json();
        const div = document.getElementById('leaderboardList');
        if (!data.success || !data.leaderboard.length) {
            div.innerHTML = '<div class="empty-state"><span class="empty-state-icon">🏆</span><p>No data yet</p></div>';
            return;
        }
        const medals = ['🥇','🥇','🥈','🥉'];
        const rankClass = (i) => i === 0 ? 'gold' : i === 1 ? 'silver' : i === 2 ? 'bronze' : '';
        div.innerHTML = data.leaderboard.map((s, i) => `
            <div class="leaderboard-item">
                <span class="leaderboard-rank ${rankClass(i)}">${medals[i] || '#' + (i+1)}</span>
                <span class="leaderboard-name">${s.name}</span>
                <span class="leaderboard-points">⭐ ${s.points}</span>
            </div>
        `).join('');
    } catch (e) { console.error('loadLeaderboard error:', e); }
}

// Load faculty for selected subject
async function loadFacultyForSubject() {
    const subjectId = document.getElementById('assignmentSubject').value;
    const facultyGroup = document.getElementById('facultyDropdownGroup');
    const facultySelect = document.getElementById('assignmentFaculty');

    if (!subjectId) {
        facultyGroup.style.display = 'none';
        facultySelect.innerHTML = '<option value="">-- Select Faculty --</option>';
        return;
    }

    try {
        const res = await authenticatedFetch(`${API_URL}/student/subjects/${subjectId}/faculty`);
        if (!res) return;
        const data = await res.json();

        if (!data.faculty || data.faculty.length === 0) {
            facultyGroup.style.display = 'none';
            facultySelect.innerHTML = '<option value="">No faculty assigned</option>';
            return;
        }

        if (data.faculty.length === 1) {
            // Only one faculty - auto-select, no need to show dropdown
            facultySelect.innerHTML = `<option value="${data.faculty[0].id}">${data.faculty[0].name}</option>`;
            facultyGroup.style.display = 'none'; // hidden but value is set
        } else {
            // Multiple faculty - show dropdown so student can choose
            facultySelect.innerHTML = '<option value="">-- Select Faculty --</option>' +
                data.faculty.map(f => `<option value="${f.id}">${f.name} (${f.faculty_id})</option>`).join('');
            facultyGroup.style.display = 'block';
        }
    } catch (e) {
        console.error('loadFacultyForSubject error:', e);
    }
}

// Load student's own submissions
async function loadMySubmissions() {
    const div = document.getElementById('mySubmissionsList');
    if (!div) return;
    try {
        const res = await authenticatedFetch(`${API_URL}/student/assignments`);
        if (!res) return;
        const data = await res.json();
        if (!data.success || !data.assignments.length) {
            div.innerHTML = '<div class="empty-state"><span class="empty-state-icon">📭</span><p>No submissions yet</p></div>';
            return;
        }
        div.innerHTML = data.assignments.map(a => {
            const statusColor = a.status === 'late' ? 'text-error' : a.status === 'graded' ? 'text-success' : 'text-info';
            const statusLabel = a.status === 'late' ? '⚠️ Late' : a.status === 'graded' ? '✅ Graded' : '📤 Submitted';
            return `
            <div class="notice-item">
                <div class="notice-header">
                    <h4>${a.title}</h4>
                    <span class="${statusColor}" style="font-weight:600;font-size:13px">${statusLabel}</span>
                </div>
                <p class="text-secondary">Subject: ${a.subject_name}${a.faculty_name ? ' • To: ' + a.faculty_name : ''}</p>
                <p class="text-secondary" style="font-size:12px">Submitted: ${formatDateTime(a.submitted_at)}</p>
                ${a.grade ? `<p style="margin-top:6px"><strong>Grade:</strong> ${a.grade}</p>` : ''}
                ${a.feedback ? `<p style="margin-top:4px;font-size:13px"><strong>Feedback:</strong> ${a.feedback}</p>` : ''}
            </div>
        `}).join('');
    } catch (e) {
        console.error('loadMySubmissions error:', e);
    }
}

// Assignment upload
document.getElementById('assignmentUploadForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const subject_id = document.getElementById('assignmentSubject').value;
    const faculty_id = document.getElementById('assignmentFaculty').value;
    const title = document.getElementById('assignmentTitle').value;
    const file = document.getElementById('assignmentFile').files[0];

    if (!subject_id) return showNotification('Please select a subject', 'error');
    if (!faculty_id) return showNotification('Please select a faculty member', 'error');
    if (!file) return showNotification('Please select a file', 'error');

    const formData = new FormData();
    formData.append('subject_id', subject_id);
    formData.append('faculty_id', faculty_id);
    formData.append('title', title);
    formData.append('file', file);

    const btn = e.target.querySelector('button[type="submit"]');
    btn.textContent = 'Uploading...'; btn.disabled = true;

    try {
        const res = await authenticatedFetch(`${API_URL}/student/assignments/upload`, { method: 'POST', body: formData });
        if (!res) return;
        const data = await res.json();
        if (data.success) {
            showNotification(data.message, 'success');
            e.target.reset();
            document.getElementById('facultyDropdownGroup').style.display = 'none';
            loadMySubmissions();
        } else {
            showNotification(data.message || 'Upload failed', 'error');
        }
    } catch (err) {
        showNotification('Upload failed. Check connection.', 'error');
    } finally {
        btn.textContent = 'Upload Assignment'; btn.disabled = false;
    }
});

document.getElementById('resourceSearch')?.addEventListener('input', loadResources);

// Chatbot
document.addEventListener('DOMContentLoaded', () => {
    const toggle = document.getElementById('chatbot-toggle');
    const container = document.getElementById('chatbot-container');
    const close = document.getElementById('chatbot-close');
    const input = document.getElementById('chatbot-input');
    const send = document.getElementById('chatbot-send');
    const msgs = document.getElementById('chatbot-messages');

    const addMsg = (text, cls) => {
        const d = document.createElement('div');
        d.className = cls; d.textContent = text;
        msgs.appendChild(d); msgs.scrollTop = msgs.scrollHeight;
    };

    toggle?.addEventListener('click', () => { container.style.display = 'flex'; toggle.style.display = 'none'; addMsg('Hello! How can I help you today?', 'bot-message'); });
    close?.addEventListener('click', () => { container.style.display = 'none'; toggle.style.display = 'flex'; });

    const sendMsg = () => {
        const msg = input?.value.trim();
        if (!msg) return;
        addMsg(msg, 'user-message');
        input.value = '';

        // Simple keyword-based chatbot responses (no AI)
        const responses = {
            attendance: 'Your attendance is visible on the dashboard. You need 75% to be eligible for exams.',
            deadline: 'Check the Upcoming Deadlines section on your dashboard for all assignment due dates.',
            resource: 'Go to the Resources section to download study materials uploaded by your faculty.',
            timetable: 'Your weekly timetable is displayed on the dashboard.',
            notice: 'All notices from faculty and admin are shown in the Notices section.',
            forum: 'Visit the Forum page to ask questions and help your peers.',
            default: 'Please contact your faculty or admin for assistance. You can also check the dashboard for all information.'
        };
        const key = Object.keys(responses).find(k => msg.toLowerCase().includes(k)) || 'default';
        setTimeout(() => addMsg(responses[key], 'bot-message'), 600);
    };

    send?.addEventListener('click', sendMsg);
    input?.addEventListener('keypress', e => { if (e.key === 'Enter') sendMsg(); });
});

loadDashboard();