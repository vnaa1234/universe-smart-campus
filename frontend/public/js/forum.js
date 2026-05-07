protectPage();
checkRole(['student']);

let currentQuestionId = null;

async function loadQuestions() {
    const search = document.getElementById('questionSearch').value;
    try {
        const res = await authenticatedFetch(`${API_URL}/forum/questions?search=${encodeURIComponent(search)}`);
        if (!res) return;
        const data = await res.json();
        const div = document.getElementById('questionsList');
        if (!data.questions.length) {
            div.innerHTML = '<div class="empty-state"><span class="empty-state-icon">💬</span><p>No questions yet. Be the first to ask!</p></div>';
            return;
        }
        div.innerHTML = data.questions.map(q => `
            <div class="notice-item" onclick="viewQuestion(${q.id})" style="cursor:pointer">
                <div class="notice-header">
                    <h4>${q.question.length > 100 ? q.question.slice(0,100) + '...' : q.question}</h4>
                    <span class="badge-outline">${q.answer_count} ans</span>
                </div>
                <p class="notice-meta">Asked by ${q.student_name} (${q.student_id}) • ${formatDateTime(q.created_at)}</p>
            </div>
        `).join('');
    } catch (e) { console.error('loadQuestions error:', e); }
}

async function viewQuestion(questionId) {
    currentQuestionId = questionId;
    try {
        const [qRes, aRes] = await Promise.all([
            authenticatedFetch(`${API_URL}/forum/questions/${questionId}`),
            authenticatedFetch(`${API_URL}/forum/questions/${questionId}/answers`)
        ]);
        if (!qRes || !aRes) return;
        const qData = await qRes.json();
        const aData = await aRes.json();

        document.getElementById('questionDetail').innerHTML = `
            <h2 style="font-size:18px;line-height:1.5;margin-bottom:8px">${qData.question.question}</h2>
            <p class="notice-meta">Asked by ${qData.question.student_name} (${qData.question.student_id}) • ${formatDateTime(qData.question.created_at)}</p>
            <hr style="margin:16px 0;border:none;border-top:1px solid var(--border)">
        `;

        document.getElementById('answersList').innerHTML = !aData.answers.length
            ? '<div class="empty-state" style="padding:20px"><p>No answers yet. Be the first!</p></div>'
            : '<h3 style="margin-bottom:12px">' + aData.answers.length + ' Answer(s)</h3>' +
              aData.answers.map(a => `
                <div class="notice-item" style="margin-bottom:10px">
                    <p style="margin-bottom:10px;line-height:1.6">${a.answer}</p>
                    <div style="display:flex;justify-content:space-between;align-items:center">
                        <p class="notice-meta">${a.student_name} (${a.student_id}) • ${formatDateTime(a.created_at)}</p>
                        <button class="btn-secondary btn-sm" onclick="upvoteAnswer(${a.id})">👍 ${a.upvotes}</button>
                    </div>
                </div>
              `).join('');

        document.getElementById('questionModal').style.display = 'flex';
    } catch (e) {
        console.error('viewQuestion error:', e);
        showNotification('Failed to load question', 'error');
    }
}

function closeQuestionModal() {
    document.getElementById('questionModal').style.display = 'none';
    currentQuestionId = null;
}

document.getElementById('questionForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const question = document.getElementById('questionText').value.trim();
    if (!question) return showNotification('Please enter your question', 'error');
    const btn = e.target.querySelector('button[type="submit"]');
    btn.textContent = 'Posting...'; btn.disabled = true;
    try {
        const res = await authenticatedFetch(`${API_URL}/forum/questions`, {
            method: 'POST', body: JSON.stringify({ question })
        });
        if (!res) return;
        const data = await res.json();
        if (data.success) {
            showNotification('Question posted! +2 points 🎉', 'success');
            e.target.reset();
            loadQuestions();
        } else showNotification(data.message, 'error');
    } catch (err) { showNotification('Failed to post question', 'error'); }
    finally { btn.textContent = 'Post Question (+2 points)'; btn.disabled = false; }
});

document.getElementById('answerForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!currentQuestionId) return;
    const answer = document.getElementById('answerText').value.trim();
    if (!answer) return showNotification('Please write your answer', 'error');
    const btn = e.target.querySelector('button[type="submit"]');
    btn.textContent = 'Posting...'; btn.disabled = true;
    try {
        const res = await authenticatedFetch(`${API_URL}/forum/questions/${currentQuestionId}/answers`, {
            method: 'POST', body: JSON.stringify({ answer })
        });
        if (!res) return;
        const data = await res.json();
        if (data.success) {
            showNotification('Answer posted! +3 points 🎉', 'success');
            e.target.reset();
            viewQuestion(currentQuestionId);
        } else showNotification(data.message, 'error');
    } catch (err) { showNotification('Failed to post answer', 'error'); }
    finally { btn.textContent = 'Post Answer (+3 points)'; btn.disabled = false; }
});

async function upvoteAnswer(answerId) {
    try {
        const res = await authenticatedFetch(`${API_URL}/forum/answers/${answerId}/upvote`, { method: 'POST' });
        if (!res) return;
        const data = await res.json();
        if (data.success) { viewQuestion(currentQuestionId); }
    } catch (e) {}
}

window.addEventListener('click', (e) => {
    const modal = document.getElementById('questionModal');
    if (e.target === modal) closeQuestionModal();
});

document.getElementById('questionSearch').addEventListener('input', loadQuestions);

loadQuestions();