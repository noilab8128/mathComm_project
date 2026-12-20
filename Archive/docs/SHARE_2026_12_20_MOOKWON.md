# Community 개편 안내 (2026-12-20, Osang → Mookwon)

12-19 안내 이후 한 일입니다. Community 게시판을 새로 만들었고, Mookwon 님 코드와 맞닿는 부분이 몇 군데 있어 정리했습니다.
변경은 모두 운영(main, `ce5e1a3`)에 반영되었고, 필요한 DB SQL도 운영에서 실행했습니다.

## 1. 먼저 봐 주실 것

1. develop을 pull해 주세요.
2. **3장**: Mookwon 님 파일 변경은 `LatexHelp` 옵션 하나뿐입니다. 문제 창(`ProblemDialog`)은 고치지 않고 Community 글 화면에서 그대로 띄워 씁니다.

## 2. Community에서 바뀐 것 (학생 화면)

| 기능 | 내용 |
|---|---|
| 탭 | All / Site problems / Outside problems / Concept Q&A / Discussion / Leaderboard(자리만, 기능은 나중에) |
| Site problem 글 | 글쓴이가 **지금 풀고 있는 문제**(열었지만 아직 못 맞힌 문제)만 풀다운에서 골라 연결합니다 |
| 가리기 | 연결된 문제를 아직 못 푼 사람에게는 목록 미리보기와 글 내용을 가립니다. **Show anyway**로 펼칠 수 있습니다 |
| 수식 | 기본은 일반 입력칸입니다. **∑ LaTeX** 버튼을 누르면 화면 가운데에 기호 버튼, LaTeX 입력, 실시간 미리보기, "How to write LaTeX" 도움말이 있는 창이 뜹니다 |
| 문제와 함께 보기 | 문제가 연결된 글은 **왼쪽에 문제 본문, 오른쪽에 글과 댓글**이 나옵니다. **Solve this problem**을 누르면 문제 창이 글 화면 위에 뜨고, 닫으면 같은 자리로 돌아옵니다. 그 사이에 문제를 맞혔다면 글 가리기도 바로 풀립니다 |
| 사진 | 글당 4장, 장당 5MB. 브라우저에서 1600px로 줄이고(위치 정보 삭제, 투명 배경은 흰색), 서버가 파일 형식을 확인합니다 |
| 댓글 | 2단계(댓글 → 답글). 답글에 답하면 `@이름`이 붙습니다. 3개가 넘으면 접고, 댓글 좋아요가 있습니다 |
| 채택 답변 | 질문 글을 쓴 사람이 다른 사람의 댓글 하나를 채택하면 글에 **Solved**가 붙습니다 |
| 신고 | 글·댓글에 Report 버튼. **서로 다른 3명이 신고하면** 관리자가 볼 때까지 자동으로 숨깁니다 |
| 알림 | 위쪽 막대의 종 아이콘. 내 글에 댓글, 내 댓글에 답글, 채택, 숨김을 알려 줍니다 |
| 목록 | 검색, 분야, 정렬(최신·인기·댓글 없는 글·Unsolved), 페이지 나누기. 글을 열었다가 뒤로가기나 "Back to the list"를 누르면 **보던 목록 그대로** 돌아옵니다 |
| 제한 | 글 10분 5개, 댓글 10분 30개, 사진 10분 20개, 신고 10분 10개 |

관리자 메뉴에는 **Community**가 생겼습니다(신고 처리: Hide / Show again / Dismiss / Delete, 안 쓰는 사진 정리). Overview의 To do에도 열린 신고 수가 나옵니다.

## 3. Mookwon 님 파일에 들어간 변경

| 파일 | 바뀐 것 | 문제 창 영향 |
|---|---|---|
| `src/components/LatexHelp.tsx` | `answerNote` 옵션 추가(기본값 `true`). Community에서는 "Answer 칸" 안내 문장이 맞지 않아서 `false`로 씁니다 | **없음.** 문제 창은 옵션을 넘기지 않으므로 지금과 똑같이 보입니다 |

`ProblemDialog`는 고치지 않았습니다. Community 글 화면(`LinkedProblemPanel`)이 Home과 같은 방식으로 띄웁니다: 공개 키로 문제를 읽고(정답 없음) `convertSupabaseProblem`으로 바꾼 뒤 `<Dialog>` 안에 넣고, 열 때 `/api/user/start`로 시작 기록을 남깁니다. **문제 창이 받는 데이터나 동작을 바꾸시면 Community 글 화면도 함께 확인**해 주세요.

참고로 처음에는 Community에서 Home으로 이동해 문제 창을 여는 코드(`HomeDashboard.tsx`의 `?problem=` 처리)를 넣었다가, 글 화면 안에서 여는 방식으로 바꾸면서 **원래대로 되돌렸습니다.** 이 파일은 12-19와 같습니다.

## 4. DB 변경 (운영 반영 완료)

SQL은 `supabase/sql/community_v2.sql`, `supabase/sql/community_round2.sql`에 있습니다.

- `community_posts.problem_id`가 `problems(id)`를 가리킵니다(**ON DELETE SET NULL**). 문제를 지워도 글은 남고 연결만 끊깁니다.
- "풀고 있는 문제"는 `user_starts`(연 문제)에서 `user_submissions`의 `is_correct = true`(맞힌 문제)를 뺀 것입니다. 가리기도 같은 기준입니다. 이 두 테이블의 의미를 바꾸시게 되면 알려 주세요.
- 새 테이블: 댓글 좋아요, 조회 기록, 신고, 알림. 모두 서버 키로만 읽고 씁니다(공개 키로는 못 읽음).
- 사진 저장소 버킷: `community-images`

## 5. 사이트 속도

운영 사이트 요청 하나가 0.6~2초 걸려서 원인을 봤습니다.

| 구간 | 위치 |
|---|---|
| DB(Supabase) | 싱가포르 (ap-southeast-1) |
| 사이트 서버(Netlify 함수) | 미국 오하이오 (무료 플랜 기본값) |

서버가 DB에 물을 때마다 오하이오와 싱가포르를 오가는 것이 주된 원인입니다.
- **근본 해결**: Netlify Pro로 올려 함수 위치를 싱가포르로 바꾸는 것입니다(요금제 결정 필요).
- **그전까지**: 코드에서 DB 왕복 횟수를 줄입니다. 이번에 Home의 중복 요청과 프로필 API를 줄였습니다. 새 API를 만들 때 DB 조회를 차례로 여러 번 하기보다 `Promise.all`로 한꺼번에 하면 체감 속도가 꽤 달라집니다.

## 6. 다음에 할 일

1. 학생 계정으로 확인할 것: 알림, 채택 답변, 신고, 가리기, 글 화면에서 문제 풀기
2. Leaderboard 탭 실제 기능 (나중에)
