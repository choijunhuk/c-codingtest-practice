// 브라우저 안에서 C 코드 컴파일(clang→wasm) + 실행
// - 컴파일: binji/wasm-clang (clang 8 + lld, Apache-2.0) 를 shared.js로 실행
// - 실행: 직접 만든 작은 WASI(wasi_unstable) 구현 (파일은 메모리에, 표준입력은 한 줄씩)
(function (G) {
  const PRELUDE = "#include <stdio.h>\n__attribute__((constructor)) static void __adv_nobuf(void) { setvbuf(stdout, 0, _IONBF, 0); setvbuf(stderr, 0, _IONBF, 0); }\n";
  const enc = new TextEncoder();

  // 컴파일러(clang/lld) 실행용: 오류 메시지를 따로 모으고 종료 코드만 돌려줌 (shared.js가 있을 때만 만듦)
  let QuietApp = null;
  function wc() {
    const W = G.__WC;
    if (!QuietApp) QuietApp = class extends W.App {
      async run() {
        await this.ready;
        try { this.exports._start(); return 0; }
        catch (e) { if (e instanceof W.ProcExit) return e.code; throw e; }
      }
    };
    return W;
  }

  // ---------- 사용자 프로그램 실행용 WASI ----------
  class Exit extends Error { constructor(code) { super("exit " + code); this.code = code; } }
  class NeedInput extends Error { }
  const E = { SUCCESS: 0, BADF: 8, INVAL: 28, NOENT: 44, ISDIR: 31 };

  class Runner {
    constructor(o) {
      this.files = new Map();
      Object.keys(o.files || {}).forEach(n => this.files.set(n, enc.encode(o.files[n])));
      this.lines = o.inputs || []; this.li = 0; this.pending = null; this.interactive = !!o.interactive;
      this.args = ["source.exe"].concat(o.args || []);
      this.segs = []; this.cur = ""; this.dec = new TextDecoder("utf-8"); this.outBytes = 0;
      this.fds = new Map([[3, { dir: true, name: "." }], [4, { dir: true, name: "/" }]]);
      this.nextFd = 5;
    }
    get u8() { return new Uint8Array(this.memory.buffer); }
    get dv() { return new DataView(this.memory.buffer); }
    w32(p, v) { this.dv.setUint32(p, v >>> 0, true); }
    w64(p, v) { this.dv.setBigUint64(p, BigInt(v), true); }
    r32(p) { return this.dv.getUint32(p, true); }
    iov(iovs, n) { const a = []; for (let i = 0; i < n; i++) a.push([this.r32(iovs + i * 8), this.r32(iovs + i * 8 + 4)]); return a; }
    flushSeg() { if (this.cur) { this.segs.push({ t: "o", s: this.cur }); this.cur = ""; } }
    norm(p) { return p.replace(/^(\.\/)+/, "").replace(/^\/+/, ""); }

    imports() {
      const self = this;
      const big = (v) => typeof v === "bigint" ? Number(v) : v;
      return {
        wasi_unstable: {
          fd_prestat_get(fd, buf) {
            const d = self.fds.get(fd); if (!d || !d.dir) return E.BADF;
            self.u8[buf] = 0; self.w32(buf + 4, enc.encode(d.name).length); return E.SUCCESS;
          },
          fd_prestat_dir_name(fd, p, len) {
            const d = self.fds.get(fd); if (!d || !d.dir) return E.BADF;
            self.u8.set(enc.encode(d.name).subarray(0, len), p); return E.SUCCESS;
          },
          environ_sizes_get(c, s) { self.w32(c, 0); self.w32(s, 0); return E.SUCCESS; },
          environ_get() { return E.SUCCESS; },
          args_sizes_get(c, s) { self.w32(c, self.args.length); self.w32(s, self.args.reduce((a, x) => a + enc.encode(x).length + 1, 0)); return E.SUCCESS; },
          args_get(argv, buf) {
            self.args.forEach((a, i) => { const b = enc.encode(a); self.w32(argv + i * 4, buf); self.u8.set(b, buf); self.u8[buf + b.length] = 0; buf += b.length + 1; });
            return E.SUCCESS;
          },
          proc_exit(code) { throw new Exit(code); },
          fd_fdstat_get(fd, buf) {
            const d = fd <= 2 ? { tty: true } : self.fds.get(fd); if (!d) return E.BADF;
            const u8 = self.u8; u8.fill(0, buf, buf + 24);
            u8[buf] = d.tty ? 2 : d.dir ? 3 : 4;
            self.w64(buf + 8, 0xffffffffffffffffn); self.w64(buf + 16, 0xffffffffffffffffn);
            return E.SUCCESS;
          },
          fd_fdstat_set_flags() { return E.SUCCESS; },
          path_open(dirfd, dirflags, pathPtr, pathLen, oflags, rb, ri, fdflags, fdOut) {
            const name = self.norm(new TextDecoder().decode(self.u8.slice(pathPtr, pathPtr + pathLen)));
            if (!name || name === ".") return E.ISDIR;
            const exists = self.files.has(name);
            if (!exists && !(oflags & 1)) return E.NOENT;
            if (!exists || (oflags & 8)) self.files.set(name, new Uint8Array(0));
            const fd = self.nextFd++;
            self.fds.set(fd, { name, pos: 0, append: !!(fdflags & 1) });
            self.w32(fdOut, fd); return E.SUCCESS;
          },
          fd_close(fd) { if (!self.fds.has(fd) || fd <= 4) return fd <= 4 ? E.SUCCESS : E.BADF; self.fds.delete(fd); return E.SUCCESS; },
          fd_seek(fd, off, whence, out) {
            const d = self.fds.get(fd); if (!d || d.dir) return fd <= 2 ? E.SUCCESS : E.BADF;
            const size = self.files.get(d.name).length; off = big(off);
            // wasi_unstable: CUR=0, END=1, SET=2
            const np = whence === 0 ? d.pos + off : whence === 1 ? size + off : off;
            if (np < 0) return E.INVAL;
            d.pos = np; self.w64(out, np); return E.SUCCESS;
          },
          fd_read(fd, iovs, iovsLen, nread) {
            if (fd === 0) return self.readStdin(iovs, iovsLen, nread);
            const d = self.fds.get(fd); if (!d || d.dir) return E.BADF;
            const data = self.files.get(d.name); let n = 0;
            for (const [p, len] of self.iov(iovs, iovsLen)) {
              const k = Math.max(0, Math.min(len, data.length - d.pos)); if (!k) break;
              self.u8.set(data.subarray(d.pos, d.pos + k), p); d.pos += k; n += k;
              if (k < len) break;
            }
            self.w32(nread, n); return E.SUCCESS;
          },
          fd_write(fd, iovs, iovsLen, nw) {
            let n = 0; const parts = [];
            for (const [p, len] of self.iov(iovs, iovsLen)) { parts.push(self.u8.slice(p, p + len)); n += len; }
            if (fd === 1 || fd === 2) {
              parts.forEach(b => { self.cur += self.dec.decode(b, { stream: true }); });
              self.outBytes += n; if (self.outBytes > 300000) throw new Error("OUTPUT_LIMIT");
            } else {
              const d = self.fds.get(fd); if (!d || d.dir) return E.BADF;
              let data = self.files.get(d.name); if (d.append) d.pos = data.length;
              for (const b of parts) {
                if (d.pos + b.length > data.length) { const nd = new Uint8Array(d.pos + b.length); nd.set(data); data = nd; }
                data.set(b, d.pos); d.pos += b.length;
              }
              if (data.length > 5000000) throw new Error("OUTPUT_LIMIT");
              self.files.set(d.name, data);
            }
            self.w32(nw, n); return E.SUCCESS;
          }
        }
      };
    }
    readStdin(iovs, iovsLen, nread) {
      if (!this.pending || !this.pending.length) {
        if (this.li >= this.lines.length) {
          if (this.interactive) { this.flushSeg(); throw new NeedInput(); }
          this.w32(nread, 0); return E.SUCCESS; // EOF
        }
        const line = this.lines[this.li++];
        this.cur += this.dec.decode(); this.flushSeg(); this.segs.push({ t: "i", s: line + "\n" });
        this.pending = enc.encode(line + "\n");
      }
      let n = 0;
      for (const [p, len] of this.iov(iovs, iovsLen)) {
        const k = Math.min(len, this.pending.length - n); if (k <= 0) break;
        this.u8.set(this.pending.subarray(n, n + k), p); n += k;
      }
      this.pending = this.pending.subarray(n);
      this.w32(nread, n); return E.SUCCESS;
    }
  }

  function makeEngine(opts) {
    // opts.load(name) -> Promise<ArrayBuffer>
    const modCache = {};
    const getMod = (name) => modCache[name] || (modCache[name] = opts.load(name).then(b => WebAssembly.compile(b)));
    let buildFS = null;
    async function prepare(progress) {
      if (buildFS) return;
      progress && progress("memfs");
      const memMod = await getMod("memfs");
      const { MemFS, Tar } = wc();
      const fs = new MemFS({ compileStreaming: () => Promise.resolve(memMod), hostWrite: () => { }, memfsFilename: "memfs" });
      await fs.ready;
      progress && progress("sysroot.tar");
      new Tar(await opts.load("sysroot.tar")).untar(fs);
      progress && progress("clang"); await getMod("clang");
      progress && progress("lld"); await getMod("lld");
      buildFS = fs;
      progress && progress("done");
    }
    async function tool(name, argv) {
      let out = "";
      buildFS.hostWrite = (s) => { out += s; };
      const app = new QuietApp(await getMod(name), buildFS, ...argv);
      let code;
      try { code = await app.run(); } catch (e) { out += "\n" + e.message; code = -1; }
      return { code, out };
    }
    async function compile(code, filename) {
      await prepare();
      filename = filename || "source.c";
      buildFS.addFile("__prelude.h", enc.encode(PRELUDE));
      buildFS.addFile(filename, enc.encode(code));
      const cc = await tool("clang", ["clang", "-cc1", "-emit-obj", "-disable-free", "-isysroot", "/", "-internal-isystem", "/include",
        "-internal-isystem", "/lib/clang/8.0.1/include", "-ferror-limit", "30", "-fmessage-length", "0",
        "-Wall", "-Wno-unused-variable", "-Wno-unused-function", "-O0", "-include", "__prelude.h", "-o", "source.o", "-x", "c", filename]);
      // 한글이 깨지지 않게 (shared.js는 바이트를 글자 하나씩 붙임)
      const log = (() => { try { return new TextDecoder().decode(Uint8Array.from(cc.out, ch => ch.charCodeAt(0) & 255)); } catch (e) { return cc.out; } })();
      if (cc.code !== 0) return { ok: false, log };
      const ld = await tool("lld", ["wasm-ld", "--no-threads", "-z", "stack-size=1048576", "-Llib/wasm32-wasi", "lib/wasm32-wasi/crt1.o", "source.o", "-lc", "-o", "source.wasm"]);
      if (ld.code !== 0) return { ok: false, log: log + ld.out };
      const wasm = buildFS.getFileContents("source.wasm").slice();
      return { ok: true, log, wasm };
    }
    return { prepare, compile, run: runProgram };
  }
  // 한 번 실행: files(이름→내용)로 시작, inputs(줄 배열)를 순서대로 입력. interactive면 입력이 모자랄 때 멈춤.
  async function runProgram(wasm, o) {
      const r = new Runner(o);
      const mod = wasm instanceof WebAssembly.Module ? wasm : await WebAssembly.compile(wasm);
      const inst = await WebAssembly.instantiate(mod, r.imports());
      r.memory = inst.exports.memory;
      let status = "exit", code = 0, error = null;
      try { inst.exports._start(); }
      catch (e) {
        if (e instanceof Exit) code = e.code;
        else if (e instanceof NeedInput) status = "input";
        else { status = "crash"; error = e.message === "OUTPUT_LIMIT" ? "출력이 너무 많아서 멈췄어요 (무한 출력 루프?)" : e.message; }
      }
      r.cur += r.dec.decode(); r.flushSeg();
      const files = {};
      r.files.forEach((v, k) => { files[k] = new TextDecoder().decode(v); });
      return { status, code, error, segs: r.segs, files };
  }
  G.makeCEngine = makeEngine;
  G.runCProgram = runProgram;
})(typeof self !== "undefined" ? self : globalThis);
