const express = require('express');
const router = express.Router();
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const Job = require('../models/Job');
const Applicant = require('../models/Applicant');

// إعداد تخزين الملفات
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const uploadDir = path.join(__dirname, '../public/uploads/resumes');
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true });
    }
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    const ext = path.extname(file.originalname);
    cb(null, 'resume-' + uniqueSuffix + ext);
  }
});

const upload = multer({
  storage,
  fileFilter: (req, file, cb) => {
    const allowedTypes = ['.pdf', '.doc', '.docx'];
    const ext = path.extname(file.originalname).toLowerCase();
    if (allowedTypes.includes(ext)) {
      cb(null, true);
    } else {
      cb(new Error('نوع الملف غير مدعوم. الأنواع المدعومة: PDF, DOC, DOCX'));
    }
  },
  limits: { fileSize: 5 * 1024 * 1024 } // 5MB
});

// استلام طلب التوظيف
router.post('/jobs/:id/apply', upload.single('resume'), async (req, res) => {
  console.log('🔥 بدء معالجة طلب التوظيف للوظيفة:', req.params.id);
  console.log('📝 بيانات النموذج:', req.body);
  console.log('📎 ملف مرفوع:', req.file ? req.file.filename : 'لا يوجد ملف');
  
  try {
    const jobId = req.params.id;
    const job = await Job.findByPk(jobId);
    
    if (!job || !job.isActive || (typeof job.openings !== 'undefined' && job.openings <= 0)) {
      console.log('❌ الوظيفة غير موجودة أو غير نشطة أو اكتمل العدد');
      if (req.session) {
        req.session.flash = { errorMessage: 'اكتمل العدد المطلوب لهذه الوظيفة.' };
      }
      return res.redirect('/home');
    }

    const { name, phone, coverLetter } = req.body;
    console.log('✅ الوظيفة موجودة، إنشاء طلب التوظيف...');
    
    // إنشاء طلب التوظيف
    const application = await Applicant.create({
      jobId,
      name,
      email: null, // البريد الإلكتروني اختياري
      phone,
      coverLetter,
      resume: req.file ? `/uploads/resumes/${path.basename(req.file.path)}` : null
    });

    console.log('✅ تم إنشاء طلب التوظيف بنجاح، ID:', application.id);

    // حفظ رسالة النجاح وإعادة التوجيه لتجنب إعادة الإرسال
    if (req.session) {
      req.session.flash = { successMessage: 'تم استلام طلبك بنجاح! سنتواصل معك قريباً.' };
      console.log('💾 تم حفظ رسالة النجاح في الجلسة');
    }
    
    const redirectUrl = `/jobs/${jobId}?success=1`;
    console.log('🔄 إعادة التوجيه إلى:', redirectUrl);
    return res.redirect(redirectUrl);

  } catch (error) {
    console.error('❌ خطأ في استلام طلب التوظيف:', error);
    
    const jobId = req.params.id;
    // حفظ رسالة الخطأ وإعادة التوجيه لعرضها في صفحة التفاصيل
    if (req.session) {
      req.session.flash = { errorMessage: 'حدث خطأ أثناء تقديم الطلب. يرجى المحاولة مرة أخرى.' };
      console.log('💾 تم حفظ رسالة الخطأ في الجلسة');
    }
    
    const redirectUrl = `/jobs/${jobId}?error=1`;
    console.log('🔄 إعادة التوجيه إلى:', redirectUrl);
    return res.redirect(redirectUrl);
  }
});

module.exports = router;