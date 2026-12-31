# 12-31 작업 안내 (2026-12-31, Osang → Mookwon)

어제 문서 [SHARE_2026_12_30_MOOKWON_2.md](SHARE_2026_12_30_MOOKWON_2.md)에 이어지는 내용입니다.

**오늘은 develop에만 올렸고, 운영에는 아직 반영되지 않았습니다.** 새 패키지나 운영 DB SQL은 없습니다. pull만 하시면 됩니다.

| 커밋 | 내용 | 장 |
|---|---|---|
| `c45f34e` | 로그인 화면 사람 확인(Turnstile)을 이메일 로그인·가입 때만 실행, 사이트 예비 주소를 `stepiad.app`으로 | 1 |

**Mookwon 님 파일은 오늘 바뀐 곳이 없습니다.**

**Mookwon 님께 부탁드릴 일**은 4장에 모았습니다. 그중 **Cloudflare 구성원 초대**가 가장 급합니다.

## 0. 운영 배포 상태

- **Netlify 무료 크레딧을 이번 달(12/7~1/6) 다 썼습니다.** 그래서 12-30에 main에 올린 커밋(`f585e4c`, `b722c56`)도 운영에 반영되지 않았습니다. 지금 운영 사이트는 12-30 오전 버전입니다.
- 크레딧이 다시 생기는 **1월 7일 전에는 main에 올리지 말아 주세요.** 올려도 배포되지 않고, 혹시 크레딧이 남아 있으면 사이트가 멈출 수 있습니다.
- 1월 7일 이후 Osang이 develop 전체를 한 번에 배포합니다.

## 1. 로그인 화면 사람 확인(Turnstile) 변경 (`c45f34e`)

**왜 바꿨나**: Cloudflare Turnstile 화면에 "서버에서 토큰 확인(siteverify)을 하지 않는다"는 경고가 떴습니다.
- 로그인 화면을 열기만 해도 위젯이 토큰을 발급했습니다.
- 그런데 Google 버튼은 그 토큰을 기다리기만 하고 서버로 보내 확인하지 않았습니다.
- 이메일 로그인과 가입은 원래부터 서버에서 확인하고 있었습니다.

**바뀐 점** (`src/app/login/LoginClient.tsx`)
- Google·Facebook 버튼은 Turnstile을 기다리지 않고 바로 누를 수 있습니다.
- Turnstile은 **이메일 로그인·가입 버튼을 누를 때만** 실행됩니다. 평소에는 보이지 않고, Cloudflare가 클릭 확인을 요구할 때만 나타납니다.
- 버튼을 누를 때마다 새 토큰을 받아 서버로 보내므로, 배포 뒤에는 경고가 사라질 것입니다.

**사이트 예비 주소** (`src/lib/site.ts`): 환경 변수가 없을 때 쓰는 주소를 `https://stepiad.app`으로 바꿨습니다. 운영은 Netlify 환경 변수가 우선이라, 도메인을 연결하기 전까지는 지금 주소가 그대로 쓰입니다.

## 2. 새 도메인 `stepiad.app`

12-29에 Cloudflare에서 구매했습니다. **Mookwon 님의 새 Cloudflare 계정에 등록되어 있습니다.** Turnstile 등 기존 Cloudflare 설정은 회사 공용 계정(사이트 Contact 페이지에 있는 Gmail)에 있습니다.

| 항목 | 상태 |
|---|---|
| Cloudflare DNS: `stepiad.app` → Netlify, `www` → `mathcomm1.netlify.app` | 완료 |
| Turnstile 위젯에 `stepiad.app`, `www.stepiad.app` 추가 | 완료 |
| Google 로그인(MathCommProject) 원본·리디렉션 주소 추가 | Osang 진행 중 |
| Google Search Console 소유권 확인 | **대기**: DNS에 TXT 레코드를 넣어야 하는데, 도메인이 Mookwon 님 계정에 있어서 4장의 초대가 먼저 필요합니다 |
| Netlify에 도메인 연결, HTTPS, 환경 변수 | 1월 7일 이후 |

**아직 Netlify에는 도메인을 연결하지 않습니다.** 연결하는 순간 옛 주소로 들어온 사람이 새 주소로 넘어갑니다. 그런데 인증서가 나오기 전이나 로그인 설정이 바뀌기 전에는 사이트가 열리지 않거나 로그인이 실패할 수 있습니다. 지금은 배포로 고칠 수도 없어서, 1월 7일 배포와 함께 합니다.

**도메인을 회사 공용 계정으로 옮길지 정해야 합니다.**
- Cloudflare는 계정끼리 도메인을 옮기는 기능이 있습니다. 다만 **등록 후 10일이 지나야 해서 1월 9일쯤부터** 가능합니다.
- 옮기면 원래 계정의 DNS 설정이 지워지므로, 옮긴 계정에서 다시 넣어야 합니다.
- 옮긴다면 순서는 이렇습니다: 1/7 지금 주소로 먼저 배포 → 1/9 이후 도메인 옮기기 → DNS 다시 넣기 → Netlify 연결 → 한 번 더 배포.
- 옮기지 않아도 동작에는 문제가 없습니다. 다만 갱신 결제와 소유권이 Mookwon 님 계정에 남습니다.

