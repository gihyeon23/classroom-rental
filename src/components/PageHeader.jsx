import { ArrowLeft } from 'lucide-react';
import { Link } from 'react-router-dom';
import page from '../pages/page.module.css';

export default function PageHeader({ title, back, backLabel, children }) {
  return (
    <header className={page.header}>
      <div className={page.heading}>
        <Link to={back} className={page.back} aria-label={backLabel}>
          <ArrowLeft size={18} strokeWidth={2.25} />
        </Link>
        <h1 className={page.title}>{title}</h1>
      </div>
      {children}
    </header>
  );
}
