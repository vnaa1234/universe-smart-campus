protectPage();
checkRole(['admin']);

async function loadDashboard() {
    try {
        const res = await authenticatedFetch(`${API_URL}/admin/dashboard/stats`);
        if (!res) return;
        const data = await res.json();
        if (!data.success) return showNotification('Failed to load stats', 'error');

        document.getElementById('totalStudents').textContent = data.stats.totalStudents;
        document.getElementById('totalFaculty').textContent = data.stats.totalFaculty;
        document.getElementById('totalNotices').textContent = data.stats.totalNotices;
        document.getElementById('totalResources').textContent = data.stats.totalResources;

        // Low attendance
        document.getElementById('lowAttendanceStudents').innerHTML = !data.lowAttendanceStudents.length
            ? '<div class="empty-state"><span class="empty-state-icon">✅</span><p>No students with low attendance</p></div>'
            : data.lowAttendanceStudents.map(s => `
                <div class="notice-item">
                    <div class="notice-header">
                        <h4>${s.name} <span class="text-secondary" style="font-weight:400;font-size:13px">(${s.student_id})</span></h4>
                        <span class="text-error" style="font-weight:700">${s.attendance_percentage}%</span>
                    </div>
                    <p class="text-secondary">Course: ${s.course}${s.branch ? ' – ' + s.branch : ''}</p>
                    <div class="progress-bar" style="margin-top:8px">
                        <div class="progress-fill low" style="width:${s.attendance_percentage}%"></div>
                    </div>
                </div>
            `).join('');

        // Activity
        document.getElementById('recentActivity').innerHTML = !data.recentActivity.length
            ? '<div class="empty-state"><p>No activity yet</p></div>'
            : data.recentActivity.map(a => `
                <div class="activity-item">
                    <p><strong>${a.name || a.email}</strong>: ${a.action}${a.details ? ' — ' + a.details : ''}</p>
                    <p class="text-secondary">${formatDateTime(a.created_at)}</p>
                </div>
            `).join('');

        loadUsers();
        loadAllNotices();
        loadAllResources();
        loadSubjectsAndFaculty();
    } catch (e) {
        console.error('Admin dashboard error:', e);
        showNotification('Failed to connect to server', 'error');
    }
}

// ── USERS ──
async function loadUsers() {
    const role = document.getElementById('userRoleFilter').value;
    const search = document.getElementById('userSearch').value;
    try {
        const res = await authenticatedFetch(`${API_URL}/admin/users?role=${role}&search=${encodeURIComponent(search)}`);
        if (!res) return;
        const data = await res.json();
        document.getElementById('usersList').innerHTML = !data.users.length
            ? '<div class="empty-state"><p>No users found</p></div>'
            : data.users.map(u => `
                <div class="notice-item">
                    <div class="notice-header">
                        <h4>${u.name || '—'} <span class="badge-outline" style="margin-left:8px">${u.role}</span></h4>
                        <span class="notice-date">${formatDateShort(u.created_at)}</span>
                    </div>
                    <p class="text-secondary">${u.email}</p>
                    <div style="margin-top:10px;display:flex;gap:8px">
                        <button class="btn-secondary btn-sm" onclick="viewUserDetails(${u.id}, '${u.role}')">View Details</button>
                        <button class="btn-danger btn-sm" onclick="deleteUser(${u.id}, '${u.name || u.email}')">Delete</button>
                    </div>
                </div>
            `).join('');
    } catch (e) { console.error('loadUsers error:', e); }
}

