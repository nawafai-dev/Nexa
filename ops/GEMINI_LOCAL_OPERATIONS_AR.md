# دليل Nexa المحلي: Gemini، إعادة الفهرسة، والموظفون الرقميون

**الغرض:** يشرح هذا الدليل تشغيل حزمة `Nexa_MVP_Gemini_Verified.zip` محليًا، وربط Hermes وChroma وGemini، ثم إعادة فهرسة قواعد المعرفة القديمة وإنشاء موظف رقمي وتشغيل مهمة من الواجهة.

> **مبدأ الأمان:** الحزمة لا تتضمن ملف `.env.local` أو أي مفتاح API أو مجلد `node_modules`. هذا مقصود. أنشئ الأسرار محليًا فقط، واضبط أذوناتها على `600`، ولا ترفعها إلى Git أو ترسلها في محادثة أو بريد.

## 1. لماذا يلزم إعادة الفهرسة؟

عند تغيير مزود التضمين من OpenRouter إلى Gemini تتغير أبعاد المتجهات وطريقة توليدها. لا يمكن استخدام متجهات النموذج السابق مع استعلامات النموذج الجديد داخل مجموعة Chroma نفسها. تستخدم Nexa الآن `gemini-embedding-2` بأبعاد `768`؛ وهذا مدعوم رسميًا لتقليل أبعاد المتجهات مع الاحتفاظ بتمثيل مناسب للبحث الدلالي.[1]

| حالة قاعدة المعرفة           | الإجراء الصحيح                               |
| ---------------------------- | -------------------------------------------- |
| أُنشئت بعد تفعيل Gemini      | لا يلزم إجراء؛ هي مفهرسة بالفعل بـGemini.    |
| أُنشئت سابقًا عبر OpenRouter | شغّل معاينة إعادة الفهرسة، ثم طبّقها.        |
| لا تحتاج محتواها بعد الآن    | احذفها من الواجهة ثم أنشئ قاعدة معرفة جديدة. |

السكربت المضاف `scripts/reindex-gemini-knowledge.mjs` ينشئ **مجموعة Chroma جديدة**، يعيد تضمين جميع المستندات بـGemini، ثم يبدّل مرجع قاعدة المعرفة في PostgreSQL بعد اكتمال العملية. لا يحذف المجموعة القديمة، لذلك يبقى الرجوع ممكنًا.

## 2. إعداد البيئة المحلية مع Gemini

فك ضغط الحزمة ثم انتقل إلى مجلد المشروع الفعلي:

```bash
unzip Nexa_MVP_Gemini_Verified.zip -d nexa-local
cd nexa-local/Nexa_MVP_clean
npm ci
```

أنشئ مفتاح Hermes عشوائيًا؛ ستستخدم القيمة نفسها في ملف Docker وملف Nexa المحلي:

```bash
openssl rand -hex 32
```

شغّل Hermes وChroma محليًا. يبقي ملف Compose منافذ الخدمتين على المضيف، لذلك لا تعرّض `8642` أو `8000` للإنترنت في هذه البنية المحلية.[2]

```bash
cd ops/docker
mkdir -p data/hermes data/chroma secrets
cp secrets/hermes.host-network.env.example secrets/hermes.host-network.env
chmod 600 secrets/hermes.host-network.env
nano secrets/hermes.host-network.env
```

ضع قيمة المفتاح العشوائي في `API_SERVER_KEY` داخل الملف السابق، ثم شغّل الحاويتين:

```bash
docker compose -f docker-compose.host-network.yml up -d
docker compose -f docker-compose.host-network.yml ps
curl -fsS http://127.0.0.1:8642/health
curl -fsS http://127.0.0.1:8000/api/v2/heartbeat
```

هيّئ Hermes لمرة واحدة لاختيار **Gemini** كمزود وإدخال مفتاح Gemini محليًا. اختر نموذج Flash المعروض في معالج Hermes؛ النموذج الذي تم التحقق منه في هذه البيئة هو `gemini-3-flash-preview`.

```bash
docker compose -f docker-compose.host-network.yml run --rm hermes setup
```

بعد ذلك، أنشئ في جذر المشروع ملف `.env.local` بصلاحية مقيدة. استخدم عناوين PostgreSQL الحقيقية الخاصة بك، ولا تنسخ مفاتيح المثال كما هي:

