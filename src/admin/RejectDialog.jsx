import { useState } from 'react';
import ConfirmDialog from '../components/ConfirmDialog.jsx';
import styles from './RejectDialog.module.css';

const REASONS = ['신청자 정보가 부족해요', '같은 시간에 다른 일정이 있어요', '대여할 수 없는 용도예요'];
const CUSTOM = '직접 입력';

export default function RejectDialog({ roomNumber, busy, error, onReject, onClose }) {
  const [reason, setReason] = useState(REASONS[0]);
  const [detail, setDetail] = useState('');
  const [missing, setMissing] = useState(false);
  const custom = reason === CUSTOM;

  const submit = () => {
    const text = detail.trim();
    if (custom && !text) {
      setMissing(true);
      return;
    }
    onReject(custom ? text : [`${reason}.`, text].filter(Boolean).join(' '));
  };

  return (
    <ConfirmDialog
      title={`${roomNumber}호 신청을 거절할까요?`}
      confirmLabel="거절 보내기"
      cancelLabel="취소"
      wide
      busy={busy}
      error={missing ? '사유를 적어 주세요.' : error}
      onConfirm={submit}
      onClose={onClose}
    >
      <p>고른 사유가 신청자에게 그대로 보여요.</p>
      <fieldset className={styles.reasons}>
        <legend>거절 사유</legend>
        {[...REASONS, CUSTOM].map((r) => (
          <label key={r}>
            <input
              type="radio"
              name="reason"
              checked={r === reason}
              onChange={() => {
                setReason(r);
                setMissing(false);
              }}
            />
            {r}
          </label>
        ))}
      </fieldset>
      <label className={styles.detail}>
        {custom ? '사유' : '추가 설명 (선택)'}
        <textarea
          maxLength={250}
          placeholder="예: 소속을 적어서 다시 신청해 주세요"
          value={detail}
          onChange={(event) => {
            setDetail(event.target.value);
            setMissing(false);
          }}
        />
      </label>
    </ConfirmDialog>
  );
}
