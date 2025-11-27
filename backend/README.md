# KiloCode-Compatible Accounting API (Backend)

تشغيل الخادم محليًا (Windows PowerShell):

```powershell
cd backend
npm install
$env:API_KEY = 'change_me_for_prod'  # مؤقت للجلسة الحالية
npm run start
```

أو للتطوير مع إعادة تحميل تلقائي:

```powershell
cd backend
npm install
$env:API_KEY = 'change_me_for_prod'
npm run dev
```

افتراضات وملاحظات سريعة:
- قاعدة البيانات SQLite ستنشأ تلقائيًا باسم `accounting_full.db` داخل مجلد `backend`.
- واجهة API تعتمد على مفتاح بسيط في الهيدر `x-api-key` أو في `?api_key=`.
- كل الاستجابات بصيغة JSON ومصممة لتسهيل الربط مع أدوات low-code.

نقترح تغيير قيمة `API_KEY` في البيئة قبل تشغيل السيرفر للإنتاج.