# 강의실 대여 사이트

인천대학교 정보통신공학과 강의실을 웹에서 빌리고 관리하는 서비스.

지금은 강의실을 빌리려면 학과 사무실에 직접 와야 하고, 종이 달력을 보고 가능한지 판단한다. 이걸 사이트 하나로 바꾼다. 문을 여는 일은 지금처럼 학과 사무실에서 한다.

> 이 문서는 개발자와 AI 개발 도구가 함께 읽는 기준 문서다. 화면은 `docs/screens`, DB는 `supabase`를 따른다. 서로 다르면 짐작하지 말고 확인한다.

## 사용자

| 구분 | 기기 | 하는 일 |
|---|---|---|
| 신청자 (학생, 대학원생, 교수) | 모바일, QR로 접속 | 현황 확인, 신청, 수정, 취소 |
| 관리자 (조교, 근로학생) | 학과 사무실 PC | 승인, 거절, 직접 등록, 시간표 관리 |

## 기술

| 구분 | 선택 |
|---|---|
| 화면 | React 19, Vite, JavaScript (TypeScript 아님) |
| 라우팅, 스타일, 아이콘 | react-router-dom 6, CSS Modules, lucide-react |
| DB, 로그인, 권한 | Supabase (PostgreSQL, Auth, RLS) |
| 로그인 | 카카오. Google은 나중에 추가 |
| 배포 | Cloudflare |

별도의 백엔드 서버는 만들지 않는다. 나중에 정보바다(React, Spring Boot, PostgreSQL)와 합칠 수 있어서 화면 기술과 DB 이름 규칙을 맞췄다.

## 화면

화면 속 강의실 번호(301~304호), 이름, 과목은 예시다. 실제 데이터는 `supabase/seed.sql`에 있다. 흑백 와이어프레임이므로 색과 세부 스타일은 개발하면서 정한다.

### 신청자 (모바일)

| | 화면 | 핵심 |
|---|---|---|
| U1 | [강의실 현황](docs/screens/u1-room-status.png) | 첫 화면. 지금 수업 중, 대여 중, 사용 가능 표시. 로그인 없이 본다 |
| U2 | [강의실 시간표](docs/screens/u2-room-timetable.png) | 09~22시에서 빈 시간 선택. 로그인 없이 본다 |
| U3 | [로그인](docs/screens/u3-login.png) | 신청하기나 내 신청을 누를 때만 나온다. 로그인 후 고른 시간이 유지된다 |
| U4 | [신청서](docs/screens/u4-request-form.png) | 이름, 소속, 연락처는 다음 신청 때 자동으로 채운다. 개인정보 동의 필수 |
| U5 | [내 신청](docs/screens/u5-my-requests.png) | 결과와 거절 사유 확인. 승인 전에는 수정과 취소, 승인 후에는 취소만 |

흐름: U1 → U2 → U3 → U4 → U5

### 관리자 (데스크톱)

| | 화면 | 핵심 |
|---|---|---|
| A0 | [달력](docs/screens/a0-calendar.png) | 첫 화면. 학과 종이 달력과 같은 월간 보기. 수업은 빼고 예약만 `강의실 시간 이름`으로 표시 |
| A0-1 | [하루 시간표](docs/screens/a0-1-day-timetable.png) | 달력에서 날짜를 누르면 열린다. 강의실별 수업과 예약, 이 날의 예약 목록 |
| A1 | [신청 관리](docs/screens/a1-requests.png) | 신청 내용과 겹치는 일정을 보고 승인 또는 거절. [처리 후](docs/screens/a1-2-after-process.png) 다음 신청을 보여준다 |
| A2 | [거절 사유](docs/screens/a2-reject-reason.png) | 사유는 필수. 신청자에게 그대로 보인다 |
| A3 | [직접 등록](docs/screens/a3-manual-booking.png) | 전화, 방문 신청을 바로 승인 상태로 등록. 매주 반복 가능 |
| A4 | [시간표 업로드](docs/screens/a4-timetable-upload.png) | 개강 때 엑셀을 올리고 미리보기에서 확인한 뒤 적용 |
| A5 | [일정 수정](docs/screens/a5-edit-class.png) | 휴강, 보강, 시간이나 강의실 변경 |

흐름: A0 → A0-1 → A1, A3, A5. 달력의 승인 대기 예약과 "승인 대기 N건" 버튼은 A1로 바로 간다.

아직 화면이 없는 기능: 승인된 예약을 관리자가 취소하기, 매주 반복 예약 한 번에 취소하기. DB 함수는 있다.

## 규칙

`임시`는 학과 사무실에 확인하기 전이라 바뀔 수 있다.

- 평일 09시부터 22시까지, 30분 단위로 신청한다.
- 30일 뒤까지 신청할 수 있고, 승인 대기는 한 사람당 5건까지다. `임시`
- 먼저 신청한 사람이 그 시간을 잡는다. 승인 대기 중인 시간도 다른 사람이 신청할 수 없다. `임시`
- 사용 시작까지 승인이 없으면 만료로 보여준다. `임시`
- 승인된 예약은 신청자가 수정할 수 없다. 취소하고 다시 신청한다.
- 관리자는 승인한 예약도 사유를 적고 취소할 수 있다. `임시`
- 매주 반복 등록은 관리자만 하고, 최대 6개월이다. 겹치는 날은 건너뛰고 알려준다. `임시`
- 다른 사람에게는 예약된 시간만 보인다. 이름과 연락처는 본인과 관리자만 본다.
- 알림 메일이나 카카오톡은 보내지 않는다. 결과는 내 신청에서, 새 신청은 관리자 화면에서 확인한다.
- 학기가 끝나면 지난 예약의 개인정보를 지운다. `임시`

