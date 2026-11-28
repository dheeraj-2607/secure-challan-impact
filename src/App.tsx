import { useState, useCallback } from 'react';
import { getSession, clearSession, type User } from './lib/store';
import Login from './views/Login';
import Dashboard from './views/Dashboard';
import CreateChallan from './views/CreateChallan';
import ChallanDetail from './views/ChallanDetail';
import Admin from './views/Admin';

type View =
  | { name: 'login' }
  | { name: 'dashboard' }
  | { name: 'create' }
  | { name: 'detail'; id: string }
  | { name: 'admin' };

export default function App() {
  const [user, setUser] = useState<User | null>(getSession);
  const [view, setView] = useState<View>(user ? { name: 'dashboard' } : { name: 'login' });
  const [dashRefresh, setDashRefresh] = useState(0);

  const handleLogin = useCallback((u: User) => {
    setUser(u);
    setView({ name: 'dashboard' });
  }, []);

  const handleLogout = useCallback(() => {
    clearSession();
    setUser(null);
    setView({ name: 'login' });
  }, []);

  const goToDashboard = useCallback(() => {
    setDashRefresh(n => n + 1);
    setView({ name: 'dashboard' });
  }, []);

  if (!user || view.name === 'login') {
    return <Login onLogin={handleLogin} />;
  }

  if (view.name === 'dashboard') {
    return (
      <Dashboard
        user={user}
        refreshKey={dashRefresh}
        onView={id => setView({ name: 'detail', id })}
        onCreate={() => setView({ name: 'create' })}
        onAdmin={() => setView({ name: 'admin' })}
        onLogout={handleLogout}
      />
    );
  }

  if (view.name === 'create') {
    return (
      <CreateChallan
        user={user}
        onCreated={id => {
          setDashRefresh(n => n + 1);
          setView({ name: 'detail', id });
        }}
        onBack={goToDashboard}
      />
    );
  }

  if (view.name === 'detail') {
    return (
      <ChallanDetail
        id={view.id}
        user={user}
        onBack={goToDashboard}
      />
    );
  }

  if (view.name === 'admin') {
    return (
      <Admin
        user={user}
        onBack={goToDashboard}
        onView={id => setView({ name: 'detail', id })}
      />
    );
  }

  return null;
}