async function viewUserDetails(id, role) {
    try {
        const endpoint = role === 'student' ? `/admin/students/${id}` : `/admin/faculty/${id}`;
        const res = await authenticatedFetch(`${API_URL}${endpoint}`);
        if (!res) return;
        const data = await res.json();
        const entity = data.student || data.faculty;
        if (!entity) return;

        let html = `<h2>${entity.name}</h2><p class="text-secondary" style="margin-bottom:16px">${entity.email}</p>`;
        if (role === 'student') {
            html += `
                <p><strong>Student ID:</strong> ${entity.student_id}</p>
                <p><strong>Course:</strong> ${entity.course}${entity.branch ? ' – ' + entity.branch : ''}</p>
                <p><strong>Points:</strong> ${entity.points || 0}</p>
                <p><strong>Registered:</strong> ${formatDate(entity.registered_at)}</p>
            `;
            if (data.attendanceSummary?.length) {
                html += '<h3 style="margin:20px 0 12px">Attendance Summary</h3>';
                html += data.attendanceSummary.map(a => `
                    <div class="attendance-item" style="margin-bottom:8px">
                        <span>${a.subject_name}</span>
                        <div class="progress-bar" style="flex:1;margin:0 16px">
                            <div class="progress-fill ${a.attendance_percentage < 75 ? 'low' : ''}" style="width:${a.attendance_percentage}%"></div>
                        </div>
                        <span class="${a.attendance_percentage < 75 ? 'text-error' : 'text-success'}" style="font-weight:700">${a.attendance_percentage}%</span>
                    </div>
                `).join('');
            }
        } else {
            html += `
                <p><strong>Faculty ID:</strong> ${entity.faculty_id}</p>
                <p><strong>Department:</strong> ${entity.department || 'N/A'}</p>
                <p><strong>Registered:</strong> ${formatDate(entity.registered_at)}</p>
            `;
            if (data.subjects?.length) {
                html += '<h3 style="margin:20px 0 12px">Subjects Teaching</h3>';
                html += data.subjects.map(s => `<p style="margin-bottom:6px">• ${s.name} (${s.course}${s.branch ? ' – ' + s.branch : ''})</p>`).join('');
            }
        }
        document.getElementById('userDetailContent').innerHTML = html;
        document.getElementById('userDetailModal').style.display = 'flex';
    } catch (e) { showNotification('Failed to load details', 'error'); }
}

async function deleteUser(id, name) {
    if (!confirm(`Delete user "${name}"? This cannot be undone.`)) return;
    try {
        const res = await authenticatedFetch(`${API_URL}/admin/users/${id}`, { method: 'DELETE' });
        if (!res) return;
        const data = await res.json();
        if (data.success) { showNotification('User deleted', 'success'); loadUsers(); loadDashboard(); }
        else showNotification(data.message, 'error');
    } catch (e) { showNotification('Failed to delete user', 'error'); }
}

function closeUserDetailModal() { document.getElementById('userDetailModal').style.display = 'none'; }

// ── NOTICES ──
async function loadAllNotices() {
    try {
        const res = await authenticatedFetch(`${API_URL}/admin/notices`);
        if (!res) return;
        const data = await res.json();
        document.getElementById('allNoticesList').innerHTML = !data.notices.length
            ? '<div class="empty-state"><p>No notices yet</p></div>'
            : data.notices.map(n => `
                <div class="notice-item">
                    <div class="notice-header">
                        <h4>${n.title}</h4>
                        <div style="display:flex;align-items:center;gap:10px">
                            <span class="notice-date">${formatDateShort(n.created_at)}</span>
                            <button class="btn-danger btn-sm" onclick="deleteNotice(${n.id})">Delete</button>
                        </div>
                    </div>
                    <p class="notice-content">${n.content}</p>
                    <p class="notice-meta">By: ${n.posted_by_name} ${n.course ? '• ' + n.course + (n.branch ? ' – ' + n.branch : '') : '• All'}</p>
                </div>
            `).join('');
    } catch (e) {}
}

async function deleteNotice(id) {
    if (!confirm('Delete this notice?')) return;
    try {
        const res = await authenticatedFetch(`${API_URL}/admin/notices/${id}`, { method: 'DELETE' });
        if (!res) return;
        const data = await res.json();
        if (data.success) { showNotification('Notice deleted', 'success'); loadAllNotices(); loadDashboard(); }
    } catch (e) { showNotification('Failed', 'error'); }
}

