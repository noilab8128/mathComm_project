# 12-27 작업 안내 (2026-12-27, Mookwon → Osang)

[SHARE_2026_12_26_OSANG.md](SHARE_2026_12_26_OSANG.md)(`4b4a470`) 이후에 한 일입니다. 12-26 문서 6장 4번에서 같이 정하자고 한
**가입 나이 확인을 넣었고**, 헤더에 **Donate 버튼**을 만들었습니다. 이번에도 Osang 님 파일을 여러 개 고쳤습니다(Mookwon 요청).
SQL은 없습니다(기존 `next_auth.users.country` 열을 씀). 운영 DB의 데이터만 조금 바꿨습니다(3장).

| 변경 | 파일 | 운영(main) |
|---|---|---|
| 가입 나이 확인: 13세, 한국 14세 미만은 가입 불가 | 새 파일 `src/lib/ageGate.ts`, `src/lib/ageGateServer.ts`, `src/components/AgeFields.tsx`, `src/app/api/user/age-check/route.ts`. 수정 `src/app/api/auth/register/route.ts`, `src/app/api/user/profile/route.ts`, `src/app/login/LoginClient.tsx`, `src/app/onboarding/page.tsx` | **아직** |
| 개인정보처리방침·이용약관에 나이 기준 | `src/app/(info)/privacy/page.tsx`, `src/app/(info)/terms/page.tsx` | **아직** |
| 헤더 알림 옆 Donate 버튼, PayPal 주소를 한 곳에 | `src/components/header.tsx`, `src/lib/site.ts`(`DONATE_URL`), `src/components/User_home_page.tsx` | **아직** |

12-26 변경(`f958e84`, `4b4a470`)과 함께 **develop → main 배포를 부탁드립니다.**

## 1. 가입 나이 확인

**왜**: 미국 COPPA(13세 미만은 부모의 확인된 동의 필요), 한국 개인정보보호법(14세 미만은 법정대리인 동의 필요). Math Quest는
부모 동의를 받는 기능이 없으므로, 기준 나이 미만은 가입을 받지 않기로 했습니다(A안).

**동작**
- **이메일 가입**: 가입 폼에 생년월일(월/일/년)과 "Where do you live?"(국가) 추가. `/api/auth/register`가 Turnstile·DB보다 **먼저**
  확인해서, 미만이면 403 `{ underAge: true }`를 돌려주고 아무것도 저장하지 않습니다.
- **Google 가입**: NextAuth가 계정을 먼저 만들기 때문에, 온보딩 첫 화면("A little about you")에서 묻습니다.
  미만이면 `/api/user/age-check`가 **방금 만든 계정을 삭제**하고(accounts, sessions는 ON DELETE CASCADE), 화면은
  `signOut({ callbackUrl: "/login?mode=signup" })`으로 나가서 안내 화면을 보여 줍니다.
- **온보딩 완료 시 서버에서 한 번 더**: `PUT /api/user/profile`에 `is_onboarded: true`가 오면, 나이 확인 대상 계정은 `birthDate`, `country`가
  통과해야 저장됩니다(API를 직접 불러 건너뛰는 것 방지).
- **생년월일은 저장하지 않습니다.** 국가만 `users.country`에 저장(Settings의 국가 칸과 같은 값: US, KR, JP, GB, CA, AU, Other).
- **다시 시도 막기**: 미만으로 막히면 `mq_age_block=1` 쿠키(하루, HttpOnly 아님: 화면이 바로 안내하려고)를 걸고, 가입 API·온보딩
  API가 이 쿠키를 보면 날짜와 상관없이 거절합니다.
- 질문은 중립적으로: 기본 날짜 없음, 화면에 기준 나이를 미리 쓰지 않음(막힌 뒤의 안내에만 씀).

**안전장치** (`ageGateState()`): 나이 확인 대상은 "온보딩 전 + 비밀번호 없음(Google로 만든 계정) + `user_roles`에 역할 없음"인
계정뿐입니다. **관리자·리뷰어, 비밀번호 계정, 온보딩을 마친 계정은 묻지도 않고 지워지지도 않습니다.** 기존 사용자 5명은 영향 없음
(Mookwon, PointTester, 리뷰어 계정으로 `needed: false` 확인). 관리자가 "Reset Onboarding"을 눌러도 역할이 있어서 안 물어봅니다.

