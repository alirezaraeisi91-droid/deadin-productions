# انتشار آنلاین رایگان پروژه THE PARTY

## تنظیمات آماده برای Vercel
این پروژه با Vite ساخته شده و فایل `vercel.json` برای Build و انتشار روی Vercel اضافه شده است.

- Framework: Vite
- Build command: `npm run build`
- Output directory: `dist`
- Install command: `npm install`
- نیاز به Gemini API key: طبق README پروژه، ندارد.

## روش انتشار
1. فایل ZIP را استخراج کن.
2. کل پوشه پروژه را در یک مخزن GitHub جدید آپلود کن.
3. وارد https://vercel.com/new شو و با GitHub وارد شو.
4. مخزن پروژه را Import کن.
5. تنظیمات بالا باید خودکار از `vercel.json` خوانده شوند؛ اگر پرسید، همان مقادیر را وارد کن.
6. روی Deploy بزن. پس از Build موفق، Vercel یک آدرس رایگان با پسوند `vercel.app` می‌دهد.

## اجرای محلی (اختیاری)
با Node.js 20 یا جدیدتر:
```bash
npm install
npm run dev
```

## نکته مهم
در این محیط نصب وابستگی‌ها به پایان نرسید؛ بنابراین Build نهایی و اجرای آنلاین از اینجا تأیید نشده است. اگر Deploy خطا داد، متن کامل Build Logs را بفرست تا خطا را بررسی کنیم.