## 3. 사이트 이름을 Stepiad로 바꿉니다

- 도메인에 맞춰 사이트 이름을 "Math Quest"에서 **Stepiad**로 바꾸기로 했습니다.
- 로고는 후보를 만드는 중이고, 의견은 Osang이 따로 여쭙겠습니다.
- 로고가 정해지면 Osang이 사이트 화면, 공유 이미지, favicon을 한 번에 바꿉니다.

**Mookwon 님 쪽(`olympiad/`)과 관련해서**
- **DB의 `problems.source` 값은 그대로 두는 게 좋겠습니다.**
  - 대상: `"MathQuest Ladders v0.1"`, `"MathQuest Ladders v2"`, `"MathQuest Ladders auto"`
  - 학생에게는 보이지 않는 내부 값입니다.
  - 그런데 코드가 이 글자를 열쇠처럼 씁니다.
    - 문제 코드의 출처 글자(`src/lib/problemCodes.ts`): 값 전체가 정확히 같아야 A·B·G가 붙습니다.
    - 사다리 가져오기·자동 생성(`import_ladders_v2.py`, `make_ladders.py`): 기존 문제를 `source`가 같은지로 찾아 고치거나 지웁니다.
    - 검증 스크립트(`scripts/verify/save.py`, `report.py`): 끝부분("Ladders v2" 등)으로 자체 문제를 구분합니다.
  - 바꾸면 이런 곳이 한꺼번에 어긋나고, 이미 DB에 있는 문제들의 값도 SQL로 고쳐야 합니다.
- 바꿔도 되는 곳은 AI 프롬프트 안의 "MathQuest"입니다(`olympiad/generate/extract_ideas.py`, `make_ladders.py`). 생성되는 문제 글에 사이트 이름이 들어가지 않는다면 그대로 두셔도 됩니다. 바꿀지는 Mookwon 님이 정해 주세요.
- 앞으로 새로 쓰는 문제 글이나 화면 문구에는 사이트 이름을 직접 쓰지 않거나, Stepiad로 써 주세요.

## 4. Mookwon 님께 부탁드릴 일

### 4-1. Cloudflare 구성원 초대 (가장 급함)

Osang이 `stepiad.app`의 DNS를 직접 설정할 수 있도록, Mookwon 님 Cloudflare 계정에 회사 공용 Gmail을 구성원으로 초대해 주세요. 비밀번호를 공유할 필요는 없습니다.

1. Cloudflare 로그인 → 계정 홈 → **Manage Account → Members**
2. **Invite** → 회사 공용 Gmail 주소(사이트 Contact 페이지의 주소) 입력
3. 권한은 **Super Administrator**, 범위는 모든 도메인
   - DNS만이라면 Administrator로 충분합니다.
   - 나중에 도메인을 옮기는 것까지 Osang이 하려면 Super Administrator가 필요할 수 있습니다.
4. 보내기 → Osang이 수락하면 끝입니다.

### 4-2. 1월 7일 전에는 main에 올리지 않기

0장 참고. develop에 올리는 것은 괜찮습니다.

### 4-3. 도메인 이동 (정해지면, 1월 9일 이후)

옮기기로 하면 Mookwon 님 계정에서 **Domain Registration → Manage domains → stepiad.app**을 열고, 다른 계정으로 옮기기를 골라 회사 공용 계정의 계정 ID를 넣어 주시면 됩니다. 그때 다시 안내하겠습니다.

### 4-4. 이름 변경 관련 결정

3장의 AI 프롬프트 속 "MathQuest"를 바꿀지 알려 주세요. `source` 값은 그대로 두는 것을 권합니다.

## 5. 앞으로 일정

| 시점 | 할 일 | 담당 |
|---|---|---|
| 지금 | Cloudflare 구성원 초대 | Mookwon |
| 초대 후 | Search Console TXT 추가·확인, Bing 등록 | Osang |
| 로고 결정 후 | 사이트 이름·로고·favicon·공유 이미지 교체 | Osang |
| 1월 7일 이후 | Netlify 크레딧 초기화 → develop 전체 운영 배포 | Osang |
| 1월 9일 이후 (옮긴다면) | 도메인을 회사 공용 계정으로 이동 → DNS 다시 넣기 | Mookwon·Osang |
| 도메인 연결 후 | Netlify 도메인·HTTPS·환경 변수 → 배포 → 로그인·공유 미리보기 확인, 사이트맵 제출 | Osang |
| 그 뒤 | Facebook 로그인을 새 도메인으로 설정 | Osang |
