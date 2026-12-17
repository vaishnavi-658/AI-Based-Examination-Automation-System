import { useEffect, useState } from 'react';
import { api, setAuthToken } from './api';
import { AdminPanel } from './components/AdminPanel';
import { FacultyPanel } from './components/FacultyPanel';
import { LoginPage } from './components/LoginPage';
import { StudentPortal } from './components/StudentPortal';
import { logOutFirebase } from './lib/firebase';
import type { PublicUser } from './types';

export default function App() {
  const [user, setUser] = useState<PublicUser | null>(null);
  const [checkingSession, setCheckingSession] = useState(true);

  useEffect(() => {
    let active = true;
    api
      .get<{ user: PublicUser }>('/api/auth/me')
      .then((res) => {
        if (active) setUser(res.user);
      })
      .catch(() => {
        setAuthToken(null);
        if (active) setUser(null);
      })
      .finally(() => {
        if (active) setCheckingSession(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function handleLogout() {
    await api.post('/api/auth/logout').catch(() => undefined);
    await logOutFirebase().catch(() => undefined);
    setAuthToken(null);
    setUser(null);
  }

  if (checkingSession) {
    return (
      <div className="min-h-screen w-full bg-[#1350dc] flex items-center justify-center text-white text-sm font-medium">
        Loading AI Examination System...
      </div>
    );
  }

  if (!user) {
    return <LoginPage onLoginSuccess={setUser} />;
  }

  if (user.role === 'admin') {
    return <AdminPanel user={user} onLogout={handleLogout} />;
  }

  if (user.role === 'faculty') {
    return <FacultyPanel user={user} onLogout={handleLogout} />;
  }

  return <StudentPortal user={user} onLogout={handleLogout} />;
}
