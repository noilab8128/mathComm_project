# 12-23 작업 안내 (2026-12-23, Osang → Mookwon)

[SHARE_2026_12_22_MOOKWON.md](SHARE_2026_12_22_MOOKWON.md) 이후에 한 일입니다. Skill Tree와 문제 창을 바꿨습니다.
**이번에는 Mookwon 님 파일을 고쳤습니다**(`ProblemDialog`, `ProblemHelp`, `LadderExtras`, `SavedSolution`). 3장을 먼저 봐 주세요.
운영 DB SQL은 없습니다.

| 커밋 | 내용 | 운영(main) |
|---|---|---|
| `fb75756` | Skill Tree | **아직** (develop만) |
| `b8e4b9b` | 문제 창 | **아직** (develop만) |

12-22 문서의 `e16278e`(Home), `a848013`(헤더·메뉴·푸터)도 아직 develop에만 있습니다.

## 1. 먼저 봐 주실 것

1. develop을 pull해 주세요. 로컬에서 `ProblemDialog.tsx`를 고치고 계셨다면 충돌이 날 수 있으니 먼저 pull하신 뒤 작업해 주세요.
2. **3장 문제 창**: Mookwon 님 파일에서 무엇이 바뀌었는지 파일별로 적었습니다.
3. **4장 확인 부탁**: 문제를 만드실 때 영향이 있는 것들입니다.

참고로 로컬 개발 서버도 운영 DB를 씁니다. **문제 창을 열기만 해도** 그 계정에 시작 기록(`user_starts`)이 남고, 문제의 Attempted by 숫자가 1 올라갑니다. 테스트할 때 참고해 주세요.

## 2. Skill Tree (`fb75756`, develop만)

**바뀐 것**
- **맨 위 카드**: 왼쪽은 다음 배지와 남은 조건(문제 0/5, 사다리 0/2 같은 막대), 오른쪽은 현재 위치와 Continue입니다.
- **분야 탭**: 짧은 이름(Combinatorics 등)으로 한 줄에 들어가고, 화살표 키로 옮길 수 있습니다. 탭 아래 한 줄에 "시작한 주제 / 열린 주제 · 받은 배지 · 다음 배지"를 보여 줍니다.
- **주제 상세**: 정답률, 사다리마다 난이도(Lv 4→8)와 단계 점, 같은 영역에서 다음에 해 볼 주제(Try next)를 보여 줍니다.
- **배지**: 20종마다 아이콘과 색을 정했습니다. Badges 카드 하나에 Earned / Next / All 탭을 둡니다.
- **내 분야(★)**: 학생이 분야마다 별을 눌러 "내 분야"로 표시하거나 해제할 수 있습니다. 가입 때 고른 관심 분야(`next_auth.users.interested_categories`)를 그대로 바꾸며, Home 추천이 이 분야에서 나옵니다.
- 트리 그림은 화면이 넓을 때(본문 폭 860px 이상)만 그리고, 좁으면 분야별 목록으로 보여 줍니다. 트리 선이 꺾이는 곳에서 끊기던 것도 고쳤습니다.

**코드와 데이터**

| 항목 | 내용 |
|---|---|
| API | `GET /api/skill-tree` (`src/lib/skillTreeFeed.ts`). 예전에는 문제 238개를 브라우저가 DB에서 본문까지 직접 읽었습니다. 이제 요청 한 번(약 27KB)입니다 |
| 내 분야 저장 | `PUT /api/user/interests` (`{ interested_categories: string[] }`). 분야 이름(`categories` 1단계 이름)만 받습니다 |
| 지도 | 분야·영역·주제 구성은 지금처럼 `src/lib/skillMap.ts`에 고정입니다. 모든 학생에게 같은 지도이고, 문제가 없는 주제는 "coming soon"으로 보이다가 그 `category_level3`의 문제가 올라오면 저절로 열립니다 |
| `problemCatalog.ts` | 각 줄에 `categoryIds`(1·2·3단계)를 추가했습니다. `/api/problems` 응답은 그대로입니다 |
| `skillTree.ts` | `computeSkillTree`에 주제별 정답률을 위한 인자(`tries`)와 배지 개수(`counts`)를 추가했습니다 |
| 안 쓰는 API | `/api/user/first-solves`는 이제 어떤 화면도 쓰지 않습니다. 지우지 않고 남겨 두었습니다 |

## 3. 문제 창 (`b8e4b9b`, develop만) — Mookwon 님 파일

**바뀐 것** (화면)
- **답 먼저**: 문제 → Answer + Submit → 설명(선택) 순서입니다. 노트북(1440×900)에서 답 입력칸이 첫 화면 밖(929px)에 있던 것이 365px로 올라왔습니다.
- **설명 미리보기**: 입력을 멈추면 저절로 갱신되고, Preview 버튼은 없앴습니다.
- **오른쪽 칸**(1024px 이상): 학습 경로 아래에 Hint·Theory, Problem analysis, After this ladder가 들어갑니다. 1024px 미만은 한 칸으로 쌓이고(문제 → 답 → 설명 → 학습 경로), 휴대폰에서는 전체 화면으로 열립니다. 예전에는 휴대폰에서 오른쪽 칸 340px 때문에 문제 칸이 40px만 남아 풀 수 없었습니다.
- **머리 부분**: 분류 경로·난이도·XP·태그를 한 줄로 합치고 "PROBLEM" 라벨을 없앴습니다.
- **Hint와 Theory**: 한 번에 하나만 열립니다. Hint 버튼으로 힌트를 가렸다 다시 볼 수 있고, 힌트 칸 안의 "Next hint (2 of 3)"로 하나씩 더 봅니다.
- **Next 버튼**: 푼 문제에서 "Next: Step 2 →"가 나옵니다. 학습 경로에서 한 칸 위 문제로 갑니다. 학습 경로 순서(Challenge가 맨 위)는 그대로입니다.
- **하트**: 누르면 숫자가 바로 바뀌고, 창을 열자마자 눌러도 되돌아가지 않습니다.

