# 12-21 ~ 12-22 작업 안내 (2026-12-22, Osang → Mookwon)

[SHARE_2026_12_20_MOOKWON_2.md](SHARE_2026_12_20_MOOKWON_2.md) 이후에 한 일입니다. 학생 화면 세 곳(Problems, Home, 공통 헤더·메뉴·푸터)을 바꿨습니다.
운영 DB SQL은 없습니다. Mookwon 님 파일(`ProblemDialog`, `olympiad/`, 문제 생성)은 건드리지 않았습니다.

| 커밋 | 내용 | 운영(main) |
|---|---|---|
| `69df218` | Problems 페이지 | 반영됨 |
| `e16278e` | Home 개편 | **아직** (develop만) |
| `a848013` | 헤더·왼쪽 메뉴·푸터 정리 | **아직** (develop만) |

## 1. 먼저 봐 주실 것

1. develop을 pull해 주세요.
2. **3장 추천과 사다리 난이도**: 문제를 만드실 때 참고하실 내용입니다.
3. **5장 Support 링크**: Mookwon 님 PayPal 링크의 위치를 옮겼습니다. 괜찮은지 알려 주세요.

## 2. Problems 페이지 (`69df218`, 운영 반영)

전체 문제를 보는 페이지입니다. 예전에는 모든 문제를 한 번에 받아 그렸습니다.

- **한 페이지 20개**(10/20/50/100 선택)이고, 번호를 눌러 이동하거나 원하는 페이지로 바로 갈 수 있습니다.
- 각 줄에 **사다리 위치**(`Step 2/5`, `Challenge`)를 표시합니다. 기본 정렬은 최신 순이고, 같은 사다리 문제는 Step 1부터 Challenge까지 붙어서 나옵니다.
- **필터**: 종류(All / Challenges / Steps), 수준(Easy / Medium / Hard), 주제, 내 진행(안 풂 / 진행 중 / 풂).
- **정렬**: 최신, 오래된 순, 쉬운 순, 어려운 순, 많이 푼 순, 좋아요 순.
- 검색·필터·페이지가 주소에 남아서 뒤로 가기를 누르면 보던 곳으로 돌아옵니다.

**코드와 데이터**

| 항목 | 내용 |
|---|---|
| API | `GET /api/problems` (`src/app/api/problems/route.ts`). 한 페이지 분량만, 문제 본문 없이 돌려줍니다. 본문은 Solve를 누를 때 `problemsAPI.getById`로 읽습니다 |
| 목록 계산 | `src/lib/problemCatalog.ts`. 학생에게 공개된 문제와 `problem_hierarchies`로 사다리 위치를 계산하고, 서버에 1분간 저장해 둡니다. 문제를 올리거나 숨기면 최대 1분 뒤에 목록에 반영됩니다 |
| 단계 이름 | 자식 문제의 `sequence_order` 순서와 `stage_name`을 씁니다. 루트 문제는 "Challenge"로 표시합니다 |
| "Solved by" | `problems.completes_count`는 어디서도 갱신되지 않아 운영에서 모두 0입니다. 그래서 `user_submissions`의 정답 기록에서 사람 수를 직접 셉니다 |

## 3. Home 개편 (`e16278e`, develop만)

로그인 후 첫 화면이 "지금 무엇을 할지"를 바로 보여 주도록 바꿨습니다.

- **본문**: Continue(이어서 풀기, 화면의 유일한 진한 버튼) → Recommended for you(For you / My queue) → Ladders in progress → Try again(틀린 문제, 다음 날부터).
- **오른쪽 칸**: Today's goal(하루 1문제), Getting started(새 사용자), Your fields(분야별 등급과 수준), Community(내 글 알림, 내가 푸는 문제의 새 글), 최근 추가된 사다리.
- **뺀 것**: Activity 달력, Top solvers(Stats와 나중의 Leaderboard가 맡음).
- 데이터는 한 번의 요청 `GET /api/home`(`src/lib/homeFeed.ts`)으로 받습니다.

