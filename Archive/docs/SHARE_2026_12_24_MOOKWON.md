# 12-24 작업 안내 (2026-12-24, Osang → Mookwon)

[SHARE_2026_12_23_OSANG.md](SHARE_2026_12_23_OSANG.md)를 받은 뒤에 한 일입니다.

**develop 전체를 운영(main)에 올렸습니다.** Mookwon 님의 12-23 작업(점수 버그 수정 포함)도 함께 운영에 들어갔습니다.

**사다리 공개 페이지를 새로 만들었습니다.** Mookwon 님 문제 내용 일부가 이제 로그인 없이 보입니다. 4장을 먼저 봐 주세요.

| 커밋 | 내용 | 운영(main) |
|---|---|---|
| `de51e30` | 로그인: 역할별 세션 기준, "Keep me signed in", 로그인 화면 샘플 문제 | 반영됨 |
| `f133929` | Facebook 로그인 버튼 숨김 (스위치로 다시 켬) | 반영됨 |
| `93924cf` | 검색 최적화(SEO), 사다리 공개 페이지, 랜딩 페이지 정리 | 반영됨 |
| `8fff2b6` | 자동 검사: v0.1·자동 생성 문제에도 L1 표시 (12-23 확인 부탁 1번) | 반영됨 |

운영 DB에 SQL 두 개를 실행했습니다(Osang이 실행).

| SQL | 하는 일 |
|---|---|
| `supabase/sql/login_sample.sql` | `problems.show_on_login` 열 추가 (로그인 화면에 보일 문제 고르기) |
| `supabase/sql/ladder_slug.sql` | `problems.ladder_slug` 열 추가, 사다리 49개의 공개 주소 저장 |

## 1. 운영 반영 (main = `8fff2b6`)

배포가 성공한 것까지 확인했습니다. 이번에 운영에 처음 들어간 커밋은 다음과 같습니다.

| 커밋 | 내용 | 작성 |
|---|---|---|
| `066838c` | Home 사다리 패널 "Level" 표시 | Mookwon |
| `2338ecd` | 운영사 이름 M&B Math LLC | Mookwon |
| `a1bbfcf` | "How points work" 설명 | Mookwon |
| `0317125` | 점수 버그 수정 (AI 채점, 숨김 문제, 동시 제출) | Mookwon |
| `d62c362` | 12-23 Osang 앞 문서 | Mookwon |
| `de51e30`, `f133929`, `93924cf`, `8fff2b6` | 위 표 | Osang |

- 12-23 문서 6장의 "develop → main 합치기"는 이것으로 끝났습니다.
- `record_submission` SQL은 이미 운영 DB에 있었으므로 따로 할 일은 없습니다.
- main과 develop은 갈라진 곳 없이 같은 커밋입니다. 로컬에 아직 올리지 않은 작업이 있으면 develop을 먼저 pull해 주세요.

## 2. 로그인 (`de51e30`, `f133929`)

**세션 기준**: 지금까지는 마지막 방문부터 7일이고 방문할 때마다 늘어나서, 일주일에 한 번만 들어와도 로그인이 끝나지 않았습니다. NIST·OWASP 기준에 맞춰 다음과 같이 바꿨습니다.

| 계정 | 비활동 만료 | 전체 만료 |
|---|---|---|
| 학생, "Keep me signed in" 켬 (기본) | 7일 | 30일 |
| 학생, 끔 (공용 컴퓨터) | — | 12시간 |
| 관리자·리뷰어 | 1시간 | 24시간 |

- **관리자·리뷰어 계정은 24시간마다 다시 로그인해야 합니다.** 관리자 화면에서 1시간 동안 아무것도 하지 않아도 로그아웃됩니다.
- 로그인 화면에 "Keep me signed in" 체크가 생겼습니다(기본 켜짐).

**로그인 화면 왼쪽 샘플 문제**
- 방문할 때마다 무작위로 바뀝니다.
- 관리자가 고른 문제가 있으면 그중에서, 없으면 300자 이하의 짧은 Challenge 중에서 고릅니다.
- 고르는 곳: `/admin/problems`의 사다리 머리에 있는 **"Login page"** 버튼입니다. 켜면 "✓ On login page"로 바뀝니다.
- LaTeX나 그림이 있는 문제는 로그인 화면에 나오지 않습니다.

