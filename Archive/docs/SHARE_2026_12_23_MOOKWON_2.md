# 12-23 작업 안내 2 (2026-12-23, Osang → Mookwon)

[SHARE_2026_12_23_MOOKWON.md](SHARE_2026_12_23_MOOKWON.md) 이후에 한 일입니다.
**지금까지 develop에만 있던 것을 모두 운영(main)에 올렸습니다.** 정보 페이지(About, FAQ, Terms 등)도 정리했습니다.
운영 DB SQL은 없습니다.

| 커밋 | 내용 | 운영(main) |
|---|---|---|
| `9fb5d22` | 정보 페이지 틀 통일, 겹치는 푸터 링크 정리, 빈 문구 가리기 | 반영됨 |
| `969c7d4` | FAQ·Contact의 "문제 오류 알리기" 안내 문장 | 반영됨 |

## 1. 운영 반영 (main = `969c7d4`)

12-22, 12-23 문서에서 "develop만"이라고 적었던 커밋이 이제 모두 운영에 있습니다. 배포가 성공한 것까지 확인했습니다.

| 커밋 | 내용 | 안내 문서 |
|---|---|---|
| `e16278e` | Home 개편 | 12-22 |
| `a848013` | 헤더·왼쪽 메뉴·푸터 정리 | 12-22 |
| `fb75756` | Skill Tree | 12-23 |
| `b8e4b9b` | 문제 창 (Mookwon 님 파일 4개 변경) | 12-23 (3장) |
| `9fb5d22`, `969c7d4` | 정보 페이지 | 이 문서 |

**Mookwon 님 파일(`ProblemDialog`, `ProblemHelp`, `LadderExtras`, `SavedSolution`)의 변경도 이제 운영에 있습니다.** 로컬에서 이 파일들을 고치고 계셨다면 develop을 먼저 pull해 주세요.

## 2. 정보 페이지 정리 (`9fb5d22`)

푸터 링크로 여는 페이지들(About, FAQ, Contact, Terms, Privacy, Cookie Policy, Community Guidelines, Vision, Social Impact, Roadmap, Partners, Careers, Team)입니다. 파일은 `src/app/(info)/` 아래에 있습니다.

**틀**
- **로그인한 사람**: 앱 헤더와 한 줄 푸터가 나옵니다. 예전에는 로그인 전 소개용 헤더와 큰 푸터로 바뀌어 앱 밖으로 나간 것처럼 보였습니다.
  - 이 페이지들과 Settings에는 왼쪽 메뉴가 없어서, ☰ 메뉴에 넓은 화면에서도 Home·Skill Tree·Problems·Stats·Community를 보여 줍니다. `Header`에 `noSideNav` 옵션을 추가했습니다.
- **로그인하지 않은 사람**: 예전처럼 소개용 헤더와 큰 푸터가 나옵니다.
- 소개용 헤더(`LandingHeader`)는 로그인 상태를 확인하는 동안 버튼을 숨깁니다. 로그인한 사람에게 "Sign in"이 잠깐 보이던 문제를 막기 위해서입니다.

**큰 푸터**(`footer.tsx`): 링크가 16개에서 12개로 줄었습니다.
- 같은 곳으로 가던 링크를 뺐습니다. Help Center·Support Community·Contact Us가 모두 /contact로, Our Vision·Our Mission이 모두 /vision으로 갔습니다.
- **Our Team 링크를 뺐습니다.** /team 페이지는 주소로 들어가면 아직 보입니다(3장 참고).

**모양**: 모든 페이지 제목 앞에 같은 모양의 아이콘을 붙여 제목 위치를 맞췄습니다. Team은 다른 페이지와 같은 폭과 상단 모양으로 맞췄습니다.

**빈 문구 가리기**: 화면에 그대로 보이던 자리표시 문구를 가렸습니다. 코드에는 `TODO` 주석을 남겼습니다.

| 페이지 | 예전에 보이던 것 | 지금 |
|---|---|---|
| Terms, Privacy, Cookie | "Effective Date: (e.g., June 1, 2026)" | 숨김 |
| Terms, Privacy, Cookie, Guidelines | 회사 이름 빈칸 ("contract with , and…") | "Math Quest" |
| Terms | 준거법 지역 빈칸 ("the laws of , without…") | "applicable law" |
| Terms, Privacy | 빈 주소 줄 | 숨김 |
| Contact | 눌러도 아무 일 없는 "Submit Feedback Form", "Join our Discord Server" 버튼 | 숨기고 "Post in Community" 버튼을 넣음 |

## 3. 문제 오류 신고 안내 (`969c7d4`)

FAQ와 Contact는 "문제 페이지마다 'Report Issue' 버튼이 있다"고 안내했지만, 그런 버튼은 없습니다. 지금 있는 방법에 맞게 문장을 고쳤습니다.

- **Community**: "Site problem" 종류로 글을 쓰고 목록에서 문제를 고르는 방법입니다. 이 목록에는 열었지만 아직 못 푼 문제만 나옵니다.
- **이메일**: 그 밖의 경우(이미 푼 문제 등)에는 문제 제목을 적어 이메일로 보내 달라고 했습니다. 학생 화면에는 문제 코드(P-번호)가 보이지 않기 때문입니다.

**문제 오류 신고는 앞으로 Community의 Site problem 글이나 이메일로 들어옵니다.** 관리자 화면에 신고를 모아 보는 곳은 따로 없습니다.

## 4. 확인 부탁드릴 것

1. **Team 페이지 내용**
   - 지금은 소개 글이 "Blah blah…"이고, 이메일 주소와 LinkedIn·GitHub 링크도 실제 주소가 아닙니다.
   - 내용이 정해질 때까지 푸터에서 링크만 빼 두었습니다. 넣을 소개 글과 연락처를 함께 정해 주세요.
2. **회사 정보**: 법인 이름, 약관 시행일·수정일, 회사 주소, 준거법 지역이 정해지면 Terms·Privacy·Cookie·Guidelines에 넣겠습니다.
3. **문제 오류 신고 버튼**: 문제 창에 "Report Issue" 버튼을 실제로 만들지 정해 주세요. 만든다면 문제 창(Mookwon 님 파일)과 관리자 화면에 손을 대야 합니다.
4. 12-23 첫 문서 4장의 확인 부탁(파일 변경, 태그·출처 규칙, LaTeX가 많은 문제, 다크 모드 outline 버튼)도 그대로 남아 있습니다. 이제 운영에서 직접 확인하실 수 있습니다.

## 5. 다음 일정

- 남은 것: 운영 속도 다시 재기, Leaderboard 탭, 선택 SQL `streak_backfill.sql`(12-20 문서 4장), Support 링크 위치 의견(12-22 문서 5장).
