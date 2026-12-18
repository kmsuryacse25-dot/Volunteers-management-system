import { Navigate } from 'react-router-dom';
import { useAuth, homeFor } from '../lib/ctx.jsx';

export default function PublicEvents() {
  const { user } = useAuth();
  return <Navigate to={user ? `${homeFor(user.role)}/events` : '/login'} replace />;
}
