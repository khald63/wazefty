# WAZEFTY – موقع إدارة الوظائف (Express + EJS + Sequelize + MySQL)

موقع بسيط واحترافي لإدارة ونشر الوظائف: إضافة وظيفة من العامة، موافقة الإدمن، وتقديم طلبات التوظيف مع رفع سير ذاتية.

## المتطلبات
- Node.js v18 أو أحدث
- قاعدة بيانات MySQL شغالة
- إعداد ملف `.env`

## الإعداد السريع (تطوير محلي)
1. ثبّت الاعتمادات:
   - `npm install`
2. انسخ ملف البيئة:
   - `cp .env.example .env` (على ويندوز: انسخ يدويًا)
3. عدّل القيم داخل `.env`:
   - `PORT=3000`
   - `SESSION_SECRET=<قيمة قوية>`
   - `ADMIN_USERNAME=<اسم الإدمن>`
   - `ADMIN_PASSWORD=<كلمة مرور الإدمن>` أو استخدم `ADMIN_PASSWORD_HASH` (مستحسن للإنتاج)
   - `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USERNAME`, `DB_PASSWORD`
   - `DB_SSL=false` (ضع `true` إذا مزود القاعدة يتطلب SSL)
4. شغل السيرفر:
   - `npm run dev`
5. افتح:
   - الصفحة الرئيسية: `http://localhost:3000/`
   - عرض الوظائف: `http://localhost:3000/home`
   - إضافة وظيفة: `http://localhost:3000/submit-job`
   - دخول الإدمن: `http://localhost:3000/admin/login`

## ملاحظات مهمة
- عند التشغيل الأول، يقوم التطبيق بإنشاء القاعدة (إن لم توجد) ثم مزامنة الجداول.
- في الإنتاج: استخدم `ADMIN_PASSWORD_HASH` بدل `ADMIN_PASSWORD`، وقيمة `SESSION_SECRET` قوية.

## نشر سريع على Railway
1. ارفع المشروع إلى GitHub.
2. في Railway: New Project > Deploy from GitHub > اختر المستودع.
3. أضف Environment Variables:
   - `PORT=3000`
   - `SESSION_SECRET=<قيمة قوية>`
   - `ADMIN_USERNAME`, `ADMIN_PASSWORD` أو `ADMIN_PASSWORD_HASH`
   - `DB_HOST`, `DB_PORT=3306`, `DB_NAME`, `DB_USERNAME`, `DB_PASSWORD`
   - `DB_SSL=true` إذا لازم.
4. Start Command: `npm run start`.
5. احصل على رابط الخدمة العامة وشاركه.

## توليد هاش Bcrypt لكلمة المرور (إنتاج)
- أمر سريع:
  - `node -e "console.log(require('bcryptjs').hashSync('<كلمة-المرور-الخاصة-بك>', 10))"`
- ضع الناتج في `ADMIN_PASSWORD_HASH` واحذف `ADMIN_PASSWORD`.

## المسارات الرئيسية
- `/` صفحة الترحيب (اختيارات كبيرة: تصفح/إضافة وظيفة)
- `/home` عرض الوظائف
- `/submit-job` إضافة وظيفة (تذهب للمراجعة من الإدمن)
- `/admin/login` تسجيل دخول الإدمن
- `/admin` لوحة التحكم (مراجعة/نشر/تعديل/حذف الوظائف)
- `/admin/applications` إدارة طلبات التوظيف
- `/api/jobs` واجهة API بسيطة للوظائف

## ملفات مفيدة
- `.env.example` قالب للبيئة
- `ecosystem.config.js` إعدادات PM2 للإنتاج
- `README_DEPLOY.md` نشر على Ubuntu + Nginx + PM2
- `README_RENDER.md` نشر على Render

## أفضل ممارسات
- لا ترفع `.env` أو الملفات الثقيلة/السرية. موجودة في `.gitignore`.
- لو استخدمت رفع صور/ملفات، يفضل تخزين خارجي دائم (S3/Cloudinary).
- استخدم HTTPS دائمًا وحدث الاعتمادات بانتظام.

حظًا موفقًا! إذا أردت تحسينات تصميم/أمان/خصائص إضافية، راجع قسم الاقتراحات في README_DEPLOY/README_RENDER أو اطلب مباشرة.