**파일별 변경**

| 파일 | 변경 |
|---|---|
| `ProblemDialog.tsx` | 위 배치 전부. 1024px 기준은 `useWideLayout()`(matchMedia)로 정하고, `ProblemHelp`·`LadderGuide`·`LadderExtras`는 그 값에 따라 가운데 칸 또는 오른쪽 칸 **한 곳에만** 그립니다. 닫기 버튼은 `DialogClose`로 직접 그립니다(`showCloseButton={false}`). `HierarchyPanel`에 `onPathChange`(보이는 순서를 알려 줌)를 추가했고, 바깥 `h-full`을 뺐습니다 |
| `ProblemHelp.tsx` | `open: "hint" \| "theory" \| null` 하나로 바꿨습니다. 버튼은 공용 `Button` 대신 일반 `button`입니다(아래 4-4). Theory 카드 링크 색을 파란색에서 slate로 바꿨습니다 |
| `LadderExtras.tsx` | `stacked` 옵션을 추가했습니다(한 줄씩 쌓기, 오른쪽 칸용). 기본값은 예전과 같습니다 |
| `SavedSolution.tsx` | 저장된 설명을 서버(`/api/preview`) 대신 브라우저에서 HTML로 바꿉니다 |

**함께 바뀐 공용 코드와 API**

| 항목 | 내용 |
|---|---|
| `src/lib/latexHtml.ts` (새 파일) | 예전 `/api/preview` 안에 있던 변환을 옮긴 것입니다. 문제 본문·미리보기·저장된 풀이를 기다림 없이 그립니다. 규칙은 같고 두 가지만 고쳤습니다: ① 수식 부분도 HTML 이스케이프(`$a<b$`가 HTML로 끼어들지 않음, MathJax는 그대로 그림) ② 수식 사이 공백 유지(`\geq \cdots`가 붙지 않음) |
| `/api/preview` | 같은 `latexToHtml`을 씁니다. `MainPage`, Community의 `LinkedProblemPanel`은 지금도 이 API를 부릅니다 |
| `GET /api/user/submissions` | 응답에 `solvedBy`(이 문제를 맞힌 학생 수)를 더했습니다. 문제 창의 Solved by는 이 값입니다(`completes_count`는 갱신되지 않아 늘 0) |
| `POST /api/user/like` | `{ problemId, liked: true \| false }`로 **원하는 상태**를 받습니다. `liked`가 없으면 예전처럼 뒤집습니다 |
| `useLikes()` | 원하는 상태를 보내고, 좋아요 목록이 늦게 도착해도 그 전에 누른 것을 덮어쓰지 않습니다. Problems 페이지 하트도 같이 고쳐졌습니다 |

## 4. 확인 부탁드릴 것

1. **Mookwon 님 파일 변경**: 3장 표를 보시고 괜찮은지 알려 주세요. 특히 `ProblemHelp`의 힌트 동작과 `LadderExtras`의 `stacked` 옵션입니다.
2. **태그와 출처 표시 규칙**: 문제 창은 이제 분류 경로와 같은 태그, "Ladder", 사다리 이름 태그를 숨깁니다. 대회 태그(MATHCOUNTS, AIME 등)만 남습니다. 출처는 이름에 "mathquest"가 들어 있으면(예: "MathQuest Ladders v2") 내부 이름으로 보고 숨깁니다. 새 내부 출처 이름을 쓰실 계획이 있으면 알려 주세요.
3. **LaTeX가 많은 문제 확인**: 변환 규칙 두 가지(3장 "함께 바뀐 공용 코드와 API" 표)가 바뀌었습니다. 부등호나 `\` 명령이 많은 문제 몇 개를 열어 그림이 맞는지 봐 주시면 좋겠습니다.
4. **공용 outline 버튼과 다크 모드**: `src/components/ui/button.tsx`의 outline 버튼은 컴퓨터가 다크 모드이면 `dark:bg-input/30`이 적용되어, 진한 배경을 덮어씁니다(문제 창의 눌린 Hint 버튼이 거의 안 보였던 원인). 그래서 Hint·Theory는 일반 `button`으로 바꿨습니다. 다른 화면의 outline 버튼도 다크 모드 컴퓨터에서 배경이 살짝 회색으로 보일 수 있습니다. 공용 파일이라 고치지 않았습니다.

## 5. 다음 일정

- 확인이 끝나면 `e16278e`, `a848013`, `fb75756`, `b8e4b9b`를 운영(main)에 올립니다.
- 남은 것: 운영 속도 다시 재기, Leaderboard 탭, 선택 SQL `streak_backfill.sql`(12-20 문서 4장), Support 링크 위치 의견(12-22 문서 5장).
