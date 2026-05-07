protectPage();
checkRole(['faculty']);

let facultySubjects = [];

async function loadDashboard() {
    try {
        const res = await authenticatedFetch(`${API_URL}/faculty/dashboard`);
        if (!res) return;
        const data = await res.json();
        if (!data.success) return showNotification('Failed to load dashboard', 'error');

        const user = getUser();
        document.getElementById('facultyName').textContent = data.faculty.name || user?.name || 'Professor';
        document.getElementById('totalSubjects').textContent = data.subjects.length;
        document.getElementById('totalStudents').textContent = data.subjects.reduce((s, x) => s + (x.student_count || 0), 0);
        document.getElementById('lowAttendanceCount').textContent = data.lowAttendanceStudents.length;
        document.getElementById('resourceCount').textContent = data.resourceCount || 0;

        facultySubjects = data.subjects;

        // ── Populate ALL subject dropdowns ──
        const subjectOpts = facultySubjects.length
            ? '<option value="">-- Select Subject --</option>' +
              facultySubjects.map(s => `<option value="${s.id}">${s.name} (${s.course}${s.branch ? ' - ' + s.branch : ''})</option>`).join('')
            : '<option value="">No subjects assigned yet</option>';

        ['attendanceSubject', 'deadlineSubject'].forEach(id => {
            const el = document.getElementById(id);
            if (el) el.innerHTML = subjectOpts;
        });

        // Also populate submission filter
        const submFilterEl = document.getElementById('submissionSubjectFilter');
        if (submFilterEl) {
            submFilterEl.innerHTML = '<option value="">All Subjects</option>' +
                facultySubjects.map(s => `<option value="${s.id}">${s.name}</option>`).join('');
        }

        loadSubmissions();

        // ── Subjects list ──
        const subjDiv = document.getElementById('subjectsList');
        if (!facultySubjects.length) {
            subjDiv.innerHTML = `
                <div class="empty-state">
                    <span class="empty-state-icon">📚</span>
                    <p>No subjects assigned yet.</p>
                    <p style="font-size:13px;margin-top:8px;color:var(--text-secondary)">Ask your admin to assign subjects to your account from the Admin Dashboard → Subjects → Assign Faculty.</p>
                </div>`;
        } else {
            subjDiv.innerHTML = facultySubjects.map(s => `
                <div class="notice-item">
                    <div class="notice-header">
                        <h4>${s.name}</h4>
                        <span class="badge-outline">${s.code || s.course}</span>
                    </div>
                    <p class="text-secondary">Course: ${s.course}${s.branch ? ' – ' + s.branch : ''} • ${s.student_count || 0} students • ${s.credits || 3} credits</p>
                </div>
            `).join('');
        }

        // ── Low attendance ──
        const lowDiv = document.getElementById('lowAttendanceStudents');
        lowDiv.innerHTML = !data.lowAttendanceStudents.length
            ? '<div class="empty-state"><span class="empty-state-icon">✅</span><p>All students have ≥75% attendance</p></div>'
            : data.lowAttendanceStudents.map(s => `
                <div class="notice-item">
                    <div class="notice-header">
                        <h4>${s.name} <span class="text-secondary" style="font-weight:400;font-size:13px">(${s.student_id})</span></h4>
                        <span class="text-error" style="font-weight:700">${s.attendance_percentage}%</span>
                    </div>
                    <p class="text-secondary">Subject: ${s.subject_name} • ${s.course}${s.branch ? ' – ' + s.branch : ''}</p>
                    <div class="progress-bar" style="margin-top:8px">
                        <div class="progress-fill low" style="width:${s.attendance_percentage}%"></div>
                    </div>
                </div>
            `).join('');

        // ── Timetable ──
        renderTimetable(data.timetable);

        // ── Notices ──
        const noticesDiv = document.getElementById('recentNotices');
        noticesDiv.innerHTML = !data.notices.length
            ? '<div class="empty-state"><p>No notices yet</p></div>'
            : data.notices.map(n => `
                <div class="notice-item">
                    <div class="notice-header"><h4>${n.title}</h4><span class="notice-date">${formatDateShort(n.created_at)}</span></div>
                    <p class="notice-content">${n.content}</p>
                </div>
            `).join('');

    } catch (e) {
        console.error('Faculty dashboard error:', e);
        showNotification('Failed to connect to server', 'error');
    }
}

