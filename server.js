require('dotenv').config();
const express = require('express');
const bodyParser = require('body-parser');
const cors = require('cors');
const session = require('express-session');
const methodOverride = require('method-override');
const bcrypt = require('bcryptjs');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const helmet = require('helmet');
const { sequelize, createDatabaseIfNotExists } = require('./config/database');
const Job = require('./models/Job');
const Applicant = require('./models/Applicant');
const Hired = require('./models/Hired');

// Initialize relationships between models
const models = { Job, Applicant, Hired };
Object.keys(models).forEach(modelName => {
  if (models[modelName].associate) {
    models[modelName].associate(models);
  }
});
const jobRoutes = require('./routes/jobs');
const adminRoutes = require('./routes/admin');
const applicationRoutes = require('./routes/applications');

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.disable('x-powered-by');
app.use(helmet());
app.use(cors());
app.use(bodyParser.json());
app.use(bodyParser.urlencoded({ extended: true }));
app.use(methodOverride('_method'));

// Sessions for admin authentication
// Trust reverse proxy (e.g., Nginx) so secure cookies work behind HTTPS
app.set('trust proxy', 1);
app.use(
  session({
    secret: process.env.SESSION_SECRET || 'supersecret-session-key',
    resave: false,
    saveUninitialized: false,
    proxy: process.env.NODE_ENV === 'production',
    cookie: {
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      httpOnly: true,
    },
  })
);

// View engine and static assets
app.set('view engine', 'ejs');
app.set('views', __dirname + '/views');
app.use(express.static(__dirname + '/public'));

// Multer storage configuration
const uploadDir = path.join(__dirname, 'public', 'uploads');
// Ensure upload directory exists
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}
const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, uploadDir);
  },
  filename: function (req, file, cb) {
    const ext = path.extname(file.originalname).toLowerCase();
    const base = path.basename(file.originalname, ext).replace(/[^a-zA-Z0-9-_]/g, '_');
    cb(null, `${Date.now()}_${base}${ext}`);
  }
});
const fileFilter = (req, file, cb) => {
  const allowed = ['.png', '.jpg', '.jpeg', '.gif', '.webp'];
  const ext = path.extname(file.originalname).toLowerCase();
  if (!allowed.includes(ext)) {
    return cb(new Error('صيغة ملف غير مسموحة. المسموح: png, jpg, jpeg, gif, webp'));
  }
  cb(null, true);
};
const upload = multer({ storage, fileFilter, limits: { fileSize: 5 * 1024 * 1024 } });

// Test database connection and sync models
async function initializeDatabase() {
  try {
    // First, create database if it doesn't exist
    await createDatabaseIfNotExists();
    
    // Then connect to the database
    await sequelize.authenticate();
    console.log('Database connection established successfully.');
    
    // Sync models with database (creates tables if they don't exist)
    await sequelize.sync({ alter: true });
    console.log('Database models synchronized successfully.');
  } catch (error) {
    console.error('Unable to connect to the database:', error);
    console.error('Make sure MySQL is running and credentials are correct.');
  }
}

// Helpers: admin auth
const ADMIN_USERNAME = process.env.ADMIN_USERNAME || 'admin';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || '';
const ADMIN_PASSWORD_HASH = process.env.ADMIN_PASSWORD_HASH || '';

async function verifyAdminPassword(input) {
  if (ADMIN_PASSWORD_HASH) {
    return bcrypt.compare(input, ADMIN_PASSWORD_HASH);
  }
  return input === ADMIN_PASSWORD;
}

function ensureAdmin(req, res, next) {
  if (req.session && req.session.isAdmin) return next();
  return res.redirect('/admin/login');
}

// Web routes
// Landing page
// Note: Some deployments expect '/' as the main page.
// Add a compatible redirect for '/welcome' to avoid 404 in older routes.
app.get('/', (req, res) => {
  // Render home-like welcome if needed
  res.render('welcome', {
    isAdmin: !!(req.session && req.session.isAdmin),
    title: 'مرحبًا بك'
  });
});

// Backward compatibility: redirect /welcome to main page
app.get('/welcome', (req, res) => {
  return res.redirect('/');
});

