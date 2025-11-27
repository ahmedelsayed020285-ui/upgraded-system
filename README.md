<div align="center">
<img width="1200" height="475" alt="GHBanner" src="https://github.com/user-attachments/assets/0aa67016-6eaf-458a-adb2-6e31a0763ed6" />
</div>

# SmartCurrency — Backend (KiloCode-compatible Accounting API)

هذا المشروع يحتوي على نسخة بسيطة من واجهة برمجة تطبيقات محاسبية (Node.js + Express + SQLite) متوافقة مع متطلبات KiloCode.

المحتويات الأساسية:
- `backend/server.js` — خادم Express مع نقاط نهاية للحسابات، القيد المزدوج، العملاء/الموردين، الفواتير، المدفوعات، المخزون، وتقارير أساسية.
- `backend/accounting_full.db` — قاعدة بيانات SQLite مثالية للاختبار (تمت إزالتها من Git وتُستثنى الآن عبر `.gitignore`).

متطلبات تشغيل محلياً
- Node.js 16+ أو ما يماثله

تشغيل المشروع (الواجهة الخلفية):
```powershell
cd "c:\Users\ahmed\OneDrive\Desktop\عملتي-الذكية-(smartcurrency) (1)\backend"
npm install
node server.js
```

المتغيرات البيئية
- يمكنك وضع متغيرات بيئة في ملف `.env` داخل مجلد `backend`. أهم المتغيرات:
  - `API_KEY` — مفتاح بسيط لحماية واجهة API (افتراضي: `change_me_for_prod`).
  - `PORT` — رقم البورت (افتراضي: `4000`).

نقاط نهاية مهمة (مثال)
- `GET /accounts` — قائمة الحسابات
- `POST /invoices` — إنشاء فاتورة (sale/purchase)
- `POST /payments` — تسجيل دفعة
- `GET /journals` — جرد قيود اليومية (الآن يدعم pagination وفلترة)

نصائح وأمان
- لا ترفع ملف قاعدة البيانات `backend/accounting_full.db` إلى مستودع عام في الإنتاج. استخدم `.gitignore` (مضاف بالفعل).
- استبدل قيمة `API_KEY` بمفتاح قوي قبل تعريض الخادم للخارج.

المزيد
- إن أردت، أستطيع إضافة ملف `README_BACKEND.md` مفصّل أو إعداد GitHub Actions لتشغيل اختبارات تلقائية.
