// 실행 전용 워커: 무한 루프면 이 워커만 끄고 새로 만들면 됨 (컴파일러는 그대로)
importScripts("engine.js");
onmessage = async (e) => {
  const m = e.data;
  try {
    const r = await runCProgram(m.wasm, { files: m.files, inputs: m.inputs, args: m.args, interactive: true });
    postMessage(r);
  } catch (err) {
    postMessage({ status: "crash", error: String(err && err.message || err), segs: [] });
  }
};
