/* ═══════════════════════════════════════════════════════════
   LIBRARYHUB — FRONTEND APPLICATION LOGIC
   app.js — Complete SPA Controller
═══════════════════════════════════════════════════════════ */

const API = 'http://localhost:5000/api';
let currentUser = null;
let currentPage = 'dashboard';
let booksPage = 1;
let searchTimer = null;
let adminSearchTimer = null;
let userSearchTimer = null;
let myBooksStatus = 'issued';
let adminIssueStatus = 'issued';
let authorsCache = [];
let genresCache = [];

/* ══════════════════════════════════════════════════════════
   UTILITY FUNCTIONS
══════════════════════════════════════════════════════════ */
const $ = (id) => document.getElementById(id);

function getToken() { return localStorage.getItem('lms_token'); }
function setToken(t) { localStorage.setItem('lms_token', t); }
function removeToken() { localStorage.removeItem('lms_token'); localStorage.removeItem('lms_user'); }

async function api(endpoint, options = {}) {
    const token = getToken();
    const headers = { 'Content-Type': 'application/json', ...(token ? { 'Authorization': `Bearer ${token}` } : {}), ...options.headers };
    const res = await fetch(`${API}${endpoint}`, { ...options, headers });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Request failed');
    return data;
}

function toast(message, type = 'success') {
    const icons = { success: 'fa-check-circle', error: 'fa-times-circle', warning: 'fa-exclamation-triangle', info: 'fa-info-circle' };
    const container = $('toastContainer');
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.innerHTML = `<i class="fas ${icons[type] || icons.info}"></i><div class="toast-msg">${message}</div><button class="toast-close" onclick="this.parentElement.remove()"><i class="fas fa-times"></i></button>`;
    container.appendChild(el);
    setTimeout(() => el.remove(), 4500);
}

function formatDate(d) {
    if (!d) return '—';
    return new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}
function timeAgo(d) {
    const diff = Date.now() - new Date(d).getTime();
    const m = Math.floor(diff / 60000);
    if (m < 1) return 'Just now';
    if (m < 60) return `${m}m ago`;
    const h = Math.floor(m / 60);
    if (h < 24) return `${h}h ago`;
    return `${Math.floor(h / 24)}d ago`;
}

function togglePassword(id) {
    const inp = $(id);
    inp.type = inp.type === 'password' ? 'text' : 'password';
}

function closeModalOutside(e, modalId) {
    if (e.target.id === modalId) closeModal(modalId);
}
function openModal(id) { $(id).classList.add('open'); }
function closeModal(id) { $(id).classList.remove('open'); }

function toggleSidebar() {
    document.querySelector('.sidebar').classList.toggle('open');
}

/* ══════════════════════════════════════════════════════════
   AUTH
══════════════════════════════════════════════════════════ */
function switchAuth(type) {
    $('loginForm').classList.toggle('active', type === 'login');
    $('registerForm').classList.toggle('active', type === 'register');
}

async function handleLogin() {
    const email = $('loginEmail').value.trim();
    const password = $('loginPassword').value.trim();
    const errEl = $('loginError');
    errEl.style.display = 'none';
    if (!email || !password) { errEl.textContent = 'Please fill all fields.'; errEl.style.display = 'block'; return; }

    const btn = $('loginBtn');
    btn.disabled = true; btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Signing in...';
    try {
        const data = await api('/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) });
        setToken(data.token);
        localStorage.setItem('lms_user', JSON.stringify(data.user));
        initApp(data.user);
    } catch (e) {
        errEl.textContent = e.message; errEl.style.display = 'block';
    } finally {
        btn.disabled = false; btn.innerHTML = '<span>Sign In</span><i class="fas fa-arrow-right"></i>';
    }
}

async function handleRegister() {
    const name = $('regName').value.trim();
    const email = $('regEmail').value.trim();
    const phone = $('regPhone').value.trim();
    const password = $('regPassword').value.trim();
    const errEl = $('registerError');
    errEl.style.display = 'none';
    if (!name || !email || !password) { errEl.textContent = 'Please fill all required fields.'; errEl.style.display = 'block'; return; }
    if (password.length < 6) { errEl.textContent = 'Password must be at least 6 characters.'; errEl.style.display = 'block'; return; }

    const btn = $('registerBtn');
    btn.disabled = true; btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Creating...';
    try {
        const data = await api('/auth/register', { method: 'POST', body: JSON.stringify({ name, email, phone, password }) });
        setToken(data.token);
        localStorage.setItem('lms_user', JSON.stringify(data.user));
        initApp(data.user);
    } catch (e) {
        errEl.textContent = e.message; errEl.style.display = 'block';
    } finally {
        btn.disabled = false; btn.innerHTML = '<span>Create Account</span><i class="fas fa-arrow-right"></i>';
    }
}

async function handleLogout() {
    removeToken();
    currentUser = null;
    $('mainApp').style.display = 'none';
    $('authOverlay').style.display = 'flex';
    switchAuth('login');
}

/* ══════════════════════════════════════════════════════════
   APP INIT
══════════════════════════════════════════════════════════ */
async function initApp(user) {
    currentUser = user;
    $('authOverlay').style.display = 'none';
    $('mainApp').style.display = 'flex';

    // Set user info
    const initials = user.name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0,2);
    $('sidebarAvatar').textContent = initials;
    $('topbarAvatar').textContent = initials;
    $('sidebarName').textContent = user.name;
    $('sidebarRole').textContent = user.role;
    $('dashWelcomeName').textContent = user.name.split(' ')[0];

    // Show admin nav + admin-only elements
    if (user.role === 'admin') {
        $('adminNav').style.display = 'block';
        document.querySelectorAll('.admin-only').forEach(el => el.style.display = '');
    }

    // Add Enter key handler for login
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
            if ($('loginForm').classList.contains('active')) handleLogin();
            if ($('registerForm').classList.contains('active')) handleRegister();
        }
    }, { once: true });

    await Promise.all([loadAuthorsCache(), loadGenresCache()]);
    loadNotificationBadge();
    navigate('dashboard');
}

