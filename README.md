# C 코딩테스트 실전 연습 (VS 모드)

Visual Studio 2022처럼 생긴 화면에서 2026 고급C프로그래밍 코딩테스트 #1~#5를 실전처럼 연습하는 웹 페이지입니다.

- **브라우저 안에서 실제 clang으로 컴파일** (WebAssembly · 서버 없음). 처음 접속할 때만 컴파일러 약 18MB를 받고, 다음부터는 캐시에서 바로 시작
- **F5 → 디버그 콘솔**: 실행 중에 직접 입력
- **.txt 파일이 실제로 바뀌고 유지** (courses_v2.txt 여석, registration.txt 생성 등) · ↺로 처음 상태로
- **타이머** · 단계별 기록 · **🔍 실수 점검** (자주 틀리는 실수 자동 탐지) · 오류 한글 설명
- 작성한 코드는 **각자 브라우저(localStorage)에만** 저장되고 어디에도 올라가지 않음
- 모범답안 코드는 들어 있지 않음

## 크레딧
- 브라우저용 clang/lld/파일시스템: [binji/wasm-clang](https://github.com/binji/wasm-clang) (Apache-2.0, LLVM 라이선스 — `vendor/LICENSE`, `vendor/LICENSE.llvm`).
  `vendor/shared.js`는 내부 클래스를 노출하도록 한 줄 수정했고, 바이너리는 gzip으로 압축해 두었습니다.
- 사용자 프로그램 실행용 WASI(파일 입출력·표준입력)는 `engine.js`에 새로 구현 (원본 memfs는 파일 끝(EOF)을 못 알려줘서 컴파일러에만 사용).
- 실제 Windows/Visual Studio보다 메모리 실수(범위 밖 접근, NULL 포인터)에 관대합니다. 🔍 실수 점검을 함께 보세요.