```dotenv
NEXA_ENVIRONMENT=development
DATABASE_URL=postgresql://nexa_local_app:APP_PASSWORD@127.0.0.1:5432/nexa_local?schema=public
MIGRATION_DATABASE_URL=postgresql://nexa_local_migrator:MIGRATOR_PASSWORD@127.0.0.1:5432/nexa_local?schema=public
NEXTAUTH_URL=http://127.0.0.1:4010
NEXTAUTH_SECRET=GENERATE_A_LONG_RANDOM_SECRET

HERMES_BASE_URL=http://127.0.0.1:8642
HERMES_API_KEY=THE_SAME_API_SERVER_KEY
HERMES_REQUEST_TIMEOUT_MS=30000

CHROMA_URL=http://127.0.0.1:8000
CHROMA_TENANT=default_tenant
CHROMA_DATABASE=default_database

GOOGLE_API_KEY=YOUR_GEMINI_API_KEY
AI_EMBEDDING_PROVIDER=gemini
GEMINI_API_BASE_URL=https://generativelanguage.googleapis.com/v1beta
GEMINI_EMBEDDING_MODEL=gemini-embedding-2
GEMINI_EMBEDDING_DIMENSIONS=768
EMBEDDING_REQUEST_TIMEOUT_MS=20000

SMTP_HOST=127.0.0.1
SMTP_PORT=1025
SMTP_FROM=noreply@nexa.local
```

```bash
chmod 600 .env.local
set -a && . ./.env.local && set +a
npx prisma migrate deploy
npx prisma generate
npm run preflight:config -- development
npm run readiness:services -- development
npm run dev -- --port 4010
```