/* ══════════════════════════════════════════════════════════
   NAVIGATION
══════════════════════════════════════════════════════════ */
function navigate(page) {
    // Hide all pages
    document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
    document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));

    currentPage = page;
    const pageEl = $(`page-${page}`);
    const navEl = $(`nav-${page}`);
    if (pageEl) pageEl.classList.add('active');
    if (navEl) navEl.classList.add('active');

    const titles = {
        'dashboard': 'Dashboard', 'books': 'Browse Books', 'mybooks': 'My Books',
        'reservations': 'Reservations', 'notifications': 'Notifications',
        'admin-dashboard': 'Admin Overview', 'admin-books': 'Manage Books',
        'admin-users': 'Manage Users', 'admin-issues': 'All Transactions'
    };
    $('topbarTitle').textContent = titles[page] || 'LibraryHub';

    // Close sidebar on mobile
    document.querySelector('.sidebar').classList.remove('open');

    // Load page data
    const loaders = {
        'dashboard': loadDashboard, 'books': () => loadBooks(1), 'mybooks': () => loadMyBooks(myBooksStatus),
        'reservations': loadReservations, 'notifications': loadNotifications,
        'admin-dashboard': loadAdminDashboard, 'admin-books': loadAdminBooks,
        'admin-users': loadAdminUsers, 'admin-issues': () => loadAdminIssues(adminIssueStatus)
    };
    if (loaders[page]) loaders[page]();
}

/* ══════════════════════════════════════════════════════════
   DASHBOARD
══════════════════════════════════════════════════════════ */
async function loadDashboard() {
    try {
        const data = await api('/issues/dashboard');
        const { stats, recentActivity } = data;

        $('statActive').textContent = stats.activeIssues;
        $('statTotal').textContent = stats.totalBorrowed;
        $('statReservations').textContent = stats.reservations;
        $('statFines').textContent = `₹${stats.pendingFines.toFixed(2)}`;

        if (stats.overdueCount > 0) {
            $('overdueAlert').style.display = 'flex';
            $('overdueCount').textContent = stats.overdueCount;
        } else {
            $('overdueAlert').style.display = 'none';
        }

        const container = $('recentActivity');
        if (!recentActivity.length) {
            container.innerHTML = `<div class="empty-state"><i class="fas fa-book"></i><p>No recent activity. <a href="#" onclick="navigate('books')" style="color:var(--primary)">Browse books</a> to get started!</p></div>`;
            return;
        }
        container.innerHTML = recentActivity.map(i => {
            const isOverdue = i.status === 'issued' && new Date(i.due_date) < new Date();
            return `<div class="book-list-row">
                <div class="book-list-icon"><i class="fas fa-book"></i></div>
                <div class="book-list-info">
                    <div class="book-list-title">${escHtml(i.title)}</div>
                    <div class="book-list-sub">${escHtml(i.author_name || 'Unknown Author')}</div>
                </div>
                <div class="book-list-right">
                    ${i.status === 'issued' || i.status === 'overdue' ? `<div class="due ${isOverdue ? 'overdue' : ''}">Due: ${formatDate(i.due_date)}</div>` : `<div>Returned: ${formatDate(i.return_date)}</div>`}
                    <div style="margin-top:4px"><span class="badge-${i.status}">${i.status}</span></div>
                </div>
            </div>`;
        }).join('');
    } catch (e) { console.error('Dashboard error:', e); }
}

/* ══════════════════════════════════════════════════════════
   BROWSE BOOKS
══════════════════════════════════════════════════════════ */
function debounceSearch() {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => loadBooks(1), 400);
}

function clearFilters() {
    $('bookSearch').value = '';
    $('filterGenre').value = '';
    $('filterAvail').value = '';
    loadBooks(1);
}

async function loadAuthorsCache() {
    try {
        const data = await api('/books/authors/list');
        authorsCache = data.authors;
    } catch (e) {}
}

async function loadGenresCache() {
    try {
        const data = await api('/books/genres/list');
        genresCache = data.genres;
        // Populate filter
        const sel = $('filterGenre');
        sel.innerHTML = '<option value="">All Genres</option>' + genresCache.map(g => `<option value="${g.id}">${escHtml(g.name)}</option>`).join('');
        // Admin book form
        const bookGenreSel = $('bookGenre');
        if (bookGenreSel) bookGenreSel.innerHTML = '<option value="">Select Genre</option>' + genresCache.map(g => `<option value="${g.id}">${escHtml(g.name)}</option>`).join('');
    } catch (e) {}
}

async function loadBooks(page = 1) {
    booksPage = page;
    const search = $('bookSearch')?.value || '';
    const genre = $('filterGenre')?.value || '';
    const available = $('filterAvail')?.value || '';

    $('booksGrid').innerHTML = '<div class="loading-spinner"><i class="fas fa-spinner fa-spin"></i>Loading books...</div>';

    try {
        const params = new URLSearchParams({ page, limit: 12 });
        if (search) params.set('search', search);
        if (genre) params.set('genre', genre);
        if (available) params.set('available', available);

        const data = await api(`/books?${params}`);
        renderBooksGrid(data.books, data.pagination);
    } catch (e) {
        $('booksGrid').innerHTML = `<div class="empty-state"><i class="fas fa-exclamation-circle"></i><p>Failed to load books. ${e.message}</p></div>`;
    }
}

