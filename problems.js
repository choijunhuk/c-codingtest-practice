// 2026 코딩테스트 #1~#5 문제 요약 + 입력 파일 (모범답안 코드는 일부러 넣지 않음)
window.STUDY_DATA = { codingProblems: [
 {
  "id": "CT01",
  "title": "[실제 코테 #1] 로그인 및 모드 구분 (enum + student.txt)",
  "problem": "[2026 코딩테스트 #1 - 제출 파일명: source_01.c]\n로그인 아이디를 입력받아 관리자 모드 또는 학생 모드를 구분하는 프로그램을 작성하시오.\n- 관리자 모드: \"admin\" (대소문자 구분)\n- 학생 모드: student.txt 파일에 등록된 아이디 (한 줄에 하나)\n- 그 외: 잘못된 아이디임을 알리고 재입력받음\n- 관리자 및 학생 모드는 반드시 enum으로 관리\n- 필수 함수: check_access(), main()",
  "requiredFunctions": [
   "enum",
   "check_access",
   "fopen"
  ],
  "sampleStdin": "20269999\n20260001\n",
  "sampleArgs": "",
  "pdfPage": 5
 },
 {
  "id": "CT02",
  "title": "[실제 코테 #2] 개설 강좌 조회 및 수강신청/취소 (동적 문자열 배열)",
  "problem": "[2026 코딩테스트 #2 - 제출 파일명: source_02.c]\n1단계의 학생 모드 기능을 확장하시오.\n- courses.txt에서 한 줄에 하나씩 강좌명(공백 포함!)을 읽어 동적 문자열 배열(char **)에 저장\n- 강좌번호(0부터 시작하는 인덱스)를 반복 입력(-1 입력 시 종료):\n  * 미신청 강좌 선택 -> 수강신청 내역(동적 문자열 배열)에 추가\n  * 이미 신청한 강좌 재선택 -> 신청 취소 (나머지 강좌의 신청 순서 유지!)\n  * 존재하지 않는 강좌번호 -> 오류 메시지 출력 후 재입력\n- 완료 시 최종 신청 강좌 목록과 총 신청 강좌 수 출력\n- 개설 강좌 목록과 수강신청 내역 모두 동적 메모리 할당 필수 + 종료 전 모두 free() 필수!\n- 필수 함수: check_access(), read_course_list(), student_mode(), main()",
  "requiredFunctions": [
   "check_access",
   "read_course_list",
   "student_mode",
   "malloc",
   "free"
  ],
  "sampleStdin": "20260001\n0\n2\n4\n2\n7\n-1\n",
  "sampleArgs": "",
  "pdfPage": 6
 },
 {
  "id": "CT03",
  "title": "[실제 코테 #3] 수강 가능 인원 & 9학점 제한 관리 (동적 구조체 + 파일 반영)",
  "problem": "[2026 코딩테스트 #3 - 제출 파일명: source_03.c]\n2단계를 확장하여 여석과 최대 9학점 제한을 관리하시오.\n- courses_v2.txt (탭 구분: 강좌명\\t학점\\t수강가능인원) 읽기 -> 동적 구조체 배열 + 구조체 내부 강좌명(char *name)도 동적 할당 필수!\n- 미신청 강좌: 여석 0명이면 불가, 현재 학점 + 강좌 학점 > 9이면 불가 / 통과 시 여석 -1, 학점 증가\n- 기신청 강좌: 여석이 0명이어도 취소 가능! 여석 +1, 학점 감소, 신청 순서 유지\n- 완료(-1) 시:\n  1) print_registration(): 확인서 화면 출력 & registration.txt 저장 (번호, 강좌명, 학점, 총 강좌 수, 총 학점, 추가 신청 가능 학점)\n  2) write_updated_courses(): 변경된 여석을 courses_v2.txt에 탭 구분/원래 순서 유지하여 저장\n- 필수 함수: read_course_list_v2(), print_registration(), write_updated_courses(), student_mode()",
  "requiredFunctions": [
   "read_course_list_v2",
   "print_registration",
   "write_updated_courses",
   "student_mode"
  ],
  "sampleStdin": "20260001\n0\n1\n2\n4\n3\n1\n5\n-1\n",
  "sampleArgs": "",
  "pdfPage": 8
 },
 {
  "id": "CT04",
  "title": "[실제 코테 #4] 관리자 기능 - 부족 강좌 조회 & 목표 여석 확보 (extra_seats.txt)",
  "problem": "[2026 코딩테스트 #4 - 제출 파일명: source_04.c]\n3단계에 관리자 모드 기능(메뉴 1회 수행 후 종료)을 추가하시오.\n- 메뉴 1 (수강 가능 인원 부족 강좌 확인): courses_v2.txt에서 여석이 2명 미만(< 2)인 강좌 출력\n- 메뉴 2 (강좌별 목표 여석 확보):\n  * courses_v2.txt와 extra_seats.txt(탭 구분: 강좌명\\t증원가능인원)를 '동일한 Course 구조체'의 별도 동적 배열 2개로 읽어 저장 (강좌명 동적 할당)\n  * 강좌번호와 목표 여석 입력 (없는 강좌번호 또는 목표 여석 < 1 이면 오류 출력 후 종료)\n  * 두 파일의 순서는 다르므로 반드시 '강좌명(strcmp)'으로 매칭!\n  * 이미 목표 충족 시 증원 X / extra_seats.txt에 없으면 안내 후 종료 / 부족하면 가능한 만큼만 증원\n  * 실제 증원 발생 시 courses_v2.txt와 extra_seats.txt 모두 기존 형식/순서 유지하여 업데이트",
  "requiredFunctions": [
   "read_course_list_v2",
   "write_updated_courses",
   "admin_mode",
   "student_mode"
  ],
  "sampleStdin": "admin\n2\n0\n3\n",
  "sampleArgs": "",
  "sampleFiles": {
   "courses_v2.txt": "C Programming\t3\t1\nData Structure\t3\t1\nComputer Network\t3\t1\nOperating System\t3\t0\nDatabase\t3\t4\nAI Introduction\t2\t1\n"
  },
  "pdfPage": 11
 },
 {
  "id": "CT05",
  "title": "[실제 코테 #5] argc/argv 로그인 인증 & 비밀번호 시도 횟수/잠금 관리 (admin.txt, student_v2.txt)",
  "problem": "[2026 코딩테스트 #5 (최종) - 제출 파일명: source_05.c]\n4단계에 실행 매개변수(argc, argv)와 비밀번호/계정 잠금 기능을 추가하시오.\n- argc == 2 && strcmp(argv[1], \"admin\") == 0 -> 관리자 모드 / argc == 1 -> 학생 모드 / 그 외 -> 오류 출력 후 종료\n- read_admin(): admin.txt의 인증 코드(KW2026)와 일치할 때까지 재입력\n- read_student(): student_v2.txt (탭 구분: ID\\tPW\\t남은횟수) 읽기\n  * 없는 ID -> 재입력 / 남은 횟수 0 -> 잠긴 계정 안내 후 종료\n  * 비밀번호 \"quit\" 입력 -> 추가 감소 없이 이전 감소분만 student_v2.txt에 저장 후 종료\n  * 비밀번호 불일치 -> 횟수 -1 -> 0이면 student_v2.txt 저장 후 잠금 종료, 1 이상이면 재입력\n  * 비밀번호 일치 -> 횟수 3으로 초기화 후 student_v2.txt 저장 & 학생 모드 진입!\n- 필수 함수: read_admin(), read_student(), check_access(), main(int argc, char *argv[])",
  "requiredFunctions": [
   "read_admin",
   "read_student",
   "check_access",
   "argc",
   "argv"
  ],
  "sampleStdin": "20260002\n1111\nkw1234\n-1\n",
  "sampleArgs": "",
  "pdfPage": 14
 }
] };
window.CT_FILES = {
 "student.txt": "20260001\n20260002\n20260003\n20260004\n20260005\n",
 "courses.txt": "C Programming\nData Structure\nComputer Network\nOperating System\nDatabase\nAI Introduction\n",
 "courses_v2.txt": "C Programming\t3\t2\nData Structure\t3\t1\nComputer Network\t3\t2\nOperating System\t3\t0\nDatabase\t3\t4\nAI Introduction\t2\t2\n",
 "extra_seats.txt": "Data Structure\t2\nAI Introduction\t3\nC Programming\t4\nOperating System\t1\nWeb Programming\t5\nDatabase\t2\n",
 "admin.txt": "KW2026\n",
 "student_v2.txt": "20260001\tabcd\t3\n20260002\tkw1234\t2\n20260003\thello\t0\n20260004\tpassword\t1\n20260005\ttest123\t3\n"
};
