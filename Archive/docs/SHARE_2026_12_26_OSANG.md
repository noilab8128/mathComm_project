# 12-26 작업 안내 (2026-12-26, Mookwon → Osang)

[SHARE_2026_12_25_MOOKWON.md](SHARE_2026_12_25_MOOKWON.md) 이후에 한 일입니다. 공개를 앞두고 사이트 전체를 점검했고, 그 결과로
**Osang 님 파일 여러 개를 고쳤습니다**(Mookwon 요청). SQL과 DB 변경은 없습니다. 6장은 Osang 님께 부탁드리는 것입니다.

| 변경 | 파일 | 운영(main) |
|---|---|---|
| 문제 창에서 대회 이름 태그 숨김 (`f958e84`) | `src/components/ProblemDialog.tsx` | **아직** (develop만) |
| 리더보드·커뮤니티에 실명 대신 닉네임 | `src/app/api/leaderboard/route.ts`, `src/lib/communityServer.ts` | **아직** |
| 개인정보처리방침·쿠키 정책을 실제와 맞춤 | `src/app/(info)/privacy/page.tsx`, `src/app/(info)/cookie-policy/page.tsx` | **아직** |
| "대회 문제를 가져왔다"로 읽히는 문구 수정 | `src/app/page.tsx`, `src/lib/site.ts`, `src/app/llms.txt/route.ts`, `src/app/opengraph-image.tsx` | **아직** |
| PayPal 링크 → `https://paypal.me/noilab8128` | `src/components/header.tsx`, `src/components/User_home_page.tsx` | **아직** |

`User_home_page.tsx`는 Windows 줄바꿈(CRLF)을 그대로 두고 링크 주소만 바꿨습니다. 타입 검사, `next build` 모두 통과했고,
로컬 production 서버(`next start`)에서 바뀐 페이지와 리더보드 응답을 직접 열어 확인했습니다. 바꾼 파일에서 새 lint 오류는 없습니다
(쿠키 정책의 기존 오류가 줄어서 27개 → 18개).

**공개 전에 develop을 main으로 배포해 주세요.** 위 변경은 모두 운영 사이트에 아직 없습니다.

## 1. 문제 창의 대회 이름 태그 (`f958e84`)

모든 문제는 자체 제작입니다(`problems.license` = "Original (NOI.LAB)", 243개 전부). 그런데 각 단계의 난이도 태그
(`AMC 8`, `AMC 10`, `AIME`, `MATHCOUNTS`, `Kangaroo`, `AIME / junior olympiad` 등)가 문제 창 분류 줄에 칩으로 보여서
학생에게는 "출처"로 읽혔습니다.

- `ProblemDialog.tsx`의 `LEVEL_TAG` 정규식으로 이 태그들만 화면에서 뺐습니다. 운영 DB 243문제의 태그로 확인: 난이도 태그만 빠지고
  주제 태그 93종은 그대로 보입니다.
- **태그는 DB에 그대로 둡니다.** 밤마다 도는 검사(`contest_label()`)와 리뷰 페이지(`contestLabel()`)가 단계 레벨을 정하는 데 씁니다.
- 공개 사다리 페이지와 Home은 원래 이 태그를 보여 주지 않습니다. "Beyond the ladder"의 실제 대회 문제 이름은 출처 표기라 그대로입니다.

## 2. 실명 대신 닉네임

점검 때 `/api/leaderboard`(로그인 없이 누구나 열람)가 닉네임이 없는 사용자의 **Google 실명**을 보여 주고 있었습니다
(사용자 5명 중 닉네임이 있는 건 PointTester뿐이라, Mookwon 님과 Osang 님 실명이 공개 리더보드에 나옴).

- `leaderboard/route.ts`: 닉네임만 씁니다. 없으면 "Anonymous Mathlete". `name` 열은 더 이상 읽지 않습니다.
- `communityServer.ts`의 `authors()`: 닉네임, 없으면 "Member". 글 작성자, 댓글, 답글 대상, 알림이 모두 이 함수를 씁니다.
  프로필 사진(`image`)은 그대로 보입니다.
- 관리자 화면(`admin/users`, 리뷰어 이름)은 관리자만 보므로 그대로 두었습니다.
- **Osang 님도 Settings에서 닉네임을 정해 주세요.** 지금은 "Anonymous Mathlete" / "Member"로 나옵니다.

## 3. 개인정보처리방침·쿠키 정책

코드에서 실제 데이터 흐름을 확인하고 그에 맞게 고쳤습니다. 날짜는 둘 다 "Last Updated: December 26, 2026"(기존 TODO 자리).

**개인정보처리방침**
- 웹 호스팅 "Vercel" → **Netlify**.
- 수탁 업체 목록: Netlify, Supabase(DB·업로드 사진), **OpenAI**(서술형 풀이 채점: 문제와 풀이 글만 보내고 이름·이메일은 안 보냄,
  `grade-solution/route.ts`에서 확인), Cloudflare Turnstile, Google 로그인, jsDelivr(MathJax).
- 수집 정보를 실제대로: 비밀번호는 bcrypt 해시만 저장, Google 로그인 시 이름·이메일·사진, 선택 프로필(성별·국가·언어), 온보딩 답,
  제출한 답과 풀이, 커뮤니티 글·사진, 브라우저 local storage의 풀이 초안.
