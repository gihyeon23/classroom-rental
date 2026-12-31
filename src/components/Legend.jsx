import styles from './Legend.module.css';

const LABEL = { free: '가능', class: '수업', booked: '예약', pending: '승인 대기' };

export default function Legend({ items }) {
  return (
    <ul className={styles.legend}>
      {items.map((item) => (
        <li key={item} className={styles[item]}>
          {LABEL[item]}
        </li>
      ))}
    </ul>
  );
}
