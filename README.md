# Zzo — کتابخانهٔ سه‌بعدی مطالعه

یک کتابخانهٔ مجازی سه‌بعدی (Three.js) روی Cloudflare Workers + D1 + Durable Object؛ با ۱۰۰ میز مطالعه، صندلی‌های VIP، پنل مدیریت، آمار مطالعه، رتبه‌بندی و امکان مطالعهٔ گروهی هم‌زمان.

## امکانات

- **کتابخانهٔ سه‌بعدی**: ۱۰۰ میز با ۴۰۰ صندلی (به‌صورت خودکار ۲/۴/۶ صندلی برای هر میز)، جایگاه مدیر (`c:0`) و ۵ صندلی VIP روی سکو (`v:0` تا `v:4`)، آواتارهای سفارشی و وضعیت زندهٔ همهٔ حاضرین.
- **ورود شیشه‌ای روی صحنهٔ زنده**: صفحهٔ ورود روی همان کتابخانهٔ در حال گردش سه‌بعدی با کارت شیشه‌ای (frosted glass) قرار می‌گیرد؛ ورود با Google OAuth یا مهمان (در localhost یا با `ALLOW_GUEST=true`).
- **حالت تمرکز (Focus Mode)**: حالت آزاد یا پومودورو ۲۵/۵۰ دقیقه‌ای با نوار پیشرفت جلسه، حلقهٔ هدف روزانه، زنگ پایان جلسه، نمایش آنلاین‌ها در نوار اطلاعات و پشتیبانی از تم روشن/تاریک سیستم.
- **صداهای محیطی مطالعه** (`public/audio.js`): باران، شومینه (نویز قهوه‌ای + جرقه‌ها) و همهمهٔ کتابخانه؛ کاملاً با Web Audio API و بدون فایل یا کتابخانهٔ اضافه.
- **پیدا کردن صندلی خالی**: دکمهٔ صندلی در نوار ابزار (یا کلید `G`) نزدیک‌ترین صندلی آزاد را نشانه‌گذاری می‌کند، جهت و فاصله را با فلش نشان می‌دهد و با دکمهٔ «بریم» دوربین را نرم به کنار صندلی می‌برد.
- **آمار و رتبه‌بندی**: هدف روزانه، نمودار ۷ روز، روزهای پیاپی، نشان‌ها (streak)، رتبهٔ ماهانه و جدول‌های امروز/ماه/کل روی تابلوی داخل صحنه.
- **پنل مدیریت** (`/admin.html`): کاربران (جستجو، تعلیق/فعال‌سازی، مشاهدهٔ جلسه‌ها)، سلامت زندهٔ کتابخانه، تنظیمات عمومی کتابخانه (تعداد میزهای فعال، ظرفیت، اطلاعیه)، مدیریت تک‌تک میزها (غیرفعال/فعال)، رتبه‌بندی و VIP، و لاگ رویدادهای جلسه و اقدامات مدیر.
- **تنظیمات عمومی کتابخانه**: `active_desks` (۱ تا ۱۰۰)، `max_capacity` (۱ تا ۲۰۰۰) و `announcement`؛ در Durable Object اعمال می‌شوند و تغییرشان زنده به همهٔ کاربران online اطلاع داده می‌شود.
- **محدودیت نرخ HTTP**: محدودکنندهٔ سبک درون‌حافظه‌ای برای ورود/مهمان، مسیرهای نوشتن و مسیرهای مدیریت با پاسخ `429` و هدر `Retry-After`.
- **بهینه‌سازی**: توقف رندر و درخواست‌ها وقتی زبانه مخفی است (`document.hidden`)، حالت گرافیک کم/زیاد، LOD جزئیات صحنه و کاهش مصرف CPU/باتری.

## راه‌اندازی

1. `npm install` سپس `npx wrangler login`
2. `npx wrangler d1 create zzo` و شناسه را در `wrangler.jsonc` بگذارید.
3. در Google Cloud یک OAuth Client از نوع Web بسازید و آدرس‌های `http://localhost:8787` و دامنهٔ نهایی را در Authorized JavaScript origins اضافه کنید. Client ID را در `wrangler.jsonc` بگذارید.
4. اجرای محلی: `npm run db` و `npm run dev`
5. انتشار: `npx wrangler d1 execute zzo --remote --file=schema.sql` و `npm run deploy`