function renderTimetable(timetable) {
    const days = ['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
    const byDay = {};
    days.forEach(d => byDay[d] = []);
    timetable.forEach(s => { if (byDay[s.day]) byDay[s.day].push(s); });

    const hasAnySlot = timetable.length > 0;

    document.getElementById('timetableView').innerHTML = !hasAnySlot
        ? `<div class="empty-state">
               <span class="empty-state-icon">🗓️</span>
               <p>No timetable assigned yet.</p>
               <p style="font-size:13px;margin-top:8px;color:var(--text-secondary)">Admin can set your timetable from Admin Dashboard → Timetable.</p>
           </div>`
        : days.map(day => `
            <div class="timetable-day">
                <h4>${day}</h4>
                ${byDay[day].length ? byDay[day].map(s => `
                    <div class="timetable-slot">
                        <strong>${s.time_slot}</strong> — ${s.subject_name || 'Free'}
                        ${s.room ? `<span class="text-secondary" style="font-size:12px"> • 🚪 ${s.room}</span>` : ''}
                    </div>
                `).join('') : '<p class="text-secondary" style="font-size:13px;padding:8px 0">No classes</p>'}
            </div>
        `).join('');
}

async function loadSubmissions() {
    const subjectId = document.getElementById('submissionSubjectFilter')?.value || '';
    const div = document.getElementById('submissionsList');
    if (!div) return;
    try {
        const res = await authenticatedFetch(`${API_URL}/faculty/submissions${subjectId ? '?subject_id=' + subjectId : ''}`);
        if (!res) return;
        const data = await res.json();
        if (!data.success || !data.submissions.length) {
            div.innerHTML = '<div class="empty-state"><span class="empty-state-icon">📭</span><p>No submissions yet</p></div>';
            return;
        }
        div.innerHTML = data.submissions.map(s => {
            const statusColor = s.status === 'late' ? 'text-error' : s.status === 'graded' ? 'text-success' : 'text-info';
            return `
            <div class="resource-item">
                <div class="resource-info">
                    <h4>${s.title}</h4>
                    <p><strong>Student:</strong> ${s.student_name} (${s.student_roll}) • <strong>Subject:</strong> ${s.subject_name}</p>
                    <p style="font-size:12px;color:var(--text-secondary);margin-top:4px">
                        Submitted: ${formatDateTime(s.submitted_at)}
                        <span class="${statusColor}" style="margin-left:10px;font-weight:600;text-transform:capitalize">● ${s.status}</span>
                    </p>
                </div>
                <div style="flex-shrink:0">
                    <a href="http://localhost:5000${s.file_path}" target="_blank" download="${s.file_name || s.title}" class="btn-secondary btn-sm">⬇ Download</a>
                </div>
            </div>
        `}).join('');
    } catch (e) {
        console.error('loadSubmissions error:', e);
        if (div) div.innerHTML = '<div class="empty-state"><p>Failed to load submissions</p></div>';
    }
}

async function loadStudentsForAttendance() {
    const subjectId = document.getElementById('attendanceSubject').value;
    if (!subjectId) return showNotification('Please select a subject first', 'error');

    const btn = document.querySelector('button[onclick="loadStudentsForAttendance()"]');
    if (btn) { btn.textContent = 'Loading...'; btn.disabled = true; }

    try {
        const res = await authenticatedFetch(`${API_URL}/faculty/students?subject_id=${subjectId}`);
        if (!res) return;
        const data = await res.json();

        if (!data.students || !data.students.length) {
            document.getElementById('studentAttendanceList').innerHTML =
                '<div class="empty-state"><p>No students found for this subject</p></div>';
            document.getElementById('submitAttendanceBtn').style.display = 'none';
            return;
        }

        window._attendanceStudents = data.students.map(s => s.id);

        document.getElementById('studentAttendanceList').innerHTML = `
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px;flex-wrap:wrap;gap:10px">
                <strong style="font-size:15px">${data.students.length} students found</strong>
                <div style="display:flex;gap:8px">
                    <button type="button" class="btn-secondary btn-sm" onclick="markAll('present')">✓ All Present</button>
                    <button type="button" class="btn-secondary btn-sm" onclick="markAll('absent')">✗ All Absent</button>
                </div>
            </div>
            ${data.students.map(s => `
                <div class="attendance-item">
                    <div>
                        <strong>${s.name}</strong>
                        <div class="text-secondary" style="font-size:12px">${s.student_id} • ${s.course}${s.branch ? ' – ' + s.branch : ''}</div>
                    </div>
                    <div class="att-radio-group">
                        <label><input type="radio" name="att_${s.id}" value="present" checked> Present</label>
                        <label style="margin-left:12px"><input type="radio" name="att_${s.id}" value="absent"> Absent</label>
                    </div>
                </div>
            `).join('')}
        `;
        document.getElementById('submitAttendanceBtn').style.display = 'block';
    } catch (e) {
        console.error('loadStudentsForAttendance error:', e);
        showNotification('Failed to load students', 'error');
    } finally {
        if (btn) { btn.textContent = 'Load Students'; btn.disabled = false; }
    }
}

function markAll(status) {
    (window._attendanceStudents || []).forEach(id => {
        const radio = document.querySelector(`input[name="att_${id}"][value="${status}"]`);
        if (radio) radio.checked = true;
    });
}

async function submitAttendance() {
    const subjectId = document.getElementById('attendanceSubject').value;
    const date = document.getElementById('attendanceDate').value;
    if (!subjectId) return showNotification('Please select a subject', 'error');
    if (!date) return showNotification('Please select a date', 'error');
    if (!window._attendanceStudents?.length) return showNotification('Please load students first', 'error');

    const attendance_data = window._attendanceStudents.map(id => ({
        student_id: id,
        status: document.querySelector(`input[name="att_${id}"]:checked`)?.value || 'absent'
    }));

    const btn = document.getElementById('submitAttendanceBtn');
    btn.textContent = 'Submitting...'; btn.disabled = true;

    try {
        const res = await authenticatedFetch(`${API_URL}/faculty/attendance/mark`, {
            method: 'POST',
            body: JSON.stringify({ subject_id: subjectId, date, attendance_data })
        });
        if (!res) return;
        const data = await res.json();
        if (data.success) {
            showNotification('✅ Attendance marked successfully!', 'success');
            document.getElementById('attendanceForm').reset();
            document.getElementById('studentAttendanceList').innerHTML = '';
            btn.style.display = 'none';
            window._attendanceStudents = [];
            document.getElementById('attendanceDate').valueAsDate = new Date();
            loadDashboard();
        } else {
            showNotification(data.message || 'Failed to mark attendance', 'error');
        }
    } catch (e) {
        showNotification('Server error', 'error');
    } finally {
        btn.textContent = 'Submit Attendance'; btn.disabled = false;
    }
}

// ── Post Notice ──
document.getElementById('noticeForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const title = document.getElementById('noticeTitle').value;
    const content = document.getElementById('noticeContent').value;
    const course = document.getElementById('noticeCourse').value;
    const branch = document.getElementById('noticeBranch').value;
    if (!course) return showNotification('Please select a course', 'error');

    const btn = e.target.querySelector('button[type="submit"]');
    btn.textContent = 'Posting...'; btn.disabled = true;
    try {
        const res = await authenticatedFetch(`${API_URL}/faculty/notices`, {
            method: 'POST', body: JSON.stringify({ title, content, course, branch })
        });
        if (!res) return;
        const data = await res.json();
        if (data.success) { showNotification('Notice posted!', 'success'); e.target.reset(); loadDashboard(); }
        else showNotification(data.message, 'error');
    } catch (err) { showNotification('Failed to post notice', 'error'); }
    finally { btn.textContent = 'Post Notice'; btn.disabled = false; }
});