- "What other people can see" 추가: 리더보드(닉네임 또는 Anonymous Mathlete), 커뮤니티(닉네임 또는 Member, 프로필 사진).
- 데이터 사본·계정 삭제: 계정 이메일로 연락(사이트에 삭제 버튼은 아직 없음).
- **13세 미만**: 원래 문구는 "verifiable parental consent"(부모 동의를 확인한다)를 약속했지만 가입 과정에 나이 확인이 없습니다.
  "13세 이상 대상, 13세 미만은 부모·보호자가 계정을 만들거나 동의하고 함께할 때만, 부모 요청 시 삭제"로 바꿨습니다.
  미국 LLC + 어린 학생 대상이라 COPPA 관련이 있을 수 있어서, 공개 전에 전문가 확인을 권했습니다(6장).

**쿠키 정책**
- 없는 것을 설명하던 부분을 지웠습니다: 분석·마케팅·타기팅 쿠키, "Cookie Consent Manager".
- 실제 쿠키만 설명: next-auth 로그인 쿠키(session, csrf, callback-url; "Keep me signed in"에 따라 기간 다름),
  Cloudflare Turnstile, Google 로그인. local storage(풀이 초안, Statistics 분야 선택).
- 나중에 분석 도구나 광고를 넣으면 이 두 문서를 같이 고쳐야 합니다.

## 4. "대회 문제" 문구

같은 첫 화면에 "Original problems, written in-house"와 "turns competition problems into ladders"가 함께 있어서 서로 맞지 않았습니다.

| 위치 | 전 | 후 |
|---|---|---|
| `page.tsx` 첫 화면 소개 | turns competition problems into ladders | writes original competition-style problems as ladders |
| `page.tsx` 예시 카드 | Challenge · AIME, Step 5 · AMC 10 … | 대회 이름 없음(옆의 난이도 배지만). `LADDER.steps`의 `level` 필드 삭제 |
| `page.tsx` 설명 3단계 | an AIME or olympiad-style problem … the real contest problems | an olympiad-style Challenge … real contest problems that use the idea |
| `site.ts` `SITE_DESCRIPTION` (검색 결과, llms.txt 첫 줄) | Competition math problems turned into ladders … | Original competition-style math problems in ladders … |
| `llms.txt` | the real contest problems … behind the idea | real contest problems that use the same idea |
| `opengraph-image.tsx` | AIME / AMC 10 / MATHCOUNTS / Kangaroo | Hard / Medium / Medium / Easy |

"Competition mathematics, step by step"(첫 화면, /ladders)는 출처가 아니라 분야라서 그대로 두었습니다.

## 5. 공개 전 점검 결과

**통과**
- `next build`(develop) 성공.
- 로그인 없이 운영 사이트의 API 54개를 GET·POST로 호출: 관리자·채점·사용자 API는 모두 401/403. 공개는 `/api/categories`,
  `/api/problems`(목록만, 답 없음), `/api/leaderboard`, `/api/preview`뿐.
- anon key로 Supabase 전 테이블 조회: 답(`solutions`), 힌트, 사용자, 제출, 검토 테이블은 0행 또는 42501.
- 사이트 JS 번들 20개와 git 기록에 비밀키 없음. 보안 헤더(HSTS, CSP, X-Frame-Options 등) 정상.
- 사이트맵 63개 주소 모두 200. robots.txt 정상.
- 문제 데이터 243개(사다리 49개): 모두 답·풀이·힌트 있음, 본문·풀이·힌트·해설에 대회 이름 없음, 제목 중복·한글·`$` 짝 오류 없음,
  `ladder_slug` 빈 것 없음.
- Verify problems / Verify problems (AI): 최근 3일 모두 성공.

**남은 것** (6장에서 부탁)
- `npm audit --omit=dev`: `@auth/core` critical(로그인에 쓰는 `@auth/supabase-adapter`를 통해), `lodash`·`es-toolkit` high 등.
  `npm audit fix`(force 없이)로 대부분 해결됨.
- 첫 화면과 `/login` 첫 응답이 약 6초(다른 페이지 0.4초).
- Partners("Coming Soon"), Careers("채용 계획 없음") 페이지가 사이트맵과 푸터에 있음.
- `/api/preview`: 로그인 없이 쓸 수 있고 글자 수 제한 없음(위험 낮음).
- 쓰이지 않는 파일: `src/components/Leaderboard.tsx`(가짜 이름 "Alex Chen" 등), `src/components/MainPage.tsx`. `nodemailer`는
  package.json에만 있고 코드에서 안 씀.
- 문의·"Data Protection Officer" 이메일이 gmail, 사이트 주소가 `mathcomm1.netlify.app`(도메인 구입 후 바뀔 예정).

**Mookwon 쪽에서 할 것**: PointTester 점수 초기화(아직 980 XP로 리더보드 1위), 236문제가 사람 검토 없이 전환 규칙으로 공개 중인 것을
그대로 둘지 결정, AU4 풀이의 "C is odd" 정리, 13세 미만 문제 전문가 확인.

## 6. Osang 님께 부탁

1. **develop → main 배포.** 위 변경이 모두 운영에 들어가야 합니다.
2. 위 파일들을 확인해 주세요. 특히 `communityServer.ts`(실명 → "Member"), `page.tsx` 예시 카드.
3. `npm audit fix` 적용 후 로그인(이메일, Google)을 한 번 테스트해 주세요.
4. 가입 화면에 나이 확인을 넣을지(예: "13세 이상이거나 부모·보호자가 동의했습니다" 체크박스) 같이 정해요.
   개인정보처리방침 6장 문구와 맞춰야 합니다.
5. Partners·Careers 페이지를 공개 전에 숨길지, 첫 화면·로그인 6초를 줄일 수 있는지 봐 주세요.
6. Settings에서 닉네임을 정해 주세요.
