const express = require('express');
const router = express.Router();
const Job = require('../models/Job');
const Applicant = require('../models/Applicant');
const Hired = require('../models/Hired');
const { Op } = require('sequelize');

// Middleware-like inline check for admin
function requireAdmin(req, res, next) {
  console.log('🛡️ فحص صلاحيات الإدارة لمسار:', req.path, 'isAdmin:', !!(req.session && req.session.isAdmin));
  if (req.session && req.session.isAdmin) return next();
  return res.redirect('/admin/login');
}

// GET /hired - عرض المقبولين في وظائف
router.get('/hired', requireAdmin, async (req, res) => {
  try {
    const hires = await Hired.findAll({
      include: [{ model: Job, as: 'Job', attributes: ['id', 'title', 'company', 'location'] }],
      order: [['hiredAt', 'DESC']]
    });
    res.render('admin/hired', { title: 'المقبولون', hires, isAdmin: true });
  } catch (error) {
    console.error('خطأ في جلب المقبولين:', error);
    res.render('admin/hired', { title: 'المقبولون', hires: [], isAdmin: true, error: 'حدث خطأ أثناء تحميل المقبولين' });
  }
});

// GET /applications - عرض جميع طلبات التوظيف
router.get('/applications', requireAdmin, async (req, res) => {
  console.log('📄 طلب صفحة إدارة الطلبات:', req.query);
  
  try {
    // جلب جميع الوظائف للفلتر
    const jobs = await Job.findAll({
      attributes: ['id', 'title', 'company'],
      order: [['title', 'ASC']]
    });
    
    // إعداد الإحصائيات الأولية في حالة حدوث خطأ
    let applications = [];
    let totalApplications = 0;
    let pendingApplications = 0;
    let reviewedApplications = 0;
    
    // إعداد شروط البحث
    const { status, jobId, q } = req.query;
    const whereClause = {};
    if (status && status !== '') whereClause.status = status;
    if (jobId && jobId !== '') whereClause.jobId = parseInt(jobId);
    if (q && q.trim() !== '') {
      whereClause[Op.or] = [
        { name: { [Op.like]: `%${q}%` } },
        { phone: { [Op.like]: `%${q}%` } },
        { email: { [Op.like]: `%${q}%` } }
      ];
    }

    // جلب الطلبات
    applications = await Applicant.findAll({
      where: whereClause,
      include: [{
        model: Job,
        as: 'Job',
        required: true,
        attributes: ['id', 'title', 'company', 'location']
      }],
      order: [['createdAt', 'DESC']]
    });
    
    // حساب الإحصائيات
    totalApplications = applications.length;
    pendingApplications = applications.filter(app => app.status === 'pending').length;
    reviewedApplications = applications.filter(app => app.status === 'reviewed').length;

    // عرض الصفحة
    res.render('admin/applications', {
      title: 'إدارة طلبات التوظيف',
      applications,
      jobs,
      totalApplications,
      pendingApplications,
      reviewedApplications,
      selectedStatus: status || '',
      selectedJobId: jobId || '',
      searchQuery: q || '',
      isAdmin: true
    });
  } catch (error) {
    console.error('خطأ في جلب طلبات التوظيف:', error);
    
    // جلب الوظائف على الأقل للفلتر
    let jobs = [];
    try {
      jobs = await Job.findAll({
        attributes: ['id', 'title', 'company'],
        order: [['title', 'ASC']]
      });
    } catch (jobError) {
      console.error('خطأ في جلب الوظائف:', jobError);
    }
    
    // عرض الصفحة مع رسالة الخطأ
    res.render('admin/applications', {
      title: 'إدارة طلبات التوظيف',
      applications: [],
      jobs,
      totalApplications: 0,
      pendingApplications: 0,
      reviewedApplications: 0,
      selectedStatus: '',
      selectedJobId: '',
      isAdmin: true,
      error: 'حدث خطأ أثناء تحميل الطلبات'
    });
  }
});

// GET /applications/:id - عرض تفاصيل طلب توظيف محدد
router.get('/applications/:id', requireAdmin, async (req, res) => {
  console.log('📄 طلب تفاصيل طلب توظيف:', req.params.id);
  try {
    const applicationId = req.params.id;

    const application = await Applicant.findByPk(applicationId, {
      include: [{
        model: Job,
        as: 'Job',
        attributes: ['id', 'title', 'company', 'location', 'jobType']
      }]
    });

    if (!application) {
      return res.status(404).render('404', {
        message: 'طلب التوظيف غير موجود',
        isAdmin: true
      });
    }

    res.render('admin/application_detail', {
      title: 'تفاصيل طلب التوظيف',
      application,
      isAdmin: true
    });
  } catch (error) {
    console.error('خطأ في جلب تفاصيل طلب التوظيف:', error);
    res.status(500).render('404', {
      message: 'حدث خطأ في جلب تفاصيل طلب التوظيف',
      isAdmin: req.session && req.session.isAdmin
    });
  }
});

// POST /applications/:id/status - تحديث حالة طلب التوظيف
router.post('/applications/:id/status', requireAdmin, async (req, res) => {
  console.log('✍️ تحديث حالة طلب:', req.params.id, 'بيانات:', req.body);
  try {
    const applicationId = req.params.id;
    const { status } = req.body;

    const application = await Applicant.findByPk(applicationId);
    if (!application) {
      return res.status(404).render('404', {
        message: 'طلب التوظيف غير موجود',
        isAdmin: true
      });
    }

    // عند قبول الطلب، قلّل عدد الأماكن المتاحة للوظيفة
    if (status === 'accepted') {
      const job = await Job.findByPk(application.jobId);
      if (job) {
        const newOpenings = Math.max(0, (job.openings || 1) - 1);
        const updates = { openings: newOpenings };
        if (newOpenings === 0) {
          updates.isActive = false;
        }
        await job.update(updates);
      }
      // حفظ المقبول في جدول منفصل ثم حذف الطلب
      await Hired.create({
        jobId: application.jobId,
        name: application.name,
        phone: application.phone,
        resume: application.resume || null,
        hiredAt: new Date()
      });
      await application.destroy();
      return res.redirect('/admin/hired?success=تم قبول المتقدم ونقله إلى قائمة المقبولين');
    }
    await application.update({ status, updatedAt: new Date() });
    res.redirect(`/admin/applications/${applicationId}?success=تم تحديث حالة الطلب بنجاح`);
  } catch (error) {
    console.error('خطأ في تحديث حالة طلب التوظيف:', error);
    res.redirect(`/admin/applications/${req.params.id}?error=حدث خطأ في تحديث حالة الطلب`);
  }
});

// POST /applications/:id/delete - حذف طلب التوظيف نهائياً
router.post('/applications/:id/delete', requireAdmin, async (req, res) => {
  console.log('🗑️ حذف طلب:', req.params.id);
  try {
    const application = await Applicant.findByPk(req.params.id);
    if (!application) {
      return res.status(404).render('404', { message: 'طلب التوظيف غير موجود', isAdmin: true });
    }
    await application.destroy();
    res.redirect('/admin/applications?success=تم حذف الطلب بنجاح');
  } catch (error) {
    console.error('خطأ في حذف طلب التوظيف:', error);
    res.redirect('/admin/applications?error=تعذر حذف الطلب');
  }
});

module.exports = router;