// Homepage with job listings
app.get('/home', async (req, res) => {
  const { search, location, jobType, experienceLevel, company, page = 1, limit = 12 } = req.query;
  const where = { isActive: true };
  const { Op } = require('sequelize');
  // أخفي الوظائف التي انتهت الأماكن المتاحة لها
  where.openings = { [Op.gt]: 0 };
  if (search) {
    where[Op.or] = [
      { title: { [Op.like]: `%${search}%` } },
      { description: { [Op.like]: `%${search}%` } },
      { company: { [Op.like]: `%${search}%` } },
    ];
  }
  if (location) where.location = { [Op.like]: `%${location}%` };
  if (jobType) where.jobType = jobType;
  if (experienceLevel) where.experienceLevel = experienceLevel;
  if (company) where.company = { [Op.like]: `%${company}%` };

  const pageNum = parseInt(page) || 1;
  const limitNum = parseInt(limit) || 12;
  const offset = (pageNum - 1) * limitNum;

  const { count, rows } = await Job.findAndCountAll({ where, order: [['createdAt', 'DESC']], limit: limitNum, offset });
  const pagination = {
    currentPage: pageNum,
    totalPages: Math.ceil(count / limitNum),
    totalJobs: count,
    hasNext: offset + rows.length < count,
    hasPrev: pageNum > 1
  };
  // رسائل الفلاش
  let successMessage = null;
  let errorMessage = null;
  if (req.session && req.session.flash) {
    successMessage = req.session.flash.successMessage || null;
    errorMessage = req.session.flash.errorMessage || null;
    delete req.session.flash;
  }
  res.render('home', {
    jobs: rows,
    query: { search, location, jobType, experienceLevel, company, page: pageNum, limit: limitNum },
    pagination,
    isAdmin: !!(req.session && req.session.isAdmin),
    successMessage,
    errorMessage
  });
});

app.get('/jobs/:id', async (req, res) => {
  console.log('🔍 طلب عرض تفاصيل الوظيفة:', req.params.id);
  console.log('🔗 بارامترات الاستعلام:', req.query);
  
  const job = await Job.findByPk(req.params.id);
  if (!job || !job.isActive || (typeof job.openings !== 'undefined' && job.openings <= 0)) {
    console.log('❌ الوظيفة غير موجودة أو غير نشطة');
    return res.status(404).render('404', { isAdmin: !!(req.session && req.session.isAdmin), message: 'الوظيفة غير موجودة أو غير متاحة.' });
  }

  console.log('✅ الوظيفة موجودة:', job.title);

  // قراءة رسائل الفلاش وتمريرها للقالب
  let successMessage = null;
  let errorMessage = null;
  if (req.session && req.session.flash) {
    successMessage = req.session.flash.successMessage || null;
    errorMessage = req.session.flash.errorMessage || null;
    console.log('📨 رسائل الفلاش من الجلسة - نجاح:', successMessage, 'خطأ:', errorMessage);
    delete req.session.flash; // تنظيف بعد القراءة
  }
  // دعم بارامترات الاستعلام كبديل
  if (!successMessage && req.query && req.query.success) {
    successMessage = 'تم استلام طلبك بنجاح!';
    console.log('📨 رسالة نجاح من بارامتر الاستعلام');
  }
  if (!errorMessage && req.query && req.query.error) {
    errorMessage = 'تعذر إتمام الطلب. حاول مرة أخرى.';
    console.log('📨 رسالة خطأ من بارامتر الاستعلام');
  }

  console.log('🎨 عرض القالب مع الرسائل - نجاح:', successMessage, 'خطأ:', errorMessage);

  res.render('job_detail', { 
    job, 
    isAdmin: !!(req.session && req.session.isAdmin),
    successMessage,
    errorMessage
  });
});

// Admin auth routes
app.get('/admin/login', (req, res) => {
  if (req.session && req.session.isAdmin) return res.redirect('/admin');
  res.render('admin/login', { error: null });
});

app.post('/admin/login', async (req, res) => {
  const { username, password } = req.body;
  if (username !== ADMIN_USERNAME) {
    return res.status(401).render('admin/login', { error: 'اسم مستخدم غير صحيح' });
  }
  const ok = await verifyAdminPassword(password);
  if (!ok) {
    return res.status(401).render('admin/login', { error: 'كلمة المرور غير صحيحة' });
  }
  req.session.isAdmin = true;
  res.redirect('/admin');
});

