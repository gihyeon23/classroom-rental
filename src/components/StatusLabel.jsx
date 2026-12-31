import styles from './StatusLabel.module.css';

const LABEL = { PENDING: '승인 대기', APPROVED: '승인', REJECTED: '거절', CANCELED: '취소', EXPIRED: '만료' };

export default function StatusLabel({ status }) {
  return <span className={`${styles.label} ${styles[status]}`}>{LABEL[status]}</span>;
}