جیمیل سازنده را در `ADMIN_EMAIL` بگذارید. پنل: `/admin.html`. تست: `npm test`

> **ارتقا از نسخهٔ قبلی:** جدول `library_settings` به `schema.sql` اضافه شده است. کافی است `schema.sql` را دوباره اجرا کنید (دستورهای `CREATE TABLE IF NOT EXISTS` و `INSERT OR IGNORE` امن و idempotent هستند):
>
> ```
> npm run db
> npx wrangler d1 execute zzo --remote --file=schema.sql
> ```

### متغیرهای محیطی

| متغیر | محل | توضیح |
| --- | --- | --- |
| `ADMIN_EMAIL` | `wrangler.jsonc` → `vars` | جیمیل حساب سازنده؛ فقط این حساب به `/api/admin/*` دسترسی دارد. |
| `GOOGLE_CLIENT_ID` | `wrangler.jsonc` → `vars` | Client ID گوگل برای ورود. |
| `ALLOW_GUEST` | `wrangler.jsonc` → `vars` یا `.dev.vars` | با مقدار `true` ورود مهمان در همهٔ دامنه‌ها فعال می‌شود (در `localhost` همیشه فعال است). |

کوکی ورود (`zzo`) در محیط HTTPS با `Secure` و در `http://localhost` بدون `Secure` صادر می‌شود.

## قراردادهای WebSocket

- اتصال: `GET /api/ws` (Upgrade) پس از احراز هویت؛ سرور هدرهای `x-uid`, `x-name`, `x-av`, `x-admin`, `x-vip` را اضافه می‌کند.
- پیام‌های کلاینت → سرور: `{t:'pos', x, z, r}`, `{t:'sit', seat}`, `{t:'start'}`, `{t:'pause'}`, `{t:'stop'}`, `{t:'stand'}`, `{t:'react', e}`.
- پیام‌های سرور → کلاینت: `state` (کاربران، صندلی‌های اشغال، میزهای غیرفعال، `activeDesks`، `maxCapacity`، `announcement`)، `pos`، `react`.
- `stand` در هر وضعیتی (نشسته، در حال مطالعه یا متوقف) جلسه را تمیز ذخیره و کاربر را بلند می‌کند.

## HTTP API

| مسیر | روش | دسترسی | توضیح |
| --- | --- | --- | --- |
| `/api/config` | GET | عمومی | `clientId`, `guest`, `activeDesks`, `maxCapacity`, `announcement` |
| `/api/guest` | POST | عمومی (محدود) | ساخت حساب مهمان |
| `/api/login` | POST | عمومی (محدود) | ورود با Google ID token |
| `/api/me` | GET | کاربر | پروفایل و مجموع مطالعه |
| `/api/profile` | POST | کاربر (محدود) | ذخیرهٔ آواتار و کشور |
| `/api/goal` | POST | کاربر (محدود) | هدف روزانه (۰ تا ۲۴ ساعت) |
| `/api/deactivate` | POST | کاربر (محدود) | غیرفعال‌سازی حساب |
| `/api/stats` | GET | کاربر | آمار فردی (`week`, `streak`, `goal`, `rank`, `badges`) |
| `/api/leaderboard` | GET | کاربر | جدول‌های امروز/ماه/کل (کش ۳۰ ثانیه‌ای) |
| `/api/admin/users` | GET | مدیر | جستجوی کاربران (`?q=`) |
| `/api/admin/sessions` | GET | مدیر | ۲۰ جلسهٔ آخر یک کاربر (`?id=`) |
| `/api/admin/status` | POST | مدیر | تعلیق/فعال‌سازی کاربر `{id, status}` |
| `/api/admin/health` | GET | مدیر | اتصال‌ها، افراد نشسته، میزهای غیرفعال و تنظیمات |
| `/api/admin/settings` | GET/POST | مدیر | خواندن/ذخیرهٔ تنظیمات کتابخانه |
| `/api/admin/desk` | POST | مدیر | غیرفعال/فعال کردن میز `{desk, off}` |
| `/api/admin/board` | GET | مدیر | رتبه‌بندی ۲۰ نفر اول ماه + صندلی‌های VIP امروز |
| `/api/admin/logs` | GET | مدیر | رویدادهای جلسه (`events`)، اقدامات مدیر (`audits`) و `summary` (`?limit=`) |
| `/api/admin/audit` | GET | مدیر | ۵۰ اقدام آخر مدیران |

