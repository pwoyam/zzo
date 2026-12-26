# معماری Zzo

سند فنی معماری کتابخانهٔ سه‌بعدی Zzo: Worker + D1 + Durable Object + Three.js.

## نمای کلی

```
مرورگر (public/*)
  ├── Three.js scene.js  ── صحنه، میزها، صندلی‌ها، برخوردها
  ├── app.js             ── حالت کلاینت، WebSocket، حالت تمرکز، راهنمای صندلی
  ├── audio.js           ── صدای محیطی با Web Audio API (بدون وابستگی)
  ├── menus.js           ── پنل آمار/رتبه‌بندی
  └── admin.html         ── پنل مدیریت (RTL)
        │
        │ HTTP (/api/*) + WebSocket (/api/ws)
        ▼
Cloudflare Worker — src/index.js
  ├── Assets (public/) برای فایل‌های ثابت
  ├── ورود Google / مهمان، کوکی zzo
  ├── محدودکنندهٔ نرخ درون‌حافظه‌ای (rate-limit.js)
  ├── /api/config, /api/me, /api/stats, /api/leaderboard, ...
  ├── /api/admin/* → src/admin.js
  └── Room Durable Object (main) ── WebSocket hibernation
        ├── وضعیت حضور و صندلی‌ها در DO storage
        ├── رویدادهای جلسه و ذخیرهٔ جلسه در D1
        └── syncConfig از D1 (library_settings)
        │
        ▼
Cloudflare D1 (SQLite)
  users, auth_sessions, profiles, user_pictures,
  study_sessions, study_session_events, user_goals,
  user_achievements, vip_seat_assignments,
  admin_audit_logs, library_settings
```

اجزای منطقی خالص (بدون وابستگی به Workers) در ماژول‌های جدا نگه داشته شده‌اند تا با `node --test` تست شوند:

- `src/stats.js` — تقویم و آمار
- `src/session.js` — ماشین وضعیت جلسه و اعتبارسنجی صندلی
- `src/settings.js` — تنظیمات کتابخانه
- `src/rate-limit.js` — محدودکنندهٔ نرخ

## Worker اصلی (`src/index.js`)

### زنجیرهٔ درخواست

1. **بررسی Origin**: هر درخواست `POST` یا ارتقای WebSocket باید `Origin` برابر با `url.origin` داشته باشد، وگرنه `403`.
2. **`/api/config`**: عمومی؛ `clientId`، `guest`، و تنظیمات عمومی (`activeDesks`, `maxCapacity`, `announcement`) را از `library_settings` می‌خواند (در صورت خطا پیش‌فرض‌ها).
3. **`/api/guest` و `/api/login`**: با محدودکنندهٔ `auth` بر اساس IP. مهمان فقط در `localhost`/`127.0.0.1` یا وقتی `ALLOW_GUEST === 'true'` فعال است. توکن Google با `tokeninfo` بررسی می‌شود (امضای صادرکننده، `aud`، `email_verified`).
4. **کوکی ورود**: `zzo=<token>; Path=/; HttpOnly; SameSite=Lax; Max-Age=...` — صفت `Secure` فقط وقتی `url.protocol === 'https:'` است، تا `http://localhost:8787` هم کار کند.
5. **احراز هویت**: `userOf()` با JOIN بین `auth_sessions`، `users` و `profiles` کاربر فعال (`account_status='active'`) را برمی‌گرداند.
6. **مدیریت**: `user.email === env.ADMIN_EMAIL`؛ مسیرهای `/api/admin/*` پس از بررسی دسترسی و محدودکنندهٔ `admin` به `src/admin.js` واگذار می‌شوند.
7. **مسیرهای نوشتن**: `/api/profile`, `/api/goal`, `/api/deactivate` محدودکنندهٔ `write` بر اساس شناسهٔ کاربر دارند.
8. **`/api/ws`**: هدرهای شناسه، نام، آواتار، نقش مدیر و رتبهٔ VIP به درخواست اضافه و به `Room` ارسال می‌شود.

### محدودکنندهٔ نرخ (`src/rate-limit.js`)