افتح بعد ذلك [http://127.0.0.1:4010](http://127.0.0.1:4010). يجب أن تظهر الواجهة بهوية Nexa، وأن تمر فحوص PostgreSQL وHermes وChroma وSMTP.

## 3. إعادة فهرسة قواعد المعرفة القديمة

قبل التطبيق خذ نسخة احتياطية من PostgreSQL وبيانات Chroma. على بيئة محلية بسيطة يكفي إيقاف الخدمات أو أخذ نسخة متسقة من مجلدي قاعدة البيانات وChroma. لا تطبّق إعادة الفهرسة أثناء رفع مستندات جديدة إلى قاعدة المعرفة نفسها.

أولًا، اعرف معرّف الفريق. من خادم PostgreSQL المحلي وبحساب إداري تستطيع عرض الفرق كما يأتي؛ بدّل اسم قاعدة البيانات عند الحاجة:

```bash
sudo -u postgres psql -d nexa_local -c 'SELECT id, slug, name FROM "Team" ORDER BY "createdAt";'
```

شغّل **المعاينة** أولًا. لا تغير المعاينة أي بيانات؛ بل تعرض قواعد المعرفة وعدد المستندات المصدرية.

```bash
cd /path/to/Nexa_MVP_clean
set -a && . ./.env.local && set +a
npm run reindex:gemini-knowledge -- --team TEAM_UUID
```

إذا كانت النتيجة صحيحة، شغّل التطبيق الفعلي. لتقليل النطاق، يفضّل بدء قاعدة معرفة واحدة ثم الانتقال إلى بقية القواعد:

```bash
npm run reindex:gemini-knowledge -- \
  --team TEAM_UUID \
  --knowledge-base KNOWLEDGE_BASE_UUID \
  --apply
```

ولإعادة فهرسة كل قواعد المعرفة لفريق واحد:

```bash
npm run reindex:gemini-knowledge -- --team TEAM_UUID --apply
```

| النتيجة المتوقعة                     | معناها                                                                                           |
| ------------------------------------ | ------------------------------------------------------------------------------------------------ |
| `mode: preview`                      | تم فحص البيانات فقط؛ لم يتغير شيء.                                                               |
| `mode: apply` مع `collectionId` جديد | تم تبديل قاعدة المعرفة إلى مجموعة Gemini الجديدة.                                                |
| `previousCollectionId`               | معرّف مجموعة Chroma القديمة؛ احتفظ به حتى تثبت الاختبارات.                                       |
| خطأ أثناء العملية                    | لا يُبدّل مرجع PostgreSQL؛ يحاول السكربت حذف المجموعة الجديدة غير المكتملة ويبقي القديمة كما هي. |

بعد نجاح العملية، اختبر كل قاعدة معرفة بمهمة قصيرة في الواجهة. لا تحذف المجموعة القديمة إلا بعد تأكيد نتائج البحث والمهمة ونسخة احتياطية سليمة.

> للتراجع، أعد قيمة `collectionId` في سجل `KnowledgeBase` إلى `previousCollectionId` الذي طبعه السكربت، باستخدام حساب PostgreSQL إداري ومعرّف قاعدة المعرفة والفريق الصحيحين. لا تنفذ هذا التغيير قبل التحقق من أن المشكلة مرتبطة بالفهرسة الجديدة.

## 4. إنشاء موظف رقمي من الواجهة

سجّل حسابًا محليًا من **Join**، ثم سجّل الدخول. ينشئ Nexa مساحة فريق مرتبطة بالحساب. من القائمة الجانبية اختر **Employees** ثم أكمل نموذج الموظف الجديد.

| الحقل              | ما يكتب فيه                                                                  |
| ------------------ | ---------------------------------------------------------------------------- |
| الاسم              | اسم وظيفي واضح، مثل `Nexa Research Analyst`.                                 |
| الدور              | مسؤولية الموظف، مثل `محلل أبحاث`.                                            |
| الهدف              | ناتج محدد يمكن تقييمه، مثل `تلخيص المعرفة الداخلية بدقة`.                    |
| التعليمات          | قواعد العمل وحدود عدم تنفيذ الأفعال الخارجية أو استخدام أدوات غير مصرّح بها. |
| الأدوات والصلاحيات | فعّل فقط الأدوات التي نُفّذ تكاملها واختبرتها في Beta.                       |

احفظ الموظف. لا تمنحه أدوات حساسة أو صلاحيات واسعة لمجرد التجربة؛ في نطاق Beta يفضّل البدء بموظف يرد نصيًا فقط، ثم إضافة الأدوات المتكاملة والموافقات تدريجيًا.

## 5. إضافة معرفة ثم إنشاء مهمة واختبارها

انتقل إلى **Knowledge** وأنشئ قاعدة معرفة باسم ووصف واضحين. أضف مستندًا نصيًا قصيرًا أولًا، مثل سياسة تشغيل داخلية، ثم احفظه. عند نجاح الحفظ ستكون الوثيقة قد أضيفت إلى Chroma باستخدام تضمين Gemini.

انتقل بعد ذلك إلى **Tasks**، واختر الموظف من القائمة، ثم أنشئ مهمة قصيرة قابلة للتحقق. مثال مناسب:

```text
العنوان: تلخيص سياسة تشغيل Nexa
التعليمات: بالاعتماد على المعرفة الداخلية فقط، لخّص ثلاث قواعد تشغيل في نقاط موجزة. لا تستدعِ أدوات ولا تنفذ أي إجراء خارجي.
```

اضغط **Create Task** ثم **Run Employee**. تتدرج الحالة من `PENDING` إلى `RUNNING` ثم `COMPLETED` عند النجاح. راجع النص الناتج، ومدة التنفيذ، واستهلاك الرموز في بطاقة المهمة. عند الفشل ستظهر رسالة تشغيل عامة، بينما تبقى التفاصيل التقنية في سجل الخادم لا في الواجهة.

| التحقق النهائي | النتيجة المطلوبة                              |
| -------------- | --------------------------------------------- |
| الموظف         | يظهر في قائمة Employees ويمكن اختياره للمهمة. |
| المعرفة        | تحفظ بنجاح وتظهر في صفحة Knowledge.           |
| المهمة         | تنتقل إلى `COMPLETED` وتعرض نتيجة نصية.       |
| الاستهلاك      | يظهر عدد الرموز والمدة في بطاقة التنفيذ.      |
| العزل          | لا يظهر فريق آخر الموظف أو المعرفة أو المهمة. |

## 6. بوابة الجودة قبل مشاركة أي إصدار

نفّذ أوامر الجودة التالية من جذر المشروع مع تحميل `.env.local` قبل إنشاء حزمة جديدة:

```bash
set -a && . ./.env.local && set +a
npx prisma validate
npx prisma generate
npm run test-security
npm run build
npm run verify:release-identity
RELEASE_SKIP_QUALITY_GATE=true npm run package:release -- ../Nexa_MVP_Gemini_Verified.zip
```

## المراجع

[1]: https://ai.google.dev/gemini-api/docs/embeddings 'Gemini API — Embeddings'
[2]: https://hermes-agent.nousresearch.com/docs/user-guide/docker 'Hermes Agent — Docker'
[3]: https://hermes-agent.nousresearch.com/docs/guides/google-gemini 'Hermes Agent — Google Gemini'
