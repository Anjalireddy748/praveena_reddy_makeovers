require('dotenv').config();
const express = require('express');
const session = require('express-session');
const SQLiteStore = require('connect-sqlite3')(session);
const bcrypt = require('bcryptjs');
const multer = require('multer');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const app = express();
const ROOT = __dirname;
const DATA = path.join(ROOT, 'data');
const UPLOADS = path.join(ROOT, 'uploads');
for (const dir of [DATA, UPLOADS]) fs.mkdirSync(dir, { recursive: true });
const PORT = Number(process.env.PORT || 3000);
const USERNAME = process.env.ADMIN_USERNAME || 'praveena';
const PASSWORD = process.env.ADMIN_PASSWORD;
const SESSION_SECRET = process.env.SESSION_SECRET;
if (!PASSWORD || PASSWORD.length < 12 || !SESSION_SECRET || SESSION_SECRET.length < 32) {
  console.error('Set ADMIN_PASSWORD (12+ characters) and SESSION_SECRET (32+ characters) in .env.');
  process.exit(1);
}

const readJson = (file, fallback) => {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return fallback; }
};
const writeJson = (file, value) => {
  const tmp = file + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(value, null, 2));
  fs.renameSync(tmp, file);
};
const photosFile = path.join(DATA, 'photos.json');
const feedbackFile = path.join(DATA, 'feedback.json');
if (!fs.existsSync(photosFile)) writeJson(photosFile, []);
if (!fs.existsSync(feedbackFile)) writeJson(feedbackFile, []);

const ADMIN_PASSWORD_HASH = bcrypt.hashSync(PASSWORD, 12);

app.disable('x-powered-by');
app.use(helmet({ contentSecurityPolicy: { directives: {
  defaultSrc: ["'self'"], imgSrc: ["'self'", 'data:'], styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'], fontSrc: ["'self'", 'https://fonts.gstatic.com'], scriptSrc: ["'self'"], connectSrc: ["'self'"], objectSrc: ["'none'"], frameAncestors: ["'none'"]
}}}));
app.use(express.json({ limit: '30kb' }));
app.use(express.urlencoded({ extended: false, limit: '30kb' }));
app.use(session({
  store: new SQLiteStore({ db: 'sessions.sqlite', dir: DATA, table: 'sessions' }),
  name: 'pr_makeovers_admin', secret: SESSION_SECRET, resave: false, saveUninitialized: false,
  cookie: { httpOnly: true, sameSite: 'strict', secure: process.env.NODE_ENV === 'production', maxAge: 8 * 60 * 60 * 1000 }
}));
const loginLimiter = rateLimit({ windowMs: 15 *  60 * 1000, limit: 8, standardHeaders: 'draft-7', legacyHeaders: false, message: { error: 'Too many login attempts. Try again later.' } });
const feedbackLimiter = rateLimit({ windowMs: 60 * 60 * 1000, limit: 5, standardHeaders: 'draft-7', legacyHeaders: false });
const requireAdmin = (req, res, next) => req.session && req.session.isAdmin ? next() : res.status(401).json({ error: 'Please sign in as Praveena.' });

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOADS),
  filename: (_req, file, cb) => cb(null, crypto.randomBytes(16).toString('hex') + path.extname(file.originalname).toLowerCase())
});
const upload = multer({ storage, limits: { fileSize: 5 * 1024 * 1024, files: 1 }, fileFilter: (_req, file, cb) => {
  const allowed = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp' };
  if (!allowed[file.mimetype]) return cb(new Error('Only JPG, PNG and WEBP images are allowed.'));
  file.safeExt = allowed[file.mimetype]; cb(null, true);
}});

app.get('/api/gallery', (_req, res) => res.json(readJson(photosFile, [])));
app.get('/api/feedback', (_req, res) => res.json(readJson(feedbackFile, []).filter(x => x.status === 'approved')));
app.post('/api/feedback', feedbackLimiter, (req, res) => {
  const name = String(req.body.name || '').trim().slice(0, 60);
  const message = String(req.body.message || '').trim().slice(0, 700);
  if (name.length < 2 || message.length < 8) return res.status(400).json({ error: 'Please enter your name and a little more feedback.' });
  const items = readJson(feedbackFile, []);
  items.unshift({ id: crypto.randomUUID(), name, message, status: 'pending', createdAt: new Date().toISOString() });
  writeJson(feedbackFile, items);
  res.status(201).json({ message: 'Thank you! Your feedback has been sent for review.' });
});

