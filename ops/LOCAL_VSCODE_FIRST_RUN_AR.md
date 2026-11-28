# تشغيل Nexa من جهازك عبر VS Code — دليل البداية المبسط

هذا الدليل مخصص لتشغيل Nexa على جهازك للمرة الأولى. اتبع الخطوات بالترتيب ولا تكتب الأوامر إلا داخل **الطرفية المدمجة في VS Code**. لا تحتاج إلى فهم Docker أو PostgreSQL مسبقًا.

> ستفتح Nexa في النهاية على: **http://localhost:4010**

## قبل البدء: ما الذي تثبته مرة واحدة؟

ثبّت البرامج الثلاثة التالية على جهازك. بعد التثبيت، أعد تشغيل الجهاز إذا طلب منك المثبّت ذلك.

| البرنامج                                                          | لماذا تحتاجه؟                                     | ما الذي تختاره؟                          |
| ----------------------------------------------------------------- | ------------------------------------------------- | ---------------------------------------- |
| [Visual Studio Code](https://code.visualstudio.com/)              | فتح المشروع وكتابة الأوامر.                       | النسخة العادية لنظامك.                   |
| [Node.js](https://nodejs.org/)                                    | تشغيل Nexa.                                       | إصدار **22 LTS**.                        |
| [Docker Desktop](https://www.docker.com/products/docker-desktop/) | تشغيل PostgreSQL وHermes وChroma وMailpit محليًا. | فعّل WSL 2 إن اقترحه Docker على Windows. |

بعد التثبيت، افتح **Docker Desktop** وانتظر حتى تظهر حالة أنه يعمل. لا تغلق Docker Desktop أثناء تشغيل Nexa.

## الخطوة 1: فك ضغط الحزمة وفتحها في VS Code

1. أنشئ مجلدًا سهلًا على جهازك، مثل `C:\Nexa` على Windows أو `~/Nexa` على macOS/Linux.
2. انقل الملف `Nexa_MVP_Gemini_Reindex_Guide_Verified.zip` إلى هذا المجلد ثم فك ضغطه.
3. افتح **VS Code** واختر: **File → Open Folder**.
4. اختر المجلد التالي بعد فك الضغط: `Nexa_MVP_clean`.
5. في VS Code اختر: **Terminal → New Terminal**. ستظهر نافذة سوداء أو زرقاء في أسفل الشاشة؛ هذه هي المكان الوحيد الذي ستكتب فيه الأوامر التالية.

نفّذ الأمر التالي أولًا للتحقق من أن Node.js وDocker جاهزان:

```bash
node --version
docker --version
docker compose version
```

يجب أن ترى رقم إصدار لكل أمر. إذا ظهرت رسالة أن `docker` غير معروف، افتح Docker Desktop أو أعد تشغيل VS Code بعد تثبيته.

## الخطوة 2: تثبيت ملفات Nexa البرمجية

في الطرفية نفسها، تأكد أنك داخل مجلد المشروع. يجب أن ينتهي المسار الظاهر باسم `Nexa_MVP_clean`. ثم نفّذ:

```bash
npm ci
```

انتظر حتى ينتهي الأمر. هذه العملية قد تستغرق دقائق في أول مرة. لا تعدّل مجلد `node_modules` ولا تنسخه إلى Git؛ يُنشأ تلقائيًا.

## الخطوة 3: تشغيل PostgreSQL محليًا عبر Docker

انسخ الأوامر التالية إلى طرفية VS Code **سطرًا واحدًا في كل مرة**. غيّر النص `PUT_A_LONG_LOCAL_PASSWORD_HERE` إلى كلمة مرور محلية طويلة من أحرف وأرقام فقط، ثم احتفظ بها مؤقتًا لأنك ستحتاجها بعد قليل.

```bash
docker volume create nexa_postgres_data
```

```bash
docker run -d --name nexa-postgres --restart unless-stopped -e POSTGRES_USER=postgres -e POSTGRES_PASSWORD=PUT_A_LONG_LOCAL_PASSWORD_HERE -e POSTGRES_DB=postgres -p 127.0.0.1:5432:5432 -v nexa_postgres_data:/var/lib/postgresql/data postgres:16
```

انتظر قليلًا، ثم تأكد من ظهور الحاوية:

```bash
docker ps
```

الآن افتح PostgreSQL داخل الحاوية بالأمر التالي:

```bash
docker exec -it nexa-postgres psql -U postgres -d postgres
```

ستظهر علامة شبيهة بـ`postgres=#`. انسخ كتلة SQL التالية كاملة داخلها، مع استبدال كلمتي المرور المحليتين فقط. يفضّل في أول إعداد استخدام كلمات مرور طويلة من أحرف وأرقام فقط حتى لا تحتاج إلى ترميزها في رابط الاتصال.

```sql
CREATE ROLE nexa_local_migrator LOGIN PASSWORD 'PUT_MIGRATOR_PASSWORD_HERE';
CREATE ROLE nexa_local_app LOGIN PASSWORD 'PUT_APP_PASSWORD_HERE';
CREATE DATABASE nexa_local OWNER nexa_local_migrator;
\c nexa_local
GRANT CONNECT ON DATABASE nexa_local TO nexa_local_app;
```

اكتب `\q` ثم اضغط Enter للخروج من PostgreSQL.

> إذا قال PostgreSQL إن الدور أو قاعدة البيانات موجودان بالفعل، فهذا يعني أنك أعدت إحدى الخطوات. لا تنشئ نسخًا ثانية؛ توقف وأخبرني برسالة الخطأ.

## الخطوة 4: تشغيل Hermes وChroma وMailpit محليًا

يبقي الملف المرفق للخدمات المنافذ محلية على جهازك فقط. لا تفتح المنفذين `8642` أو `8000` للإنترنت.

في شريط الملفات الأيسر داخل VS Code، افتح المجلد `ops/docker/secrets`. انسخ الملف:

```text
hermes.desktop.env.example
```

ثم سمِّ النسخة الجديدة:

```text
hermes.desktop.env
```

افتح `hermes.desktop.env`. استبدل النص التالي فقط بقيمة عشوائية طويلة من أحرف وأرقام:

```text
REPLACE_WITH_A_RANDOM_64_HEX_CHARACTER_VALUE
```

احتفظ بهذه القيمة؛ ستضعها لاحقًا في `HERMES_API_KEY` داخل `.env.local`.

ارجع إلى طرفية VS Code ونفّذ هذه الأوامر من جذر المشروع:

```bash
cd ops/docker
mkdir -p data/hermes data/chroma
```

على **Windows PowerShell**، إذا أعطى الأمر السابق خطأ، نفّذ البديل التالي بدلًا منه:

```powershell
New-Item -ItemType Directory -Force data/hermes, data/chroma
```

الآن افتح معالج Hermes. سيطلب منك اختيار مزود نموذج؛ اختر **Gemini**، ثم الصق مفتاح Gemini الخاص بك عندما يطلبه. لا تضع مفتاح Gemini في أي ملف داخل Git.

```bash
docker compose -f docker-compose.desktop.yml run --rm hermes setup
```

بعد انتهاء المعالج، شغّل Hermes وChroma:

```bash
docker compose -f docker-compose.desktop.yml up -d
```

شغّل Mailpit من ملف Compose الرئيسي، وهو صندوق بريد محلي يعرض الرسائل في المتصفح ولا يرسل شيئًا إلى الخارج:

```bash
docker compose -f ../../docker-compose.yml up -d mailpit
```

تحقق من الخدمات:

```bash
curl http://127.0.0.1:8642/health
curl http://127.0.0.1:8000/api/v2/heartbeat
docker ps
```

إذا كان جهازك يعمل بنظام Windows ولا يتوفر الأمر `curl`، افتح الرابطين التاليين في المتصفح بدلًا منه:

```text
http://127.0.0.1:8642/health
http://127.0.0.1:8000/api/v2/heartbeat
```

## الخطوة 5: إنشاء ملف `.env.local`

ارجع إلى جذر المشروع في الطرفية:

```bash
cd ../..
```

في VS Code، انقر زر **New File** في أعلى قائمة الملفات، وسمِّ الملف بالضبط:

```text
.env.local
```

الصق القالب التالي كاملًا داخل الملف. بدّل فقط النصوص التي تبدأ بـ`PUT_` أو `THE_SAME_` بالقيم التي اخترتها. لا تضع علامات اقتباس حول القيم.

```dotenv
NEXA_ENVIRONMENT=development
APP_URL=http://localhost:4010
NEXTAUTH_URL=http://localhost:4010
NEXTAUTH_SECRET=PUT_A_NEW_LONG_RANDOM_STRING_OF_AT_LEAST_32_CHARACTERS

DATABASE_URL=postgresql://nexa_local_app:PUT_APP_PASSWORD_HERE@127.0.0.1:5432/nexa_local?schema=public
MIGRATION_DATABASE_URL=postgresql://nexa_local_migrator:PUT_MIGRATOR_PASSWORD_HERE@127.0.0.1:5432/nexa_local?schema=public

HERMES_BASE_URL=http://127.0.0.1:8642
HERMES_API_KEY=THE_SAME_VALUE_FROM_hermes.desktop.env
HERMES_REQUEST_TIMEOUT_MS=30000

CHROMA_URL=http://127.0.0.1:8000
CHROMA_TENANT=default_tenant
CHROMA_DATABASE=default_database

GOOGLE_API_KEY=PUT_YOUR_GEMINI_API_KEY_HERE
AI_EMBEDDING_PROVIDER=gemini
GEMINI_API_BASE_URL=https://generativelanguage.googleapis.com/v1beta
GEMINI_EMBEDDING_MODEL=gemini-embedding-2
GEMINI_EMBEDDING_DIMENSIONS=768
EMBEDDING_REQUEST_TIMEOUT_MS=20000

SMTP_HOST=127.0.0.1
SMTP_PORT=1025
SMTP_USER=mailpit
SMTP_PASSWORD=mailpit
SMTP_FROM=noreply@nexa.local
```

> لا تشارك محتوى `.env.local` مع أي شخص ولا ترفعه إلى Git. يحتوي على كلمات مرور ومفاتيح تشغيل.

## الخطوة 6: تطبيق قاعدة البيانات والترحيلات

### إذا كانت طرفية VS Code هي **PowerShell على Windows**

انسخ هذه الكتلة كاملة. هي تحمّل ملف البيئة إلى الطرفية، ثم تشغّل ترحيلات Prisma بدور الترحيل الصحيح.

```powershell
Get-Content .env.local | ForEach-Object {
  if ($_ -match '^\s*([^#][^=]*)=(.*)$') {
    [Environment]::SetEnvironmentVariable($matches[1].Trim(), $matches[2], 'Process')
  }
}
$env:DATABASE_URL = $env:MIGRATION_DATABASE_URL
npx prisma migrate deploy
npx prisma generate
```

### إذا كانت الطرفية **macOS أو Linux أو Git Bash**

انسخ هذه الكتلة كاملة:

```bash
set -a
. ./.env.local
set +a
DATABASE_URL="$MIGRATION_DATABASE_URL" npx prisma migrate deploy
npx prisma generate
```

بعد نجاح الترحيلات، امنح دور التطبيق صلاحيات تشغيل أساسية. أدخل إلى PostgreSQL مرة أخرى:

```bash
docker exec -it nexa-postgres psql -U postgres -d nexa_local
```

الصق هذه الأوامر ثم اخرج بـ`\q`:

```sql
GRANT USAGE ON SCHEMA public TO nexa_local_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO nexa_local_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO nexa_local_app;
ALTER DEFAULT PRIVILEGES FOR ROLE nexa_local_migrator IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO nexa_local_app;
ALTER DEFAULT PRIVILEGES FOR ROLE nexa_local_migrator IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO nexa_local_app;
```

## الخطوة 7: فحص الإعداد وتشغيل Nexa

افتح **طرفية جديدة** في VS Code. لا تغلق الطرفية الأولى إن كانت تعرض سجلًا مفيدًا. نفّذ الفحص المناسب لنظامك.

### Windows PowerShell

```powershell
Get-Content .env.local | ForEach-Object {
  if ($_ -match '^\s*([^#][^=]*)=(.*)$') {
    [Environment]::SetEnvironmentVariable($matches[1].Trim(), $matches[2], 'Process')
  }
}
node --env-file=.env.local scripts/preflight-config.mjs development
node --env-file=.env.local scripts/check-service-readiness.mjs development
npm run dev -- --port 4010
```

### macOS / Linux / Git Bash

```bash
set -a
. ./.env.local
set +a
node --env-file=.env.local scripts/preflight-config.mjs development
node --env-file=.env.local scripts/check-service-readiness.mjs development
npm run dev -- --port 4010
```

عند ظهور سطر يشبه التالي، افتح المتصفح:

```text
Local: http://localhost:4010
```

اذهب إلى **http://localhost:4010**. لا تغلق الطرفية التي تعمل فيها Nexa؛ إغلاقها يوقف الموقع.

## الخطوة 8: أول اختبار داخل Nexa

1. من الصفحة الرئيسية اختر **Join** وأنشئ حسابًا محليًا تجريبيًا.
2. سجّل الدخول، ثم من القائمة اختر **Employees**.
3. أنشئ موظفًا باسم واضح، وحدد دوره وهدفه وتعليمات نصية قصيرة.
4. انتقل إلى **Knowledge**، وأنشئ قاعدة معرفة نصية صغيرة.
5. انتقل إلى **Tasks**، واختر الموظف، واكتب مهمة قصيرة تعتمد على المعرفة، ثم اختر **Create Task** وبعدها **Run Employee**.
6. انتظر حتى تصبح الحالة `COMPLETED`، ثم راجع النص والمدة والاستهلاك.

يمكنك فتح رسائل البريد التجريبية، إن احتجتها، من **http://localhost:8025**.

## أخطاء شائعة وحلها السريع

| ما يظهر لك                                   | السبب المعتاد                             | ما تفعله                                                                                        |
| -------------------------------------------- | ----------------------------------------- | ----------------------------------------------------------------------------------------------- |
| `npm is not recognized`                      | Node.js غير مثبت أو VS Code لم يُعد فتحه. | ثبّت Node 22 LTS ثم أغلق VS Code وافتحه.                                                        |
| `docker is not recognized` أو Docker لا يعمل | Docker Desktop غير مشغّل.                 | افتح Docker Desktop وانتظر حالة التشغيل.                                                        |
| `port 5432 is already allocated`             | PostgreSQL آخر يستخدم المنفذ.             | أوقف PostgreSQL الآخر أو غيّر المنفذ في أمر Docker وفي رابطَي قاعدة البيانات داخل `.env.local`. |
| `port 4010 is already in use`                | يوجد خادم Nexa آخر يعمل.                  | أغلق الطرفية القديمة أو غيّر منفذ الأمر إلى رقم آخر.                                            |
| Hermes أو Chroma غير جاهز                    | الحاويات لم تبدأ أو يوجد خطأ في المفتاح.  | نفّذ `docker ps` ثم `docker logs nexa-hermes --tail 100`. لا تنسخ السجل إذا ظهر فيه مفتاح.      |
| المهمة تفشل فورًا                            | مفتاح Gemini غير صالح أو انتهت حصته.      | راجع إعداد Hermes وأعد فتح معالج `hermes setup`، ثم تأكد من مفتاح Gemini.                       |

## أوامر الإيقاف عند الانتهاء

لإيقاف Nexa، اضغط `Ctrl + C` في طرفية الخادم. لإيقاف الخدمات أيضًا:

```bash
cd ops/docker
docker compose -f docker-compose.desktop.yml down
docker compose -f ../../docker-compose.yml stop mailpit
docker stop nexa-postgres
```

لا تستخدم `docker volume rm nexa_postgres_data` إلا إذا كنت تريد حذف قاعدة البيانات المحلية بالكامل.

## مراجع

[1]: https://nodejs.org/en/download 'Node.js downloads'
[2]: https://docs.docker.com/desktop/ 'Docker Desktop documentation'
[3]: https://www.postgresql.org/download/ 'PostgreSQL downloads'
[4]: https://ai.google.dev/gemini-api/docs/embeddings 'Gemini API embeddings'
