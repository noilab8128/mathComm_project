# 문제 검증 관련 작업 안내 (2026-12-02, Osang → Mookwon)

11-20에 올려 주신 작업은 pull 받았습니다. 오늘 한 일 중 Mookwon 님과 관련 있는 것만 정리했습니다.
오늘 변경은 모두 운영(main, `3bb1a0f`)에 반영되었습니다...

## 1. 부탁

**`develop`을 pull해 주세요.** Mookwon 님 파일 `olympiad/ladders/LADDERS_v0.1.md`를 고쳤습니다(2장).
pull하기 전에 예전 파일로 import나 수정 도구를 실행하면 옛 문장이 되돌아갈 수 있습니다.

## 2. Reverse and Add 문장 수정 (Step 3, Challenge)

AI 검사가 Challenge 답을 **213**으로 냈습니다(DB 정답 233).
"become a palindrome after exactly one step"이 **원래 회문이 아니었던 수만** 세라는 뜻으로도 읽혔기 때문입니다.
우리 정답은 121처럼 원래 회문인 수도 세므로(213 + 20 = 233, Step 3은 49 + 4 = 53) 문장에 그 점을 밝혔습니다.

| 문제 | 새 질문 |
|---|---|
| Step 3 (53) | For how many two-digit numbers n is n plus its reverse a palindrome? Count n even if n itself is a palindrome, such as 22. |
| Challenge (233) | For how many three-digit numbers n is n plus its reverse a palindrome? Count n even if n itself is a palindrome, such as 121. (The reverse of 120 is 21.) |

- **정답은 그대로**입니다.
- 운영 DB는 `supabase/sql/reverse_and_add_wording_2026_12.sql`로 질문 문장만 바꿨습니다.
  (v0.1 사다리는 `patch_live_text.py`가 읽지 못해서 SQL을 썼습니다.)
- 수정 뒤 AI 검사를 다시 돌렸고 두 문제 모두 정답과 일치했습니다.

## 3. 힌트 검사

- 검사 프로그램이 `problem_hints` 테이블을 읽지 못해 **힌트에 정답이 있는지 검사가 그동안 빠져 있었습니다.** 고쳤고, 힌트 524개를 검사합니다.
- 처음 나온 경고 2건(Divisors That Leave 1 Step 3, Equal Divisor Counts Step 1)은 우연히 같은 숫자였습니다. **힌트는 고칠 필요 없습니다.**
- 앞으로 힌트를 쓰실 때 규칙:

| 경우 | 결과 |
|---|---|
| 정답 숫자가 힌트에 있음 | 경고 |
| 정답 숫자가 문제 본문에도 이미 있음 | 검사하지 않음 |
| `Example:` 힌트에만 있음 | 참고만 (경고 아님) |

(정답이 두 글자 이상일 때만 검사합니다.)

## 4. 그 밖에

- 올려 주신 **채점 오류 메시지 표시**(문제 창)가 운영에 반영되었습니다.
- 자동 검사 두 개는 제가 오늘 오전에 잠시 껐다가 다시 켰습니다. 오늘 새벽 검사만 빠졌고, 지금은 둘 다 ON입니다.
- 검사가 꺼진 상태에서 **Run automatic check**를 누르면 "꺼져 있으니 스위치를 켜 달라"는 안내가 나옵니다(전에는 토큰 오류처럼 보였습니다).

## 5. 현재 검사 결과

- 정규 검사: 238개 **통과 238 / 경고 0 / 실패 0**
- AI 검사에서 나온 경고(Reverse and Add)는 문장 수정 후 해소되었습니다.