app.post('/api/admin/login', loginLimiter, async (req, res) => {
  const username = String(req.body.username || '');
  const password = String(req.body.password || '');
  const validUser = username.length === USERNAME.length && crypto.timingSafeEqual(Buffer.from(username), Buffer.from(USERNAME));
  const validPass = password.length <= 200 && await bcrypt.compare(password, ADMIN_PASSWORD_HASH);
  if (!validUser || !validPass) return res.status(401).json({ error: 'Incorrect username or password.' });
  req.session.regenerate(err => {
    if (err) return res.status(500).json({ error: 'Could not start a secure session.' });
    req.session.isAdmin = true;
    req.session.adminName = 'Praveena';
    res.json({ message: 'Signed in.' });
  });
});
app.post('/api/admin/logout', requireAdmin, (req, res) => req.session.destroy(() => res.json({ message: 'Signed out.' })));
app.get('/api/admin/me', requireAdmin, (_req, res) => res.json({ name: 'Praveena' }));
app.get('/api/admin/feedback', requireAdmin, (_req, res) => res.json(readJson(feedbackFile, [])));
app.patch('/api/admin/feedback/:id', requireAdmin, (req, res) => {
  const status = req.body.status;
  if (!['approved', 'pending'].includes(status)) return res.status(400).json({ error: 'Invalid status.' });
  const items = readJson(feedbackFile, []); const item = items.find(x => x.id === req.params.id);
  if (!item) return res.status(404).json({ error: 'Feedback not found.' });
  item.status = status; writeJson(feedbackFile, items); res.json({ message: 'Feedback updated.' });
});
app.delete('/api/admin/feedback/:id', requireAdmin, (req, res) => {
  const items = readJson(feedbackFile, []); const next = items.filter(x => x.id !== req.params.id);
  if (next.length === items.length) return res.status(404).json({ error: 'Feedback not found.' });
  writeJson(feedbackFile, next); res.json({ message: 'Feedback deleted.' });
});
app.post('/api/admin/photos', requireAdmin, upload.single('photo'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'Choose a photo first.' });
  const items = readJson(photosFile, []);
  const photo = { id: crypto.randomUUID(), url: '/uploads/' + req.file.filename, caption: String(req.body.caption || '').trim().slice(0, 80), createdAt: new Date().toISOString() };
  items.unshift(photo); writeJson(photosFile, items); res.status(201).json(photo);
});
app.delete('/api/admin/photos/:id', requireAdmin, (req, res) => {
  const items = readJson(photosFile, []); const photo = items.find(x => x.id === req.params.id);
  if (!photo) return res.status(404).json({ error: 'Photo not found.' });
  const filename = path.basename(photo.url); const full = path.join(UPLOADS, filename);
  if (fs.existsSync(full)) fs.unlinkSync(full);
  writeJson(photosFile, items.filter(x => x.id !== req.params.id)); res.json({ message: 'Photo deleted.' });
});

app.use('/uploads', express.static(UPLOADS, { fallthrough: false, maxAge: '1d' }));
app.use('/admin-assets', express.static(path.join(ROOT, 'private')));
app.use('/admin', (req, res) => {
  if (req.path === '/login' || req.path === '/login.html') return res.sendFile(path.join(ROOT, 'private', 'login.html'));
  if (req.path === '/' || req.path === '/dashboard' || req.path === '/dashboard.html') {
    if (!req.session.isAdmin) return res.redirect('/admin/login');
    return res.sendFile(path.join(ROOT, 'private', 'dashboard.html'));
  }
  res.status(404).send('Not found');
});
app.use(express.static(path.join(ROOT, 'public')));
app.get('*', (_req, res) => res.sendFile(path.join(ROOT, 'public', 'index.html')));
app.use((err, _req, res, _next) => {
  console.error(err.message);
  const status = err instanceof multer.MulterError ? 400 : 400;
  res.status(status).json({ error: err.message || 'Something went wrong.' });
});
app.listen(PORT, () => console.log(`Praveena Reddy Makeovers running on port ${PORT}`));