`createRateLimiter()` یک Map از سطل‌های پنجرهٔ ثابت (`{start, count}`) نگه می‌دارد. `hit(key, limit, windowMs)`:

- پس از پایان پنجره یا اگر ساعت عقب رفته باشد، سطل تازه می‌شود.
- در صورت عبور از سقف، `{ok:false, retryAfter}` برمی‌گرداند (`Math.ceil` ثانیهٔ باقی‌مانده).
- با عبور از `maxKeys` قدیمی‌ترین سطل‌ها حذف می‌شوند.

محدودیت‌ها (`RATE_RULES`): `auth` ۱۰/دقیقه (IP)، `write` ۳۰/دقیقه (کاربر)، `admin` ۶۰/دقیقه (مدیر). این پیاده‌سازی سبک و درون‌حافظه‌ای است (هر isolate جدا) و برای محافظت پایه در برابر brute-force و اسپم طراحی شده است.

## Durable Object `Room`

کلاس `Room` در `src/index.js` با WebSocket Hibernation API کار می‌کند (`ctx.acceptWebSocket(server, [id])`) تا در زمان بی‌کاری از حافظه خارج شود.

### کلیدهای ذخیره‌سازی DO

| کلید | محتوا |
| --- | --- |
| `u:<userId>` | `{ seat, st, acc, since, start?, sid?, lost? }` |
| `off` | آرایهٔ شمارهٔ میزهای غیرفعال‌شده توسط مدیر |
| `cfg` | `{ activeDesks, maxCapacity, announcement }` همگام با `library_settings` |

`serializeAttachment` هر سوکت `{id, name, av, admin, vip, x, z, r, last, cmd, react}` را نگه می‌دارد؛ `pos` ها در حافظهٔ اتصال به‌روز و به بقیه relay می‌شوند (حداکثر هر ۱۰۰ms).

### همگام‌سازی تنظیمات

`syncConfig()` هنگام هر اتصال WebSocket تنظیمات را از D1 می‌خواند و در صورت تغییر در `cfg` ذخیره می‌کند. هنگام ذخیرهٔ تنظیمات از پنل، `admin.js` مستقیماً `room.setConfig()` را صدا می‌زند تا تغییر بدون انتظار به همه broadcast شود.

### اعتبارسنجی صندلی

هنگام `sit`، تابع `seatAllowed()` از `src/session.js` با ورودی‌های `isAdmin`, `vip`, `off`, `activeDesks`, `maxCapacity`, `seated`, `taken` بررسی می‌کند:

- `c:0` فقط برای مدیر؛ `v:0..v:4` فقط برای رتبهٔ VIP متناظر (`vip === slot + 1`).
- میزهای با شمارهٔ `>= activeDesks` یا موجود در `off` غیرفعال‌اند.
- تعداد صندلی هر میز `[2,4,6][desk % 3]` است؛ اندیس صندلی باید کمتر از آن باشد.
- مجموع افراد نشسته نباید به `maxCapacity` برسد.

### چرخهٔ جلسهٔ مطالعه

`nextSession(u, cmd, now, sid)` در `src/session.js`:

- `start` از `sitting` → `studying` با `since=now`, `start=now`, `sid` تازه؛ رویداد `SESSION_STARTED`.
- `pause` از `studying` → `paused` با `acc = elapsed`; رویداد `SESSION_PAUSED`.
- `start` از `paused` → `studying` با `since=now` (زمان توقف محاسبه نمی‌شود)؛ رویداد `SESSION_RESUMED`.
- `stop` (وقتی `sid` هست) → `save()` جلسه در `study_sessions` + `SESSION_STOPPED`، سپس وضعیت به `sitting` برمی‌گردد.
- `stand` در هر وضعیتی (نشسته/در حال مطالعه/متوقف) → `finish()`: ذخیرهٔ جلسه در صورت وجود و حذف `u:<id>`؛ دیگر race بین stop/stand وجود ندارد.