// ── Upload Resource ──
document.getElementById('resourceUploadForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const course = document.getElementById('resourceCourse').value;
    if (!course) return showNotification('Please select a course', 'error');
    const file = document.getElementById('resourceFile').files[0];
    if (!file) return showNotification('Please select a file', 'error');

    const formData = new FormData();
    formData.append('title', document.getElementById('resourceTitle').value);
    formData.append('description', document.getElementById('resourceDescription').value);
    formData.append('course', course);
    formData.append('branch', document.getElementById('resourceBranch').value);
    formData.append('file', file);

    const btn = e.target.querySelector('button[type="submit"]');
    btn.textContent = 'Uploading...'; btn.disabled = true;
    try {
        const res = await authenticatedFetch(`${API_URL}/faculty/resources/upload`, { method: 'POST', body: formData });
        if (!res) return;
        const data = await res.json();
        if (data.success) { showNotification('Resource uploaded!', 'success'); e.target.reset(); loadDashboard(); }
        else showNotification(data.message, 'error');
    } catch (err) { showNotification('Failed to upload', 'error'); }
    finally { btn.textContent = 'Upload Resource'; btn.disabled = false; }
});

// ── Create Assignment Deadline ──
document.getElementById('assignmentDeadlineForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const subject_id = document.getElementById('deadlineSubject').value;
    if (!subject_id) return showNotification('Please select a subject', 'error');
    const title = document.getElementById('deadlineTitle').value;
    const description = document.getElementById('deadlineDescription').value;
    const deadline = document.getElementById('deadlineDate').value;
    if (!deadline) return showNotification('Please set a deadline date', 'error');

    const btn = e.target.querySelector('button[type="submit"]');
    btn.textContent = 'Creating...'; btn.disabled = true;
    try {
        const res = await authenticatedFetch(`${API_URL}/faculty/assignments/create-deadline`, {
            method: 'POST', body: JSON.stringify({ subject_id, title, description, deadline })
        });
        if (!res) return;
        const data = await res.json();
        if (data.success) { showNotification('Assignment deadline created!', 'success'); e.target.reset(); }
        else showNotification(data.message, 'error');
    } catch (err) { showNotification('Failed to create deadline', 'error'); }
    finally { btn.textContent = 'Create Deadline'; btn.disabled = false; }
});

// ── Show/hide branch based on course ──
['noticeCourse', 'resourceCourse'].forEach(id => {
    document.getElementById(id)?.addEventListener('change', function () {
        const grpId = id.replace('Course', 'BranchGroup');
        const brId = id.replace('Course', 'Branch');
        const el = document.getElementById(grpId);
        if (el) el.style.display = this.value === 'BTech' ? 'block' : 'none';
        const brEl = document.getElementById(brId);
        if (brEl && this.value !== 'BTech') brEl.value = '';
    });
});

// Set today's date as default
document.getElementById('attendanceDate').valueAsDate = new Date();

loadDashboard();