**Facebook 로그인**
- Meta 쪽 앱이 "비활성"이라 버튼을 누르면 Facebook 안내 화면에서 멈췄습니다. 그래서 버튼을 숨기고 서버 설정도 껐습니다. Facebook으로 가입한 계정은 0개라 영향받는 사람은 없습니다.
- 도메인을 산 뒤 Meta 앱을 다시 설정하고, Netlify에 `NEXT_PUBLIC_FACEBOOK_LOGIN=on`을 넣으면 다시 켜집니다. Meta 앱은 Osang 계정에 있습니다.

## 3. 검색 최적화 (`93924cf`)

전 세계 학습자가 검색으로 찾아올 수 있도록 기본 설정을 넣었습니다.

| 항목 | 내용 |
|---|---|
| 사이트 주소 | `src/lib/site.ts` 한 곳에서 정합니다. 도메인을 사면 Netlify에 `NEXT_PUBLIC_SITE_URL`만 넣으면 됩니다 |
| 제목·설명 | 홈은 "Math Quest: Olympiad math problems, one step at a time". 공개 페이지마다 각자의 제목·설명·대표 주소 |
| `robots.txt`, `sitemap.xml` | 공개 페이지 14개와 사다리 49개. 지금까지는 이 주소가 로그인 화면으로 넘어갔습니다 |
| 검색 제외 | 로그인 화면, /team, 로그인 후 화면, API. Netlify 미리보기 배포는 사이트 전체 |
| 링크 공유 이미지 | 카카오톡·X·Facebook에 링크를 붙이면 보이는 이미지 |
| 구조화 데이터 | 홈(운영사·사이트), FAQ(질문 7개), 사다리 페이지(LearningResource, 경로) |
| `/llms.txt` | AI 검색 도구가 읽는 사이트 요약 |

## 4. 사다리 공개 페이지 (`93924cf`) — Mookwon 님 내용 관련

로그인 없이 볼 수 있는 페이지를 새로 만들었습니다.

- `/ladders`: 사다리 49개를 분야별로 묶은 목록
- `/ladders/<주소>`: 사다리 하나. 예: `/ladders/carries-cost-nine`

**공개되는 것과 숨기는 것**

| 로그인 없이 보임 | 계속 숨김 |
|---|---|
| 사다리 이름, 분야 › 영역 › 주제 | 정답, 풀이, 힌트, Theory, 단계별 가이드 |
| 단계 목록과 각 단계 난이도 | 가운데 단계(Step 2 ~ Bridge)의 본문 |
| **Step 1과 Challenge 본문** | `ladder_extras`의 proof 문제(힌트·증명 포함) |
| `ladder_extras`의 **research**와 **similar** (제목, meta, 본문, 출처 링크) | 검사 결과, 사용자 기록 |

- 본문은 학생이 보는 것과 같은 글(공개 키로 읽음)이고, 숨긴 문제는 나오지 않습니다. 끝의 "Answer with a single number…" 줄만 빼고 보여 줍니다.
- 내용은 1시간 동안 보관해 두고 씁니다. 문제를 고친 뒤 공개 페이지에 반영되기까지 최대 1시간 걸립니다.
- "Start this ladder" 버튼은 가입(처음이면 온보딩까지)을 거친 뒤 Problems 화면에서 그 사다리의 Step 1 창을 바로 엽니다.

**주소 규칙**
- 사다리 이름에서 만듭니다: "Coins You Can't Make" → `coins-you-cant-make`.
- 지금 있는 49개는 `problems.ladder_slug`(Challenge 행)에 저장해 두었습니다. 그래서 이름을 바꿔도 주소는 그대로입니다.
- **새 사다리는 `ladder_slug`가 비어 있어서 이름에서 바로 만듭니다.** 이 상태에서 이름을 바꾸면 주소도 바뀝니다. 가져오기 스크립트에서 `ladder_slug`를 함께 채워 주시면 가장 좋습니다. 규칙은 `supabase/sql/ladder_slug.sql`과 같습니다. `ladder_slug.sql`을 다시 실행해서 빈 것만 채우는 방법도 있습니다.

## 5. 랜딩 페이지 (로그인 전 첫 화면, `93924cf`)

- **Topics**: Analysis(문제 0개)를 빼고, 실제 5개 분야를 앱과 같은 이름으로 보여 줍니다. 분야마다 문제 수, 사다리 수, 문제가 많은 주제를 DB에서 읽어 넣습니다.
- **첫 영역 아래 규모 표시**: "243 problems · 49 ladders · 5 fields"
- **눌러도 반응이 없던 "Your answer / Check" 그림**을 "Try this ladder →" 버튼으로 바꿨습니다(Candy Game 공개 페이지). "Browse" 링크도 모두 `/ladders`로 갑니다.
- **헤더**를 앱 헤더와 같은 높이·로고 위치로 맞췄습니다. 로그인 전후에 헤더가 움직이지 않습니다.
- **글꼴**: h1만 세리프로 두고, 나머지 제목은 앱처럼 산세리프로 바꿨습니다.
- **휴대폰**: 예시 사다리의 가운데 단계를 "⋮ 4 more steps"로 접어서 페이지가 13% 짧아졌습니다.
- 첫 화면의 예시 사다리(Carries Cost Nine)는 원고에서 가져온 고정 내용 그대로입니다. 대회 수준 표시(Kangaroo, AMC 등)는 DB에 없어서 바꾸지 않았습니다.

