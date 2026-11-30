// 컴파일 전용 워커: clang/lld(WebAssembly)를 받아서(처음 한 번, 이후 브라우저 캐시) C 코드를 컴파일
importScripts("vendor/shared.js", "engine.js");
const CACHE = "cwasm-v1";
const SIZES = { "memfs": 18558, "sysroot.tar": 1812655, "clang": 10519136, "lld": 6705467 };
const LABEL = { memfs: "파일시스템", "sysroot.tar": "C 표준 라이브러리", clang: "clang 컴파일러", lld: "링커" };
let done = 0;
const TOTAL = Object.values(SIZES).reduce((a, b) => a + b, 0);

async function fetchGz(name) {
  const url = "vendor/" + name + ".gz";
  let res = null, cache = null;
  try { cache = await caches.open(CACHE); res = await cache.match(url); } catch (e) { }
  if (!res) {
    res = await fetch(url);
    if (!res.ok) throw new Error(url + " 다운로드 실패 (" + res.status + ")");
    // 진행률 표시하면서 받기
    const reader = res.body.getReader(), chunks = []; let got = 0;
    for (;;) {
      const { done: d, value } = await reader.read(); if (d) break;
      chunks.push(value); got += value.length;
      postMessage({ type: "progress", stage: name, label: LABEL[name], loaded: done + got, total: TOTAL });
    }
    const blob = new Blob(chunks);
    try { if (cache) await cache.put(url, new Response(blob)); } catch (e) { }
    res = new Response(blob);
  }
  done += SIZES[name] || 0;
  postMessage({ type: "progress", stage: name, label: LABEL[name], loaded: done, total: TOTAL });
  return await new Response(res.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
}

const engine = makeCEngine({ load: fetchGz });
let preparing = null;
function prepare() {
  if (!preparing) preparing = engine.prepare().then(() => postMessage({ type: "progress", stage: "done" }));
  return preparing;
}
onmessage = async (e) => {
  const m = e.data;
  try {
    await prepare();
    if (m.type === "compile") {
      const r = await engine.compile(m.code, m.filename);
      postMessage({ id: m.id, ok: r.ok, log: r.log, wasm: r.wasm || null }, r.wasm ? [r.wasm.buffer] : []);
    } else postMessage({ id: m.id, ok: true });
  } catch (err) {
    preparing = null;
    postMessage({ type: "progress", stage: "done" });
    postMessage({ id: m.id, fatal: String(err && err.message || err) });
  }
};
