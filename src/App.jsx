import { Navigate, Route, Routes } from 'react-router-dom';
import RoomStatusPage from './pages/RoomStatusPage.jsx';
import RoomTimetablePage from './pages/RoomTimetablePage.jsx';

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<RoomStatusPage />} />
      <Route path="/rooms/:classroomId" element={<RoomTimetablePage />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