function renderBooksGrid(books, pagination) {
    if (!books.length) {
        $('booksGrid').innerHTML = `<div class="empty-state" style="grid-column:1/-1"><i class="fas fa-search"></i><p>No books found matching your search.</p></div>`;
        $('booksPagination').innerHTML = '';
        return;
    }

    const isAdmin = currentUser && currentUser.role === 'admin';
    $('booksGrid').innerHTML = books.map(b => {
        const isAvail = b.available_copies > 0;
        const cover = b.image_url || b.cover_image || '';
        const coverHtml = cover
            ? `<img src="${escHtml(cover)}" alt="${escHtml(b.title)}" class="book-cover-img" onerror="this.style.display='none';this.nextElementSibling.style.display='flex'" /><span class="book-cover-fallback" style="display:none">${getBookEmoji(b.genre_name)}</span>`
            : `<span class="book-cover-fallback">${getBookEmoji(b.genre_name)}</span>`;
        return `<div class="book-card">
            <div class="book-cover">
                ${coverHtml}
                <span class="book-avail-badge ${isAvail ? 'available' : 'unavailable'}">${isAvail ? 'Available' : 'Unavailable'}</span>
                ${isAdmin ? `<div class="admin-card-actions">
                    <button class="admin-card-btn edit" title="Edit" onclick="event.stopPropagation();editBook(${b.id})"><i class="fas fa-edit"></i></button>
                    <button class="admin-card-btn del" title="Delete" onclick="event.stopPropagation();deleteBook(${b.id},'${escAttr(b.title)}')"><i class="fas fa-trash"></i></button>
                </div>` : ''}
            </div>
            <div class="book-info">
                <div class="book-title">${escHtml(b.title)}</div>
                <div class="book-author"><i class="fas fa-user" style="font-size:10px;margin-right:4px;color:var(--text-muted)"></i>${escHtml(b.author_name || 'Unknown Author')}</div>
                ${b.genre_name ? `<span class="book-genre-tag">${escHtml(b.genre_name)}</span>` : ''}
                <div class="book-meta">
                    ${b.published_year ? `<i class="fas fa-calendar" style="margin-right:4px"></i>${b.published_year} · ` : ''}
                    ${b.pages ? `${b.pages} pages · ` : ''}
                    ${b.available_copies}/${b.total_copies} copies
                </div>
                <div class="book-actions">
                    <button class="btn-outline" style="font-size:12px;padding:7px 10px" onclick="viewBook(${b.id})"><i class="fas fa-eye"></i> View</button>
                    ${isAvail
                        ? `<button class="btn-primary" style="font-size:12px;padding:7px 10px" onclick="issueBook(${b.id},'${escAttr(b.title)}')"><i class="fas fa-book-reader"></i> Issue</button>`
                        : `<button class="btn-warning" style="font-size:12px;padding:7px 10px" onclick="reserveBook(${b.id},'${escAttr(b.title)}')"><i class="fas fa-clock"></i> Reserve</button>`
                    }
                </div>
            </div>
        </div>`;
    }).join('');

    // Pagination
    if (pagination.pages > 1) {
        let btns = '';
        if (pagination.page > 1) btns += `<button class="page-btn" onclick="loadBooks(${pagination.page - 1})"><i class="fas fa-chevron-left"></i></button>`;
        for (let i = 1; i <= pagination.pages; i++) {
            btns += `<button class="page-btn ${i === pagination.page ? 'active' : ''}" onclick="loadBooks(${i})">${i}</button>`;
        }
        if (pagination.page < pagination.pages) btns += `<button class="page-btn" onclick="loadBooks(${pagination.page + 1})"><i class="fas fa-chevron-right"></i></button>`;
        $('booksPagination').innerHTML = btns;
    } else {
        $('booksPagination').innerHTML = '';
    }
}

function getBookEmoji(genre) {
    const map = { 'Fiction': '📖', 'Science Fiction': '🚀', 'Fantasy': '🧙', 'Mystery': '🔍', 'Non-Fiction': '📚', 'Biography': '👤', 'Self-Help': '💡', 'Science': '🔬', 'History': '🏛️', 'Romance': '❤️' };
    return map[genre] || '📕';
}

async function viewBook(bookId) {
    const body = $('bookModalBody');
    body.innerHTML = '<div class="loading-spinner"><i class="fas fa-spinner fa-spin"></i>Loading...</div>';
    openModal('bookModal');
    try {
        const data = await api(`/books/${bookId}`);
        const b = data.book;
        const isAvail = b.available_copies > 0;
        const isAdmin = currentUser && currentUser.role === 'admin';
        const cover = b.image_url || b.cover_image || '';
        $('bookModalTitle').textContent = b.title;
        body.innerHTML = `
            <div class="book-detail-grid">
                <div class="book-detail-cover">
                    ${cover
                        ? `<img src="${escHtml(cover)}" alt="${escHtml(b.title)}" style="width:100%;height:100%;object-fit:cover;border-radius:12px" onerror="this.outerHTML='<span style=font-size:4rem>${getBookEmoji(b.genre_name)}</span>'" />`
                        : `<span style="font-size:4rem">${getBookEmoji(b.genre_name)}</span>`
                    }
                </div>
                <div class="book-detail-info">
                    <h2>${escHtml(b.title)}</h2>
                    <p class="author"><i class="fas fa-user"></i> ${escHtml(b.author_name || 'Unknown Author')}</p>
                    ${b.genre_name ? `<span class="book-genre-tag">${escHtml(b.genre_name)}</span>` : ''}
                    <div class="copies-info">
                        <span class="copy-badge avail"><i class="fas fa-check"></i> ${b.available_copies} Available</span>
                        <span class="copy-badge total"><i class="fas fa-copy"></i> ${b.total_copies} Total</span>
                    </div>
                    <div class="book-detail-meta">
                        ${b.isbn ? `<div class="book-detail-meta-row"><i class="fas fa-barcode"></i><strong>ISBN:</strong> ${escHtml(b.isbn)}</div>` : ''}
                        ${b.published_year ? `<div class="book-detail-meta-row"><i class="fas fa-calendar"></i><strong>Year:</strong> ${b.published_year}</div>` : ''}
                        ${b.publisher ? `<div class="book-detail-meta-row"><i class="fas fa-building"></i><strong>Publisher:</strong> ${escHtml(b.publisher)}</div>` : ''}
                        ${b.pages ? `<div class="book-detail-meta-row"><i class="fas fa-file"></i><strong>Pages:</strong> ${b.pages}</div>` : ''}
                        ${b.language ? `<div class="book-detail-meta-row"><i class="fas fa-language"></i><strong>Language:</strong> ${escHtml(b.language)}</div>` : ''}
                    </div>
                    ${b.description ? `<p class="book-description">${escHtml(b.description)}</p>` : ''}
                    <div style="display:flex;gap:10px;flex-wrap:wrap">
                        ${isAvail
                            ? `<button class="btn-primary" onclick="issueBook(${b.id},'${escAttr(b.title)}');closeModal('bookModal')"><i class="fas fa-book-reader"></i> Issue This Book</button>`
                            : `<button class="btn-warning" onclick="reserveBook(${b.id},'${escAttr(b.title)}');closeModal('bookModal')"><i class="fas fa-clock"></i> Reserve This Book</button>`
                        }
                        <button class="btn-outline" onclick="closeModal('bookModal')">Close</button>
                    </div>
                </div>
            </div>
            ${b.author_bio ? `<div style="margin-top:20px;padding-top:20px;border-top:1px solid var(--border)"><h4 style="font-size:14px;font-weight:600;margin-bottom:6px">About the Author</h4><p style="font-size:13px;color:var(--text-secondary);line-height:1.6">${escHtml(b.author_bio)}</p></div>` : ''}
        `;
    } catch (e) {
        body.innerHTML = `<div class="empty-state"><i class="fas fa-exclamation-circle"></i><p>${e.message}</p></div>`;
    }
}