document.getElementById('adminNoticeForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const title = document.getElementById('noticeTitle').value;
    const content = document.getElementById('noticeContent').value;
    const course = document.getElementById('noticeCourse').value;
    const branch = document.getElementById('noticeBranch').value;
    const btn = e.target.querySelector('button[type="submit"]');
    btn.textContent = 'Posting...'; btn.disabled = true;
    try {
        const res = await authenticatedFetch(`${API_URL}/admin/notices`, {
            method: 'POST', body: JSON.stringify({ title, content, course, branch })
        });
        if (!res) return;
        const data = await res.json();
        if (data.success) { showNotification('Notice posted!', 'success'); e.target.reset(); loadAllNotices(); loadDashboard(); }
        else showNotification(data.message, 'error');
    } catch (err) { showNotification('Failed', 'error'); }
    finally { btn.textContent = 'Post Notice'; btn.disabled = false; }
});

// ── RESOURCES ──
async function loadAllResources() {
    try {
        const res = await authenticatedFetch(`${API_URL}/admin/resources`);
        if (!res) return;
        const data = await res.json();
        document.getElementById('allResourcesList').innerHTML = !data.resources.length
            ? '<div class="empty-state"><p>No resources yet</p></div>'
            : data.resources.map(r => `
                <div class="resource-item">
                    <div class="resource-info">
                        <h4>${r.title}</h4>
                        <p>${r.description || ''}</p>
                        <p style="font-size:12px;color:var(--text-secondary)">By ${r.uploaded_by_name} • ${r.course || 'All'} • ${formatDateShort(r.created_at)}</p>
                    </div>
                    <div style="display:flex;gap:8px;flex-shrink:0">
                        <a href="http://localhost:5000${r.file_path}" target="_blank" download class="btn-secondary btn-sm">⬇ Download</a>
                        <button class="btn-danger btn-sm" onclick="deleteResource(${r.id})">Delete</button>
                    </div>
                </div>
            `).join('');
    } catch (e) {}
}

async function deleteResource(id) {
    if (!confirm('Delete this resource?')) return;
    try {
        const res = await authenticatedFetch(`${API_URL}/admin/resources/${id}`, { method: 'DELETE' });
        if (!res) return;
        const data = await res.json();
        if (data.success) { showNotification('Resource deleted', 'success'); loadAllResources(); loadDashboard(); }
    } catch (e) { showNotification('Failed', 'error'); }
}

document.getElementById('adminResourceForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const file = document.getElementById('resourceFile').files[0];
    if (!file) return showNotification('Please select a file', 'error');
    const formData = new FormData();
    formData.append('title', document.getElementById('resourceTitle').value);
    formData.append('description', document.getElementById('resourceDescription').value);
    formData.append('course', document.getElementById('resourceCourse').value);
    formData.append('branch', document.getElementById('resourceBranch').value);
    formData.append('file', file);
    const btn = e.target.querySelector('button[type="submit"]');
    btn.textContent = 'Uploading...'; btn.disabled = true;
    try {
        const res = await authenticatedFetch(`${API_URL}/admin/resources/upload`, { method: 'POST', body: formData });
        if (!res) return;
        const data = await res.json();
        if (data.success) { showNotification('Resource uploaded!', 'success'); e.target.reset(); loadAllResources(); loadDashboard(); }
        else showNotification(data.message, 'error');
    } catch (err) { showNotification('Failed', 'error'); }
    finally { btn.textContent = 'Upload Resource'; btn.disabled = false; }
});

