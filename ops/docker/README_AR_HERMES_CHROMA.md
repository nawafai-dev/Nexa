# دليل عملي: تثبيت Hermes وChroma على خادم سحابي جديد وربطهما بـNexa Staging

**الغرض:** تشغيل Hermes Agent وChroma كخدمتين دائمتين وآمنتين لخدمة Nexa في بيئة Staging، وليس على جهاز التطوير أو بيئة تشغيل مؤقتة.  
**النظام المستهدف:** Ubuntu 24.04 LTS، بخادم يملك عنوان IP عامًا واسمَي نطاق فرعيين.  
**النطاق:** Hermes وChroma فقط. البريد وSentry لهما إعداد منفصل بعد نجاح هذه الخطوات.

> **قاعدة أمان أساسية:** لا تضع أي مفتاح، كلمة مرور، أو ملف `*.env` حقيقي في Git أو في دردشة عامة. تستخدم الأوامر أدناه متغيرات وملفات مقيدة الصلاحية على الخادم فقط.

## 1. ما الذي ستنشئه

ينشئ هذا الدليل ثلاثة مكونات ضمن خادم واحد: Hermes لتنفيذ مهام الموظفين الرقميين، وChroma لحفظ واسترجاع المعرفة المتجهية، وCaddy كوكيل HTTPS أمامهما. لا تُفتح المنافذ `8642` و`8000` للعامة؛ يبقى الوصول إليها عبر شبكة Docker داخلية، ويقتصر Caddy على عنوان الخروج الثابت لخادم Nexa Staging.

| المكوّن    |                      العنوان الخارجي | المنفذ داخل الحاوية | التخزين الدائم | من يُسمح له بالوصول                                             |
| ---------- | -----------------------------------: | ------------------: | -------------- | --------------------------------------------------------------- |
| Hermes API | `https://hermes.staging.example.com` |              `8642` | `data/hermes`  | Nexa Staging فقط، ومفتاح Bearer إلزامي                          |
| Chroma API | `https://chroma.staging.example.com` |              `8000` | `data/chroma`  | Nexa Staging فقط عبر قائمة سماح عنوان IP                        |
| Caddy      |                    النطاقان السابقان |         `80` و`443` | `data/caddy-*` | الإنترنت لإصدار وتجديد TLS؛ الطلبات للتطبيقين مقيدة بعنوان Nexa |

يدعم Hermes خادم API متوافقًا مع OpenAI، بما في ذلك `POST /v1/runs` وقراءة حالة التشغيل وإيقافه. يحتاج Hermes كذلك إلى مزوّد نموذج ذكاء اصطناعي مُهيّأ قبل أن يستطيع تنفيذ مهمة حقيقية.[1] لا تنشر لوحة Hermes على الإنترنت في هذه المرحلة؛ فهي ليست مطلوبة لربط Nexa.

## 2. المتطلبات قبل البدء

جهّز هذه المعلومات أولًا. لا تبدأ تثبيت الحاويات قبل اكتمالها، لأن HTTPS وقائمة السماح يعتمدان عليها.

| المطلوب                | مثال                                                       | ملاحظات                                                               |
| ---------------------- | ---------------------------------------------------------- | --------------------------------------------------------------------- |
| خادم جديد              | Ubuntu 24.04 LTS                                           | يوصى بذاكرة كافية لتشغيل Hermes والنموذج/الأدوات التي ستفعلها         |
| اتصال SSH              | `ubuntu@SERVER_IP`                                         | استخدم مفتاح SSH، لا كلمة مرور إن أمكن                                |
| نطاقان فرعيان          | `hermes.staging.example.com` و`chroma.staging.example.com` | أضف سجلّي `A` يشيران إلى `SERVER_IP` قبل خطوة Caddy                   |
| عنوان خروج Nexa الثابت | `NEXA_STAGING_EGRESS_IP`                                   | مطلوب لحصر الوصول إلى الخدمتين؛ لا تستخدم `0.0.0.0/0`                 |
| مزوّد نموذج لـHermes   | مفتاح مزوّد/بوابة نماذج                                    | سيدخله مسؤول النظام تفاعليًا في إعداد Hermes؛ لا تضعه في الملف المثال |
| بريد إداري             | `ops@example.com`                                          | يستخدمه Caddy لشهادات TLS والتنبيهات المتعلقة بها                     |

> إذا كان Nexa لا يملك **عنوان خروج ثابتًا** بعد، لا تنشر Chroma أو Hermes بصفة عامة مؤقتًا. استخدم شبكة خاصة أو VPN بين Nexa والخادم بدل توسيع قائمة السماح إلى كل الإنترنت.

