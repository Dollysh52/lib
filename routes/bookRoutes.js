const express = require('express');
const router = express.Router();
const { getAllBooks, getBook, addBook, updateBook, deleteBook, getAuthors, getGenres, addAuthor, addGenre, uploadBookImage } = require('../controllers/bookController');
const { authenticateToken, isAdmin } = require('../middleware/auth');

router.get('/', getAllBooks);
router.get('/authors/list', getAuthors);
router.get('/genres/list', getGenres);
router.get('/:id', getBook);

// Admin only
router.post('/', authenticateToken, isAdmin, addBook);
router.put('/:id', authenticateToken, isAdmin, updateBook);
router.delete('/:id', authenticateToken, isAdmin, deleteBook);
router.post('/authors', authenticateToken, isAdmin, addAuthor);
router.post('/genres', authenticateToken, isAdmin, addGenre);
router.post('/:id/upload-image', authenticateToken, isAdmin, ...uploadBookImage);

module.exports = router;