**추천 방식** (문제를 만드실 때 참고)
- 분야는 문제의 `category_level1`을 씁니다.
- 분야마다 목표 수준을 정합니다. 그 분야에서 2문제 이상 맞혔으면 맞힌 문제 평균 난이도 + 1, 아니면 가입 때 고른 수준입니다.
- 추천 5개를 **내 수준 3 · 한 단계 위 1 · 처음 보는 분야 1**로 섞습니다. 비교하는 값은 사다리 **첫 단계의 난이도**입니다.
- **지금은 "한 단계 위" 추천이 거의 나오지 않습니다.** 사다리 48개의 첫 단계가 모두 난이도 2~4이기 때문입니다. 첫 단계 난이도가 더 다양한 사다리(예: 5~7에서 시작)가 생기면 자연히 나타납니다.
- 문제 창을 열기만 해도 그 사다리는 추천에서 빠지고 "Ladders in progress"로 옮겨 갑니다(`user_starts` 기준).

Skill Tree는 예전 Home 코드(`useHomeData`, `LadderList`)를 그대로 쓰고 있어서 그 파일들은 남겨 두었습니다.

## 4. 헤더·왼쪽 메뉴·푸터 (`a848013`, develop만)

**검토에서 찾은 문제**
- 화면 폭이 1280px보다 좁으면(일부 노트북, 태블릿, 휴대폰) 왼쪽 메뉴가 사라지는데, 헤더 메뉴(☰)에는 Problems·Skill Tree·Stats·Community가 없어서 **페이지를 옮길 방법이 없었습니다.**
- 헤더 검색창은 입력해도 아무 동작이 없었습니다.
- ☰ 메뉴의 Home이 로그인 전 소개 페이지(`/`)로 갔습니다.
- 푸터의 SNS 아이콘은 x.com, github.com 같은 사이트 첫 화면으로만 가는 자리표시 링크였습니다.

**바뀐 것**
- 왼쪽 메뉴는 **1024px부터** 보이고, 스크롤해도 제자리에 있습니다. 숫자 4개는 2×2 칸, 이름 아래에는 이메일 대신 레벨·티어가 나옵니다.
- 1024px보다 좁으면 **☰ 메뉴 맨 위에 5개 페이지**가 나옵니다. 페이지 목록과 이동 방법은 `src/components/appNav.ts` 한 곳에 모았습니다. 페이지를 추가하실 때는 여기에 넣으면 왼쪽 메뉴와 ☰ 메뉴에 같이 나옵니다.
- 헤더 검색: Enter를 누르면 Problems가 그 검색어로 열립니다.
- 인사말("Good morning, …")과 날짜는 헤더에서 Home 제목으로 옮겼습니다.
- 로그인 후 화면의 푸터는 한 줄(About · FAQ · Contact · Terms · Privacy · Community Guidelines)입니다. 로그인 전 소개 페이지는 기존 푸터를 그대로 쓰고, SNS 아이콘만 모든 푸터에서 뺐습니다. **실제 계정이 생기면** 다시 넣으면 됩니다.

## 5. 확인 부탁드릴 것

1. **Support 링크**: 헤더에 늘 보이던 `Support`(Mookwon 님 PayPal)를 ☰ 메뉴 안의 "Support Math Quest"로 옮겼습니다. 헤더에 다시 두는 게 좋으시면 알려 주세요.
2. **사다리 첫 단계 난이도**: 3장대로 첫 단계가 5 이상인 사다리가 있으면 추천이 더 다양해집니다. 생성 계획에 참고해 주세요.
3. 학생 계정으로 develop을 로컬에서 띄워 보시고, Home·Problems에서 문제가 맞게 열리는지 봐 주시면 좋겠습니다.

## 6. 다음 일정

- `e16278e`, `a848013`은 확인이 끝나면 운영(main)에 올립니다.
- 남은 것: 운영 속도 다시 재기, Leaderboard 탭, 선택 SQL `streak_backfill.sql`(12-20 문서 4장).