## 3. الدخول إلى الخادم وتحديثه

اتصل بالخادم عبر SSH. لا تستخدم وحدة تحكم الويب لنسخ المفاتيح أو كلمات المرور؛ إدخال الأحرف الخاصة قد يتعرض للتشويه في بعض وحدات التحكم.[2]

```bash
ssh ubuntu@SERVER_IP
sudo apt update
sudo apt -y upgrade
sudo reboot
```

أعد الاتصال بعد إعادة التشغيل، ثم أنشئ مستخدم تشغيل مستقلًا وامنحه وصولًا إداريًا عند الحاجة. نفّذ ذلك فقط إذا كنت تستخدم حسابًا إداريًا أوليًا ولا تملك مستخدم تشغيل منفصلًا:

```bash
sudo adduser --disabled-password --gecos '' nexaops
sudo usermod -aG sudo nexaops
sudo install -d -m 700 -o nexaops -g nexaops /home/nexaops/.ssh
```

سجّل الدخول بعد ذلك بحساب `nexaops` ومفتاح SSH. لا تعطِ المستخدمين الآخرين القدرة على تشغيل Docker إلا عند الضرورة، لأن مجموعة Docker تمنح صلاحيات إدارية مكافئة عمليًا.

## 4. ضبط جدار الحماية

افتح SSH وHTTP وHTTPS فقط. لا تفتح `8000` أو`8642`؛ سيخفي Docker الخدمات خلف Caddy. انتبه إلى أن نشر منافذ Docker مباشرة قد يتجاوز قواعد UFW، ولهذا لا يحتوي ملف Compose المرفق على أي `ports` لـHermes أوChroma.[3]

```bash
sudo ufw default deny incoming
sudo ufw default allow outgoing
sudo ufw allow OpenSSH
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw enable
sudo ufw status verbose
```

احتفظ بجلسة SSH الحالية مفتوحة حتى تتأكد أن جلسة SSH ثانية تعمل؛ هذا يمنع فقدان الوصول إن أخطأت في قاعدة الجدار الناري.

## 5. تثبيت Docker وCompose

تستند الأوامر التالية إلى مستودع Docker الرسمي لـUbuntu. لا تستخدم سكربت التثبيت المختصر في خادم Staging؛ توصي وثائق Docker باستخدام مستودع الحزم في الخوادم التي تحتاج تحديثات مضبوطة.[4]

```bash
sudo apt update
sudo apt install -y ca-certificates curl
sudo install -m 0755 -d /etc/apt/keyrings
sudo curl -fsSL https://download.docker.com/linux/ubuntu/gpg \
  -o /etc/apt/keyrings/docker.asc
sudo chmod a+r /etc/apt/keyrings/docker.asc

sudo tee /etc/apt/sources.list.d/docker.sources >/dev/null <<EOF
Types: deb
URIs: https://download.docker.com/linux/ubuntu
Suites: $(. /etc/os-release && echo "${UBUNTU_CODENAME:-$VERSION_CODENAME}")
Components: stable
Architectures: $(dpkg --print-architecture)
Signed-By: /etc/apt/keyrings/docker.asc
EOF

sudo apt update
sudo apt install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
sudo systemctl enable --now docker
sudo docker run --rm hello-world
```

إذا ظهرت رسالة نجاح `hello-world`، أضف مستخدم التشغيل إلى مجموعة Docker ثم ابدأ جلسة SSH جديدة كي تسري العضوية:

```bash
sudo usermod -aG docker "$USER"
exit
# سجّل الدخول من جديد بالحساب نفسه
ssh nexaops@SERVER_IP

docker version
docker compose version
```

## 6. إنشاء مجلد تشغيل محمي

انسخ حزمة القوالب المرفقة مع هذا الدليل إلى الخادم، أو أنشئ المجلد يدويًا. نفّذ الأوامر من حساب `nexaops`:

```bash
sudo install -d -m 750 -o "$USER" -g "$USER" /opt/nexa-agents
sudo chown -R "$USER":"$USER" /opt/nexa-agents
cd /opt/nexa-agents

mkdir -p data/hermes data/chroma data/caddy-data data/caddy-config secrets
chmod 700 data/hermes data/chroma data/caddy-data data/caddy-config secrets
```

انسخ الملفات التالية من الحزمة المرفقة إلى `/opt/nexa-agents`:

```text
docker-compose.yml
Caddyfile
.gitignore
secrets/hermes.runtime.env.example
secrets/routing.env.example
```