## DB

[`supabase/migrations/20261231000000_init.sql`](supabase/migrations/20261231000000_init.sql)이 기준이다. 중복 예약, 수업과 겹침, 권한은 DB가 막는다. 화면 검사는 안내용이다.

| 테이블 | 내용 |
|---|---|
| `app_user` | 이름, 소속, 연락처, 역할(`USER`, `ADMIN`). 첫 로그인 때 자동 생성 |
| `classroom` | 강의실 번호, 정원, 대여 가능 여부 |
| `academic_term` | 학기 기간. 이 기간에만 수업이 적용된다 |
| `class_schedule` | 매주 반복되는 수업. `day_of_week`는 1이 월요일 |
| `class_exception` | 휴강 `CANCELED`, 보강 `MAKEUP`. 하루만 옮기는 수업은 휴강 1건과 보강 1건 |
| `reservation` | 예약. 상태는 `PENDING`, `APPROVED`, `REJECTED`, `CANCELED` |

예약 조회는 `reservation_view`를 쓴다. `display_status`에 만료(`EXPIRED`)까지 들어 있다.

예약은 테이블을 직접 바꿀 수 없다. 아래 함수를 `supabase.rpc()`로 부른다. 오류 메시지는 한국어라 화면에 그대로 보여줘도 된다.

| 함수 | 누가 | 하는 일 |
|---|---|---|
| `get_timetable` | 누구나 | 특정 날짜의 수업과 예약 시간. 신청자 정보는 없다 |
| `create_reservation` | 로그인 | 신청 |
| `update_my_reservation` | 로그인 | 승인 전 내 신청 수정 |
| `cancel_my_reservation` | 로그인 | 내 신청 취소 |
| `approve_reservation` | 관리자 | 승인 |
| `reject_reservation` | 관리자 | 승인 대기는 거절, 승인된 예약은 취소 |
| `admin_create_reservation` | 관리자 | 직접 등록 |
| `admin_create_weekly_reservation` | 관리자 | 매주 반복 등록 |
| `cancel_repeat` | 관리자 | 반복 예약을 특정 날짜부터 모두 취소 |
| `purge_personal_info` | 관리자 | 지난 예약의 개인정보 삭제 |

강의실, 학기, 수업, 휴강과 보강은 관리자가 테이블에 직접 쓴다. RLS로 관리자만 가능하다.

[`supabase/seed.sql`](supabase/seed.sql)은 개발용 데이터다. 2026-2학기 시간표(강의실 17곳, 일정 107개)이고, 강의실 정원과 대여 가능 여부, 일부 일정은 임의로 정했다. 방학에도 수업이 보이도록 종료일을 2027-02-28로 늘려 뒀다. 오픈 전에 실제 데이터로 바꾼다.

## 시작하기

1. Supabase에서 새 프로젝트를 만든다. 정보바다 프로젝트를 쓰지 않는다.
2. SQL Editor에서 `init.sql`, `seed.sql`을 순서대로 한 번씩 실행한다.
3. 카카오 디벨로퍼스에서 앱을 만들고 비즈 앱으로 전환한 뒤, Supabase Auth에 카카오를 연결한다.
4. 화면 프로젝트의 `.env`에 아래 값을 넣는다.

   ```
   VITE_SUPABASE_URL=
   VITE_SUPABASE_PUBLISHABLE_KEY=
   ```

5. 사이트에 한 번 로그인한 뒤, SQL Editor에서 관리자를 지정한다.

   ```sql
   update public.app_user set role = 'ADMIN'
   where auth_user_id = (select id from auth.users where email = '관리자 이메일');
   ```

## 개발 규칙

- Supabase 호출은 `src/api`에만 둔다. 나중에 Spring API로 바꿀 때 이 폴더만 고친다.
- 불러오는 중, 실패, 결과 없음 상태를 모두 보여준다.
- 날짜와 시간은 한국 시간(Asia/Seoul) 기준이다.
- `.env`는 커밋하지 않는다. Supabase의 secret(service_role) 키는 화면 코드에 절대 넣지 않는다.
- 이름, 연락처를 콘솔에 출력하지 않는다.
- DB를 바꿀 때는 `init.sql`을 고치지 말고 `supabase/migrations`에 새 파일을 추가한다.
- 정해지지 않은 기능을 예상해서 만들지 않는다.

## 만드는 순서

1. 프로젝트 기본 틀, U1 강의실 현황, U2 강의실 시간표
2. 카카오 로그인, U4 신청서, U5 내 신청
3. A0 달력, A0-1 하루 시간표, A1 신청 관리, A2 거절 사유
4. A3 직접 등록, A5 일정 수정
5. A4 시간표 업로드
