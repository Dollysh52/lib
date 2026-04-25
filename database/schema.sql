-- ============================================================
-- LIBRARY MANAGEMENT SYSTEM - DATABASE SCHEMA
-- ============================================================

CREATE DATABASE IF NOT EXISTS library_management;
USE library_management;

-- ============================================================
-- USERS TABLE
-- ============================================================
CREATE TABLE IF NOT EXISTS users (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    email VARCHAR(150) UNIQUE NOT NULL,
    password VARCHAR(255) NOT NULL,
    role ENUM('admin', 'user') DEFAULT 'user',
    phone VARCHAR(20),
    address TEXT,
    profile_pic VARCHAR(255),
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

-- ============================================================
-- AUTHORS TABLE
-- ============================================================
CREATE TABLE IF NOT EXISTS authors (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(150) NOT NULL,
    bio TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- ============================================================
-- GENRES TABLE
-- ============================================================
CREATE TABLE IF NOT EXISTS genres (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(100) NOT NULL UNIQUE,
    description TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- ============================================================
-- BOOKS TABLE
-- ============================================================
CREATE TABLE IF NOT EXISTS books (
    id INT AUTO_INCREMENT PRIMARY KEY,
    title VARCHAR(255) NOT NULL,
    isbn VARCHAR(20) UNIQUE,
    author_id INT,
    genre_id INT,
    description TEXT,
    cover_image VARCHAR(255),
    total_copies INT DEFAULT 1,
    available_copies INT DEFAULT 1,
    publisher VARCHAR(150),
    published_year INT,
    language VARCHAR(50) DEFAULT 'English',
    pages INT,
    location VARCHAR(100),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (author_id) REFERENCES authors(id) ON DELETE SET NULL,
    FOREIGN KEY (genre_id) REFERENCES genres(id) ON DELETE SET NULL
);

-- ============================================================
-- BOOK ISSUES TABLE
-- ============================================================
CREATE TABLE IF NOT EXISTS book_issues (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    book_id INT NOT NULL,
    issue_date DATE NOT NULL,
    due_date DATE NOT NULL,
    return_date DATE,
    fine_amount DECIMAL(10,2) DEFAULT 0.00,
    fine_paid BOOLEAN DEFAULT FALSE,
    status ENUM('issued', 'returned', 'overdue') DEFAULT 'issued',
    notes TEXT,
    issued_by INT,
    returned_to INT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (book_id) REFERENCES books(id) ON DELETE CASCADE,
    FOREIGN KEY (issued_by) REFERENCES users(id) ON DELETE SET NULL,
    FOREIGN KEY (returned_to) REFERENCES users(id) ON DELETE SET NULL
);

-- ============================================================
-- RESERVATIONS TABLE
-- ============================================================
CREATE TABLE IF NOT EXISTS reservations (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    book_id INT NOT NULL,
    reservation_date TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    expiry_date TIMESTAMP,
    status ENUM('pending', 'notified', 'confirmed', 'cancelled', 'expired') DEFAULT 'pending',
    notification_sent BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (book_id) REFERENCES books(id) ON DELETE CASCADE
);

-- ============================================================
-- NOTIFICATIONS TABLE
-- ============================================================
CREATE TABLE IF NOT EXISTS notifications (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    title VARCHAR(255) NOT NULL,
    message TEXT NOT NULL,
    type ENUM('due_reminder', 'overdue', 'reservation_ready', 'fine_alert', 'general') DEFAULT 'general',
    is_read BOOLEAN DEFAULT FALSE,
    related_book_id INT,
    related_issue_id INT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (related_book_id) REFERENCES books(id) ON DELETE SET NULL,
    FOREIGN KEY (related_issue_id) REFERENCES book_issues(id) ON DELETE SET NULL
);

-- ============================================================
-- FINE SETTINGS TABLE
-- ============================================================
CREATE TABLE IF NOT EXISTS fine_settings (
    id INT AUTO_INCREMENT PRIMARY KEY,
    fine_per_day DECIMAL(10,2) DEFAULT 2.00,
    max_issue_days INT DEFAULT 14,
    max_renewals INT DEFAULT 2,
    grace_period_days INT DEFAULT 1,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

-- ============================================================
-- SEED DATA
-- ============================================================

-- Default Admin User (password: Admin@123)
INSERT INTO users (name, email, password, role) VALUES
('Admin User', 'admin@library.com', '$2b$10$rQZ9uv.OBjJH1XqkKnYzAuT1.cHJrSJqYoJ0Gj2wf4mE3pIwXyvLW', 'admin');

-- Default Fine Settings
INSERT INTO fine_settings (fine_per_day, max_issue_days, max_renewals, grace_period_days) VALUES
(2.00, 14, 2, 1);

-- Sample Authors
INSERT INTO authors (name, bio) VALUES
('J.K. Rowling', 'British author, best known for the Harry Potter series.'),
('George Orwell', 'English novelist known for dystopian fiction.'),
('Agatha Christie', 'Queen of Crime, prolific mystery writer.'),
('Yuval Noah Harari', 'Israeli historian and author of Sapiens.'),
('Paulo Coelho', 'Brazilian author known for The Alchemist.'),
('Stephen Hawking', 'Theoretical physicist and bestselling science author.'),
('Chimamanda Ngozi Adichie', 'Nigerian author, feminist icon.'),
('Dan Brown', 'American author known for thriller novels.');

-- Sample Genres
INSERT INTO genres (name, description) VALUES
('Fiction', 'Imaginative narrative works'),
('Non-Fiction', 'Factual and real-world narratives'),
('Science Fiction', 'Speculative fiction involving science and technology'),
('Mystery', 'Fiction focused on solving crimes or puzzles'),
('Fantasy', 'Fiction involving magic and supernatural elements'),
('Biography', 'Life stories of real people'),
('Self-Help', 'Guides for personal improvement'),
('Science', 'Books on scientific topics');

-- Sample Books
INSERT INTO books (title, isbn, author_id, genre_id, description, total_copies, available_copies, publisher, published_year, pages) VALUES
('Harry Potter and the Philosopher Stone', '978-0-7475-3269-9', 1, 5, 'The first book in the Harry Potter series about a young wizard.', 3, 3, 'Bloomsbury', 1997, 223),
('Animal Farm', '978-0-452-28424-1', 2, 1, 'A satirical allegorical novella reflecting events leading up to the Russian Revolution.', 2, 2, 'Secker & Warburg', 1945, 112),
('1984', '978-0-452-28423-4', 2, 3, 'A dystopian novel set in a totalitarian society ruled by Big Brother.', 2, 2, 'Secker & Warburg', 1949, 328),
('Murder on the Orient Express', '978-0-00-712036-3', 3, 4, 'Hercule Poirot investigates a murder on a luxury train.', 2, 2, 'Collins Crime Club', 1934, 274),
('Sapiens: A Brief History of Humankind', '978-0-06-231609-7', 4, 2, 'A narrative history of humankind from the Stone Age to the modern era.', 3, 3, 'Harper', 2015, 443),
('The Alchemist', '978-0-06-112241-5', 5, 1, 'A philosophical novel about a young Andalusian shepherd on a journey of self-discovery.', 3, 3, 'HarperTorch', 1988, 197),
('A Brief History of Time', '978-0-553-38016-3', 6, 8, 'Explores the universe, black holes, and the nature of time.', 2, 2, 'Bantam Books', 1988, 212),
('Half of a Yellow Sun', '978-1-4000-9551-9', 7, 1, 'Set in Nigeria during the Biafran war, following three characters.', 2, 2, 'Knopf', 2006, 435),
('The Da Vinci Code', '978-0-385-50420-5', 8, 4, 'A mystery thriller involving art, religion, and conspiracy.', 3, 3, 'Doubleday', 2003, 689),
('Harry Potter and the Chamber of Secrets', '978-0-439-06486-6', 1, 5, 'Harry Potters second year at Hogwarts brings new dangers.', 2, 2, 'Bloomsbury', 1998, 251),
('Homo Deus: A Brief History of Tomorrow', '978-0-06-264012-7', 4, 2, 'Explores the future of humanity beyond conventional history.', 2, 2, 'Harper', 2017, 464),
('We Should All Be Feminists', '978-1-101-91176-2', 7, 2, 'An essay on the meaning of modern feminism.', 3, 3, 'Anchor', 2014, 64);