ثم أنشئ ملفات التشغيل الحقيقية. لا تعدّل ملفات المثال مباشرة:

```bash
cp secrets/hermes.runtime.env.example secrets/hermes.runtime.env
cp secrets/routing.env.example secrets/routing.env
chmod 600 secrets/*.env
```

حرّر الملفين بمحرر نصوص آمن، مثل `nano`:

```bash
nano secrets/routing.env
nano secrets/hermes.runtime.env
```

ضع القيم التالية في `secrets/routing.env`:

```dotenv
CADDY_EMAIL=ops@YOUR_DOMAIN
HERMES_HOSTNAME=hermes.staging.YOUR_DOMAIN
CHROMA_HOSTNAME=chroma.staging.YOUR_DOMAIN
NEXA_STAGING_EGRESS_IP=THE_FIXED_PUBLIC_IP_OF_NEXA_STAGING
```

وفي `secrets/hermes.runtime.env` بدّل قيمة `API_SERVER_KEY` فقط بقيمة عشوائية قوية. أنشئها على الخادم ثم الصقها في الملف؛ لا تضع الناتج في سجل أوامر مشترك:

```bash
openssl rand -hex 32
nano secrets/hermes.runtime.env
```

## 7. تهيئة Hermes للمرة الأولى

يحفظ Hermes إعداداته وجلساته ومفاتيح مزود النموذج في المسار المركب `/opt/data` داخل الحاوية. لهذا يربط ملف Compose هذا المسار بـ`data/hermes` على الخادم، بحيث تبقى البيانات بعد إعادة تشغيل الحاوية أو تحديث صورتها.[2]

شغّل معالج إعداد Hermes تفاعليًا مرة واحدة. أدخل مفتاح مزود النموذج فقط عندما يطلبه المعالج. لا تضفه كسطر في `docker-compose.yml` أو في سجل الأوامر.

```bash
cd /opt/nexa-agents
docker compose run --rm hermes setup
```

بعد اكتمال المعالج، فعّل قاطع الدائرة لتفادي استمرار حلقة أدوات غير منتجة عند تشغيل مهام دون إشراف. أنشئ أو عدّل الملف `data/hermes/config.yaml`:

```bash
nano data/hermes/config.yaml
```

وأضف هذا الجزء مع الحفاظ على بقية إعدادات Hermes إن كانت موجودة:

```yaml
tool_loop_guardrails:
  hard_stop_enabled: true
  hard_stop_after:
    exact_failure: 5
    idempotent_no_progress: 5

gateway:
  api_server:
    max_concurrent_runs: 2
```

الحد `2` نقطة بداية متحفظة لـStaging؛ يمكن رفعه فقط بعد قياس الذاكرة واستهلاك مزود النموذج. يدعم Hermes حدًا للتشغيل المتزامن ويرفض الطلبات الجديدة عندما يصل إليه.[1]

## 8. تشغيل الخدمات والتحقق المحلي

تحقق من تركيب Compose قبل الإقلاع؛ يجب ألا يظهر أي سر في المخرجات:

```bash
cd /opt/nexa-agents
docker compose config --quiet
docker compose pull
docker compose up -d
docker compose ps
```

تحقق من Hermes من داخل الحاوية أو عبر شبكة Docker، ولا تختبره من الإنترنت بعد:

```bash
docker compose logs --tail=100 hermes

docker compose exec caddy wget -qO- http://hermes:8642/health
docker compose exec caddy wget -qO- http://chroma:8000/api/v2/heartbeat
```

ينبغي أن يرجع Hermes حالة `ok` وأن يرجع Chroma استجابة heartbeat. يستخدم Nexa نفسه مسار Chroma `/api/v2/heartbeat` في فحص الجاهزية.[5]

## 9. إنشاء namespace خاص بـChroma

لا تستخدم `default_tenant` أو`default_database` في Staging؛ يمنع فحص Nexa ذلك. أنشئ namespace باسم واضح، مثل `nexa_staging`، قبل ربط التطبيق.

توفر Chroma REST API إنشاء tenant عبر `POST /api/v2/tenants`، ثم إنشاء قاعدة ضمن tenant المخصص.[6] نفّذ العملية من داخل حاوية Caddy كي تبقى داخل شبكة Docker. في هذا النشر لا يوجد رمز Chroma لأن العزل يتم بالشبكة وقائمة السماح؛ إذا فعّلت مصادقة Chroma لاحقًا، أضف ترويسة `x-chroma-token` وفق إعدادها.