`elapsedMs(u, now) = acc + (since ? now - since : 0)` و `sessionRecord()` ردیف `study_sessions` را فقط وقتی `sid` هست و ثانیهٔ مطالعه‌شده بزرگ‌تر از صفر است می‌سازد. قطع اتصال: `u.lost=now`, `acc` ذخیره، رویداد `USER_DISCONNECTED` و تنظیم alarm برای ۲ دقیقه بعد؛ اگر کاربر برنگردد `alarm()` جلسه را با `SESSION_AUTO_STOPPED` می‌بندد، اگر برگردد `SESSION_RESUMED`-مانند (`USER_RECONNECTED`) ادامه می‌یابد.

### Broadcast

`broadcast()` برای هر سوکت باز پیام `state` می‌فرستد:

```json
{
  "t": "state", "me": "...", "users": [/* ... */], "taken": ["0:0", "..."], "off": [3, 7],
  "activeDesks": 100, "maxCapacity": 300, "announcement": ""
}
```

هر کاربر در `users` علاوه بر `seat`/`st`/`ms` دو فیلد `today` (ثانیه‌های مطالعهٔ امروز از نیمه‌شب تهران) و `total` (مجموع ثانیه‌ها) هم دارد. این دو از `Room.progress()` می‌آیند: یک کوئری تجمعی `GROUP BY user_id` روی `study_sessions` با کش ۳۰ ثانیه‌ای در حافظهٔ DO که پس از هر `save()` باطل می‌شود. هدف آن نمایش چراغ و کتاب‌های پیشرفت روی میز هر کاربر برای بقیهٔ حاضرین است. اگر D1 خطا بدهد، `progress()` آرایهٔ خالی برمی‌گرداند و `today/total` صفر می‌شوند (broadcast قطع نمی‌شود).

کلاینت با دریافت آن، `state` را جایگزین و صحنه/راهنما/اطلاعیه را به‌روز می‌کند.

### سایر قابلیت‌های DO

- `setVip(top)` — به‌روزرسانی رتبهٔ VIP سوکت‌ها (از cron روزانه).
- `kick(id)` — خروج کاربر (تعلیق/غیرفعال‌سازی) با بستن کد ۴۰۰۰ و ذخیرهٔ جلسه.
- `setDesk(d, off)` — تغییر لیست میزهای غیرفعال.
- `health()` — تعداد اتصال‌ها، نشسته‌ها، میزهای غیرفعال و تنظیمات فعلی.

## آمار، رتبه‌بندی و VIP (`src/stats.js`)

- منطقهٔ زمانی ثابت `TZ = 12600000` (Asia/Tehran، +۳:۳۰)؛ روز با `Math.floor((ms + TZ) / 86400000)`.
- `monthStart()` با تقویم جلالی (`Intl.DateTimeFormat('en-US-u-ca-persian')`) آغاز ماه جاری را برمی‌گرداند.
- `ranking(env, from)` مجموع ثانیه‌های مطالعهٔ کاربران فعال از `from` را مرتب می‌کند; `assignVip` در cron روزانه (`30 20 * * *` = نیمه‌شب تهران) پنج نفر اول را به‌عنوان VIP فردا ثبت می‌کند و `Room.setVip` را صدا می‌زند.
- `stats(env, id)` نمودار ۷ روزه، streak (با احتساب امروز یا دیروز)، هدف روزانه (پیش‌فرض ۷۲۰۰ ثانیه)، نشان‌های streak (۷/۳۰/۱۰۰) و رتبهٔ ماه را برمی‌گرداند.
- `boards(env)` جدول‌های امروز/ماه/کل را ۳۰ ثانیه کش می‌کند و روی تابلوی داخل صحنه و پنل رتبه‌بندی استفاده می‌شود.

## پنل مدیریت (`src/admin.js` و `public/admin.html`)

