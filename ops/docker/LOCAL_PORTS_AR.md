# تشغيل Hermes وChroma بمنافذ Docker مستقلة

يستخدم الملف `templates/docker-compose.local-ports.yml` المنافذ التالية:

| الخدمة     | منفذ الحاوية | منفذ الخادم | عنوان الاستماع  |
| ---------- | -----------: | ----------: | --------------- |
| Hermes API |       `8642` |      `8642` | `127.0.0.1` فقط |
| Chroma API |       `8000` |      `8000` | `127.0.0.1` فقط |

يعني الربط إلى `127.0.0.1` أن الخدمة متاحة من **الخادم نفسه** فقط. هذا هو الإعداد الآمن الأولي، ولا يجب تغييره إلى `0.0.0.0` قبل وضع HTTPS، قائمة سماح للشبكة، ومصادقة مناسبة أمام الخدمة.

## التشغيل

```bash
cd /opt/nexa-agents
cp secrets/hermes.runtime.env.example secrets/hermes.runtime.env
chmod 600 secrets/hermes.runtime.env
nano secrets/hermes.runtime.env

# ضع قيمة عشوائية قوية بدل API_SERVER_KEY.
# أدخل مفتاح مزود النموذج لاحقًا عند تشغيل معالج Hermes التفاعلي.

docker compose -f docker-compose.local-ports.yml run --rm hermes setup
docker compose -f docker-compose.local-ports.yml up -d
docker compose -f docker-compose.local-ports.yml ps
```

## الفحص من الخادم نفسه

```bash
curl -fsS http://127.0.0.1:8642/health
curl -fsS -H "Authorization: Bearer $HERMES_API_KEY" \
  http://127.0.0.1:8642/v1/capabilities
curl -fsS http://127.0.0.1:8000/api/v2/heartbeat
```

## ربط Nexa عندما تكون على الخادم نفسه

```dotenv
HERMES_BASE_URL=http://127.0.0.1:8642
HERMES_API_KEY=نفس_قيمة_API_SERVER_KEY
HERMES_REQUEST_TIMEOUT_MS=30000
CHROMA_URL=http://127.0.0.1:8000
CHROMA_TENANT=nexa_staging
CHROMA_DATABASE=nexa_staging
```

> في وضع `staging`، يتطلب فحص Nexa عنوان HTTPS لـHermes وChroma. لذا تصلح عناوين `127.0.0.1` هذه للتجربة المحلية فقط؛ أما Staging الخارجي فيحتاج وكيل HTTPS مثل Caddy أو Nginx، أو شبكة خاصة مؤمنة بين Nexa والخدمتين.
