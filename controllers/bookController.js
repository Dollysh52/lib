const db = require('../database/db');
const path = require('path');
const fs = require('fs');

// GET /api/books
const getAllBooks = async (req, res) => {
    try {
        const { search, genre, author, available, page = 1, limit = 12 } = req.query;
        const offset = (page - 1) * limit;

        let query = `
            SELECT b.*, a.name AS author_name, g.name AS genre_name
            FROM books b
            LEFT JOIN authors a ON b.author_id = a.id
            LEFT JOIN genres g ON b.genre_id = g.id
            WHERE 1=1
        `;
        const params = [];

        if (search) {
            query += ` AND (b.title LIKE ? OR a.name LIKE ? OR b.isbn LIKE ?)`;
            params.push(`%${search}%`, `%${search}%`, `%${search}%`);
        }
        if (genre) { query += ` AND g.id = ?`; params.push(genre); }
        if (author) { query += ` AND a.id = ?`; params.push(author); }
        if (available === 'true') { query += ` AND b.available_copies > 0`; }
        if (available === 'false') { query += ` AND b.available_copies = 0`; }

        const countQuery = query.replace('SELECT b.*, a.name AS author_name, g.name AS genre_name', 'SELECT COUNT(*) AS total');
        const [countResult] = await db.query(countQuery, params);
        const total = countResult[0].total;

        query += ` ORDER BY b.created_at DESC LIMIT ? OFFSET ?`;
        params.push(parseInt(limit), parseInt(offset));

        const [books] = await db.query(query, params);

        res.json({
            success: true,
            books,
            pagination: { total, page: parseInt(page), limit: parseInt(limit), pages: Math.ceil(total / limit) }
        });
    } catch (err) {
        console.error('Get books error:', err);
        res.status(500).json({ success: false, message: 'Server error' });
    }
};

// GET /api/books/:id
const getBook = async (req, res) => {
    try {
        const [books] = await db.query(
            `SELECT b.*, a.name AS author_name, a.bio AS author_bio, g.name AS genre_name
             FROM books b
             LEFT JOIN authors a ON b.author_id = a.id
             LEFT JOIN genres g ON b.genre_id = g.id
             WHERE b.id = ?`,
            [req.params.id]
        );
        if (books.length === 0)
            return res.status(404).json({ success: false, message: 'Book not found' });
        res.json({ success: true, book: books[0] });
    } catch (err) {
        res.status(500).json({ success: false, message: 'Server error' });
    }
};