- `GET /api/admin/logs`: ۶۰ رویداد آخر `study_session_events` (با نام کاربر) و اقدامات مدیر (با نام مدیر و هدف) به‌همراه `summary` (تعداد کاربران، جلسه‌ها، مجموع ثانیه‌ها، رویدادها). پارامتر `limit` تا ۲۰۰.
- `GET/POST /api/admin/settings`: خواندن و ذخیرهٔ معتبرسازي‌شدهٔ تنظیمات (`validateSettings` در `src/settings.js`) + ثبت در `admin_audit_logs` + `room.setConfig`.
- `POST /api/admin/desk`: مدیریت تک‌تک ۱۰۰ میز؛ پنل یک شبکهٔ ۱۰×۱۰ از دکمه‌های میز نشان می‌دهد.
- `GET /api/admin/board`: رتبه‌بندی ۲۰ نفر اول ماه و صندلی‌های VIP امروز (با نام کاربر).
- `GET /api/admin/health`: وضعیت زندهٔ DO.
- صفحهٔ `admin.html` تک‌فایلی است (CSS و JS درون‌خطی، RTL، فونت Vazirmatn) و پنج زبانه دارد: کاربران، سلامت زنده، تنظیمات کتابخانه، رتبه‌بندی و VIP، لاگ سرور. در برخورد با `401/403` صفحهٔ عدم دسترسی را نمایش می‌دهد.

## کلاینت سه‌بعدی

### `public/scene.js`

- صحنه، دوربین (`PerspectiveCamera` با ترتیب چرخش `YXZ`)، رندرر با سایه و fog گرم.
- میزها: ۱۰ ردیف × ۱۰ ستون؛ `x = ((d % 10) - 4.5) * 5 + (d % 10 < 5 ? -1 : 1)`, `z = floor(d / 10) * 5 - 20`؛ هر میز `[2,4,6][d % 3]` صندلی دارد با شناسهٔ `"<desk>:<index>"`.
- سکو در `z = -29`: صندلی مدیر `c:0` و VIPها `v:0..v:4` با `y` (ارتفاع) مشخص.
- `groundY(x, z)` اختلاف ارتفاع سکو و پله‌ها را برمی‌گرداند؛ `blocked(x,z)` و `free(x,z)` برخورد با میزها، صندلی‌ها و ستون‌ها را کنترل می‌کنند (هر دو export می‌شوند؛ `blocked` برای پیدا کردن نقطهٔ توقف کنار صندلی در «پیدا کردن صندلی خالی»).
- جزئیات دور (سایه‌بان، کتاب‌ها، ...) در `details` برای LOD و حذف در حالت گرافیک کم نگهداری می‌شوند.

### `public/app.js`

