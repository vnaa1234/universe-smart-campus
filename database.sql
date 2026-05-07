 -- ============================================================
-- UniVerse Database - finaluniverse
-- Run: mysql -u root -p < database.sql
-- ============================================================

DROP DATABASE IF EXISTS finaluniverse;
CREATE DATABASE finaluniverse CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE finaluniverse;

-- ============================================================
-- USERS TABLE
-- ============================================================
CREATE TABLE users (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    email VARCHAR(150) UNIQUE NOT NULL,
    password VARCHAR(255) NOT NULL,
    role ENUM('student', 'faculty', 'admin') NOT NULL,
    is_verified BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

-- ============================================================
-- STUDENTS TABLE
-- ============================================================
CREATE TABLE students (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL UNIQUE,
    student_id VARCHAR(50) UNIQUE NOT NULL,
    name VARCHAR(100) NOT NULL,
    course VARCHAR(50) NOT NULL,
    branch VARCHAR(100) DEFAULT NULL,
    points INT DEFAULT 0,
    badges JSON DEFAULT ('[]'),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- ============================================================
-- FACULTY TABLE
-- ============================================================
CREATE TABLE faculty (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL UNIQUE,
    faculty_id VARCHAR(50) UNIQUE NOT NULL,
    name VARCHAR(100) NOT NULL,
    department VARCHAR(100) DEFAULT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- ============================================================
-- SUBJECTS TABLE
-- ============================================================
CREATE TABLE subjects (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(150) NOT NULL,
    code VARCHAR(20) DEFAULT NULL,
    course VARCHAR(50) NOT NULL,
    branch VARCHAR(100) DEFAULT NULL,
    credits INT DEFAULT 3,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- ============================================================
-- FACULTY-SUBJECTS MAPPING
-- ============================================================
CREATE TABLE faculty_subjects (
    id INT AUTO_INCREMENT PRIMARY KEY,
    faculty_id INT NOT NULL,
    subject_id INT NOT NULL,
    UNIQUE KEY unique_fs (faculty_id, subject_id),
    FOREIGN KEY (faculty_id) REFERENCES faculty(id) ON DELETE CASCADE,
    FOREIGN KEY (subject_id) REFERENCES subjects(id) ON DELETE CASCADE
);

-- ============================================================
-- ATTENDANCE TABLE
-- ============================================================
CREATE TABLE attendance (
    id INT AUTO_INCREMENT PRIMARY KEY,
    student_id INT NOT NULL,
    subject_id INT NOT NULL,
    date DATE NOT NULL,
    status ENUM('present', 'absent', 'late') NOT NULL DEFAULT 'absent',
    marked_by INT DEFAULT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY unique_attendance (student_id, subject_id, date),
    FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE,
    FOREIGN KEY (subject_id) REFERENCES subjects(id) ON DELETE CASCADE
);

-- ============================================================
-- TIMETABLE TABLE
-- ============================================================
CREATE TABLE timetable (
    id INT AUTO_INCREMENT PRIMARY KEY,
    course VARCHAR(50) NOT NULL,
    branch VARCHAR(100) DEFAULT NULL,
    day ENUM('Monday','Tuesday','Wednesday','Thursday','Friday','Saturday') NOT NULL,
    time_slot VARCHAR(50) NOT NULL,
    subject_id INT DEFAULT NULL,
    faculty_id INT DEFAULT NULL,
    room VARCHAR(50) DEFAULT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (subject_id) REFERENCES subjects(id) ON DELETE SET NULL,
    FOREIGN KEY (faculty_id) REFERENCES faculty(id) ON DELETE SET NULL
);

-- ============================================================
-- NOTICES TABLE
-- ============================================================
CREATE TABLE notices (
    id INT AUTO_INCREMENT PRIMARY KEY,
    posted_by INT NOT NULL,
    posted_by_role ENUM('admin', 'faculty') NOT NULL DEFAULT 'admin',
    title VARCHAR(200) NOT NULL,
    content TEXT NOT NULL,
    course VARCHAR(50) DEFAULT NULL,
    branch VARCHAR(100) DEFAULT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (posted_by) REFERENCES users(id) ON DELETE CASCADE
);

-- ============================================================
-- RESOURCES TABLE
-- ============================================================
CREATE TABLE resources (
    id INT AUTO_INCREMENT PRIMARY KEY,
    uploaded_by INT NOT NULL,
    uploaded_by_role ENUM('admin', 'faculty') NOT NULL DEFAULT 'faculty',
    title VARCHAR(200) NOT NULL,
    description TEXT DEFAULT NULL,
    file_path VARCHAR(500) NOT NULL,
    file_name VARCHAR(200) DEFAULT NULL,
    file_type VARCHAR(100) DEFAULT NULL,
    file_size INT DEFAULT NULL,
    course VARCHAR(50) DEFAULT NULL,
    branch VARCHAR(100) DEFAULT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (uploaded_by) REFERENCES users(id) ON DELETE CASCADE
);

-- ============================================================
-- ASSIGNMENTS TABLE (student submissions)
-- ============================================================
CREATE TABLE assignments (
    id INT AUTO_INCREMENT PRIMARY KEY,
    student_id INT NOT NULL,
    subject_id INT NOT NULL,
    title VARCHAR(200) NOT NULL,
    file_path VARCHAR(500) NOT NULL,
    file_name VARCHAR(200) DEFAULT NULL,
    status ENUM('submitted', 'late', 'graded') DEFAULT 'submitted',
    grade VARCHAR(10) DEFAULT NULL,
    feedback TEXT DEFAULT NULL,
    submitted_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE,
    FOREIGN KEY (subject_id) REFERENCES subjects(id) ON DELETE CASCADE
);

-- ============================================================
-- ASSIGNMENT DEADLINES TABLE (faculty creates)
-- ============================================================
CREATE TABLE assignment_deadlines (
    id INT AUTO_INCREMENT PRIMARY KEY,
    subject_id INT NOT NULL,
    title VARCHAR(200) NOT NULL,
    description TEXT DEFAULT NULL,
    deadline DATETIME NOT NULL,
    created_by INT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (subject_id) REFERENCES subjects(id) ON DELETE CASCADE,
    FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE CASCADE
);

-- ============================================================
-- NOTIFICATIONS TABLE
-- ============================================================
CREATE TABLE notifications (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    message TEXT NOT NULL,
    type ENUM('notice', 'resource', 'assignment', 'attendance', 'forum', 'general') DEFAULT 'general',
    is_read BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- ============================================================
-- OTP STORE TABLE
-- ============================================================
CREATE TABLE otp_store (
    id INT AUTO_INCREMENT PRIMARY KEY,
    email VARCHAR(150) NOT NULL,
    otp VARCHAR(10) NOT NULL,
    purpose ENUM('signup', 'forgot_password') DEFAULT 'signup',
    expires_at DATETIME NOT NULL,
    verified BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- ============================================================
-- ACTIVITY LOG TABLE
-- ============================================================
CREATE TABLE activity_log (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    action VARCHAR(200) NOT NULL,
    details TEXT DEFAULT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- ============================================================
-- FORUM QUESTIONS TABLE
-- ============================================================
CREATE TABLE forum_questions (
    id INT AUTO_INCREMENT PRIMARY KEY,
    student_id INT NOT NULL,
    course VARCHAR(50) NOT NULL,
    branch VARCHAR(100) DEFAULT NULL,
    question TEXT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE
);

-- ============================================================
-- FORUM ANSWERS TABLE
-- ============================================================
CREATE TABLE forum_answers (
    id INT AUTO_INCREMENT PRIMARY KEY,
    question_id INT NOT NULL,
    student_id INT NOT NULL,
    answer TEXT NOT NULL,
    upvotes INT DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (question_id) REFERENCES forum_questions(id) ON DELETE CASCADE,
    FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE
);

-- ============================================================
-- FORUM UPVOTES TABLE
-- ============================================================
CREATE TABLE forum_upvotes (
    id INT AUTO_INCREMENT PRIMARY KEY,
    answer_id INT NOT NULL,
    student_id INT NOT NULL,
    UNIQUE KEY unique_upvote (answer_id, student_id),
    FOREIGN KEY (answer_id) REFERENCES forum_answers(id) ON DELETE CASCADE,
    FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE
);

-- ============================================================
-- SEED DATA
-- ============================================================

-- Passwords (all are: Admin@123 for admin, Student@123 for students, Faculty@123 for faculty)
-- Generated with bcrypt salt 10

-- ADMIN USER (password: Admin@123)
INSERT INTO users (name, email, password, role, is_verified) VALUES
('Administrator', 'admin@universe.edu', '$2b$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'admin', TRUE);
-- Note: The hash above is for 'password' - we'll use a proper seed script

-- We will use the seed.js script instead for proper password hashing
-- The above is just a placeholder; run: node backend/seed.js after setup

-- ============================================================
-- SUBJECTS SEED DATA
-- ============================================================
INSERT INTO subjects (name, code, course, branch, credits) VALUES
-- BTech Computer Science
('Data Structures & Algorithms', 'CS301', 'BTech', 'Computer Science', 4),
('Database Management Systems', 'CS302', 'BTech', 'Computer Science', 4),
('Operating Systems', 'CS303', 'BTech', 'Computer Science', 4),
('Computer Networks', 'CS304', 'BTech', 'Computer Science', 3),
('Software Engineering', 'CS305', 'BTech', 'Computer Science', 3),
('Web Technologies', 'CS306', 'BTech', 'Computer Science', 3),
-- BTech Mechanical
('Engineering Mechanics', 'ME301', 'BTech', 'Mechanical', 4),
('Thermodynamics', 'ME302', 'BTech', 'Mechanical', 4),
('Fluid Mechanics', 'ME303', 'BTech', 'Mechanical', 3),
('Machine Design', 'ME304', 'BTech', 'Mechanical', 4),
-- BCA
('Programming in C', 'BCA101', 'BCA', NULL, 4),
('Web Development', 'BCA102', 'BCA', NULL, 3),
('Database Systems', 'BCA103', 'BCA', NULL, 4),
('Computer Organization', 'BCA104', 'BCA', NULL, 3),
-- BBA
('Business Communication', 'BBA101', 'BBA', NULL, 3),
('Financial Accounting', 'BBA102', 'BBA', NULL, 4),
('Marketing Management', 'BBA103', 'BBA', NULL, 3),
('Human Resource Management', 'BBA104', 'BBA', NULL, 3),
-- MBA
('Strategic Management', 'MBA501', 'MBA', NULL, 4),
('Financial Management', 'MBA502', 'MBA', NULL, 4),
('Operations Management', 'MBA503', 'MBA', NULL, 3),
('Business Analytics', 'MBA504', 'MBA', NULL, 3);

-- ============================================================
-- TIMETABLE SEED DATA (BTech CS)
-- ============================================================
INSERT INTO timetable (course, branch, day, time_slot, subject_id, room) VALUES
('BTech', 'Computer Science', 'Monday', '09:00 AM - 10:00 AM', 1, 'Room 101'),
('BTech', 'Computer Science', 'Monday', '10:00 AM - 11:00 AM', 2, 'Room 102'),
('BTech', 'Computer Science', 'Monday', '11:15 AM - 12:15 PM', 3, 'Room 101'),
('BTech', 'Computer Science', 'Tuesday', '09:00 AM - 10:00 AM', 4, 'Room 103'),
('BTech', 'Computer Science', 'Tuesday', '10:00 AM - 11:00 AM', 5, 'Room 104'),
('BTech', 'Computer Science', 'Tuesday', '11:15 AM - 12:15 PM', 6, 'Lab 1'),
('BTech', 'Computer Science', 'Wednesday', '09:00 AM - 10:00 AM', 1, 'Room 101'),
('BTech', 'Computer Science', 'Wednesday', '10:00 AM - 11:00 AM', 2, 'Room 102'),
('BTech', 'Computer Science', 'Thursday', '09:00 AM - 10:00 AM', 3, 'Room 101'),
('BTech', 'Computer Science', 'Thursday', '10:00 AM - 11:00 AM', 4, 'Room 103'),
('BTech', 'Computer Science', 'Friday', '09:00 AM - 10:00 AM', 5, 'Room 104'),
('BTech', 'Computer Science', 'Friday', '10:00 AM - 11:00 AM', 6, 'Lab 1'),
-- BCA Timetable
('BCA', NULL, 'Monday', '09:00 AM - 10:00 AM', 11, 'Room 201'),
('BCA', NULL, 'Monday', '10:00 AM - 11:00 AM', 12, 'Room 202'),
('BCA', NULL, 'Tuesday', '09:00 AM - 10:00 AM', 13, 'Room 201'),
('BCA', NULL, 'Tuesday', '10:00 AM - 11:00 AM', 14, 'Room 203'),
('BCA', NULL, 'Wednesday', '09:00 AM - 10:00 AM', 11, 'Room 201'),
('BCA', NULL, 'Thursday', '09:00 AM - 10:00 AM', 12, 'Room 202'),
('BCA', NULL, 'Friday', '09:00 AM - 10:00 AM', 13, 'Room 201');

ALTER TABLE assignments ADD COLUMN faculty_id INT DEFAULT NULL;
ALTER TABLE assignments ADD CONSTRAINT fk_assignment_faculty FOREIGN KEY (faculty_id) REFERENCES faculty(id) ON DELETE SET NULL;