// ── SUBJECTS & FACULTY ──
async function loadSubjectsAndFaculty() {
    try {
        const [subjRes, facRes] = await Promise.all([
            authenticatedFetch(`${API_URL}/admin/subjects`),
            authenticatedFetch(`${API_URL}/admin/all-faculty`)
        ]);
        if (!subjRes || !facRes) return;
        const subjData = await subjRes.json();
        const facData = await facRes.json();

        const subjOpts = '<option value="">-- Select Subject --</option>' +
            (subjData.subjects || []).map(s => `<option value="${s.id}">${s.name} (${s.course}${s.branch ? ' – ' + s.branch : ''})</option>`).join('');
        const facOpts = '<option value="">-- Select Faculty --</option>' +
            (facData.faculty || []).map(f => `<option value="${f.id}">${f.name} (${f.faculty_id})</option>`).join('');

        document.getElementById('assignSubjectId').innerHTML = subjOpts;
        document.getElementById('ttSubject').innerHTML = subjOpts;
        document.getElementById('assignFacultyId').innerHTML = facOpts;
        document.getElementById('ttFaculty').innerHTML = facOpts;
    } catch (e) { console.error('loadSubjectsAndFaculty error:', e); }
}

document.getElementById('subjectForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = document.getElementById('subjectName').value;
    const code = document.getElementById('subjectCode').value;
    const course = document.getElementById('subjectCourse').value;
    const branch = document.getElementById('subjectBranch').value;
    if (!course) return showNotification('Please select a course', 'error');
    const btn = e.target.querySelector('button[type="submit"]');
    btn.textContent = 'Creating...'; btn.disabled = true;
    try {
        const res = await authenticatedFetch(`${API_URL}/admin/subjects`, {
            method: 'POST', body: JSON.stringify({ name, code, course, branch })
        });
        if (!res) return;
        const data = await res.json();
        if (data.success) { showNotification('Subject created!', 'success'); e.target.reset(); loadSubjectsAndFaculty(); }
        else showNotification(data.message, 'error');
    } catch (err) { showNotification('Failed', 'error'); }
    finally { btn.textContent = 'Create Subject'; btn.disabled = false; }
});

document.getElementById('assignFacultyForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const faculty_id = document.getElementById('assignFacultyId').value;
    const subject_id = document.getElementById('assignSubjectId').value;
    if (!faculty_id || !subject_id) return showNotification('Select both faculty and subject', 'error');
    const btn = e.target.querySelector('button[type="submit"]');
    btn.textContent = 'Assigning...'; btn.disabled = true;
    try {
        const res = await authenticatedFetch(`${API_URL}/admin/subjects/assign-faculty`, {
            method: 'POST', body: JSON.stringify({ faculty_id, subject_id })
        });
        if (!res) return;
        const data = await res.json();
        if (data.success) { showNotification('✅ Faculty assigned to subject! They will now see it in their dashboard.', 'success'); e.target.reset(); }
        else showNotification(data.message, 'error');
    } catch (err) { showNotification('Failed', 'error'); }
    finally { btn.textContent = 'Assign Faculty to Subject'; btn.disabled = false; }
});

// ── TIMETABLE ──
document.getElementById('timetableForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const course = document.getElementById('ttCourse').value;
    const branch = document.getElementById('ttBranch').value;
    const day = document.getElementById('ttDay').value;
    const time_slot = document.getElementById('ttTimeSlot').value;
    const subject_id = document.getElementById('ttSubject').value;
    const faculty_id = document.getElementById('ttFaculty').value;
    const room = document.getElementById('ttRoom').value;

    if (!course || !day || !time_slot || !subject_id || !faculty_id) {
        return showNotification('Please fill all required fields (Course, Day, Time, Subject, Faculty)', 'error');
    }

    const btn = e.target.querySelector('button[type="submit"]');
    btn.textContent = 'Adding...'; btn.disabled = true;
    try {
        const res = await authenticatedFetch(`${API_URL}/admin/timetable`, {
            method: 'PUT',
            body: JSON.stringify({
                timetable: [{ course, branch: branch || null, day, time_slot, subject_id, faculty_id, room: room || null }]
            })
        });
        if (!res) return;
        const data = await res.json();
        if (data.success) {
            showNotification('✅ Timetable entry added!', 'success');
            e.target.reset();
            document.getElementById('ttBranchGroup').style.display = 'none';
            // Reload view if same course is selected
            const viewCourse = document.getElementById('viewTtCourse').value;
            if (viewCourse) loadTimetableView();
        } else {
            showNotification(data.message || 'Failed to add entry', 'error');
        }
    } catch (err) { showNotification('Failed to add timetable entry', 'error'); }
    finally { btn.textContent = '➕ Add to Timetable'; btn.disabled = false; }
});