// POST /api/books (admin)
const addBook = async (req, res) => {
    try {
        const { title, isbn, author_id, genre_id, description, total_copies, publisher, published_year, pages, language, location, image_url } = req.body;
        if (!title) return res.status(400).json({ success: false, message: 'Title is required' });

        const copies = parseInt(total_copies) || 1;
        const [result] = await db.query(
            `INSERT INTO books (title, isbn, author_id, genre_id, description, total_copies, available_copies, publisher, published_year, pages, language, location, image_url)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [title, isbn || null, author_id || null, genre_id || null, description || null, copies, copies,
             publisher || null, published_year || null, pages || null, language || 'English', location || null, image_url || null]
        );
        res.status(201).json({ success: true, message: 'Book added successfully', bookId: result.insertId });
    } catch (err) {
        console.error('Add book error:', err);
        res.status(500).json({ success: false, message: 'Server error' });
    }
};

// PUT /api/books/:id (admin)
const updateBook = async (req, res) => {
    try {
        const { title, isbn, author_id, genre_id, description, total_copies, publisher, published_year, pages, language, location, image_url } = req.body;
        const [current] = await db.query('SELECT * FROM books WHERE id = ?', [req.params.id]);
        if (current.length === 0) return res.status(404).json({ success: false, message: 'Book not found' });

        const book = current[0];
        const newTotal = parseInt(total_copies) || book.total_copies;
        const diff = newTotal - book.total_copies;
        const newAvailable = Math.max(0, book.available_copies + diff);

        await db.query(
            `UPDATE books SET title=?, isbn=?, author_id=?, genre_id=?, description=?, total_copies=?, available_copies=?,
             publisher=?, published_year=?, pages=?, language=?, location=?, image_url=? WHERE id=?`,
            [title || book.title, isbn || book.isbn, author_id || book.author_id, genre_id || book.genre_id,
             description || book.description, newTotal, newAvailable, publisher || book.publisher,
             published_year || book.published_year, pages || book.pages, language || book.language,
             location || book.location, image_url !== undefined ? (image_url || null) : book.image_url, req.params.id]
        );
        res.json({ success: true, message: 'Book updated successfully' });
    } catch (err) {
        console.error('Update book error:', err);
        res.status(500).json({ success: false, message: 'Server error' });
    }
};

// DELETE /api/books/:id (admin)
const deleteBook = async (req, res) => {
    try {
        // Check for active issues before deleting
        const [activeIssues] = await db.query(
            `SELECT COUNT(*) as cnt FROM book_issues WHERE book_id = ? AND status IN ('issued','overdue')`,
            [req.params.id]
        );
        if (activeIssues[0].cnt > 0) {
            return res.status(400).json({ success: false, message: `Cannot delete: ${activeIssues[0].cnt} active issue(s) exist for this book.` });
        }
        // Remove local uploaded image if exists
        const [books] = await db.query('SELECT image_url FROM books WHERE id = ?', [req.params.id]);
        if (books.length > 0 && books[0].image_url && books[0].image_url.startsWith('/uploads/')) {
            const imgPath = path.join(__dirname, '..', 'frontend', books[0].image_url);
            if (fs.existsSync(imgPath)) fs.unlinkSync(imgPath);
        }
        const [result] = await db.query('DELETE FROM books WHERE id = ?', [req.params.id]);
        if (result.affectedRows === 0)
            return res.status(404).json({ success: false, message: 'Book not found' });
        res.json({ success: true, message: 'Book deleted successfully' });
    } catch (err) {
        console.error('Delete book error:', err);
        res.status(500).json({ success: false, message: 'Server error' });
    }
};

// POST /api/books/:id/upload-image (admin) — upload a local cover image
const multer = require('multer');
const uploadsDir = path.join(__dirname, '..', 'frontend', 'uploads');
if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir, { recursive: true });

const storage = multer.diskStorage({
    destination: (req, file, cb) => cb(null, uploadsDir),
    filename: (req, file, cb) => {
        const ext = path.extname(file.originalname);
        cb(null, `book_${req.params.id}_${Date.now()}${ext}`);
    }
});
const imageFilter = (req, file, cb) => {
    if (file.mimetype.startsWith('image/')) cb(null, true);
    else cb(new Error('Only image files allowed'), false);
};
const upload = multer({ storage, fileFilter: imageFilter, limits: { fileSize: 5 * 1024 * 1024 } });

const uploadBookImage = [upload.single('cover'), async (req, res) => {
    try {
        if (!req.file) return res.status(400).json({ success: false, message: 'No image uploaded' });
        const imageUrl = `/uploads/${req.file.filename}`;
        await db.query('UPDATE books SET image_url = ? WHERE id = ?', [imageUrl, req.params.id]);
        res.json({ success: true, message: 'Cover image uploaded', image_url: imageUrl });
    } catch (err) {
        console.error('Upload image error:', err);
        res.status(500).json({ success: false, message: err.message || 'Server error' });
    }
}];

// GET /api/books/authors/list
const getAuthors = async (req, res) => {
    try {
        const [authors] = await db.query('SELECT * FROM authors ORDER BY name');
        res.json({ success: true, authors });
    } catch (err) {
        res.status(500).json({ success: false, message: 'Server error' });
    }
};

// GET /api/books/genres/list
const getGenres = async (req, res) => {
    try {
        const [genres] = await db.query('SELECT * FROM genres ORDER BY name');
        res.json({ success: true, genres });
    } catch (err) {
        res.status(500).json({ success: false, message: 'Server error' });
    }
};

// POST /api/books/authors (admin)
const addAuthor = async (req, res) => {
    try {
        const { name, bio } = req.body;
        if (!name) return res.status(400).json({ success: false, message: 'Author name is required' });
        const [result] = await db.query('INSERT INTO authors (name, bio) VALUES (?, ?)', [name, bio || null]);
        res.status(201).json({ success: true, message: 'Author added', authorId: result.insertId });
    } catch (err) {
        res.status(500).json({ success: false, message: 'Server error' });
    }
};

// POST /api/books/genres (admin)
const addGenre = async (req, res) => {
    try {
        const { name, description } = req.body;
        if (!name) return res.status(400).json({ success: false, message: 'Genre name is required' });
        const [result] = await db.query('INSERT INTO genres (name, description) VALUES (?, ?)', [name, description || null]);
        res.status(201).json({ success: true, message: 'Genre added', genreId: result.insertId });
    } catch (err) {
        res.status(500).json({ success: false, message: 'Server error' });
    }
};

module.exports = { getAllBooks, getBook, addBook, updateBook, deleteBook, getAuthors, getGenres, addAuthor, addGenre, uploadBookImage };
