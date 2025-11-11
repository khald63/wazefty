# Job Site - نشر على Ubuntu باستخدام PM2 و Nginx

## المتطلبات
- خادم Ubuntu 20.04/22.04 مع دومين موجه إليه.
- Node.js 18+
- Nginx
- Certbot (لـ HTTPS)
- MySQL (محلي أو مُدار) + بيانات اتصال.

## نسخ المشروع للخادم
```bash
# على الخادم
sudo apt update && sudo apt install -y git
cd /var/www
sudo mkdir -p job-site && sudo chown $USER:$USER job-site
cd job-site
# انسخ ملفات مشروعك هنا (git clone أو SFTP)
```

## إعداد البيئة
- أنشئ ملف .env بالاعتماد على .env.example واضبط القيم:
```
DB_HOST=localhost
DB_PORT=3306
DB_NAME=job_site_db
DB_USERNAME=root
DB_PASSWORD=change_me
PORT=3000
NODE_ENV=production
SESSION_SECRET=very_strong_secret
```

## تثبيت الاعتمادات وتشغيل التطبيق
```bash
cd /var/www/job-site
curl -fsSL https://deb.nodesource.com/setup_18.x | sudo -E bash -
sudo apt-get install -y nodejs
npm ci
npm install -g pm2
# إذا لم تكن helmet مثبّتة
npm install helmet

# تشغيل عبر PM2
pm2 start ecosystem.config.js
pm2 save
pm2 startup systemd -u $USER --hp $HOME
```

## إعداد Nginx كـ Reverse Proxy
```bash
sudo apt install -y nginx
sudo mkdir -p /etc/nginx/sites-available /etc/nginx/sites-enabled
sudo cp /var/www/job-site/deploy/nginx/job-site.conf /etc/nginx/sites-available/job-site.conf
# عدّل server_name و مسارات الشهادات في الملف
sudo ln -s /etc/nginx/sites-available/job-site.conf /etc/nginx/sites-enabled/job-site.conf
sudo nginx -t && sudo systemctl reload nginx
```

## إعداد HTTPS LetsEncrypt
```bash
sudo apt install -y certbot python3-certbot-nginx
sudo certbot --nginx -d example.com -d www.example.com
# بعد إصدار الشهادة، تأكد من أن مسارات ssl_certificate و ssl_certificate_key تطابِق المسارات التي وضعها certbot.

sudo systemctl reload nginx
```

## صلاحيات رفع الصور
```bash
sudo mkdir -p /var/www/job-site/public/uploads
sudo chown -R $USER:$USER /var/www/job-site/public/uploads
```

## تحديثات مستقبلية
```bash
cd /var/www/job-site
# اسحب التحديثات ثم
npm ci
pm2 restart job-site
```

## استكشاف الأخطاء
- تحقق من سجلات PM2:
```
pm2 logs job-site --lines 200
```
- تحقق من Nginx:
```
sudo journalctl -u nginx -n 200 --no-pager
sudo nginx -t
```
- تحقق من الاتصال بقاعدة البيانات وبيانات .env.