app.get('/admin/logout', (req, res) => {
  req.session.destroy(() => {
    res.redirect('/');
  });
});

// Public: Submit a job (goes to admin approval)
app.get('/submit-job', (req, res) => {
  console.log('📝 عرض صفحة تقديم وظيفة عامة');
  const success = req.query && req.query.success ? 'تم استلام الوظيفة وستُراجع من قبل الإدمن خلال وقت قصير.' : null;
  const previousData = req.query && req.query.previous ? JSON.parse(decodeURIComponent(req.query.previous)) : null;
  res.render('submit_job', { success, error: null, previousData });
});

app.post('/submit-job', upload.single('image'), async (req, res) => {
  try {
    const { title, company, location, jobType, experienceLevel, description, contactPhone, salary, openings } = req.body;
    console.log('📩 استقبال تقديم وظيفة:', { title, company, location, jobType, experienceLevel, contactPhone, salary, openings });

    if (!title) {
      console.warn('⚠️ حقول إلزامية ناقصة في تقديم الوظيفة');
      return res.status(400).render('submit_job', { error: 'يرجى إدخال المسمى الوظيفي على الأقل', success: null, previousData: { title, company, location, jobType, experienceLevel, description, contactPhone, salary, openings } });
    }

    const validJobTypes = ['full-time', 'part-time', 'contract', 'internship'];
    const validExperience = ['entry', 'mid', 'senior', 'executive'];
    const jt = jobType && validJobTypes.includes(jobType) ? jobType : undefined;
    const ex = experienceLevel && validExperience.includes(experienceLevel) ? experienceLevel : undefined;

    const jobData = {
      title,
      company: company || null,
      location: location || null,
      jobType: jt,
      experienceLevel: ex,
      description: description || null,
      contactPhone: contactPhone || null,
      salary: salary ? parseInt(salary) : null,
      openings: openings ? parseInt(openings) : 1,
      isActive: false // ينتظر الموافقة
    };
    if (req.file) {
      jobData.imageUrl = `/uploads/${req.file.filename}`;
    }
    const job = await Job.create(jobData);
    console.log('✅ تم إنشاء وظيفة جديدة قيد المراجعة:', job.id);
    // تجنّب إعادة إرسال النموذج عبر التحديث
    return res.redirect('/submit-job?success=1');
  } catch (e) {
    console.error('❌ خطأ أثناء إرسال وظيفة:', e);
    const isValidation = e && e.name === 'SequelizeValidationError';
    const message = isValidation ? e.errors.map(err => err.message).join('، ') : e.message;
    return res.status(500).render('submit_job', { error: 'حدث خطأ أثناء الإرسال: ' + message, success: null, previousData: { ...req.body } });
  }
});

// Admin pages
app.get('/admin', ensureAdmin, async (req, res) => {
  const { search, company } = req.query;
  const where = {};
  const { Op } = require('sequelize');
  
  if (search) {
    where[Op.or] = [
      { title: { [Op.like]: `%${search}%` } },
      { description: { [Op.like]: `%${search}%` } }
    ];
  }
  
  if (company) {
    where.company = { [Op.like]: `%${company}%` };
  }
  
  const jobs = await Job.findAll({ 
    where, 
    order: [['createdAt', 'DESC']] 
  });
  
  res.render('admin/dashboard', { 
    jobs,
    query: { search, company }
  });
});

// Admin applications page is handled by routes/admin.js

app.get('/admin/jobs/new', ensureAdmin, (req, res) => {
  res.render('admin/job_form', { job: null });
});

app.get('/admin/jobs/:id/edit', ensureAdmin, async (req, res) => {
  const job = await Job.findByPk(req.params.id);
  if (!job) return res.status(404).render('404');
  res.render('admin/job_form', { job });
});

app.post('/admin/jobs', ensureAdmin, upload.single('image'), async (req, res) => {
  try {
    const required = ['title', 'company', 'location', 'description', 'jobType', 'experienceLevel'];
    for (const f of required) {
      if (!req.body[f] || String(req.body[f]).trim() === '') {
        throw new Error(`حقل مطلوب مفقود: ${f}`);
      }
    }
    if (req.body.contactEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(req.body.contactEmail)) {
      throw new Error('بريد إلكتروني غير صالح');
    }
    const data = { ...req.body };
    if (req.file) {
      data.imageUrl = `/uploads/${req.file.filename}`;
    }
    if (data.salary) data.salary = Number(data.salary);
    if (typeof data.openings !== 'undefined') {
      data.openings = parseInt(data.openings);
      if (!Number.isFinite(data.openings) || data.openings < 0) data.openings = 0;
      if (data.openings === 0) {
        data.isActive = false;
      } else {
        data.isActive = true;
      }
    }
    await Job.create(data);
    res.redirect('/admin');
  } catch (e) {
    res.status(400).send('خطأ في إنشاء الوظيفة: ' + e.message);
  }
});

