# 12-20 오후 작업 안내 (2026-12-20, Osang → Mookwon)

같은 날 먼저 보낸 [SHARE_2026_12_20_MOOKWON.md](SHARE_2026_12_20_MOOKWON.md)(Community 개편) 이후에 한 일입니다.
모두 운영(main, `c376782`)에 반영되었습니다. 이번에는 운영 DB SQL을 실행할 일이 없었습니다(아래 4장의 선택 SQL만 있음).

## 1. 먼저 봐 주실 것

1. develop을 pull해 주세요.
2. **2장 CSP**: 브라우저가 외부 주소에서 무언가를 불러오는 코드를 추가하시면, 이제는 **막힙니다.** 가장 영향이 큰 변경입니다.
3. **4장 Stats**: 답 제출 처리(`src/lib/submissions.ts`)에 연속 기록 계산이 들어갔습니다.

Mookwon 님 파일(`ProblemDialog`, `olympiad/`, 문제 생성)은 이번에 건드리지 않았습니다.

## 2. 보안: CSP를 실제로 적용 (`bf6898e`)

`next.config.ts`의 Content Security Policy를 "경고만(Report-Only)"에서 **"실제로 막기"**로 바꿨습니다.
바꾸기 전에 운영 사이트의 주요 화면(로그인, Home, 문제 창, Community 글·글쓰기, Problems, 설정, 관리자 화면 전체)을 돌며 경고가 0건인 것을 확인했고, 바꾼 뒤 로그인(이메일·Google)과 사진 올리기도 정상인 것을 확인했습니다.

**앞으로 주의할 점**
- 새 외부 스크립트, 이미지, 글꼴, iframe, 브라우저에서 부르는 외부 API를 추가하면 허용 목록에 없을 경우 **조용히 막힙니다.**
- 개발자 도구 Console에 `Refused to load …` 또는 `violates the following Content Security Policy`가 나오면 이 때문입니다.
- 해결: `next.config.ts`의 CSP 목록에 그 주소를 추가하면 됩니다. 저에게 알려 주셔도 됩니다.
- 서버(API 라우트)에서 부르는 외부 API(예: OpenAI)는 영향이 없습니다. 브라우저에서 직접 부르는 것만 해당합니다.

## 3. 속도 개선 (`a1e2093`)

12-20 오전 문서 5장에서 말씀드린 "DB 왕복 줄이기"의 첫 단계입니다.

| 대상 | 전 | 후 |
|---|---|---|
| 관리자 Problems 화면 | 같은 목록을 **2번** 요청 | 1번 |
| 관리자 Problems API | DB 왕복 4번 차례로 | 2번 |
| 관리자 Overview API | DB 왕복 5번 차례로 | 1번 |
| 프로필 API (모든 화면에서 부름) | 2번 | 1번 |

관리자 읽기 API에는 `adminRead`(`src/lib/auth.ts`)를 새로 만들었습니다. 역할 확인과 데이터 읽기를 **동시에** 하고, 관리자가 아니면 읽은 것을 버리고 거절합니다. **읽기 전용 API에만** 쓰고, 저장·삭제 API는 예전처럼 `requireAdmin`으로 먼저 확인해 주세요.

## 4. Stats 화면 개편 (`2732731`, `c376782`)

**검토에서 찾은 문제**
- 위쪽 숫자(XP 12,450, 연속 8일, 정답률 89.5%), 난이도 막대, 활동 달력이 **모든 사람에게 똑같은 예시 값**이었습니다.
- Skill Radar와 Growth History가 **가입할 때 고른 수준**을 보여 주고 있었습니다(실력과 무관).
- 연속 기록(Streak)은 어디서도 계산되지 않아 항상 0이었습니다.

**바뀐 것**
- 모든 숫자를 본인 기록에서 계산합니다: 레벨·XP, 점수·티어, 맞힌 수/연 수, 정답률, 연속 기록, 52주 활동 달력, 난이도별, 분야별, 진행 중인 사다리, 최근 답 10개.
- **Skill Radar와 Growth History는 유지**하되, 분야별로 **처음 맞혀서 얻은 점수(RP)**를 씁니다. 가입 때 고른 수준은 분야 표의 "Start level" 열에 참고로만 남겼습니다.

**Mookwon 님 코드와 맞닿는 부분**

| 항목 | 내용 |
|---|---|
| `src/lib/submissions.ts` | 답을 저장할 때 `user_stats`에 `current_streak`, `longest_streak`, `last_activity_date`(**한국 날짜**)를 같이 씁니다. 규칙은 `src/lib/progression.ts`의 `nextStreak`: 어제도 답했으면 +1, 오늘 이미 답했으면 그대로, 하루 이상 비면 1 |
| 분야 구분 | Radar·Growth·분야 표는 문제의 `category_level1`과 `activity_logs.rp_change`로 계산합니다. 문제의 1단계 분류를 바꾸면 Stats의 분야별 점수도 그에 따라 바뀝니다 |
| "연 문제" | `user_starts`(문제 창을 열 때 기록)를 씁니다. Community 문서와 같은 기준입니다 |
| 사다리 진행 | `problem_hierarchies`로 사다리를 묶고, **학생에게 공개된 문제만** 셉니다 |

**선택 SQL**: `supabase/sql/streak_backfill.sql`은 지난 답 기록으로 연속 기록을 채우는 SQL입니다. 아직 운영에서 실행하지 않았습니다(필요할 때 실행).

## 5. Community 목록 정리 (`834fe37`)

목록의 글 한 줄 높이를 줄여 두 줄(첫 줄: 표시·제목·본문 한 줄 / 둘째 줄: 작성자·시간·분야·조회·좋아요·댓글)로 만들고, New post 버튼을 검색 줄로 옮겼습니다. 학생 화면만 바뀌었고 데이터는 그대로입니다.

## 6. 다음에 할 일

1. 학생 계정으로 확인할 것: Stats에서 **문제를 맞힌 뒤 Radar와 Growth가 그려지는지**, Streak가 1이 되는지 (오전 문서의 Community 확인 항목도 그대로 남아 있음)
2. 운영 속도 다시 재기와 추가 개선 (나중에 따로)
3. Leaderboard 탭 실제 기능 (나중에)