/* ══════════════════════════════════════════════════════════
   ISSUE & RETURN
══════════════════════════════════════════════════════════ */
async function issueBook(bookId, title) {
    if (!confirm(`Issue "${title}"?\n\nA due date of 14 days will be automatically assigned.`)) return;
    try {
        const data = await api('/issues/issue', { method: 'POST', body: JSON.stringify({ book_id: bookId }) });
        toast(`✅ "${title}" issued! Due: ${formatDate(data.issue.due_date)}`, 'success');
        if (currentPage === 'dashboard') loadDashboard();
        if (currentPage === 'books') loadBooks(booksPage);
        loadNotificationBadge();
    } catch (e) {
        toast(e.message, 'error');
    }
}

async function returnBook(issueId, title) {
    if (!confirm(`Return "${title}"?\n\nAny applicable late fines will be calculated automatically.`)) return;
    try {
        const data = await api('/issues/return', { method: 'POST', body: JSON.stringify({ issue_id: issueId }) });
        if (data.fine > 0) {
            toast(`📚 "${title}" returned. Late fine: ₹${data.fine.toFixed(2)} (${data.daysLate} day(s) late)`, 'warning');
        } else {
            toast(`✅ "${title}" returned successfully!`, 'success');
        }
        loadMyBooks(myBooksStatus);
        loadNotificationBadge();
    } catch (e) {
        toast(e.message, 'error');
    }
}

/* ══════════════════════════════════════════════════════════
   MY BOOKS
══════════════════════════════════════════════════════════ */
function switchTab(btn, status) {
    document.querySelectorAll('#page-mybooks .tab').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    myBooksStatus = status;
    loadMyBooks(status);
}

async function loadMyBooks(status = 'issued') {
    const container = $('myBooksContent');
    container.innerHTML = '<div class="loading-spinner"><i class="fas fa-spinner fa-spin"></i>Loading...</div>';
    try {
        const params = status ? `?status=${status}` : '';
        const data = await api(`/issues/my${params}`);
        const today = new Date();

        if (!data.issues.length) {
            container.innerHTML = `<div class="empty-state"><i class="fas fa-bookmark"></i><p>${status === 'issued' ? 'No books currently issued. <a href="#" onclick="navigate(\'books\')" style="color:var(--primary)">Browse books</a> to get started.' : 'No borrowing history yet.'}</p></div>`;
            return;
        }

        container.innerHTML = data.issues.map(i => {
            const isOverdue = i.status === 'issued' && new Date(i.due_date) < today;
            const daysOver = isOverdue ? Math.ceil((today - new Date(i.due_date)) / 86400000) : 0;
            const projFine = daysOver * 2;
            return `<div class="issue-card ${isOverdue ? 'overdue' : ''}">
                <div class="issue-book-icon">${getBookEmoji(i.genre_name)}</div>
                <div class="issue-details">
                    <div class="issue-title">${escHtml(i.title)}</div>
                    <div class="issue-author">${escHtml(i.author_name || 'Unknown')}</div>
                    <div class="issue-dates">
                        <span><strong>Issued:</strong> ${formatDate(i.issue_date)}</span>
                        <span><strong>Due:</strong> ${formatDate(i.due_date)}</span>
                        ${i.return_date ? `<span><strong>Returned:</strong> ${formatDate(i.return_date)}</span>` : ''}
                        ${i.fine_amount > 0 ? `<span style="color:var(--danger)"><strong>Fine:</strong> ₹${parseFloat(i.fine_amount).toFixed(2)} ${i.fine_paid ? '(Paid)' : '(Unpaid)'}</span>` : ''}
                    </div>
                    ${isOverdue ? `<div class="overdue-warning"><i class="fas fa-exclamation-triangle"></i> Overdue by ${daysOver} day(s). Projected fine: ₹${projFine.toFixed(2)}</div>` : ''}
                    ${!isOverdue && i.status === 'issued' ? `<div style="font-size:12px;color:var(--success)"><i class="fas fa-check-circle"></i> ${i.days_remaining || 0} day(s) remaining</div>` : ''}
                    <div class="issue-actions" style="margin-top:10px">
                        <span class="badge-${i.status}">${i.status}</span>
                        ${i.status === 'issued' || i.status === 'overdue' ? `<button class="btn-success" onclick="returnBook(${i.id},'${escAttr(i.title)}')"><i class="fas fa-undo"></i> Return</button>` : ''}
                    </div>
                </div>
            </div>`;
        }).join('');
    } catch (e) {
        container.innerHTML = `<div class="empty-state"><i class="fas fa-exclamation-circle"></i><p>${e.message}</p></div>`;
    }
}

