<p align="center">
  <img src="docs/cover.jpg" alt="강의실 대여 사이트의 강의실 현황, 시간 선택, 관리자 달력 화면">
</p>

<h1 align="center">강의실 대여</h1>

<p align="center">
  인천대학교 정보통신공학과 강의실을 폰으로 빌리고, 학과 사무실에서 한 화면으로 관리하는 웹 서비스
</p>

<p align="center">
  <img src="https://img.shields.io/badge/React_19-2b2466?logo=react&logoColor=white" alt="React 19">
  <img src="https://img.shields.io/badge/Vite-2b2466?logo=vite&logoColor=white" alt="Vite">
  <img src="https://img.shields.io/badge/Supabase-2b2466?logo=supabase&logoColor=white" alt="Supabase">
  <img src="https://img.shields.io/badge/PostgreSQL-2b2466?logo=postgresql&logoColor=white" alt="PostgreSQL">
  <img src="https://img.shields.io/badge/Vercel-2b2466?logo=vercel&logoColor=white" alt="Vercel">
</p>

<p align="center">
  <a href="https://classroom-rental.vercel.app"><b>사이트 열기</b></a>
  &nbsp;·&nbsp;
  <a href="docs/DEVELOPMENT.md">개발 문서</a>
</p>

> 개인이 만든 프로토타입입니다. 학과의 공식 서비스가 아니며, 신청해도 실제로 강의실이 예약되지 않습니다.

## 왜 만들었나

강의실을 빌리려면 학과 사무실에 직접 가야 합니다. 사무실에서는 종이 달력과 수업 시간표를 보며 비어 있는지 확인합니다.

| | 지금 | 강의실 대여 |
|---|---|---|
| 빈 강의실 확인 | 사무실에 가서 물어본다 | 로그인 없이 폰으로 본다 |
| 신청 | 방문해서 말한다 | 빈 시간을 눌러 신청한다 |
| 겹치는지 확인 | 사람이 달력을 보고 판단한다 | DB가 자동으로 막는다 |
| 결과 확인 | 사무실에 다시 물어본다 | 내 신청에서 결과와 사유를 본다 |

## 화면

### 신청자 (모바일)

| 강의실 현황 | 시간 선택 | 신청서 | 내 신청 |
|:---:|:---:|:---:|:---:|
| <img src="docs/screens/u1-room-status.png" width="200" alt="강의실별 사용 상태와 하루 일정 막대"> | <img src="docs/screens/u2-1-time-select.png" width="200" alt="30분 단위로 시작과 종료를 고르는 창"> | <img src="docs/screens/u4-request-form.png" width="200" alt="이름, 소속, 연락처, 용도를 적는 신청서"> | <img src="docs/screens/u5-my-requests.png" width="200" alt="승인 대기, 승인, 거절된 신청 목록"> |
| 지금 비어 있는 곳을 바로 확인 | 다음 일정 전까지만 선택 | 이름과 연락처는 다음부터 자동 입력 | 결과와 거절 사유 확인 |

### 관리자 (데스크톱)

| 예약 달력 | 하루 시간표 |
|:---:|:---:|
| <img src="docs/screens/a0-calendar.png" alt="월간 예약 달력"> | <img src="docs/screens/a0-1-day-timetable.png" alt="강의실별 하루 시간표"> |
| 사무실 종이 달력과 같은 월간 보기 | 빈 칸을 누르면 바로 등록 |
| **신청 관리** | **시간표 업로드** |
| <img src="docs/screens/a1-requests.png" alt="신청 목록과 상세 내용"> | <img src="docs/screens/a4-timetable-upload.png" alt="엑셀 시간표 미리보기"> |
| 겹치는 일정을 보면서 승인하거나 거절 | 엑셀을 올리고 미리 본 뒤 적용 |

<sub>디자인 화면이며, 이름과 강의실 번호는 예시입니다.</sub>

## 주요 기능

**신청자**
- 강의실별 현황과 하루 시간표 (로그인 없이 볼 수 있음)
- 카카오 로그인, 30분 단위 시간 선택과 신청
- 승인 전에는 수정과 취소, 승인 후에는 취소

**관리자**
- 신청 승인과 거절, 전화나 방문으로 받은 예약 직접 등록
- 매주 반복 예약, 휴강과 보강, 수업 시간과 강의실 변경
- 학교 종합강의시간표 엑셀을 그대로 올려 학기 시간표 만들기