### محدودیت نرخ

محدودکننده (`src/rate-limit.js`) در حافظهٔ هر Worker isolate و با پنجرهٔ ثابت ۶۰ ثانیه‌ای کار می‌کند:

| دسته | مسیرها | کلید | سقف |
| --- | --- | --- | --- |
| `auth` | `/api/login`, `/api/guest` | IP کاربر | ۱۰ درخواست در دقیقه |
| `write` | `/api/profile`, `/api/goal`, `/api/deactivate` | شناسهٔ کاربر | ۳۰ درخواست در دقیقه |
| `admin` | `/api/admin/*` | شناسهٔ مدیر | ۶۰ درخواست در دقیقه |

پس از عبور از سقف، پاسخ `429 Too Many Requests` با بدنهٔ `{error:'rate_limited', retryAfter}` و هدر `Retry-After` (ثانیه) برگردانده می‌شود.

## تنظیمات کتابخانه

جدول `library_settings` (تک‌ردیفی، `id=1`) این ستون‌ها را دارد:

- `active_desks`: تعداد میزهای فعال؛ میزهای با شمارهٔ `>= active_desks` غیرفعال‌اند (پیش‌فرض ۱۰۰، بازهٔ ۱ تا ۱۰۰).
- `max_capacity`: سقف تعداد افراد نشسته روی صندلی‌ها (پیش‌فرض ۳۰۰، بازهٔ ۱ تا ۲۰۰۰).
- `announcement`: متن اطلاعیهٔ کتابخانه (حداکثر ۲۸۰ نویسه) که در صفحهٔ اصلی به همه نشان داده می‌شود.

اعمال این تنظیمات در Durable Object انجام می‌شود (`seatAllowed` در `src/session.js`) و پس از ذخیره در پنل، بلافاصله با `setConfig` به همهٔ کاربران online اطلاع داده می‌شود.

## تست‌ها

`npm test` (با اجراکنندهٔ داخلی `node --test`) این فایل‌ها را اجرا می‌کند:

- `test/stats.test.js` — مرز روز تهران، شروع ماه جلالی، streak، `stats()` و `vipOf` با D1 ساختگی.
- `test/session.test.js` — ماشین وضعیت جلسهٔ مطالعه (شروع/توقف/ادامه/ذخیره)، اعتبارسنجی صندلی و محدودیت‌ها.
- `test/settings.test.js` — اعتبارسنجی و نرمال‌سازی تنظیمات و ذخیره/خواندن از D1.
- `test/rate-limit.test.js` — سقف‌ها، `Retry-After`، جداسازی کلیدها، حذف قدیمی‌ها و تشخیص IP.

## ساختار پروژه

- `src/index.js` — Worker اصلی: مسیرهای HTTP، ورود، محدودیت نرخ، و کلاس `Room` (Durable Object).
- `src/admin.js` — مسیرهای `/api/admin/*`.
- `src/stats.js` — محاسبات آمار، رتبه‌بندی، VIP و تقویم تهران/جلالی.
- `src/session.js` — منطق خالص وضعیت جلسه و صندلی.
- `src/settings.js` — تنظیمات کتابخانه در D1.
- `src/rate-limit.js` — محدودکنندهٔ نرخ سبک.
- `public/index.html`, `public/style.css`, `public/app.js`, `public/scene.js`, `public/menus.js`, `public/audio.js` — کلاینت سه‌بعدی.
- `public/admin.html` — پنل مدیریت.
- `schema.sql` — طرح پایگاه‌دادهٔ D1.
- `ARCHITECTURE.md` — معماری کامل سیستم.

## باقی‌مانده

- تست‌های یکپارچه و بار (load testing) با wrangler/miniflare.
- مدل‌ها و انیمیشن‌های سه‌بعدی باکیفیت (`public/models/manifest.json` فعلاً خالی است؛ بارگذار GLTF آماده است).

جلسه‌ای که از نیمه‌شب بگذرد کامل به روز و ماه پایانش حساب می‌شود.

تشخیص عدم فعالیت طبق درخواست حذف شده است.