/* ══════════════════════════════════════════════════════════
   RESERVATIONS
══════════════════════════════════════════════════════════ */
async function reserveBook(bookId, title) {
    if (!confirm(`Reserve "${title}"?\n\nYou will be notified when this book becomes available.`)) return;
    try {
        await api('/reservations/reserve', { method: 'POST', body: JSON.stringify({ book_id: bookId }) });
        toast(`🔖 "${title}" reserved! You'll be notified when available.`, 'success');
        loadNotificationBadge();
    } catch (e) {
        toast(e.message, 'error');
    }
}

async function cancelReservation(resId, title) {
    if (!confirm(`Cancel reservation for "${title}"?`)) return;
    try {
        await api(`/reservations/${resId}`, { method: 'DELETE' });
        toast('Reservation cancelled.', 'info');
        loadReservations();
    } catch (e) {
        toast(e.message, 'error');
    }
}

async function loadReservations() {
    const container = $('reservationsContent');
    container.innerHTML = '<div class="loading-spinner"><i class="fas fa-spinner fa-spin"></i>Loading...</div>';
    try {
        const data = await api('/reservations/my');
        if (!data.reservations.length) {
            container.innerHTML = `<div class="empty-state"><i class="fas fa-clock"></i><p>No active reservations.<br><small style="color:var(--text-muted)">When a book you want is unavailable, you can reserve it and we'll notify you when it's ready.</small></p><div class="cta"><a href="#" onclick="navigate('books')" class="btn-primary" style="display:inline-flex;margin-top:12px"><i class="fas fa-search"></i> Browse Books</a></div></div>`;
            return;
        }
        container.innerHTML = `<div class="data-table"><table>
            <thead><tr><th>Book</th><th>Author</th><th>Reserved On</th><th>Status</th><th>Action</th></tr></thead>
            <tbody>${data.reservations.map(r => `<tr>
                <td><strong>${escHtml(r.title)}</strong><br><span style="font-size:11px;color:var(--text-muted)">${escHtml(r.genre_name || '')}</span></td>
                <td>${escHtml(r.author_name || 'Unknown')}</td>
                <td>${formatDate(r.reservation_date)}</td>
                <td><span class="badge-${r.status}">${r.status}</span>${r.status === 'notified' ? '<br><small style="color:var(--success);font-size:11px">📢 Book is available!</small>' : ''}</td>
                <td>${r.status === 'pending' || r.status === 'notified' ? `<button class="btn-danger" style="font-size:12px;padding:6px 12px" onclick="cancelReservation(${r.id},'${escAttr(r.title)}')"><i class="fas fa-times"></i> Cancel</button>` : '—'}</td>
            </tr>`).join('')}
            </tbody></table></div>`;
    } catch (e) {
        container.innerHTML = `<div class="empty-state"><i class="fas fa-exclamation-circle"></i><p>${e.message}</p></div>`;
    }
}

/* ══════════════════════════════════════════════════════════
   NOTIFICATIONS
══════════════════════════════════════════════════════════ */
async function loadNotificationBadge() {
    try {
        const data = await api('/notifications');
        const count = data.unread;
        [$('notifBadge'), $('topbarBadge')].forEach(el => {
            if (el) { el.textContent = count; el.style.display = count > 0 ? 'block' : 'none'; }
        });
    } catch (e) {}
}

async function loadNotifications() {
    const container = $('notificationsContent');
    container.innerHTML = '<div class="loading-spinner"><i class="fas fa-spinner fa-spin"></i>Loading...</div>';
    try {
        const data = await api('/notifications');
        if (!data.notifications.length) {
            container.innerHTML = `<div class="empty-state"><i class="fas fa-bell-slash"></i><p>No notifications yet.</p></div>`;
            return;
        }
        const icons = { due_reminder: 'fa-calendar-check', overdue: 'fa-exclamation-circle', reservation_ready: 'fa-check-circle', fine_alert: 'fa-rupee-sign', general: 'fa-bell' };
        container.innerHTML = data.notifications.map(n => `
            <div class="notif-item ${n.is_read ? '' : 'unread'}" onclick="markNotifRead(${n.id}, this)">
                <div class="notif-icon ${n.type}"><i class="fas ${icons[n.type] || 'fa-bell'}"></i></div>
                <div class="notif-body">
                    <div class="notif-title">${escHtml(n.title)}</div>
                    <div class="notif-msg">${escHtml(n.message)}</div>
                    <div class="notif-time">${timeAgo(n.created_at)}</div>
                </div>
                ${!n.is_read ? '<div class="notif-unread-dot"></div>' : ''}
            </div>`).join('');
        loadNotificationBadge();
    } catch (e) {
        container.innerHTML = `<div class="empty-state"><i class="fas fa-exclamation-circle"></i><p>${e.message}</p></div>`;
    }
}

async function markNotifRead(id, el) {
    try {
        await api(`/notifications/${id}/read`, { method: 'PUT' });
        el.classList.remove('unread');
        const dot = el.querySelector('.notif-unread-dot');
        if (dot) dot.remove();
        loadNotificationBadge();
    } catch (e) {}
}

async function markAllRead() {
    try {
        await api('/notifications/read-all', { method: 'PUT' });
        toast('All notifications marked as read.', 'success');
        loadNotifications();
    } catch (e) { toast(e.message, 'error'); }
}