- **ورود شیشه‌ای**: تا قبل از ورود (`body:not(.entered)`) دوربین در یک مدار نرم آرام دور صحنهٔ کتابخانه می‌گردد (`orbiting`) و کارت شیشه‌ای ورود روی آن قرار می‌گیرد. پس از ورود، دوربین به جایگاه اولیه بازمی‌گردد.
- **اتصال WebSocket**: پیام‌های `state`/`pos`/`react` را پردازش می‌کند؛ آواتارها با `person()`/`animate()`/`label()` ساخته و به‌روز می‌شوند.
- **حالت تمرکز**: `focusMode` در `localStorage` (`free`/`25`/`50`)؛ حلقهٔ روزانه از `stats`، نوار پیشرفت جلسه، نمایش زمان باقی‌مانده، زنگ `chime()` هنگام پایان پومودورو. با توقف جلسه، `loadMe()` و `focusUI()` بلافاصله آمار و مجموع را تازه می‌کنند.
- **پیدا کردن صندلی خالی**: `findFreeSeat()` نزدیک‌ترین صندلی باز (با در نظر گرفتن `taken`، `off`، `activeDesks` و قفل VIP/مدیر) را با `approachSpot()` انتخاب می‌کند؛ یک نشان نورانی (`beacon`) روی صندلی، فلش جهت و فاصله در `#guide` نمایش داده می‌شود و دکمهٔ «بریم» با یک glide نرم (`gliding`) دوربین را کنار صندلی می‌برد تا دکمهٔ «نشستن» فعال شود.
- **کلیدها**: `WASD`/فلش‌ها حرکت، `F` نشستن، `S` شروع/توقف، `Esc` بلند شدن (ارسال `stand`؛ سرور خودش جلسه را می‌بندد)، `G` صندلی خالی، `R`/`1..3` ری‌اکشن.
- **چراغ و کتاب‌های پیشرفت روی میز** (`syncDesks` / `animateDesks` در `app.js`): برای هر کاربر نشسته یک گروه روی میز صندلی‌اش ساخته می‌شود (با `makeDesk` و مختصات محلی که با `rotation.y = seat.r` به سمت میز می‌چرخد؛ برای صندلی‌های سکو روی میز گرد `y = 2.005`). چراغ شامل پایه/بازو/شیشهٔ `DoubleSide` با `emissive` و حباب است؛ رنگ با `lampColorAt(lampWarmth(today,total))` از `#b9c9d8` (سرد/کم) به `#ffcf70` و سپس `#ff9e3d` می‌رود و `emissiveIntensity`/حباب در حالت `studying` با `sin(now/820)` آرام نفس می‌کشد. پشتهٔ کتاب با `bookCountFor(today) = min(12, floor(seconds/1800))` ساخته می‌شود (هر کتاب یک `Group` شامل جلد رنگی + برگ‌های کرم، هندسهٔ مشترک `cube` و متریال‌های مشترک؛ کتاب نو با انیمیشن ۴۲۰ms می‌افتد). فقط صندلی خود کاربر یک `PointLight` مشترک (`selfLamp.light`، همیشه در صحنه و با intensity صفر در حالت نشسته‌نبودن) دارد تا هزینهٔ نورها ثابت بماند. `progressOf` برای خود کاربر از `day.week[6]` (‏`/api/stats`) + `total` (‏`/api/me`) + جلسهٔ زنده و برای بقیه از `u.today`/`u.total` سرور + `u.ms` استفاده می‌کند. `refresh()` و تیک یک‌ثانیه‌ای `frame()` همگام‌سازی را انجام می‌دهند؛ با ترک صندلی/تغییر صندلی `disposeDesk` گروه و متریال‌های اختصاصی را حذف می‌کند. با کتاب نو، toast و نشانگر «📚 N کتاب روی میزت چیده شد» (‏`#deskbooks` در حالت تمرکز) به‌روز می‌شوند.
- **ورودی لمسی چندنقطه‌ای**: `cv` فقط یک پوینتر را برای چرخش دنبال می‌کند (`drag`, `dragX`, `dragY`) و دلتا را از `clientX/clientY` می‌سازد (`lookStep`) چون `movementX/Y` در لمسی صفر است؛ `#joy` پوینتر خودش را جدا `setPointerCapture` می‌کند و `stickKnob`/`stickAxis` شستی `#joy-knob` را جابه‌جا و محور آنالوگ را با لمس مردهٔ ۰٫۱۴ تولید می‌کنند. پس دو انگشت هم‌زمان (جوی‌استیک + صحنه) بدون تداخل کار می‌کنند. تشخیص لمسی از `pointer: coarse`/`pointerdown` با کلاس `body.touch` و متغیر `coarse` می‌آید.
- **صرفه‌جویی منابع**: با `document.hidden` حلقهٔ رندر متوقف (`setAnimationLoop(null)`) و در بازگشت از سر گرفته می‌شود؛ `loadBoards` و `focusUI` هم در زبانهٔ مخفی اجرا نمی‌شوند.
- **اطلاعیه**: متن `announcement` از `config`/`state` در نوار بالا نمایش داده می‌شود و قابل بستن است.

### `public/audio.js`

سینتز صوتی بدون فایل:

- **باران**: نویز سفید از highpass/lowpass با LFO آرام + لایهٔ نویز قهوه‌ای.
- **شومینه**: نویز قهوه‌ای با lowpass متحرک + جرقه‌های کوتاه زمان‌بندی‌شده با `setTimeout`.
- **همهمهٔ کتابخانه**: نویز صورتی کم‌گذر + سینوس‌های ۶۰/۱۲۰ هرتز + لایهٔ هوای ملایم.
- هر صدا هنگام خاموش شدن، نودهایش متوقف و disconnect می‌شوند؛ `AudioContext` فقط پس از نخستین کلیک کاربر ساخته می‌شود.

