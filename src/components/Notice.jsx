import { useEffect } from 'react';
import styles from './Notice.module.css';

/** 잠깐 떴다 사라지는 안내 */
export default function Notice({ message, onClose }) {
  useEffect(() => {
    if (!message) return undefined;
    const id = setTimeout(onClose, 3000);
    return () => clearTimeout(id);
  }, [message, onClose]);

  return (
    <div className={styles.area} role="status">
      {message && <p className={styles.notice}>{message}</p>}
    </div>
  );
}