/* ══════════════════════════════════════════════════════════
   ADMIN — DASHBOARD
══════════════════════════════════════════════════════════ */
async function loadAdminDashboard() {
    try {
        const data = await api('/admin/stats');
        const s = data.stats;
        $('aTotalBooks').textContent = s.totalBooks;
        $('aTotalUsers').textContent = s.totalUsers;
        $('aActiveIssues').textContent = s.activeIssues;
        $('aOverdue').textContent = s.overdueIssues;
        $('aPendingRes').textContent = s.pendingReservations;
        $('aUnpaidFines').textContent = `₹${s.unpaidFines.toFixed(2)}`;

        const container = $('adminRecentIssues');
        if (!data.recentIssues.length) {
            container.innerHTML = `<div class="empty-state"><i class="fas fa-exchange-alt"></i><p>No transactions yet.</p></div>`;
            return;
        }
        container.innerHTML = `<div class="data-table"><table>
            <thead><tr><th>Book</th><th>User</th><th>Issue Date</th><th>Due Date</th><th>Status</th></tr></thead>
            <tbody>${data.recentIssues.map(i => `<tr>
                <td><strong>${escHtml(i.book_title)}</strong></td>
                <td>${escHtml(i.user_name)}</td>
                <td>${formatDate(i.issue_date)}</td>
                <td>${formatDate(i.due_date)}</td>
                <td><span class="badge-${i.status}">${i.status}</span></td>
            </tr>`).join('')}
            </tbody></table></div>`;
    } catch (e) { toast(e.message, 'error'); }
}

async function notifyOverdue() {
    try {
        const data = await api('/admin/notify-overdue', { method: 'POST' });
        toast(data.message, 'success');
    } catch (e) { toast(e.message, 'error'); }
}

/* ══════════════════════════════════════════════════════════
   ADMIN — MANAGE BOOKS
══════════════════════════════════════════════════════════ */
function debounceAdminSearch() {
    clearTimeout(adminSearchTimer);
    adminSearchTimer = setTimeout(loadAdminBooks, 400);
}

async function loadAdminBooks() {
    const search = $('adminBookSearch')?.value || '';
    const container = $('adminBooksTable');
    container.innerHTML = '<div class="loading-spinner"><i class="fas fa-spinner fa-spin"></i>Loading...</div>';
    try {
        const params = new URLSearchParams({ limit: 50 });
        if (search) params.set('search', search);
        const data = await api(`/books?${params}`);
        if (!data.books.length) {
            container.innerHTML = `<div class="empty-state"><i class="fas fa-books"></i><p>No books found.</p></div>`; return;
        }
        container.innerHTML = `<div class="data-table"><table>
            <thead><tr><th>Title</th><th>Author</th><th>Genre</th><th>ISBN</th><th>Copies</th><th>Available</th><th>Actions</th></tr></thead>
            <tbody>${data.books.map(b => `<tr>
                <td><strong>${escHtml(b.title)}</strong></td>
                <td>${escHtml(b.author_name || '—')}</td>
                <td>${escHtml(b.genre_name || '—')}</td>
                <td><small>${escHtml(b.isbn || '—')}</small></td>
                <td>${b.total_copies}</td>
                <td><span class="${b.available_copies > 0 ? 'badge-returned' : 'badge-overdue'}">${b.available_copies}</span></td>
                <td>
                    <div style="display:flex;gap:6px">
                        <button class="btn-outline" style="padding:5px 10px;font-size:12px" onclick="editBook(${b.id})"><i class="fas fa-edit"></i></button>
                        <button class="btn-danger" style="padding:5px 10px;font-size:12px" onclick="deleteBook(${b.id},'${escAttr(b.title)}')"><i class="fas fa-trash"></i></button>
                    </div>
                </td>
            </tr>`).join('')}
            </tbody></table></div>`;
    } catch (e) {
        container.innerHTML = `<div class="empty-state"><i class="fas fa-exclamation-circle"></i><p>${e.message}</p></div>`;
    }
}

function openBookModal(book = null) {
    $('addBookModalTitle').textContent = book ? 'Edit Book' : 'Add New Book';
    $('editBookId').value = book ? book.id : '';
    $('bookTitle').value = book?.title || '';
    $('bookISBN').value = book?.isbn || '';
    $('bookCopies').value = book?.total_copies || 1;
    $('bookPublisher').value = book?.publisher || '';
    $('bookYear').value = book?.published_year || '';
    $('bookPages').value = book?.pages || '';
    $('bookLanguage').value = book?.language || 'English';
    $('bookDesc').value = book?.description || '';

    // Image fields — populate with image_url, fall back to cover_image for display
    const existingCover = book?.image_url || book?.cover_image || '';
    $('bookImageUrl').value = book?.image_url || '';
    $('bookImageFile').value = '';
    switchCoverTab('url');
    if (existingCover) {
        $('coverPreview').src = existingCover;
        $('coverPreviewWrap').style.display = 'block';
    } else {
        $('coverPreviewWrap').style.display = 'none';
    }

    // Populate dropdowns
    const authorSel = $('bookAuthor');
    authorSel.innerHTML = '<option value="">Select Author</option>' + authorsCache.map(a => `<option value="${a.id}" ${book?.author_id == a.id ? 'selected' : ''}>${escHtml(a.name)}</option>`).join('');
    const genreSel = $('bookGenre');
    genreSel.innerHTML = '<option value="">Select Genre</option>' + genresCache.map(g => `<option value="${g.id}" ${book?.genre_id == g.id ? 'selected' : ''}>${escHtml(g.name)}</option>`).join('');

    $('bookFormError').style.display = 'none';
    openModal('addBookModal');
}

async function editBook(bookId) {
    try {
        const data = await api(`/books/${bookId}`);
        openBookModal(data.book);
    } catch (e) { toast(e.message, 'error'); }
}