## 구조

```mermaid
flowchart LR
  S["신청자<br/>모바일"] --> W["React 화면<br/>Vercel"]
  A["관리자<br/>PC"] --> W
  W -->|로그인| K["카카오<br/>Supabase Auth"]
  W -->|조회, 함수 호출| P[("PostgreSQL<br/>Supabase")]
  K --> P
```

비용 없이 운영할 수 있게 별도의 백엔드 서버를 두지 않았습니다. 대신 예약 규칙과 권한을 PostgreSQL 안에 넣어, 화면을 거치지 않고 요청을 보내도 같은 규칙이 적용됩니다.

## 신경 쓴 점

### 1. 같은 시간은 DB가 막는다

두 사람이 동시에 신청하면 화면에서 확인하는 것만으로는 중복 예약을 막을 수 없습니다. 그래서 시간이 겹치는 예약은 저장되지 않도록 제약 조건을 걸었습니다.

```sql
constraint reservation_no_overlap exclude using gist (
  classroom_id with =,
  tsrange(use_date + start_time, use_date + end_time) with &&
) where (status in ('PENDING', 'APPROVED'))
```

수업은 매주 반복되고 휴강과 보강이 있어서 이 제약 조건만으로는 비교할 수 없습니다. 수업과 겹치는지는 트리거로 확인하고, 신청을 확인하는 동안에는 그 강의실과 날짜를 잠급니다.

### 2. 다른 사람의 정보는 보이지 않는다

모든 테이블에 RLS를 적용했습니다. 예약은 테이블을 직접 고칠 수 없고 `create_reservation`, `approve_reservation` 같은 DB 함수로만 바뀝니다. 다른 사람의 예약은 시간만 보이고, 이름과 연락처는 본인과 관리자만 볼 수 있습니다.

### 3. 엑셀을 잘못 올려도 시간표가 망가지지 않는다

학교가 배포하는 시간표는 전교 수업이 담긴 2,400여 줄짜리 엑셀입니다. 여기서 우리 강의실 수업만 골라 씁니다.

- 적용하기 전에 추가되고 지워지는 수업을 먼저 보여줍니다.
- 바뀐 수업만 고치고, 관리자가 직접 넣은 수업은 건드리지 않습니다.
- 하나라도 겹치면 전부 취소하고 원래 시간표를 유지합니다.

실제 2026학년도 2학기 파일로 시험해 우리 강의실 수업 117개를 골라냈고, 파일에 없는 대학원 수업 13개도 그대로 남는 것을 확인했습니다.

### 4. 색의 뜻은 하나씩만

일정에서 회색은 수업, 연보라는 예약, 점선은 승인 대기입니다. 신청자와 관리자 화면에서 같은 뜻으로 쓰고, 색만으로 구분하지 않도록 글자나 범례를 함께 두었습니다.

## 기술

| 구분 | 사용한 것 |
|---|---|
| 화면 | React 19, Vite, JavaScript, React Router, CSS Modules |
| 데이터 | Supabase (PostgreSQL, Auth, RLS) |
| 로그인 | 카카오 |
| 배포 | Vercel |
| 디자인 | Figma |

## 실행하기

Node.js와 Supabase 프로젝트가 필요합니다. DB와 카카오 로그인 설정은 [개발 문서](docs/DEVELOPMENT.md#시작하기)에 있습니다.

```bash
git clone https://github.com/gihyeon23/classroom-rental.git
cd classroom-rental
npm install
```

`.env` 파일을 만들고 Supabase 프로젝트의 값을 넣습니다.

```
VITE_SUPABASE_URL=
VITE_SUPABASE_PUBLISHABLE_KEY=
```

```bash
npm run dev    # 개발 서버
npm test       # 테스트
npm run build  # 배포용 빌드
```

<details>
<summary><b>폴더 구조</b></summary>

```
src
├─ pages        신청자 화면
├─ admin        관리자 화면
├─ components   함께 쓰는 화면 요소
├─ api          Supabase 호출
└─ lib          날짜, 시간표 계산, 엑셀 읽기
supabase
├─ migrations   테이블, 함수, 권한
└─ seed.sql     개발용 데이터
docs
├─ DEVELOPMENT.md  화면 규칙, DB, 개발 규칙
└─ screens         화면 디자인
```

</details>

## 만든 사람

유기현 · [@gihyeon23](https://github.com/gihyeon23) · 인천대학교 정보통신공학과