**테스트** (로컬 `next start` + 운영 DB)
- `ageGate.ts` 경계값 19개: 13번째 생일 당일 통과·전날 막힘, 한국 13세 막힘·14번째 생일 통과, 2월 31일·미래 날짜·국가 없음 거절 등.
- 가입 API: 미국 12세·한국 13세 403 + 쿠키, 쿠키가 있으면 성인도 403, 성인은 나이를 통과해 Turnstile 단계까지(테스트 이메일로 만든 계정 0개).
- Google 경로: 비밀번호 없는 임시 계정(`@example.com`)을 DB에 넣고 JWT를 만들어 시험. 성인 통과 + 국가 저장, 나이 없이 온보딩 완료 거부,
  미만이면 계정·accounts·sessions 삭제 확인. 화면(가입 폼, 막힘 화면, 온보딩 나이 화면)도 브라우저로 확인.
- 임시 계정 3개(`agegate-temp…`, `agegate-temp2…`, `header-temp…@example.com`)는 테스트 중 모두 지웠고 남은 것 없음을 확인했습니다.

**확인 부탁**
- 배포 후 **새 Google 계정**으로 한 번 가입해 보세요(성인 날짜). 온보딩 첫 화면에 나이 질문 → 통과 → 기존 3단계로 이어져야 합니다.
  로컬에서는 진짜 Google 로그인으로는 못 해 봤습니다.
- 막힘 후 로그아웃 주소는 `NEXTAUTH_URL` 기준입니다(로컬에서는 3000번 포트로 갔음). 운영에서는 사이트 주소라 문제없을 것입니다.
- 본인이 입력한 날짜를 믿는 방식이라 거짓 입력까지 막지는 못합니다(대부분의 사이트와 같음). 변호사 확인 때 이 구조를 같이 보일 예정입니다.

## 2. Donate 버튼

- 헤더 오른쪽, 알림 종 왼쪽에 분홍색 "♥ Donate" 버튼(새 탭으로 PayPal). 380px보다 좁은 화면에서는 하트만 보입니다.
  12-22에 Osang 님이 헤더의 Support를 ☰ 메뉴로 옮기셨는데, 후원을 받기 쉽게 다시 헤더에 두기로 했습니다(Mookwon 결정).
  ☰ 메뉴의 "Support Math Quest"도 그대로 둡니다.
- PayPal 주소는 `src/lib/site.ts`의 `DONATE_URL` 하나로 모았습니다. 헤더 버튼, ☰ 메뉴, Home의 "Donate via PayPal" 카드가 모두 이 값을 씁니다.
  `User_home_page.tsx`는 CRLF를 그대로 두었습니다.
- 헤더(`header.tsx`)는 로그인한 화면에만 쓰이므로 버튼도 로그인한 사람에게만 보입니다. 공개 첫 화면(LandingHeader)에는 넣지 않았습니다.

## 3. 운영 DB에서 바꾼 데이터 (SQL 없음)

- **PointTester 점수 초기화**: `user_stats`(XP·RP·레벨·티어·streak·solved·attempted)를 0 / Level 1 / Bronze III로,
  `user_category_stats` 4행의 RP를 0으로. **풀이 기록(제출 43, 활동 36, 시작 27)은 Mookwon 결정으로 지우지 않았습니다.**
  그래서 공개 문제 목록의 "solved by 1"과 첫 풀이 보너스 계산에는 PointTester가 아직 한 명으로 들어갑니다.
- **Mookwon 계정 닉네임 = "Fermat"**. 리더보드에 바로 반영됨.

## 4. Osang 님께 부탁

1. develop → main 배포 (12-26 + 12-27).
2. 배포 후 새 Google 계정으로 가입 테스트(1장).
3. 헤더 Donate 버튼 위치·색이 괜찮은지 봐 주세요.
4. 12-26 문서의 나머지 부탁(`npm audit fix`, Partners·Careers, 첫 화면 6초, 닉네임 정하기)도 그대로입니다.