async function saveBook() {
    const id = $('editBookId').value;
    const coverTab = $('tabUrl').classList.contains('active') ? 'url' : 'file';
    const body = {
        title: $('bookTitle').value.trim(),
        isbn: $('bookISBN').value.trim(),
        author_id: $('bookAuthor').value,
        genre_id: $('bookGenre').value,
        total_copies: $('bookCopies').value,
        publisher: $('bookPublisher').value.trim(),
        published_year: $('bookYear').value,
        pages: $('bookPages').value,
        language: $('bookLanguage').value.trim(),
        description: $('bookDesc').value.trim(),
        image_url: coverTab === 'url' ? $('bookImageUrl').value.trim() : undefined
    };
    const errEl = $('bookFormError');
    if (!body.title) { errEl.textContent = 'Book title is required.'; errEl.style.display = 'block'; return; }
    if (body.published_year && (body.published_year < 1000 || body.published_year > new Date().getFullYear() + 1)) {
        errEl.textContent = 'Please enter a valid published year.'; errEl.style.display = 'block'; return;
    }
    errEl.style.display = 'none';

    try {
        let savedId = id;
        if (id) {
            await api(`/books/${id}`, { method: 'PUT', body: JSON.stringify(body) });
        } else {
            const res = await api('/books', { method: 'POST', body: JSON.stringify(body) });
            savedId = res.bookId;
        }
        // Handle file upload (if file tab active and a file is selected)
        if (coverTab === 'file' && $('bookImageFile').files[0]) {
            const fd = new FormData();
            fd.append('cover', $('bookImageFile').files[0]);
            const token = getToken();
            const uploadRes = await fetch(`${API}/books/${savedId}/upload-image`, {
                method: 'POST',
                headers: { 'Authorization': `Bearer ${token}` },
                body: fd
            });
            const uploadData = await uploadRes.json();
            if (!uploadData.success) toast('Book saved, but image upload failed: ' + uploadData.message, 'warning');
        }
        toast(id ? 'Book updated successfully!' : 'Book added successfully!', 'success');
        closeModal('addBookModal');
        loadAdminBooks();
        if (currentPage === 'books') loadBooks(booksPage);
    } catch (e) { errEl.textContent = e.message; errEl.style.display = 'block'; }
}

async function deleteBook(bookId, title) {
    // Two-step confirmation for safety
    if (!confirm(`Are you sure you want to delete "${title}"?\n\nThis action CANNOT be undone.`)) return;
    if (!confirm(`Final confirmation: permanently delete "${title}"?`)) return;
    try {
        await api(`/books/${bookId}`, { method: 'DELETE' });
        toast(`"${title}" deleted successfully.`, 'success');
        if (currentPage === 'admin-books') loadAdminBooks();
        if (currentPage === 'books') loadBooks(booksPage);
    } catch (e) { toast(e.message, 'error'); }
}

/* Cover image helpers */
function switchCoverTab(tab) {
    const isUrl = tab === 'url';
    $('tabUrl').classList.toggle('active', isUrl);
    $('tabFile').classList.toggle('active', !isUrl);
    $('coverUrlGroup').style.display = isUrl ? '' : 'none';
    $('coverFileGroup').style.display = isUrl ? 'none' : '';
    if (isUrl) {
        previewUrlImage($('bookImageUrl').value);
    } else {
        const file = $('bookImageFile').files[0];
        if (file) previewCoverImage($('bookImageFile'));
    }
}
function previewUrlImage(url) {
    if (url && url.startsWith('http')) {
        $('coverPreview').src = url;
        $('coverPreviewWrap').style.display = 'block';
    } else {
        $('coverPreviewWrap').style.display = 'none';
    }
}
function previewCoverImage(input) {
    if (input.files && input.files[0]) {
        const reader = new FileReader();
        reader.onload = e => {
            $('coverPreview').src = e.target.result;
            $('coverPreviewWrap').style.display = 'block';
        };
        reader.readAsDataURL(input.files[0]);
    }
}

function openAuthorModal() { $('authorName').value = ''; $('authorBio').value = ''; openModal('authorModal'); }
async function saveAuthor() {
    const name = $('authorName').value.trim();
    if (!name) { toast('Author name is required.', 'error'); return; }
    try {
        await api('/books/authors', { method: 'POST', body: JSON.stringify({ name, bio: $('authorBio').value.trim() }) });
        toast('Author added!', 'success');
        closeModal('authorModal');
        await loadAuthorsCache();
    } catch (e) { toast(e.message, 'error'); }
}

function openGenreModal() { $('genreName').value = ''; $('genreDesc').value = ''; openModal('genreModal'); }
async function saveGenre() {
    const name = $('genreName').value.trim();
    if (!name) { toast('Genre name is required.', 'error'); return; }
    try {
        await api('/books/genres', { method: 'POST', body: JSON.stringify({ name, description: $('genreDesc').value.trim() }) });
        toast('Genre added!', 'success');
        closeModal('genreModal');
        await loadGenresCache();
    } catch (e) { toast(e.message, 'error'); }
}

/* ══════════════════════════════════════════════════════════
   ADMIN — MANAGE USERS
══════════════════════════════════════════════════════════ */
function debounceUserSearch() {
    clearTimeout(userSearchTimer);
    userSearchTimer = setTimeout(loadAdminUsers, 400);
}

async function loadAdminUsers() {
    const search = $('adminUserSearch')?.value || '';
    const container = $('adminUsersTable');
    container.innerHTML = '<div class="loading-spinner"><i class="fas fa-spinner fa-spin"></i>Loading...</div>';
    try {
        const params = new URLSearchParams({ limit: 50 });
        if (search) params.set('search', search);
        const data = await api(`/admin/users?${params}`);
        if (!data.users.length) { container.innerHTML = `<div class="empty-state"><i class="fas fa-users"></i><p>No users found.</p></div>`; return; }
        container.innerHTML = `<div class="data-table"><table>
            <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Borrowed</th><th>Active Issues</th><th>Pending Fines</th><th>Status</th><th>Action</th></tr></thead>
            <tbody>${data.users.map(u => `<tr>
                <td><strong>${escHtml(u.name)}</strong><br><small style="color:var(--text-muted)">${formatDate(u.created_at)}</small></td>
                <td>${escHtml(u.email)}</td>
                <td><span class="badge-${u.role}">${u.role}</span></td>
                <td>${u.total_borrowed}</td>
                <td>${u.currently_borrowed}</td>
                <td>${parseFloat(u.pending_fines) > 0 ? `<span style="color:var(--danger);font-weight:600">₹${parseFloat(u.pending_fines).toFixed(2)}</span>` : '₹0'}</td>
                <td><span class="${u.is_active ? 'badge-returned' : 'badge-overdue'}">${u.is_active ? 'Active' : 'Inactive'}</span></td>
                <td>${u.role !== 'admin' ? `<button class="btn-outline" style="font-size:12px;padding:5px 12px" onclick="toggleUser(${u.id})">${u.is_active ? 'Deactivate' : 'Activate'}</button>` : '—'}</td>
            </tr>`).join('')}
            </tbody></table></div>`;
    } catch (e) {
        container.innerHTML = `<div class="empty-state"><i class="fas fa-exclamation-circle"></i><p>${e.message}</p></div>`;
    }
}

