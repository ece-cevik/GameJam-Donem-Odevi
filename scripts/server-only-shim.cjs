// Worker, Next.js dışında (düz Node) çalışır. "server-only" paketi yalnızca istemci paketine
// sızmayı engellemek içindir; burada zaten sunucudayız, bu yüzden boş modülle değiştirilir.
const p = require.resolve("server-only");
require.cache[p] = { id: p, filename: p, loaded: true, exports: {} };