async function loadTimetableView() {
    const course = document.getElementById('viewTtCourse').value;
    const branch = document.getElementById('viewTtBranch').value;
    const div = document.getElementById('timetableView');

    if (!course) {
        div.innerHTML = '<div class="empty-state"><span class="empty-state-icon">🗓️</span><p>Select a course above to view its timetable</p></div>';
        return;
    }

    div.innerHTML = '<div class="loading"><div class="spinner"></div></div>';
    try {
        const res = await authenticatedFetch(`${API_URL}/admin/timetable?course=${course}&branch=${branch}`);
        if (!res) return;
        const data = await res.json();

        if (!data.timetable.length) {
            div.innerHTML = `<div class="empty-state"><span class="empty-state-icon">🗓️</span><p>No timetable entries for ${course}${branch ? ' – ' + branch : ''}. Add entries using the form above.</p></div>`;
            return;
        }

        const days = ['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
        const byDay = {};
        days.forEach(d => byDay[d] = []);
        data.timetable.forEach(t => { if (byDay[t.day]) byDay[t.day].push(t); });

        div.innerHTML = days.filter(d => byDay[d].length > 0).map(day => `
            <div class="timetable-day" style="margin-bottom:12px">
                <h4>${day}</h4>
                ${byDay[day].map(t => `
                    <div class="timetable-slot" style="display:flex;justify-content:space-between;align-items:center">
                        <div>
                            <strong>${t.time_slot}</strong> — ${t.subject_name || '—'}
                            <span class="text-secondary" style="font-size:12px"> • 👤 ${t.faculty_name || '—'}${t.room ? ' • 🚪 ' + t.room : ''}</span>
                        </div>
                        <button class="btn-danger btn-sm" onclick="deleteTimetableEntry(${t.id})">✕</button>
                    </div>
                `).join('')}
            </div>
        `).join('') || '<div class="empty-state"><p>No entries yet</p></div>';
    } catch (e) {
        div.innerHTML = '<div class="empty-state"><p>Failed to load timetable</p></div>';
    }
}

async function deleteTimetableEntry(id) {
    if (!confirm('Delete this timetable entry?')) return;
    try {
        const res = await authenticatedFetch(`${API_URL}/admin/timetable/${id}`, { method: 'DELETE' });
        if (!res) return;
        const data = await res.json();
        if (data.success) { showNotification('Entry deleted', 'success'); loadTimetableView(); }
        else showNotification(data.message, 'error');
    } catch (e) { showNotification('Failed', 'error'); }
}


['noticeCourse', 'resourceCourse', 'subjectCourse', 'ttCourse'].forEach(id => {
    document.getElementById(id)?.addEventListener('change', function () {
        const grpMap = { noticeCourse: 'noticeBranchGroup', resourceCourse: 'resourceBranchGroup', subjectCourse: 'subjectBranchGroup', ttCourse: 'ttBranchGroup' };
        const brMap = { noticeCourse: 'noticeBranch', resourceCourse: 'resourceBranch', subjectCourse: 'subjectBranch', ttCourse: 'ttBranch' };
        const show = this.value === 'BTech';
        const grpEl = document.getElementById(grpMap[id]);
        if (grpEl) grpEl.style.display = show ? 'block' : 'none';
        const brEl = document.getElementById(brMap[id]);
        if (brEl && !show) brEl.value = '';
    });
});

document.getElementById('userRoleFilter')?.addEventListener('change', loadUsers);
document.getElementById('userSearch')?.addEventListener('input', loadUsers);

loadDashboard();