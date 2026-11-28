# Nexa — دليل تجهيز الخدمات والبيئات

## مبدأ إدارة الأسرار

توجد ملفات القوالب غير السرية فقط في المستودع. انسخ القالب المناسب إلى مخزن أسرار بيئة النشر، ثم عيّن القيم الفعلية هناك. لا تُنشئ ملف بيئة مأهولًا في Git، ولا تضع كلمة مرور أو مفتاحًا أو token في متغير يبدأ بـ`NEXT_PUBLIC_`.

| البيئة  | القالب                     | خدمة Chroma المطلوبة                    |
| ------- | -------------------------- | --------------------------------------- |
| تطوير   | `.env.development.example` | `nexa_development` / `nexa_development` |
| تجريبية | `.env.staging.example`     | `nexa_staging` / `nexa_staging`         |
| إنتاج   | `.env.production.example`  | `nexa_production` / `nexa_production`   |

تُستخدم القيم في القالب كأسماء فقط وليست إعدادات قابلة للنشر. استبدل كل قيمة فارغة أو نطاق `example.invalid` في مخزن أسرار البيئة.

## متطلبات الخدمات

| الخدمة     | المتطلب قبل فتح التجربة                                                    | التحقق                                                                                   |
| ---------- | -------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| PostgreSQL | قاعدة مستقلة، دور تطبيق غير مالك، RLS مفروض، نسخة احتياطية قابلة للاستعادة | `npm run migrate:status` ثم `npm run test:tenant-isolation`                              |
| Hermes     | endpoint HTTPS تجريبي، مفتاح API، ومهلة من 1 إلى 60 ثانية                  | `HERMES_BASE_URL` و`HERMES_API_KEY` ثم `npm run readiness:services -- staging`           |
| Chroma     | endpoint HTTPS، tenant/database مخصصان لكل بيئة                            | `CHROMA_URL` و`CHROMA_TENANT` و`CHROMA_DATABASE` ثم فحص الجاهزية                         |
| SMTP       | حساب تجريبي أو نطاق مرسل موثق                                              | قيم `SMTP_*` كاملة؛ فحص الجاهزية ينفذ SMTP `verify` ولا يرسل رسالة                       |
| Sentry     | DSN للبيئة، environment وrelease                                           | `NEXT_PUBLIC_SENTRY_DSN` و`NEXT_PUBLIC_SENTRY_ENVIRONMENT` و`NEXT_PUBLIC_SENTRY_RELEASE` |

خدمات SSO وDirectory Sync وwebhooks والمدفوعات ومفاتيح API معطلة افتراضيًا في النسخة التجريبية. لا تُفعّل أيًا منها إلا بعد اختبار قبول مستقل، وذلك بتعيين `FEATURE_TEAM_*` إلى `true` وإعداد تكاملها الكامل.

## التسلسل التجريبي للنشر

نفّذ الأوامر من بيئة النشر بعد تحميل متغيرات البيئة من مخزن الأسرار:

```bash
npm ci
npm run migrate:deploy
npm run preflight:config -- staging
npm run readiness:services -- staging
npm run verify:stage4
```

يفحص `preflight:config` اكتمال ومتطلبات صيغة الإعدادات فقط ولا يطبع القيم. يفحص `readiness:services` الاتصال الفعلي بـ PostgreSQL وHermes وChroma وSMTP؛ يعرض اسم الخدمة وحالة عامة فقط.

> لا تتابع النشر إذا أخفق فحص التهيئة أو الجاهزية. عالج السر أو endpoint أو عزل خدمة Chroma أولًا ثم أعد الفحص.

## النسخ الاحتياطي والاستعادة

خذ نسخة احتياطية قبل كل ترحيل وبعد كل تغيير مهم في المخطط. يجب أن يكون مسار النسخ الاحتياطي مخزنًا مشفرًا ومقيد الوصول، وخارج مجلد المشروع.

```bash
export NEXA_BACKUP_DIR=/secure/backups/nexa
./ops/backup-postgres.sh
```

تستعيد العملية قاعدة البيانات المستهدفة بصورة مدمرة؛ لذلك يتطلب السكربت علامة تأكيد صريحة. أوقف حركة التطبيق، ثم استعد النسخة، ثم نفذ فحص Prisma واختبار عزل المستأجرين قبل إعادة الفتح:

```bash
./ops/restore-postgres.sh --confirm-restore /secure/backups/nexa/nexa-staging-YYYYMMDDTHHMMSSZ.dump
npm run migrate:status
npm run test:tenant-isolation
```

## مراقبة الأخطاء والبيانات الحساسة

تهيئة Sentry ترسل DSN فقط إلى المتصفح، وتستخدم `sendDefaultPii: false` ومرشحًا يحذف بيانات الاعتماد والكوكيز والبريد ومدخلات الطلب من أحداث العميل والخادم. لا تضف `SENTRY_AUTH_TOKEN` أو مفاتيح Hermes أو بيانات SMTP إلى الواجهة أو سجلات البناء.