## 6. Mookwon 님 관련 파일 변경

| 파일 | 변경 |
|---|---|
| `src/components/MathPreview.tsx` | MathJax를 불러오는 함수 `loadMathJax`를 export로 바꿈(공개 페이지에서 같이 씀). 동작은 같습니다 |
| `src/lib/problemCatalog.ts` | 바꾸지 않음. 사다리 이름을 만드는 `ladderNameOf`를 공개 페이지에서 그대로 씁니다 |
| `LadderExtras` 등 문제 창 파일 | 바꾸지 않음. 공개 페이지는 `ladder_extras`를 따로 읽습니다 |

## 7. 12-23 문서 5장 확인 부탁에 대한 답

1. **생성 문제의 L1 표시**: 고쳤습니다(`8fff2b6`, 운영 반영됨).
   - 원인: `report.py`는 L1을 Ladders v2·v0.1·auto 세 종류에 돌리는데, `save.py`는 "Ladders v2"로 끝나는 문제만 L1을 저장했습니다.
   - 그래서 v0.1(37개)과 자동 생성(5개) 문제는 L1 결과가 전체 상태에만 반영되고, 리뷰 화면에는 L1 배지와 기록이 없었습니다.
   - 수정: 대상 목록 `L1_FAMILIES`를 `save.py` 한 곳에 두고 `report.py`가 가져다 씁니다. 두 파일이 다시 어긋나지 않습니다.
   - 함께 바꾼 것: 자동 생성 문제의 원본 대조 규칙 `GEN_VERIFY_DIFF`, `GEN_VERIFY_MISSING`을 L0에서 L1로 옮겼습니다.
   - 읽기 전용으로 돌려 본 결과 243개 모두 통과, 검증 스크립트 10개 모두 통과였습니다. 다음 자동 검사(03:00 KST 또는 Run 버튼)부터 42개 문제에 L1 배지가 생기고, 승인 상태는 그대로입니다.
2. **AU4 풀이 대문자**: 고쳐 주셔도 됩니다(`patch_live_text.py`).
3. **`review_status` 잠깐 변경**: 확인했습니다. 되돌린 것까지 확인해 주셔서 감사합니다.
4. **PointTester 점수 정리**: Mookwon 님이 정리하시는 것으로 알겠습니다.
5. **로컬 Turnstile 키**: Osang 컴퓨터의 `.env.local`은 테스트 키를 쓰지 않아 해당되지 않습니다.

## 8. 확인 부탁드릴 것

1. **공개 범위**: 4장 표대로(Step 1·Challenge 본문, research·similar 공개)여도 괜찮은지 봐 주세요. 특정 사다리를 공개 페이지에서 빼야 한다면 알려 주세요.
2. **research·similar 글**: 이제 검색 엔진이 읽는 공개 글이 되었습니다. 문장이나 출처 링크에 고칠 것이 있으면 `ladder_extras`를 고쳐 주세요(최대 1시간 뒤 반영).
3. **새 사다리의 `ladder_slug`**: 4장 끝의 방법 중 어느 쪽이 편한지 알려 주세요.
4. **관리자 다시 로그인**: 관리자·리뷰어는 이제 24시간마다 로그인해야 합니다. 리뷰 작업 중에 불편하면 알려 주세요.

## 9. 다음 일정

- **도메인을 산 뒤 할 일**
  - Netlify 도메인 연결과 `NEXT_PUBLIC_SITE_URL` 설정
  - Google Search Console·Bing 등록과 사이트맵 제출
  - Google 로그인 리디렉션 주소, Turnstile 허용 주소, Facebook 앱 다시 켜기
- **사다리 공개 페이지 2단계**: 사다리별 공유 이미지, 분야별 페이지(`/topics/number-theory`)
- **3단계(검토 중)**: 로그인 없이 Step 1에 답해 보기
- **남은 것**
  - Team 페이지 내용
  - 회사 정보(약관 날짜·주소 등)
  - 운영 속도 다시 재기
  - Leaderboard 탭
