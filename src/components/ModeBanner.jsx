import { Link } from 'react-router-dom';
import styles from './ModeBanner.module.css';

/** 내 신청에서 시간을 바꾸러 왔을 때만 보인다 */
export default function ModeBanner({ mode }) {
  if (!mode.edit && !mode.from) return null;
  return (
    <div className={styles.banner}>
      <span>{mode.edit ? '신청을 수정하고 있어요' : '다시 신청할 시간을 골라 주세요'}</span>
      <Link to="/my">그만하기</Link>
    </div>
  );
}