// Admin: approve job (activate)
app.post('/admin/jobs/:id/approve', ensureAdmin, async (req, res) => {
  try {
    const job = await Job.findByPk(req.params.id);
    if (!job) return res.status(404).render('404');
    await job.update({ isActive: true });
    res.redirect('/admin');
  } catch (e) {
    res.status(400).send('خطأ في اعتماد الوظيفة: ' + e.message);
  }
});

app.put('/admin/jobs/:id', ensureAdmin, upload.single('image'), async (req, res) => {
  try {
    const job = await Job.findByPk(req.params.id);
    if (!job) return res.status(404).render('404');
    const data = { ...req.body };
    if (req.file) {
      data.imageUrl = `/uploads/${req.file.filename}`;
    }
    if (data.salary) data.salary = Number(data.salary);
    if (data.contactEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.contactEmail)) {
      throw new Error('بريد إلكتروني غير صالح');
    }
    if (typeof data.openings !== 'undefined') {
      data.openings = parseInt(data.openings);
      if (!Number.isFinite(data.openings) || data.openings < 0) data.openings = 0;
      if (data.openings === 0) {
        data.isActive = false;
      } else {
        data.isActive = true;
      }
    }
    await job.update(data);
    res.redirect('/admin');
  } catch (e) {
    res.status(400).send('خطأ في تحديث الوظيفة: ' + e.message);
  }
});

app.post('/admin/jobs/:id/delete', ensureAdmin, async (req, res) => {
  try {
    const job = await Job.findByPk(req.params.id);
    if (!job) return res.status(404).render('404');
    await job.destroy(); // حذف كامل للوظيفة بدلاً من تعطيلها فقط
    res.redirect('/admin');
  } catch (e) {
    res.status(400).send('خطأ في حذف الوظيفة: ' + e.message);
  }
});

// Health API (still available)
app.get('/api/health', (req, res) => {
  res.json({ 
    status: 'OK',
    timestamp: new Date().toISOString(),
    uptime: process.uptime()
  });
});

// Routes
app.use('/api/jobs', jobRoutes);
app.use('/admin', adminRoutes);
app.use('/', applicationRoutes);

// معالج 404 محسن
app.use((req, res, next) => {
  const isAdmin = req.session && req.session.isAdmin;
  let message = null;
  
  // رسائل مخصصة حسب نوع المسار
  if (req.path.startsWith('/admin')) {
    message = 'صفحة الإدارة المطلوبة غير موجودة. تأكد من صحة الرابط أو الصلاحيات.';
  } else if (req.path.startsWith('/jobs/')) {
    message = 'الوظيفة المطلوبة غير موجودة أو تم حذفها.';
  } else if (req.path.startsWith('/api/')) {
    return res.status(404).json({ 
      error: 'API endpoint not found',
      message: 'المسار المطلوب غير موجود في API'
    });
  }
  
  res.status(404).render('404', { 
    isAdmin,
    message,
    title: 'الصفحة غير موجودة'
  });
});

// معالج الأخطاء العام
app.use((err, req, res, next) => {
  console.error('خطأ في الخادم:', err.stack);
  const isAdmin = req.session && req.session.isAdmin;
  
  if (req.path.startsWith('/api/')) {
    return res.status(500).json({ 
      error: 'Internal server error',
      message: 'حدث خطأ في الخادم'
    });
  }
  
  res.status(500).render('404', { 
    isAdmin,
    message: 'حدث خطأ غير متوقع في الخادم. يرجى المحاولة مرة أخرى.',
    title: 'خطأ في الخادم'
  });
});

// Start server
app.listen(PORT, () => {
  console.log(`Job Site server is running on port ${PORT}`);
  console.log(`API available at: http://localhost:${PORT}`);
  initializeDatabase();
});

module.exports = app;