```bash
# إنشاء tenant؛ يعيد 409 إن كان موجودًا، وهذا آمن عند الإعادة.
docker compose exec caddy sh -lc '
  wget -qO- \
    --header="Content-Type: application/json" \
    --post-data="{\"name\":\"nexa_staging\"}" \
    http://chroma:8000/api/v2/tenants
'

# إنشاء database داخل tenant.
docker compose exec caddy sh -lc '
  wget -qO- \
    --header="Content-Type: application/json" \
    --post-data="{\"name\":\"nexa_staging\"}" \
    http://chroma:8000/api/v2/tenants/nexa_staging/databases
'
```

تحقق من أن قاعدة البيانات متاحة:

```bash
docker compose exec caddy sh -lc \
  'wget -qO- http://chroma:8000/api/v2/tenants/nexa_staging/databases/nexa_staging'
```

> إن أعادت نسخة Chroma رمز `404` لمسارات `/api/v2`، لا تغيّر Nexa لتستخدم API أقدم. ثبّت إصدار Chroma يدعم API v2 أولًا؛ فمسار heartbeat وnamespace في Nexa مبنيان على هذه الواجهة.[5]

## 10. إعداد DNS وTLS والتحقق الخارجي

قبل هذه الخطوة، أنشئ سجلّي `A` في DNS:

| الاسم                        | القيمة                |
| ---------------------------- | --------------------- |
| `hermes.staging.YOUR_DOMAIN` | عنوان IP العام للخادم |
| `chroma.staging.YOUR_DOMAIN` | عنوان IP العام للخادم |

بعد انتشار DNS، ستصدر Caddy شهادات TLS تلقائيًا. راقب السجل:

```bash
docker compose logs -f caddy
```

من خادم **Nexa Staging** فقط، اختبر الوصول. يجب أن ينجح Hermes وChroma من ذلك الخادم وأن يفشلا من جهاز آخر بعنوان IP مختلف:

```bash
# على خادم Nexa Staging، مع وضع مفتاح Hermes في متغير جلسة فقط.
export HERMES_API_KEY='ضع-المفتاح-الحقيقي-هنا'
curl -fsS https://hermes.staging.YOUR_DOMAIN/health
curl -fsS \
  -H "Authorization: Bearer $HERMES_API_KEY" \
  https://hermes.staging.YOUR_DOMAIN/v1/capabilities

curl -fsS https://chroma.staging.YOUR_DOMAIN/api/v2/heartbeat
curl -fsS \
  https://chroma.staging.YOUR_DOMAIN/api/v2/tenants/nexa_staging/databases/nexa_staging/collections
```

لا تشغّل اختبار مهمة كاملة من `curl` قبل مراجعة الأدوات التي فُعّلت في Hermes؛ خادم Hermes يستطيع تنفيذ أدوات، ولذلك يجب أن تكون إعدادات الأدوات وسياسات الموافقة مقيدة لسيناريو Nexa.[1]

## 11. ربط Nexa Staging

في مدير أسرار بيئة Nexa Staging، أضف القيم التالية. لا تحفظها في `NEXT_PUBLIC_*` إلا القيم المعروفة بأنها مطلوبة في المتصفح؛ المفتاح الخاص بـHermes يجب أن يبقى خادميًا فقط.

```dotenv
NEXA_ENVIRONMENT=staging
HERMES_BASE_URL=https://hermes.staging.YOUR_DOMAIN
HERMES_API_KEY=THE_SAME_API_SERVER_KEY
HERMES_REQUEST_TIMEOUT_MS=30000
NEXA_SERVICE_CHECK_TIMEOUT_MS=10000

CHROMA_URL=https://chroma.staging.YOUR_DOMAIN
CHROMA_TENANT=nexa_staging
CHROMA_DATABASE=nexa_staging
```

اختر مهلة Hermes بين `1000` و`60000` ملي ثانية؛ قيمة `30000` مناسبة كبداية لمهام الوكيل الأطول. بعد النشر شغّل فحص Nexa من بيئة Staging نفسها:

```bash
npm run preflight:config -- staging
npm run readiness:services -- staging
```

النتيجة الناجحة المتوقعة هي:

```text
postgres: ready
hermes: ready (reachable)
chroma: ready (ready)
smtp: ready (...)
```

لن ينجح الفحص الكامل حتى تُضبط SMTP وSentry أيضًا؛ هذا طبيعي إن كنت تنشر Hermes وChroma أولًا.

## 12. النسخ الاحتياطي والتحديث والاستعادة