### PWA (`public/manifest.webmanifest` و `public/sw.js`)

- `manifest.webmanifest`: نام «Zzo — کتابخانه مطالعه»، `short_name: Zzo`، `display: standalone`، `orientation: any`، `start_url: /?source=pwa`، `scope: /`، `theme_color`/`background_color: #14261f` و آیکون‌های `icon.svg` (any)، `icon-192.png`، `icon-512.png` (any + maskable).
- `sw.js` (نسخهٔ `zzo-shell-v1`): در `install` فهرست پوسته (`/`, `/index.html`, `/style.css`, `/app.js`, `/scene.js`, `/menus.js`, `/audio.js`, `/manifest.webmanifest`, `/icon.svg`, `/icon-192.png`, `/icon-512.png`) را با `cache: 'reload'` و خطای مستقل برای هر فایل کش می‌کند و `skipWaiting` می‌زند؛ در `activate` کش‌های قدیمی را حذف و `clients.claim` می‌کند. در `fetch`: `GET` و same-origin فقط پردازش می‌شوند؛ `/api/*` فقط `fetch` مستقیم (هرگز کش نمی‌شود)؛ ناوبری‌ها network-first با فالبک کش `/`؛ سایر فایل‌های ثابت stale-while-revalidate (پاسخ کش‌شده فوری + به‌روزرسانی پس‌زمینه با `res.type === 'basic'`). درخواست‌های cross-origin (Google Sign-In، فونت، CDN سه‌بعدی) رها می‌شوند.
- ثبت سرویس‌ورکر در ابتدای `app.js` انجام می‌شود و `beforeinstallprompt` در همان‌جا نگه داشته می‌شود تا `install` به `initMenus` داده شود؛ `menus.js` در تب‌های «مرور» و «حساب» دکمهٔ «نصب اپلیکیشن» (در صورت وجود prompt) یا پیام نصب‌شده/راهنمای iOS را نشان می‌دهد.

## امنیت و حریم خصوصی

- توکن‌های جلسه تصادفی (`crypto.randomUUID`) در `auth_sessions` با تاریخ انقضا؛ کوکی `HttpOnly` و `SameSite=Lax`.
- بررسی `Origin` برای همهٔ `POST`ها و WebSocket.
- پنل مدیریت فقط برای `ADMIN_EMAIL`؛ کاربر تعلیق‌شده از طریق `kick` از صحنه خارج و جلساتش حذف می‌شود.
- اعتبارسنجی سمت سرور برای همهٔ ورودی‌ها (صندلی، تنظیمات، هدف، پروفایل، وضعیت کاربر).
- متن اطلاعیه و نام کاربران در پنل مدیریت با `textContent` (نه HTML) درج می‌شود تا از XSS جلوگیری شود.

## استقرار و تست

- `wrangler.jsonc`: ورکر با `assets.directory = public` و `run_worker_first = ["/api/*"]`؛ D1 با اتصال `DB`؛ Durable Object با اتصال `ROOM` (کلاس `Room`، مهاجرت `v1` با `new_sqlite_classes`)؛ کرون `30 20 * * *`.
- `schema.sql` جدول‌های D1 را می‌سازد و ردیف پیش‌فرض `library_settings` را درج می‌کند (idempotent).
- تست‌ها با `npm test` (`node --test`) و بدون نیاز به Workers اجرا می‌شوند.

## محدودیت‌های شناخته‌شده

- محدودکنندهٔ نرخ درون‌حافظه‌ای و در سطح isolate است؛ برای سقف‌های دقیق سراسری می‌توان بعداً به D1/KV/Cloudflare Rate Limiting منتقل کرد.
- مدل‌های GLTF اختیاری‌اند؛ `public/models/manifest.json` فعلاً خالی است و آواتارهای رویه‌ای (capsule/box) استفاده می‌شوند.
- تست‌های یکپارچه/بار با Miniflare و اجرای واقعی Durable Object هنوز اضافه نشده‌اند.
