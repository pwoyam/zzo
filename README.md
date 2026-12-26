# Zzo (نسخه‌ی هسته)
1. `npm install` سپس `npx wrangler login`
2. `npx wrangler d1 create zzo` و شناسه را در `wrangler.jsonc` بگذارید.
3. در Google Cloud یک OAuth Client از نوع Web بسازید و آدرس‌های `http://localhost:8787` و دامنه‌ی نهایی را در Authorized JavaScript origins اضافه کنید. Client ID را در `wrangler.jsonc` بگذارید.
4. اجرای محلی: `npm run db` و `npm run dev`
5. انتشار: `npx wrangler d1 execute zzo --remote --file=schema.sql` و `npm run deploy`

جیمیل سازنده را در `ADMIN_EMAIL` بگذارید. پنل: `/admin.html`. تست: `npm test`

## باقی‌مانده
تنظیمات عمومی کتابخانه (تعداد و ظرفیت میزها)، مشاهده‌ی لاگ سرور در پنل، محدودیت نرخ برای HTTP، تست‌های یکپارچه و بار، مدل‌ها و انیمیشن سه‌بعدی باکیفیت، مستندات معماری.

جلسه‌ای که از نیمه‌شب بگذرد کامل به روز و ماه پایانش حساب می‌شود.

تشخیص عدم فعالیت طبق درخواست حذف شده است.