تتطلب الخدمتان تخزينًا دائمًا. انسخ مجلدَي `data/hermes` و`data/chroma` يوميًا إلى مخزن مشفر خارج الخادم، مع إيقاف الخدمات أو استخدام لقطة ملفات متسقة قبل النسخ. لا تنسخ مجلد `secrets` إلى Git.

```bash
cd /opt/nexa-agents
docker compose pull
docker compose up -d
docker compose ps
docker compose logs --tail=100 hermes chroma caddy
```

قبل تحديث صورة Hermes أو Chroma في Staging، نفّذ نسخة احتياطية ثم أعد تنفيذ اختبارات `health` و`/api/v2/heartbeat` وفحص `npm run readiness:services -- staging`. لا تشغّل حاويتين Hermes على مجلد `data/hermes` نفسه في الوقت نفسه؛ وثائق Hermes تحذر من تلف حالة الجلسات والذاكرة عند مشاركة دليل بيانات واحد بين بوابات متزامنة.[2]

## 13. تشخيص سريع

| العَرَض                                | الفحص                                            | المعالجة الآمنة                                                                      |
| -------------------------------------- | ------------------------------------------------ | ------------------------------------------------------------------------------------ |
| Caddy لا يصدر شهادة                    | `docker compose logs caddy`                      | تأكد من سجل `A` وفتح `80/443` وعدم وجود وكيل DNS يمنع التحدي                         |
| Nexa يتلقى `403`                       | تحقق من عنوان خروج Nexa الفعلي                   | صحّح `NEXA_STAGING_EGRESS_IP` ثم أعد `docker compose up -d caddy`                    |
| Hermes يرد `401`                       | تحقق من تطابق `HERMES_API_KEY` و`API_SERVER_KEY` | بدّل المفتاح في مدير الأسرار و`secrets/hermes.runtime.env` معًا، ثم أعد تشغيل Hermes |
| Hermes يرد `5xx`                       | `docker compose logs --tail=200 hermes`          | تحقق من اكتمال إعداد مزود النموذج، ولا تعرض السجل الذي يحتوي أسرارًا                 |
| Chroma يرد `404` على v2                | `docker compose logs chroma`                     | ثبّت إصدارًا يدعم API v2 ثم أعد اختبار heartbeat قبل الربط                           |
| Chroma يرد `403`                       | اختبر من خادم Nexa فقط                           | صحّح عنوان الخروج أو استخدم شبكة خاصة/VPN؛ لا توسع الوصول للعامة                     |
| الخدمات لا تعود بعد إعادة تشغيل الخادم | `docker compose ps`                              | تأكد أن Docker مفعّل وأن `restart: unless-stopped` موجود في Compose                  |

## 14. قائمة قبول قبل تشغيل مستخدمي Beta

| بند القبول   | الحالة المطلوبة                                                       |
| ------------ | --------------------------------------------------------------------- |
| خادم HTTPS   | يعمل بنطاقين وشهادات صالحة                                            |
| شبكة الخدمات | لا يوجد نشر مباشر لمنافذ `8000` أو`8642`                              |
| Hermes       | `GET /health` و`GET /v1/capabilities` ناجحان من Nexa فقط              |
| أدوات Hermes | الأدوات الحساسة مقيدة وتحتاج موافقة وفق سياسة Nexa                    |
| Chroma       | `GET /api/v2/heartbeat` وقائمة collections للـnamespace المخصص ناجحان |
| عزل Chroma   | tenant/database ليسا افتراضيين، والوصول مقصور على Nexa                |
| الأسرار      | خارج Git، ملفاتها `600`، ومدير أسرار Nexa يحتوي نسخة التشغيل المطلوبة |
| الاستعادة    | نسخة من `data/hermes` و`data/chroma` تم اختبار استعادتها              |
| Nexa         | `preflight:config` و`readiness:services` يمران في Staging             |

## المراجع

[1]: https://hermes-agent.nousresearch.com/docs/user-guide/features/api-server 'Hermes Agent API Server'
[2]: https://hermes-agent.nousresearch.com/docs/user-guide/docker 'Hermes Agent Docker'
[3]: https://docs.docker.com/engine/install/ubuntu/#firewall-limitations 'Docker firewall limitations'
[4]: https://docs.docker.com/engine/install/ubuntu/ 'Docker Engine installation on Ubuntu'
[5]: https://docs.trychroma.com/reference/chroma-api/system/heartbeat 'Chroma heartbeat API'
[6]: https://docs.trychroma.com/reference/chroma-api/tenant/create-tenant 'Chroma create tenant API'
