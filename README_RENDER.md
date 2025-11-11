
# نشر مشروع Job Site على Render

هذا الدليل يوضح نشر التطبيق (Express + EJS + Sequelize + MySQL) على Render خطوة بخطوة.

## قبل البدء
- ارفع المشروع إلى GitHub/GitLab/Bitbucket.
- جهّز قاعدة MySQL مُدارة (Render Managed MySQL أو مزوّد خارجي مثل PlanetScale/Railway/RDS).
- اجمع بيانات الاتصال: DB_HOST, DB_PORT, DB_NAME, DB_USERNAME, DB_PASSWORD.

## إنشاء خدمة الويب على Render
1. من لوحة التحكم: New > Web Service.
2. اربط المستودع الذي يحوي المشروع.
3. الإعدادات الأساسية:
   - Name: job-site
   - Runtime: Node
   - Build Command: `npm ci`
   - Start Command: `node server.js`
   - Region: الأقرب للمستخدمين/قاعدة البيانات
4. Environment Variables:
   - `NODE_ENV=production`
   - `SESSION_SECRET=ضع_قيمة_قوية`
   - `DB_HOST=...`
   - `DB_PORT=3306`
   - `DB_NAME=...`
   - `DB_USERNAME=...`
   - `DB_PASSWORD=...`
   - (اختياري لـ SSL) `DB_SSL=true` إذا كان مزود MySQL يتطلب SSL
   - (اختياري) `ADMIN_USERNAME`, `ADMIN_PASSWORD` أو `ADMIN_PASSWORD_HASH`

ملاحظة: Render يمرّر متغير PORT تلقائياً للتطبيق. الكود يستخدم `process.env.PORT || 3000`، لذا سيعمل تلقائياً.

## إنشاء قاعدة البيانات على Render (اختياري)
- New > PostgreSQL/MySQL > اختر MySQL.
- بعد الإنشاء انسخ القيم السابقة وأضفها كـ Environment Variables في خدمة الويب.

## المزامنة وإنشاء الجداول
- عند التشغيل الأول، يقوم الكود بـ:
  - `createDatabaseIfNotExists()`
  - `sequelize.authenticate()`
  - `sequelize.sync({ alter: true })` لإنشاء/تعديل الجداول تلقائياً.

## التخزين للصور (uploads)
- مسار الرفع الحالي: `public/uploads` داخل الخدمة.
- على Render، نظام الملفات غير دائم. لحفظ الصور بشكل دائم لديك خيارات:
  1) استخدام Render Disks وربطه على `public/uploads` (خطة مدفوعة)
  2) استخدام S3/Cloudinary بدلاً من التخزين المحلي (مستحسن للإنتاج)
- بدون ذلك، ستفقد الصور عند إعادة النشر/إعادة التشغيل.

## اختبار وتشغيل
- ب��د نشر الخدمة، افتح الرابط مثل: `https://job-site.onrender.com`
- سجّل دخول الإدمن على `/admin/login` بالقيم التي ضبطتها.
- جرّب إضافة وظيفة ورفع صورة (مع ملاحظة موضوع التخزين أعلاه).

## مشاكل SSL مع MySQL
- إذا واجهت خطأ اتصال SSL:
  - اضبط `DB_SSL=true` في متغيرات البيئة.
  - الكود سيضيف `dialectOptions.ssl = { require: true, rejectUnauthorized: false }` تلقائياً.

## ملاحظات أمنية
- لا تستخدم ADMIN_PASSWORD في الإنتاج، وفضّل `ADMIN_PASSWORD_HASH` (bcrypt hash).
- استخدم `SESSION_SECRET` قوي.

## تحديثات مستقبلية
- كلما دفعت تغييرات إلى الفرع الرئيسي، سيعيد Render النشر تلقائياً.