async function toggleUser(userId) {
    try {
        const data = await api(`/admin/users/${userId}/toggle`, { method: 'PUT' });
        toast(data.message, 'success');
        loadAdminUsers();
    } catch (e) { toast(e.message, 'error'); }
}

/* ══════════════════════════════════════════════════════════
   ADMIN — ALL ISSUES/TRANSACTIONS
══════════════════════════════════════════════════════════ */
function switchAdminIssueTab(btn, status) {
    document.querySelectorAll('#page-admin-issues .tab').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    adminIssueStatus = status;
    loadAdminIssues(status);
}

async function loadAdminIssues(status = 'issued') {
    const container = $('adminIssuesContent');
    container.innerHTML = '<div class="loading-spinner"><i class="fas fa-spinner fa-spin"></i>Loading...</div>';
    try {
        const params = new URLSearchParams({ limit: 50 });
        if (status) params.set('status', status);
        const data = await api(`/issues/all?${params}`);
        if (!data.issues.length) { container.innerHTML = `<div class="empty-state"><i class="fas fa-exchange-alt"></i><p>No records found.</p></div>`; return; }
        container.innerHTML = `<div class="data-table"><table>
            <thead><tr><th>Book</th><th>User</th><th>Issue Date</th><th>Due Date</th><th>Return Date</th><th>Fine</th><th>Status</th><th>Action</th></tr></thead>
            <tbody>${data.issues.map(i => {
                const isOverdue = i.status === 'issued' && new Date(i.due_date) < new Date();
                return `<tr>
                    <td><strong>${escHtml(i.book_title)}</strong><br><small>${escHtml(i.author_name || '')}</small></td>
                    <td>${escHtml(i.user_name)}<br><small style="color:var(--text-muted)">${escHtml(i.user_email)}</small></td>
                    <td>${formatDate(i.issue_date)}</td>
                    <td style="${isOverdue ? 'color:var(--danger);font-weight:600' : ''}">${formatDate(i.due_date)}</td>
                    <td>${i.return_date ? formatDate(i.return_date) : '—'}</td>
                    <td>${parseFloat(i.fine_amount) > 0 ? `<span style="color:var(--danger)">₹${parseFloat(i.fine_amount).toFixed(2)}</span>${i.fine_paid ? ' ✅' : ` <button class="btn-sm" onclick="markFinePaid(${i.id})">Mark Paid</button>`}` : '₹0'}</td>
                    <td><span class="badge-${i.status}">${i.status}</span></td>
                    <td>${(i.status === 'issued' || i.status === 'overdue') ? `<button class="btn-success" style="padding:5px 10px;font-size:12px" onclick="adminReturnBook(${i.id},'${escAttr(i.book_title)}')"><i class="fas fa-undo"></i> Return</button>` : '—'}</td>
                </tr>`;
            }).join('')}
            </tbody></table></div>`;
    } catch (e) {
        container.innerHTML = `<div class="empty-state"><i class="fas fa-exclamation-circle"></i><p>${e.message}</p></div>`;
    }
}

async function adminReturnBook(issueId, title) {
    if (!confirm(`Process return of "${title}"?`)) return;
    try {
        const data = await api('/issues/return', { method: 'POST', body: JSON.stringify({ issue_id: issueId }) });
        if (data.fine > 0) {
            toast(`Book returned. Late fine: ₹${data.fine.toFixed(2)}`, 'warning');
        } else {
            toast('Book returned successfully!', 'success');
        }
        loadAdminIssues(adminIssueStatus);
        loadAdminDashboard();
    } catch (e) { toast(e.message, 'error'); }
}

async function markFinePaid(issueId) {
    try {
        await api(`/admin/issues/${issueId}/pay-fine`, { method: 'PUT' });
        toast('Fine marked as paid!', 'success');
        loadAdminIssues(adminIssueStatus);
    } catch (e) { toast(e.message, 'error'); }
}

/* ══════════════════════════════════════════════════════════
   SECURITY HELPERS
══════════════════════════════════════════════════════════ */
function escHtml(str) {
    if (!str) return '';
    return String(str).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#039;');
}
function escAttr(str) {
    if (!str) return '';
    return String(str).replace(/'/g,"\\'").replace(/"/g,'\\"');
}

/* ══════════════════════════════════════════════════════════
   INIT ON PAGE LOAD
══════════════════════════════════════════════════════════ */
document.addEventListener('DOMContentLoaded', () => {
    const token = getToken();
    const userStr = localStorage.getItem('lms_user');
    if (token && userStr) {
        try {
            const user = JSON.parse(userStr);
            initApp(user);
        } catch {
            removeToken();
        }
    }

    // Enter key for auth forms
    [$('loginEmail'), $('loginPassword')].forEach(el => {
        if (el) el.addEventListener('keydown', e => { if (e.key === 'Enter') handleLogin(); });
    });
    [$('regName'), $('regEmail'), $('regPhone'), $('regPassword')].forEach(el => {
        if (el) el.addEventListener('keydown', e => { if (e.key === 'Enter') handleRegister(); });
    });
});
