// ===== 🎯 실전 모드 (Visual Studio 느낌 + 타이머 + 대화형 콘솔 + 실제로 바뀌고 유지되는 .txt 파일) =====
(function () {
  const DATA = window.STUDY_DATA;
  const KEY = "adv_c_exam_v1";
  const STAGES = ["CT01", "CT02", "CT03", "CT04", "CT05"];
  const STAGE_FILES = {
    CT01: ["student.txt"],
    CT02: ["student.txt", "courses.txt"],
    CT03: ["student.txt", "courses_v2.txt"],
    CT04: ["student.txt", "courses_v2.txt", "extra_seats.txt"],
    CT05: ["student_v2.txt", "admin.txt", "courses_v2.txt", "extra_seats.txt"]
  };
  const STARTER = "#define _CRT_SECURE_NO_WARNINGS\n#include <stdio.h>\n#include <stdlib.h>\n#include <string.h>\n\n";
  const LH = 20; // 줄 높이(px)

  let S = {
    stage: "CT01", codes: {}, saved: {}, files: {}, args: { CT05: "" },
    timer: { limitMin: 120, startedAt: null, elapsed: 0 },
    laps: {}, history: [], showProblem: true, bottomTab: "output"
  };
  try { Object.assign(S, JSON.parse(localStorage.getItem(KEY) || "{}")); } catch (e) { }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { } };

  let baseFiles = null;       // 서버의 원본 .txt (처음 상태)
  let session = null;         // 실행 중인 콘솔 세션
  let openTab = "code";       // "code" 또는 .txt 파일 이름
  let errors = [];            // 컴파일 오류/경고
  let lints = [];             // 실수 점검 결과
  let buildLog = "";
  let changedFiles = {};      // 마지막 실행으로 바뀐 파일 표시
  let root = null, tickTimer = null;

  const $ = (sel) => root.querySelector(sel);
  const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const prob = (id) => DATA.codingProblems.find(p => p.id === (id || S.stage));
  const srcName = (id) => `source_0${(id || S.stage).slice(-1)}.c`;
  const getCode = () => S.codes[S.stage] !== undefined ? S.codes[S.stage] : STARTER;

  // ---------- 파일(작업 폴더) ----------
  async function loadBase() {
    if (baseFiles) return baseFiles;
    baseFiles = window.CT_FILES || {};
    return baseFiles;
  }
  function originalFiles(id) {
    const p = prob(id), out = {};
    STAGE_FILES[id].forEach(f => { out[f] = (p.sampleFiles && p.sampleFiles[f] !== undefined) ? p.sampleFiles[f] : (baseFiles[f] || ""); });
    return out;
  }
  function workFiles(id) {
    id = id || S.stage;
    if (!S.files[id]) S.files[id] = originalFiles(id);
    return S.files[id];
  }
  function resetFile(name) {
    const orig = originalFiles(S.stage);
    if (orig[name] !== undefined) workFiles()[name] = orig[name];
    else delete workFiles()[name]; // 프로그램이 새로 만든 파일(registration.txt 등)은 삭제
    delete changedFiles[name];
    save(); render();
  }
  function resetAllFiles() {
    if (!confirm(`${srcName()} 작업 폴더의 .txt 파일을 전부 처음 상태로 되돌릴까요?\n(프로그램이 만든 파일은 삭제됩니다)`)) return;
    S.files[S.stage] = originalFiles(S.stage);
    changedFiles = {}; if (openTab !== "code") openTab = "code";
    save(); render();
  }
  function isModified(name) {
    const orig = originalFiles(S.stage);
    return orig[name] === undefined || orig[name] !== workFiles()[name];
  }

  // ---------- 타이머 ----------
  function elapsedMs() { const t = S.timer; return t.elapsed + (t.startedAt ? Date.now() - t.startedAt : 0); }
  function fmt(ms) { const s = Math.max(0, Math.floor(ms / 1000)); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60; return (h ? h + ":" : "") + String(m).padStart(2, "0") + ":" + String(x).padStart(2, "0"); }
  function timerToggle() {
    const t = S.timer;
    if (t.startedAt) { t.elapsed += Date.now() - t.startedAt; t.startedAt = null; }
    else t.startedAt = Date.now();
    save(); renderTimer();
  }
  function timerReset() {
    if (!confirm("타이머와 단계별 기록을 0으로 되돌릴까요?")) return;
    S.timer.startedAt = null; S.timer.elapsed = 0; S.laps = {}; save(); renderTimer(); renderStages();
  }
  function timerLimit() {
    const v = prompt("시험 시간(분)을 입력하세요", String(S.timer.limitMin));
    if (v && +v > 0) { S.timer.limitMin = +v; save(); renderTimer(); }
  }
  function lap() {
    const prevMs = Math.max(0, ...STAGES.filter(s => S.laps[s] !== undefined).map(s => S.laps[s]));
    S.laps[S.stage] = elapsedMs();
    save(); renderStages();
    toast(`#${S.stage.slice(-1)} 완료 기록: 누적 ${fmt(S.laps[S.stage])} (이 단계 ${fmt(S.laps[S.stage] - prevMs)})`);
  }
  function finishExam() {
    if (!confirm("시험을 끝내고 기록을 저장할까요? (타이머가 멈춥니다)")) return;
    if (S.timer.startedAt) timerToggle();
    S.history.unshift({ date: new Date().toLocaleString(), total: elapsedMs(), laps: Object.assign({}, S.laps), limit: S.timer.limitMin });
    S.history = S.history.slice(0, 20); save();
    showHistory();
  }
  function renderTimer() {
    if (!root) return;
    const el = $("#vs-timer"); if (!el) return;
    const ms = elapsedMs(), left = S.timer.limitMin * 60000 - ms;
    el.innerHTML = `<b class="${left < 0 ? "over" : left < 600000 ? "warn" : ""}">${left < 0 ? "+" + fmt(-left) + " 초과" : fmt(left) + " 남음"}</b><span>경과 ${fmt(ms)} / ${S.timer.limitMin}분</span>`;
    $("#vs-tplay").textContent = S.timer.startedAt ? "⏸" : "▶";
    $("#vs-tplay").title = S.timer.startedAt ? "타이머 일시정지" : "타이머 시작";
  }

  // ---------- 문법 색칠 (VS 2022 다크 테마 색) ----------
  const KW = new Set("if else while for do return break continue switch case default goto sizeof".split(" "));
  const TY = new Set("int char void float double long short unsigned signed const static struct enum typedef union FILE size_t extern".split(" "));
  const MACRO = new Set("NULL EOF MAX_CREDITS true false".split(" "));
  function highlight(code) {
    const re = /(\/\/[^\n]*|\/\*[\s\S]*?(?:\*\/|$))|("(?:\\.|[^"\\\n])*"?|'(?:\\.|[^'\\\n])*'?)|(^[ \t]*#[^\n]*)|(\b\d+(?:\.\d+)?\b)|([A-Za-z_]\w*)(?=(\s*\()?)/gm;
    let out = "", last = 0, m;
    const userTypes = new Set(); (code.match(/\}\s*([A-Za-z_]\w*)\s*;/g) || []).forEach(x => userTypes.add(x.replace(/[}\s;]/g, ""))); (code.match(/enum\s+([A-Za-z_]\w*)/g) || []).forEach(x => userTypes.add(x.split(/\s+/)[1]));
    while ((m = re.exec(code))) {
      out += esc(code.slice(last, m.index)); last = re.lastIndex;
      const t = m[0];
      if (m[1]) out += `<span class="c-cm">${esc(t)}</span>`;
      else if (m[2]) out += `<span class="c-st">${esc(t)}</span>`;
      else if (m[3]) out += `<span class="c-pp">${esc(t).replace(/(&lt;[^&]*&gt;|"[^"]*")/, '<span class="c-st">$1</span>')}</span>`;
      else if (m[4]) out += `<span class="c-nu">${t}</span>`;
      else if (m[5]) {
        const cls = KW.has(t) ? "c-kw2" : TY.has(t) ? "c-kw" : MACRO.has(t) || /^[A-Z][A-Z0-9_]+$/.test(t) ? "c-ma" : userTypes.has(t) ? "c-ty" : m[6] ? "c-fn" : "c-id";
        out += `<span class="${cls}">${t}</span>`;
      }
      if (re.lastIndex === m.index) re.lastIndex++;
    }
    return out + esc(code.slice(last));
  }

  // ---------- 실수 점검 (최준혁이 실제로 자주 틀린 것 위주) ----------
  function lineOf(code, idx) { return code.slice(0, idx).split("\n").length; }
  function functions(code) {
    const re = /^[A-Za-z_][\w \*]*?\b(\w+)\s*\(([^;{)]*)\)\s*\{/gm, out = []; let m;
    while ((m = re.exec(code))) {
      let k = code.indexOf("{", m.index + m[0].length - 1), d = 0;
      for (; k < code.length; k++) { if (code[k] === "{") d++; else if (code[k] === "}" && --d === 0) break; }
      out.push({ name: m[1], start: m.index, end: k + 1, body: code.slice(m.index, k + 1) });
      re.lastIndex = k + 1;
    }
    return out;
  }
  function lint(code) {
    const L = [];
    const add = (idx, msg, sev) => L.push({ line: idx < 0 ? 0 : lineOf(code, idx), msg, sev: sev || "warn" });
    const fns = functions(code), fnNames = new Set(fns.map(f => f.name));
    if (!/_CRT_SECURE_NO_WARNINGS/.test(code) || code.indexOf("_CRT_SECURE_NO_WARNINGS") > code.indexOf("#include"))
      add(0, "맨 첫 줄에 #define _CRT_SECURE_NO_WARNINGS 가 없거나 #include보다 아래 있어요 → Visual Studio에서 scanf/fopen/strcpy가 오류(C4996)로 컴파일 실패", "err");
    let m;
    const r1 = /if\s*\(\s*(\w+)\s*==\s*NULL\s*\)\s*\{[^}]*?fclose\s*\(\s*\1\s*\)/g;
    while ((m = r1.exec(code))) add(m.index, `fopen 실패(${m[1]} == NULL)인데 fclose(${m[1]}) → NULL을 닫으면 죽어요. 그 줄 삭제`, "err");
    const r2 = /strlen\s*\(\s*[^()]*?\+\s*1\s*\)/g;
    while ((m = r2.exec(code))) add(m.index, "malloc 괄호 위치: strlen(x + 1) ✗ → strlen(x) + 1 ✓", "err");
    const r3 = /scanf\s*\([^;]*\)\s*!=\s*1\s*&&/g;
    while ((m = r3.exec(code))) add(m.index, "scanf(...) != 1 && ... ✗ → || 여야 -1 입력 때 끝나요", "err");
    const r4 = /\bnum\s*>\s*(\w*[Cc]ount)\b/g;
    while ((m = r4.exec(code))) add(m.index, `범위 검사 num > ${m[1]} ✗ → num >= ${m[1]} (num == ${m[1]}이면 배열 밖)`, "err");
    const r5 = /for\s*\([^)]*\)\s*\{[^{}]*\[\s*i\s*\+\s*1\s*\][^{}]*?\b(\w+)\s*--/g;
    while ((m = r5.exec(code))) add(m.index, `취소: ${m[1]}--가 당기는 for 안에 있어요 → for 밖으로 (마지막 칸 취소 때 안 줄어들어서 이중 free)`, "err");
    const r6 = /for\s*\(\s*int\s+i\s*=\s*\w+\s*;\s*i\s*<\s*(\w+)\s*;[^)]*\)\s*\{[^{}]*\[\s*i\s*\+\s*1\s*\]/g;
    while ((m = r6.exec(code))) add(m.index, `당기는 for의 끝 조건 i < ${m[1]} ✗ → i < ${m[1]} - 1 ([i + 1]이 배열 밖)`, "err");
    const r7 = /return\s+(\w+)\s*\?/g;
    while ((m = r7.exec(code))) if (fnNames.has(m[1])) add(m.index, `return ${m[1]} ? ... → 함수 호출 괄호 빠짐: ${m[1]}() (괄호 없으면 항상 참)`, "err");
    if (/\bstrcmp\s*\[/.test(code)) add(code.search(/\bstrcmp\s*\[/), "strcmp[ ... ] → strcmp( ... ) 소괄호", "err");
    if (/\bfound\s*=\s*1\s*;/.test(code) && /\[\s*found\s*\]/.test(code)) add(code.search(/\bfound\s*=\s*1\s*;/), "found = 1 인데 [found]를 인덱스로 써요 → found = i (위치 저장)", "err");
    fns.forEach(f => {
      const b = f.body, at = (i) => f.start + i;
      const fo = (b.match(/\bfopen\s*\(/g) || []).length, fc = (b.match(/\bfclose\s*\(/g) || []).length;
      if (fo && !fc) add(f.start, `${f.name}(): fopen은 있는데 fclose가 없어요`, "err");
      if (/\bbreak\s*;/.test(b) && !/\b(while|for|do|switch)\b/.test(b)) add(at(b.search(/\bbreak\s*;/)), `${f.name}(): 반복문 밖 break → 컴파일 오류. exit(1)/return으로`, "err");
      if (f.name === "check_access" && /fopen\s*\(\s*"student\.txt"/.test(b)) {
        const iw = b.search(/while\s*\(\s*1\s*\)/), io = b.search(/fopen\s*\(\s*"student\.txt"/);
        if (iw > 0 && io < iw) add(at(io), "check_access(): fopen이 while 밖 → 틀린 ID 다음 재입력하면 파일 끝이라 항상 실패. fopen/fclose를 while 안으로", "err");
      }
      if (f.name === "read_admin") {
        if (/return\s+ADMIN\s*;/.test(b)) add(at(b.search(/return\s+ADMIN/)), "read_admin(): return ADMIN → ADMIN은 0이라 '실패'로 처리돼요. return 1", "err");
        if (/fgets/.test(b) && !/strcspn/.test(b)) add(at(b.search(/fgets/)), "read_admin(): fgets 뒤 개행 제거(strcspn) 없음 → 인증 코드가 절대 안 맞아요", "err");
      }
      if (f.name === "read_student" && !/save_student/.test(b) && /tries/.test(b)) add(f.start, "read_student(): 시도 횟수를 파일에 저장(save_student_v2)하지 않아요", "err");
      if (/_mode$/.test(f.name) && /read_\w+\s*\(/.test(b) && !/free/.test(b)) add(f.start, `${f.name}(): 읽어온 배열을 free하지 않아요 (감점)`, "err");
      const exits = []; const re = /exit\s*\(\s*1\s*\)/g; let e;
      const bodyAt = b.indexOf("{");
      if (/(read_\w+\s*\(|malloc|realloc)/.test(b.slice(bodyAt))) while ((e = re.exec(b))) {
        const before = b.slice(Math.max(0, e.index - 160), e.index);
        const allocBefore = /(read_\w+\s*\(|malloc|realloc)/.test(b.slice(bodyAt, e.index));
        if (allocBefore && !/free/.test(before)) exits.push(e.index);
      }
      exits.forEach(i => add(at(i), `${f.name}(): 동적 할당 뒤 free 없이 exit(1) → 감점. exit 전에 free (또는 break로 아래 free까지)`));
      if (f.name !== "main" && /^(enum|int|char|Course)/.test(b) && !/\breturn\b/.test(b)) add(f.start, `${f.name}(): 값을 돌려줘야 하는데 return이 없어요`, "err");
    });
    if (/\b(malloc|realloc)\s*\(/.test(code) && !/\bfree\s*\(/.test(code)) add(-1, "malloc/realloc은 있는데 free가 한 번도 없어요 (종료 전 free 안 하면 감점)", "err");
    const wf = /fprintf\s*\(\s*\w+\s*,\s*"([^"]*)"/g;
    while ((m = wf.exec(code))) { const fn = fns.find(f => m.index > f.start && m.index < f.end); if (fn && /^write|^save/.test(fn.name) && !/\\n/.test(m[1])) add(m.index, `${fn.name}(): 저장 형식에 \\n이 없어요 → 다음 실행 때 한 줄로 붙어서 못 읽어요`, "err"); }
    L.sort((a, b) => a.line - b.line);
    return L;
  }

  // ---------- gcc 오류 → 한글 설명 ----------
  function hint(msg) {
    const H = [
      [/implicit declaration of function '(\w+)'/, "$1 함수가 위에서 선언/정의되기 전에 쓰였거나 이름 오타 (호출하는 함수보다 위에 정의)"],
      [/'(\w+)' undeclared|undeclared identifier '(\w+)'/, "$1 라는 변수/이름이 없어요 (오타·선언 위치 확인)"],
      [/call to undeclared function '(\w+)'/, "$1 함수가 위에서 정의되기 전에 쓰였거나 이름 오타 (호출하는 함수보다 위에 정의)"],
      [/address of function '(\w+)' will always evaluate to 'true'/, "$1 뒤에 () 괄호 빠짐 → $1() 로 호출해야 해요"],
      [/does not return a value in all control paths|non-void function does not return/, "return 없이 함수가 끝나는 경로가 있어요"],
      [/array subscript is not an integer/, "[ ]를 잘못 씀 (예: strcmp[...] → strcmp(...))"],
      [/variable '(\w+)' is uninitialized|may be used uninitialized/, "초기화 안 한 변수를 써요 (= 0 / = NULL / = -1 넣기)"],
      [/expected ';'/, "세미콜론(;) 빠짐 — 바로 앞 줄 확인"],
      [/expected '\)'/, "괄호 ) 짝이 안 맞음"],
      [/expected '}'|expected declaration or statement at end of input/, "중괄호 } 짝이 안 맞음 (닫는 괄호 빠짐)"],
      [/break statement not within loop or switch/, "반복문 밖에서 break → exit(1) 또는 return으로"],
      [/control reaches end of non-void function/, "return 없이 함수가 끝나는 경로가 있어요"],
      [/subscripted value is neither array nor pointer/, "[ ]를 잘못 씀 (예: strcmp[...] → strcmp(...))"],
      [/too few arguments/, "함수에 넘긴 인자가 부족해요"],
      [/too many arguments/, "함수에 넘긴 인자가 너무 많아요"],
      [/incompatible pointer type|makes pointer from integer|makes integer from pointer/, "자료형이 안 맞아요 (char* / char** / Course* 확인)"],
      [/format '%(\w)' expects/, "printf/scanf 서식(%$1)과 넘긴 값의 자료형이 달라요"],
      [/conflicting types for '(\w+)'/, "$1 함수 선언이 두 번 다르게 되어 있어요 (또는 정의 전에 다른 모양으로 호출)"],
      [/redefinition of '(\w+)'/, "$1 를 두 번 정의했어요"],
      [/has no member named '(\w+)'/, "구조체에 $1 멤버가 없어요 (구조체 정의/오타 확인)"],
      [/unknown type name '(\w+)'/, "$1 자료형을 모르겠대요 (typedef/구조체가 위에 정의돼 있는지)"],
      [/used struct type value where scalar is required|invalid operands/, "구조체/포인터를 잘못된 연산에 썼어요"],
      [/suggest parentheses around assignment/, "if 안에 = (대입)을 썼어요 → == 인지 확인"]
    ];
    for (const [re, t] of H) { const m = msg.match(re); if (m) return t.split("$1").join(m[1] || m[2] || ""); }
    return "";
  }
  function parseErrors(out) {
    const res = [];
    (out || "").split("\n").forEach(l => {
      const m = l.match(/^[^:\n]*?:(\d+):(\d+):\s*(fatal error|error|warning):\s*(.*)$/);
      if (m && !/__prelude/.test(l)) res.push({ line: +m[1], col: +m[2], sev: m[3] === "warning" ? "warn" : "err", msg: m[4], hint: hint(m[4]) });
    });
    return res;
  }

  // ---------- 편집기 ----------
  function ta() { return $("#vs-ta"); }
  function insert(t, start, end, text, selS, selE) {
    t.focus(); t.setSelectionRange(start, end);
    let ok = false; try { ok = document.execCommand("insertText", false, text); } catch (e) { }
    if (!ok || t.value.slice(start, start + text.length) !== text) t.setRangeText(text, start, end, "end");
    if (selS !== undefined) t.setSelectionRange(selS, selE === undefined ? selS : selE);
    onEdit();
  }
  function lineStart(v, i) { return v.lastIndexOf("\n", i - 1) + 1; }
  function onKey(e) {
    const t = e.target, v = t.value, s = t.selectionStart, en = t.selectionEnd;
    const ctrl = e.ctrlKey || e.metaKey;
    if (e.key === "F5") { e.preventDefault(); e.stopPropagation(); run(); return; }
    if (ctrl && (e.key === "s" || e.key === "S")) { e.preventDefault(); saveCode(); return; }
    if (ctrl && e.key === "Enter") { e.preventDefault(); run(); return; }
    if (e.isComposing) return;
    const ls = lineStart(v, s), curLine = v.slice(ls, s), ind = curLine.match(/^[ \t]*/)[0];
    const next = v[s], prev = v[s - 1];
    if (ctrl && e.key === "/") { // 주석 토글
      e.preventDefault();
      const a = lineStart(v, s), bIdx = v.indexOf("\n", en - (en > s && v[en - 1] === "\n" ? 1 : 0)), b = bIdx < 0 ? v.length : bIdx;
      const lines = v.slice(a, b).split("\n"), allC = lines.every(l => !l.trim() || /^\s*\/\//.test(l));
      const nl = lines.map(l => !l.trim() ? l : allC ? l.replace(/^(\s*)\/\/ ?/, "$1") : l.replace(/^(\s*)/, "$1// ")).join("\n");
      insert(t, a, b, nl, a, a + nl.length); return;
    }
    if (ctrl && (e.key === "d" || e.key === "D")) { // 줄 복제
      e.preventDefault();
      const a = lineStart(v, s), bIdx = v.indexOf("\n", s), b = bIdx < 0 ? v.length : bIdx, line = v.slice(a, b);
      insert(t, b, b, "\n" + line, s + line.length + 1); return;
    }
    if (e.key === "Tab") {
      e.preventDefault();
      if (s !== en && v.slice(s, en).includes("\n") || e.shiftKey) {
        const a = lineStart(v, s), b = en;
        const lines = v.slice(a, b).split("\n");
        const nl = lines.map(l => e.shiftKey ? l.replace(/^( {1,4}|\t)/, "") : (l.length ? "    " + l : l)).join("\n");
        insert(t, a, b, nl, s === en ? Math.max(a, s + (nl.length - (b - a))) : a, s === en ? undefined : a + nl.length);
      } else insert(t, s, en, "    ");
      return;
    }
    if (e.key === "Enter" && !ctrl) {
      e.preventDefault();
      if (prev === "{" && next === "}") { insert(t, s, en, "\n" + ind + "    \n" + ind, s + 1 + ind.length + 4); return; }
      const extra = /[{(]\s*$/.test(curLine) ? "    " : "";
      insert(t, s, en, "\n" + ind + extra); return;
    }
    if (e.key === "}" && /^\s+$/.test(curLine) && s === en) {
      e.preventDefault();
      const ni = curLine.replace(/( {1,4}|\t)$/, "");
      if (next === "}") { insert(t, ls, s + 1, ni + "}"); return; }
      insert(t, ls, s, ni + "}"); return;
    }
    const PAIR = { "(": ")", "[": "]", "{": "}", '"': '"', "'": "'" };
    if (PAIR[e.key] && s === en && !ctrl) {
      if ((e.key === '"' || e.key === "'") && next === e.key) { e.preventDefault(); t.setSelectionRange(s + 1, s + 1); return; }
      const nextOk = !next || /[\s)\]};,]/.test(next);
      const quoteOk = (e.key !== '"' && e.key !== "'") || !/\w/.test(prev || "");
      if (nextOk && quoteOk) { e.preventDefault(); insert(t, s, en, e.key + PAIR[e.key], s + 1); return; }
    }
    if ([")", "]", "}"].includes(e.key) && next === e.key && s === en) { e.preventDefault(); t.setSelectionRange(s + 1, s + 1); return; }
    if (e.key === "Backspace" && s === en && s > 0) {
      const pair = prev + (next || "");
      if (["()", "[]", "{}", '""', "''"].includes(pair)) { e.preventDefault(); insert(t, s - 1, s + 1, "", s - 1); return; }
      if (/^ +$/.test(curLine) && curLine.length >= 4 && curLine.length % 4 === 0 && v.slice(s, s + 1) !== " ") { e.preventDefault(); insert(t, s - 4, s, "", s - 4); return; }
    }
  }
  function onEdit() {
    const t = ta(); if (!t) return;
    S.codes[S.stage] = t.value; save();
    paintCode(); caretInfo();
    clearTimeout(onEdit._l); onEdit._l = setTimeout(() => { lints = lint(t.value); renderBottom(); paintGutter(); }, 600);
  }
  function paintCode() {
    const t = ta(); if (!t) return;
    $("#vs-hl").innerHTML = highlight(t.value) + "\n ";
    paintGutter();
  }
  function paintGutter() {
    const t = ta(); if (!t) return;
    const n = t.value.split("\n").length, errL = new Set(errors.filter(e => e.sev === "err").map(e => e.line)), warnL = new Set(errors.filter(e => e.sev === "warn").map(e => e.line).concat(lints.map(l => l.line)));
    let h = ""; for (let i = 1; i <= n; i++) h += `<div class="${errL.has(i) ? "g-err" : warnL.has(i) ? "g-warn" : ""}">${i}</div>`;
    $("#vs-gut").innerHTML = h;
  }
  function caretInfo() {
    const t = ta(); if (!t) return;
    const before = t.value.slice(0, t.selectionStart), line = before.split("\n").length, col = before.length - before.lastIndexOf("\n");
    $("#vs-curline").style.top = (8 + (line - 1) * LH) + "px";
    $("#vs-pos").textContent = `줄: ${line}   문자: ${col}`;
    // 커서가 보이도록 스크롤
    const sc = $("#vs-scroll"), y = 8 + (line - 1) * LH;
    if (y < sc.scrollTop) sc.scrollTop = y - 4; else if (y + LH > sc.scrollTop + sc.clientHeight) sc.scrollTop = y + LH - sc.clientHeight + 4;
    if (!caretInfo.cw) { const c = document.createElement("canvas").getContext("2d"); c.font = getComputedStyle(t).font; caretInfo.cw = c.measureText("0000000000").width / 10 || 8.4; }
    const cw = caretInfo.cw, x = $("#vs-gut").offsetWidth + 10 + (col - 1) * cw;
    if (x < sc.scrollLeft + 60) sc.scrollLeft = Math.max(0, x - 80); else if (x > sc.scrollLeft + sc.clientWidth - 20) sc.scrollLeft = x - sc.clientWidth + 40;
  }
  function gotoLine(n) {
    if (openTab !== "code") { openTab = "code"; render(); }
    const t = ta(), v = t.value; let i = 0;
    for (let k = 1; k < n && i >= 0; k++) i = v.indexOf("\n", i) + 1;
    t.focus(); t.setSelectionRange(i, i); caretInfo();
  }

  // ---------- 저장 ----------
  async function saveCode() {
    const code = getCode(); S.saved[S.stage] = code; save(); renderTabs();
    toast(`${srcName()} 저장됨 (이 브라우저에만 저장 · 서버로 안 올라감)`);
  }
  function downloadCode() {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([getCode()], { type: "text/plain;charset=utf-8" }));
    a.download = srcName(); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  // ---------- 브라우저 안 컴파일러 (Web Worker) ----------
  let buildWorker = null, buildReady = false, buildMsgId = 0;
  const buildWaiters = {};
  function getBuildWorker() {
    if (buildWorker) return buildWorker;
    buildWorker = new Worker("worker-build.js");
    buildWorker.onmessage = (e) => {
      const m = e.data;
      if (m.type === "progress") { showLoading(m); return; }
      const w = buildWaiters[m.id]; if (w) { delete buildWaiters[m.id]; w(m); }
    };
    return buildWorker;
  }
  function buildCall(msg) {
    return new Promise(res => { const id = ++buildMsgId; buildWaiters[id] = res; getBuildWorker().postMessage(Object.assign({ id }, msg)); });
  }
  function showLoading(m) {
    let el = document.getElementById("vs-loading");
    if (m.stage === "done") { if (el) el.remove(); buildReady = true; return; }
    if (!el) { el = document.createElement("div"); el.id = "vs-loading"; el.className = "vs-loading"; document.body.appendChild(el); }
    const mb = (x) => (x / 1048576).toFixed(1);
    el.innerHTML = `<b>⚙ C 컴파일러 준비 중</b> (처음 한 번만 약 18MB 받아요 · 다음부터는 바로 시작)<div class="ld-bar"><i style="width:${m.total ? Math.min(100, m.loaded / m.total * 100) : 5}%"></i></div><span>${esc(m.label || "")} ${m.total ? mb(m.loaded) + " / " + mb(m.total) + "MB" : ""}</span>`;
  }

  // 실행: 프로그램은 '입력이 더 필요해지는 순간' 멈추고, 입력을 받으면 처음부터 다시 실행(같은 입력이면 같은 결과)해서 대화형 콘솔처럼 보이게 함
  let runWorker = null;
  function runOnce(payload, ms) {
    return new Promise(res => {
      if (!runWorker) runWorker = new Worker("worker-run.js");
      const w = runWorker;
      const timer = setTimeout(() => { w.terminate(); if (runWorker === w) runWorker = null; res({ status: "timeout" }); }, ms);
      w.onmessage = (e) => { clearTimeout(timer); res(e.data); };
      w.onerror = (e) => { clearTimeout(timer); w.terminate(); if (runWorker === w) runWorker = null; res({ status: "crash", error: e.message }); };
      w.postMessage(payload);
    });
  }

  let starting = false;
  async function run() {
    if (starting) return;
    if (session && !session.done) { toast("이미 실행 중이에요. 콘솔을 먼저 닫으세요 (■ 중지)"); return; }
    starting = true;
    try { await runInner(); } finally { starting = false; }
  }
  async function runInner() {
    const code = getCode(), id = S.stage, name = srcName();
    S.bottomTab = "output"; buildLog = `빌드 시작...\n1>------ 빌드 시작: 프로젝트: Project${id.slice(-1)}, 구성: Debug x64 ------\n1>${name}\n`;
    errors = []; renderBottom();
    $("#vs-status").textContent = buildReady ? "빌드 중..." : "컴파일러 준비 중... (처음 한 번)"; $("#vs-statusbar").className = "vs-statusbar busy";
    const res = await buildCall({ type: "compile", code, filename: name });
    if (res.fatal) {
      buildLog += "1>컴파일러를 불러오지 못했어요: " + res.fatal + "\n1>(크롬/엣지 최신 버전에서 열어 주세요. 인터넷이 끊겼으면 새로고침)\n";
      renderBottom(); $("#vs-status").textContent = "컴파일러 오류"; $("#vs-statusbar").className = "vs-statusbar err"; return;
    }
    errors = parseErrors(res.log);
    errors.forEach(er => buildLog += `1>${name}(${er.line},${er.col}): ${er.sev === "err" ? "error" : "warning"}: ${er.msg}${er.hint ? "   ← " + er.hint : ""}\n`);
    lints = lint(code);
    if (!res.ok) {
      if (!errors.length && res.log) buildLog += res.log.split("\n").map(l => "1>" + l).join("\n") + "\n";
      buildLog += `========== 빌드: 성공 0, 실패 1, 최신 0, 생략 0 ==========\n`;
      S.bottomTab = "errors"; renderBottom(); paintGutter();
      $("#vs-status").textContent = `빌드 실패 — 오류 ${errors.filter(e => e.sev === "err").length}개`; $("#vs-statusbar").className = "vs-statusbar err";
      return;
    }
    buildLog += `1>${name.replace(".c", ".exe")} 생성 완료\n========== 빌드: 성공 1, 실패 0, 최신 0, 생략 0 ==========\n`;
    renderBottom(); paintGutter();
    $("#vs-status").textContent = "실행 중"; $("#vs-statusbar").className = "vs-statusbar run";
    session = {
      wasm: res.wasm, inputs: [], done: false, stage: id, pid: 1000 + Math.floor(Math.random() * 30000),
      files0: JSON.parse(JSON.stringify(workFiles(id))), args: (S.args[id] || "").trim().split(/\s+/).filter(Boolean)
    };
    openConsole();
    step();
  }
  async function step() {
    const sess = session; if (!sess || sess.done) return;
    const r = await runOnce({ wasm: sess.wasm, files: sess.files0, inputs: sess.inputs, args: sess.args }, 4000);
    if (sess !== session || sess.done) return;
    const out = root && root.querySelector("#con-out"); if (!out) return;
    out.textContent = "";
    (r.segs || []).forEach(s => conAppend(s.s, s.t === "i" ? "i" : "o"));
    if (r.status === "input") { const inp = root.querySelector("#con-in"); if (inp) { inp.disabled = false; inp.focus(); } return; }
    if (r.status === "timeout") { conAppend("\n[4초가 넘도록 끝나지 않아서 멈췄어요 → 무한 루프인지 확인하세요 (while 종료 조건, 입력 실패 처리)]\n", "err"); endSession(-1, null); return; }
    if (r.status === "crash") { conAppend(`\n[프로그램이 비정상 종료됐어요: ${crashHint(r.error)}]\n`, "err"); endSession(-1, null); return; }
    endSession(r.code, r.files);
  }
  function crashHint(msg) {
    msg = String(msg || "");
    if (/unreachable/.test(msg)) return "메모리 오류 (이중 free · 잘못된 free · 배열 범위 밖 쓰기 같은 것). 원문: " + msg;
    if (/out of bounds/.test(msg)) return "잘못된 메모리 접근 (배열 범위 밖 · 쓰레기 포인터). 원문: " + msg;
    if (/stack/i.test(msg)) return "스택 넘침 (끝없는 재귀?). 원문: " + msg;
    return msg;
  }
  function endSession(code, files) {
    const sess = session; sess.done = true;
    const id = sess.stage, name = srcName(id).replace(".c", ".exe");
    conAppend(`\nC:\\Users\\student\\source\\repos\\Project${id.slice(-1)}\\x64\\Debug\\${name}(프로세스 ${sess.pid}개)이(가) 종료되었습니다(코드: ${code}개).\n이 창을 닫으려면 아무 키나 누르세요...`, "sys");
    const inp = root.querySelector("#con-in"); if (inp) inp.remove();
    changedFiles = {};
    if (files) {
      const before = sess.files0;
      Object.keys(files).forEach(f => { if (before[f] !== files[f]) changedFiles[f] = before[f] === undefined ? "new" : "mod"; });
      S.files[id] = files; save();
    }
    const ch = Object.keys(changedFiles);
    $("#vs-status").textContent = `실행 끝 (코드 ${code})` + (ch.length ? ` · 바뀐 파일: ${ch.join(", ")}` : "");
    $("#vs-statusbar").className = "vs-statusbar";
    renderExplorer();
    if (openTab !== "code") renderEditor();
    const con = root.querySelector("#vs-console");
    if (con) { con.focus(); con.onkeydown = (e) => { e.preventDefault(); closeConsole(); }; }
  }
  function stop() {
    if (session && !session.done) {
      conAppend("^C\n", "o");
      endSession(-1073741510, null); // Ctrl+C로 끊으면 파일 변경은 반영 안 함
    }
  }
  function openConsole() {
    let con = root.querySelector("#vs-console");
    if (con) con.remove();
    con = document.createElement("div");
    con.id = "vs-console"; con.className = "vs-console"; con.tabIndex = 0;
    con.innerHTML = `<div class="con-title"><span>🖥 Microsoft Visual Studio 디버그 콘솔</span><button title="중지하고 닫기" id="con-x">✕</button></div><div class="con-body" id="con-body"><span id="con-out"></span><input id="con-in" class="con-in" spellcheck="false" autocomplete="off" disabled></div>`;
    root.appendChild(con);
    con.querySelector("#con-x").onclick = () => { stop(); closeConsole(); };
    const tb = con.querySelector(".con-title"); // 제목줄 드래그로 창 이동
    tb.onmousedown = (e) => {
      if (e.target.id === "con-x") return;
      const r = con.getBoundingClientRect(), dx = e.clientX - r.left, dy = e.clientY - r.top;
      const mv = (ev) => { con.style.left = (ev.clientX - dx) + "px"; con.style.top = (ev.clientY - dy) + "px"; con.style.right = "auto"; con.style.bottom = "auto"; };
      const up = () => { document.removeEventListener("mousemove", mv); document.removeEventListener("mouseup", up); };
      document.addEventListener("mousemove", mv); document.addEventListener("mouseup", up);
    };
    const inp = con.querySelector("#con-in");
    inp.onkeydown = (e) => {
      if (e.key === "Enter" && !e.isComposing) {
        e.preventDefault();
        if (inp.disabled || !session || session.done) return;
        session.inputs.push(inp.value); inp.value = ""; inp.disabled = true;
        step();
      }
      if (e.key === "c" && e.ctrlKey) { e.preventDefault(); stop(); }
    };
    con.querySelector("#con-body").onclick = () => { const i = con.querySelector("#con-in"); if (i) i.focus(); else con.focus(); };
  }
  function conAppend(text, kind) {
    const out = root.querySelector("#con-out"); if (!out) return;
    const sp = document.createElement("span"); sp.className = "con-" + kind; sp.textContent = text; out.appendChild(sp);
    const b = root.querySelector("#con-body"); b.scrollTop = b.scrollHeight;
  }
  function closeConsole() {
    const con = root.querySelector("#vs-console"); if (con) con.remove();
    const t = ta(); if (t) t.focus();
  }

  // ---------- 화면 ----------
  function toast(msg) {
    const d = document.createElement("div"); d.className = "vs-toast"; d.textContent = msg; root.appendChild(d);
    setTimeout(() => d.remove(), 3200);
  }
  function renderStages() {
    const prevDone = (i) => { const done = STAGES.slice(0, i).filter(s => S.laps[s] !== undefined).map(s => S.laps[s]); return done.length ? Math.max(...done) : 0; };
    $("#vs-stages").innerHTML = STAGES.map((s, i) => `<button class="vs-stage ${s === S.stage ? "on" : ""}" data-st="${s}">#${i + 1}${S.laps[s] !== undefined ? ` <small>✅ ${fmt(S.laps[s] - prevDone(i))}</small>` : ""}</button>`).join("");
  }
  function renderTabs() {
    const dirty = S.codes[S.stage] !== undefined && S.codes[S.stage] !== S.saved[S.stage];
    const fileTab = openTab !== "code" ? `<div class="vs-tab on" data-tab="${esc(openTab)}">📄 ${esc(openTab)}${isModified(openTab) ? " <i>●</i>" : ""}<b data-close="1">✕</b></div>` : "";
    $("#vs-tabs").innerHTML = `<div class="vs-tab ${openTab === "code" ? "on" : ""}" data-tab="code">${srcName()}${dirty ? " <i>●</i>" : ""}</div>` + fileTab;
  }
  function renderExplorer() {
    const files = workFiles(), names = Object.keys(files).sort((a, b) => (STAGE_FILES[S.stage].indexOf(a) + 1 || 99) - (STAGE_FILES[S.stage].indexOf(b) + 1 || 99));
    $("#vs-exp").innerHTML = `
      <div class="exp-h">솔루션 탐색기</div>
      <div class="exp-row exp-proj">▾ 📁 Project${S.stage.slice(-1)}</div>
      <div class="exp-row exp-sub">▾ 소스 파일</div>
      <div class="exp-row exp-file ${openTab === "code" ? "on" : ""}" data-open="code">　📄 ${srcName()}</div>
      <div class="exp-row exp-sub">▾ 리소스 파일 (.txt · 실행하면 실제로 바뀌고 유지)</div>
      ${names.map(n => `<div class="exp-row exp-file ${openTab === n ? "on" : ""}" data-open="${esc(n)}">　🗒 ${esc(n)} ${changedFiles[n] ? `<em class="${changedFiles[n]}">${changedFiles[n] === "new" ? "새로 생김" : "방금 바뀜"}</em>` : isModified(n) ? `<em class="mod2">수정됨</em>` : ""}${isModified(n) ? `<button class="exp-reset" data-reset="${esc(n)}" title="처음 상태로">↺</button>` : ""}</div>`).join("")}
      <button class="vs-btn exp-resetall" id="vs-resetall">↺ .txt 전부 처음 상태로</button>
      <div class="exp-note">실행할 때마다 프로그램이 쓴 내용이 그대로 남아요 (VS 프로젝트 폴더처럼). 다시 처음부터 하려면 ↺</div>`;
  }
  function renderEditor() {
    const box = $("#vs-edbox");
    if (openTab === "code") {
      box.innerHTML = `<div class="vs-scroll" id="vs-scroll"><div class="vs-gut" id="vs-gut"></div><div class="vs-code"><div class="vs-curline" id="vs-curline"></div><pre class="vs-hl" id="vs-hl"></pre><textarea id="vs-ta" class="vs-ta" spellcheck="false" autocapitalize="off" autocomplete="off" wrap="off"></textarea></div></div>`;
      const t = ta(); t.value = getCode();
      t.addEventListener("keydown", onKey);
      t.addEventListener("input", onEdit);
      ["click", "keyup", "focus"].forEach(ev => t.addEventListener(ev, caretInfo));
      paintCode(); setTimeout(() => { t.focus(); caretInfo(); }, 0);
    } else {
      const content = workFiles()[openTab] || "";
      box.innerHTML = `<div class="vs-filebar">🗒 ${esc(openTab)} — 직접 고칠 수 있어요 (탭은 실제 탭 문자). ${isModified(openTab) ? `<button class="vs-btn" data-reset="${esc(openTab)}">↺ 이 파일 처음 상태로</button>` : `<span class="dim">처음 상태 그대로</span>`}</div><textarea id="vs-txt" class="vs-txt" spellcheck="false" wrap="off"></textarea>`;
      const t = $("#vs-txt"); t.value = content;
      t.addEventListener("input", () => { workFiles()[openTab] = t.value; save(); renderExplorer(); renderTabs(); });
      t.addEventListener("keydown", (e) => {
        if (e.key === "Tab") { e.preventDefault(); const s = t.selectionStart; t.setRangeText("\t", s, t.selectionEnd, "end"); t.dispatchEvent(new Event("input")); }
        if (e.key === "F5" || ((e.ctrlKey || e.metaKey) && e.key === "Enter")) { e.preventDefault(); e.stopPropagation(); run(); }
      });
    }
    renderTabs();
  }
  function renderBottom() {
    const errs = errors.filter(e => e.sev === "err").length, warns = errors.filter(e => e.sev === "warn").length;
    $("#vs-btabs").innerHTML = `
      <button class="${S.bottomTab === "output" ? "on" : ""}" data-btab="output">출력</button>
      <button class="${S.bottomTab === "errors" ? "on" : ""}" data-btab="errors">오류 목록 <span class="${errs ? "cnt-err" : ""}">⛔ ${errs}</span> <span>⚠ ${warns}</span></button>
      <button class="${S.bottomTab === "lint" ? "on" : ""}" data-btab="lint">🔍 실수 점검 <span class="${lints.length ? "cnt-warn" : "cnt-ok"}">${lints.length}</span></button>`;
    const body = $("#vs-bbody");
    if (S.bottomTab === "output") body.innerHTML = `<pre class="vs-out">${esc(buildLog || "F5 또는 Ctrl+F5로 빌드하고 실행하면 여기에 빌드 결과가 나와요.")}</pre>`;
    else if (S.bottomTab === "errors") body.innerHTML = errors.length ? `<table class="vs-err"><tr><th></th><th>설명</th><th>줄</th></tr>${errors.map(e => `<tr data-line="${e.line}"><td>${e.sev === "err" ? "⛔" : "⚠️"}</td><td>${esc(e.msg)}${e.hint ? `<div class="hint">→ ${esc(e.hint)}</div>` : ""}</td><td>${e.line}</td></tr>`).join("")}</table>` : `<div class="vs-empty">오류 없음</div>`;
    else body.innerHTML = lints.length ? `<div class="lint-top">자주 틀린 실수를 코드에서 자동으로 찾아요 (컴파일은 되지만 틀리는 것 위주). 줄을 누르면 이동해요.</div><table class="vs-err">${lints.map(l => `<tr data-line="${l.line || 1}"><td>${l.sev === "err" ? "❗" : "⚠️"}</td><td>${esc(l.msg)}</td><td>${l.line || "-"}</td></tr>`).join("")}</table>` : `<div class="vs-empty">✅ 자주 하던 실수는 안 보여요. (그래도 틀린 ID 재입력 · 같은 강좌 2번(취소) · 범위 밖 번호는 직접 실행해서 확인!)</div>`;
  }
  function renderProblem() {
    const p = prob(), pane = $("#vs-prob");
    pane.hidden = !S.showProblem;
    if (!S.showProblem) return;
    pane.classList.toggle("wide", !!S.showPdf);
    pane.innerHTML = `<div class="exp-h">문제 #${S.stage.slice(-1)} <button class="vs-btn sm" id="vs-pdf">${S.showPdf ? "PDF 닫기" : `📄 PDF ${p.pdfPage}p 보기`}</button></div>
      ${S.showPdf ? `<iframe class="prob-pdf" src="pdf/coding_test.pdf#page=${p.pdfPage}&view=FitH"></iframe>` : ""}
      <div class="prob-t">${esc(p.title)}</div>
      <div class="prob-b">${esc(p.problem)}</div>
      <div class="prob-req">필수 함수: ${p.requiredFunctions.map(f => `<code>${esc(f)}</code>`).join(" ")}</div>
      <details class="prob-ex"><summary>예시 입력 (콘솔에 직접 쳐 보세요)</summary><pre>${esc(p.sampleStdin)}</pre>${p.sampleArgs ? `<div>명령 인수: <code>${esc(p.sampleArgs)}</code></div>` : ""}</details>`;
  }
  function render() {
    renderStages(); renderTimer(); renderExplorer(); renderEditor(); renderBottom(); renderProblem();
    $("#vs-title").textContent = `${srcName()} - Project${S.stage.slice(-1)} - Microsoft Visual Studio`;
    $("#vs-args").value = S.args[S.stage] || "";
    $("#vs-args").placeholder = S.stage === "CT05" ? "admin (관리자) / 비우면 학생" : "명령 인수 (없음)";
  }

  function showHistory() {
    const d = document.createElement("div"); d.className = "vs-modal";
    const rows = S.history.map(h => `<tr><td>${esc(h.date)}</td><td><b>${fmt(h.total)}</b> / ${h.limit}분</td><td>${STAGES.map((s, i) => h.laps[s] !== undefined ? `#${i + 1} ${fmt(h.laps[s])}` : `#${i + 1} -`).join(" · ")}</td></tr>`).join("");
    d.innerHTML = `<div class="vs-modal-box"><h3>⏱ 실전 연습 기록</h3>${rows ? `<table class="vs-hist"><tr><th>날짜</th><th>총 시간</th><th>단계별 완료 시각(누적)</th></tr>${rows}</table>` : "<p>아직 기록이 없어요. 단계를 끝낼 때마다 [✅ 이 단계 완료]를 누르고, 마지막에 [🏁 시험 종료]를 누르면 저장돼요.</p>"}<div style="text-align:right;margin-top:12px"><button class="vs-btn" id="hist-x">닫기</button></div></div>`;
    root.appendChild(d); d.querySelector("#hist-x").onclick = () => d.remove(); d.onclick = (e) => { if (e.target === d) d.remove(); };
  }
  function showHelp() {
    const d = document.createElement("div"); d.className = "vs-modal";
    d.innerHTML = `<div class="vs-modal-box"><h3>❓ 사용법</h3><ul class="help">
      <li><b>F5</b> (또는 ▶) = 빌드 + 실행. 콘솔 창에 직접 입력하고 Enter. 끝나면 아무 키나 눌러 닫기</li>
      <li><b>.txt 파일</b>은 실행할 때마다 실제로 바뀌고 그대로 남아요 (오른쪽 솔루션 탐색기). 처음 상태로 되돌리려면 <b>↺</b></li>
      <li><b>명령 인수</b>(#5의 admin)는 툴바 칸에 입력</li>
      <li><b>⏱ 타이머</b>: ▶ 시작/⏸, ⚙ 시험 시간, ⟲ 초기화. 단계를 끝내면 [✅ 이 단계 완료], 다 끝나면 [🏁 시험 종료] → [⏱ 기록]</li>
      <li><b>🔍 실수 점검</b> 탭: 컴파일은 되지만 틀리기 쉬운 실수를 자동으로 찾아줘요</li>
      <li>편집기: Ctrl+S 저장 · Ctrl+/ 주석 · Ctrl+D 줄 복제 · Tab/Shift+Tab 들여쓰기 · 괄호/따옴표 자동 닫기</li>
      <li>코드는 <b>이 브라우저에만</b> 저장돼요 (다른 사람에게 안 보이고, 다른 컴퓨터로 옮기려면 ⬇ .c 받기)</li>
      <li>⚠ 브라우저용 clang(WebAssembly)으로 돌려서, 실제 Windows보다 메모리 실수(범위 밖 접근, NULL 포인터 등)에 덜 죽어요. 🔍 실수 점검을 같이 보세요</li>
      </ul><div style="text-align:right;margin-top:12px"><button class="vs-btn" id="help-x">닫기</button></div></div>`;
    root.appendChild(d); d.querySelector("#help-x").onclick = () => d.remove(); d.onclick = (e) => { if (e.target === d) d.remove(); };
  }

  function switchStage(id) {
    if (session && !session.done) { toast("실행 중에는 단계를 못 바꿔요. 콘솔을 닫으세요"); return; }
    S.stage = id; openTab = "code"; errors = []; buildLog = ""; changedFiles = {}; lints = lint(getCode()); save(); render();
  }
  function copyPrev() {
    const i = STAGES.indexOf(S.stage); if (i < 1) { toast("#1은 이전 단계가 없어요"); return; }
    const prevCode = S.codes[STAGES[i - 1]];
    if (!prevCode) { toast(`#${i}에 작성한 코드가 없어요`); return; }
    if (getCode().trim() !== STARTER.trim() && !confirm(`지금 코드를 지우고 #${i} 내 코드로 바꿀까요?`)) return;
    S.codes[S.stage] = prevCode; save(); renderEditor(); onEdit();
    toast(`#${i} 코드를 복사했어요. 실제 시험처럼 여기서 고쳐 나가면 돼요`);
  }
  async function open() {
    await loadBase();
    if (root) root.remove();
    root = document.createElement("div"); root.id = "vs-root"; root.className = "vs-root";
    root.innerHTML = `
      <div class="vs-titlebar"><span class="vs-logo">∞</span><span id="vs-title"></span><span class="grow"></span>
        <div class="vs-timer" id="vs-timer"></div>
        <button class="vs-ico" id="vs-tplay">▶</button><button class="vs-ico" id="vs-tlimit" title="시험 시간 설정">⚙</button><button class="vs-ico" id="vs-treset" title="타이머 초기화">⟲</button>
        </div>
      <div class="vs-toolbar">
        <div class="vs-stages" id="vs-stages"></div>
        <span class="sep"></span>
        <button class="vs-run" id="vs-run" title="F5 / Ctrl+F5">▶ 로컬 Windows 디버거</button>
        <button class="vs-btn" id="vs-stop" title="실행 중지">■</button>
        <label class="vs-argl">명령 인수 <input id="vs-args" class="vs-args" spellcheck="false"></label>
        <span class="sep"></span>
        <button class="vs-btn" id="vs-save">💾 저장</button>
        <button class="vs-btn" id="vs-copy">📋 이전 단계 내 코드 복사</button>
        <button class="vs-btn" id="vs-lap">✅ 이 단계 완료</button>
        <button class="vs-btn" id="vs-finish">🏁 시험 종료</button>
        <span class="grow"></span>
        <button class="vs-btn" id="vs-ptog">📄 문제</button>
        <button class="vs-btn" id="vs-hist">⏱ 기록</button>
        <button class="vs-btn" id="vs-dl" title="지금 코드를 .c 파일로 내려받기">⬇ .c 받기</button>
        <button class="vs-btn" id="vs-help">❓ 사용법</button>
      </div>
      <div class="vs-main">
        <div class="vs-prob" id="vs-prob"></div>
        <div class="vs-center">
          <div class="vs-tabs" id="vs-tabs"></div>
          <div class="vs-edbox" id="vs-edbox"></div>
          <div class="vs-bottom"><div class="vs-btabs" id="vs-btabs"></div><div class="vs-bbody" id="vs-bbody"></div></div>
        </div>
        <div class="vs-exp" id="vs-exp"></div>
      </div>
      <div class="vs-statusbar" id="vs-statusbar"><span id="vs-status">준비</span><span class="grow"></span><span>F5 실행 · Ctrl+S 저장 · Ctrl+/ 주석 · Ctrl+D 줄 복제 · Tab/Shift+Tab 들여쓰기</span><span id="vs-pos">줄: 1   문자: 1</span></div>`;
    document.body.appendChild(root);
    document.body.style.overflow = "hidden";

    root.addEventListener("click", (e) => {
      const el = e.target.closest("[data-st],[data-tab],[data-open],[data-reset],[data-btab],[data-line]");
      if (!el) return;
      if (el.dataset.st) switchStage(el.dataset.st);
      else if (el.dataset.reset) { e.stopPropagation(); resetFile(el.dataset.reset); }
      else if (el.dataset.open) { openTab = el.dataset.open; renderExplorer(); renderEditor(); }
      else if (el.dataset.tab) { if (e.target.dataset.close) openTab = "code"; else openTab = el.dataset.tab; renderExplorer(); renderEditor(); }
      else if (el.dataset.btab) { S.bottomTab = el.dataset.btab; save(); renderBottom(); }
      else if (el.dataset.line) gotoLine(+el.dataset.line);
    });
    $("#vs-run").onclick = run; $("#vs-stop").onclick = stop; $("#vs-save").onclick = saveCode;
    $("#vs-copy").onclick = copyPrev; $("#vs-lap").onclick = lap; $("#vs-finish").onclick = finishExam;
    $("#vs-tplay").onclick = timerToggle; $("#vs-tlimit").onclick = timerLimit; $("#vs-treset").onclick = timerReset;
    $("#vs-hist").onclick = showHistory; $("#vs-dl").onclick = downloadCode; $("#vs-help").onclick = showHelp;
    $("#vs-ptog").onclick = () => { S.showProblem = !S.showProblem; save(); renderProblem(); };
    $("#vs-args").oninput = (e) => { S.args[S.stage] = e.target.value; save(); };
    root.addEventListener("click", (e) => { if (e.target.id === "vs-pdf") { S.showPdf = !S.showPdf; save(); renderProblem(); } });
    root.addEventListener("keydown", (e) => { if (e.key === "F5") { e.preventDefault(); if (!e.target.closest("#vs-console")) run(); } });
    lints = lint(getCode());
    render();
    clearInterval(tickTimer); tickTimer = setInterval(renderTimer, 500);
    getBuildWorker().postMessage({ id: 0, type: "prepare" }); // 컴파일러 미리 받아두기
  }
  function close() {
    stop(); clearInterval(tickTimer);
    if (root) root.remove(); root = null; document.body.style.overflow = "";
  }

  window.EXAM = { open, close, lint, highlight };
})();
