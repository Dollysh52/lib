const express = require('express');
const cors = require('cors');
const path = require('path');
const cron = require('node-cron');
const db = require('./database/db');
require('dotenv').config();

const app = express();

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'frontend')));
app.use('/uploads', express.static(path.join(__dirname, 'frontend', 'uploads')));

// API Routes
app.use('/api/auth', require('./routes/authRoutes'));
app.use('/api/books', require('./routes/bookRoutes'));
app.use('/api/issues', require('./routes/issueRoutes'));
app.use('/api/reservations', require('./routes/reservationRoutes'));
app.use('/api/notifications', require('./routes/notificationRoutes'));
app.use('/api/admin', require('./routes/adminRoutes'));

// Health check
app.get('/api/health', (req, res) => res.json({ status: 'OK', timestamp: new Date() }));

// Serve frontend for all non-API routes
app.get('*', (req, res) => {
    if (!req.path.startsWith('/api')) {
        res.sendFile(path.join(__dirname, 'frontend', 'index.html'));
    }
});

// ─── CRON JOBS ─────────────────────────────────────────────
// Run every day at 8 AM — send due date reminders
cron.schedule('0 8 * * *', async () => {
    try {
        // Books due in 2 days
        const [upcoming] = await db.query(
            `SELECT bi.id, bi.user_id, bi.book_id, b.title
             FROM book_issues bi JOIN books b ON bi.book_id = b.id
             WHERE bi.status='issued' AND bi.due_date = DATE_ADD(CURDATE(), INTERVAL 2 DAY)`
        );
        for (const issue of upcoming) {
            await db.query(
                `INSERT INTO notifications (user_id, title, message, type, related_book_id, related_issue_id)
                 VALUES (?, 'Due Date Reminder', ?, 'due_reminder', ?, ?)`,
                [issue.user_id, `"${issue.title}" is due in 2 days. Please return it on time.`, issue.book_id, issue.id]
            );
        }

        // Mark overdue
        await db.query(
            `UPDATE book_issues SET status='overdue' WHERE status='issued' AND due_date < CURDATE()`
        );

        // Expire old reservations
        await db.query(
            `UPDATE reservations SET status='expired' WHERE status='pending' AND expiry_date < NOW()`
        );

        console.log(`[CRON] Sent ${upcoming.length} due reminders`);
    } catch (err) {
        console.error('[CRON] Error:', err.message);
    }
});

// ─── START SERVER ───────────────────────────────────────────
const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
    console.log(`\n🚀 Library Management System running on http://localhost:${PORT}`);
    console.log(`📚 Admin login: admin@library.com / Admin@123`);
    console.log(`🔧 API Health: http://localhost:${PORT}/api/health\n`);
});
