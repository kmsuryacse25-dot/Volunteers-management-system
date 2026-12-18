import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { useAuth, homeFor } from './lib/ctx.jsx';
import Layout from './components/Layout.jsx';
import { PageLoader } from './components/ui.jsx';

import Landing from './pages/Landing.jsx';
import { Login, RegisterVolunteer, RegisterNgo, Forgot, ResetPassword } from './pages/Auth.jsx';
import VerifyCertificate from './pages/VerifyCertificate.jsx';
import EventDetail from './pages/EventDetail.jsx';
import NgoProfilePage from './pages/NgoProfilePage.jsx';
import PublicEvents from './pages/PublicEvents.jsx';

import VolDashboard from './pages/volunteer/Dashboard.jsx';
import VolEvents from './pages/volunteer/Events.jsx';
import VolCalendar from './pages/volunteer/Calendar.jsx';
import VolNgos from './pages/volunteer/Ngos.jsx';
import VolRegistrations from './pages/volunteer/Registrations.jsx';
import VolCertificates from './pages/volunteer/Certificates.jsx';
import VolProfile from './pages/volunteer/Profile.jsx';
import CheckIn from './pages/volunteer/CheckIn.jsx';

import NgoDashboard from './pages/ngo/Dashboard.jsx';
import NgoEvents from './pages/ngo/Events.jsx';
import EventForm from './pages/ngo/EventForm.jsx';
import NgoEventManage from './pages/ngo/EventManage.jsx';
import NgoFeedback from './pages/ngo/Feedback.jsx';
import NgoProfile from './pages/ngo/Profile.jsx';

import AdminDashboard from './pages/admin/Dashboard.jsx';
import AdminVerification from './pages/admin/Verification.jsx';
import AdminVolunteers from './pages/admin/Volunteers.jsx';
import AdminEvents from './pages/admin/Events.jsx';
import AdminLogs from './pages/admin/Logs.jsx';

function Protected({ roles, children }) {
  const { user, loading } = useAuth();
  const loc = useLocation();
  if (loading) return <PageLoader label="Signing you in..." />;
  if (!user) return <Navigate to="/login" state={{ from: loc.pathname + loc.search }} replace />;
  if (roles && !roles.includes(user.role)) return <Navigate to={homeFor(user.role)} replace />;
  return children;
}

function GuestOnly({ children }) {
  const { user, loading } = useAuth();
  if (loading) return <PageLoader />;
  return user ? <Navigate to={homeFor(user.role)} replace /> : children;
}

function Shared({ children }) {
  const { user, loading } = useAuth();
  if (loading) return <PageLoader />;
  return user ? <Layout wrapper={children} /> : children;
}

function CheckInRedirect() {
  const { search } = useLocation();
  return <Navigate to={`/volunteer/scan${search}`} replace />;
}

export default function App() {
  const { user } = useAuth();
  return (
    <Routes>
      <Route path="/" element={<Landing />} />
      <Route path="/login" element={<GuestOnly><Login /></GuestOnly>} />
      <Route path="/register" element={<GuestOnly><RegisterVolunteer /></GuestOnly>} />
      <Route path="/register/ngo" element={<GuestOnly><RegisterNgo /></GuestOnly>} />
      <Route path="/forgot-password" element={<Forgot />} />
      <Route path="/reset-password" element={<ResetPassword />} />
      <Route path="/verify/:code" element={<VerifyCertificate />} />
      <Route path="/checkin" element={<Protected roles={['volunteer']}><CheckInRedirect /></Protected>} />

      <Route element={<Protected><Layout /></Protected>}>
        <Route path="/events/:id" element={<EventDetail />} />
        <Route path="/ngos/:id" element={<NgoProfilePage />} />
        <Route path="/volunteer" element={<Protected roles={['volunteer']}><VolDashboard /></Protected>} />
        <Route path="/volunteer/events" element={<Protected roles={['volunteer']}><VolEvents /></Protected>} />
        <Route path="/volunteer/calendar" element={<Protected roles={['volunteer']}><VolCalendar /></Protected>} />
        <Route path="/volunteer/ngos" element={<Protected roles={['volunteer']}><VolNgos /></Protected>} />
        <Route path="/volunteer/registrations" element={<Protected roles={['volunteer']}><VolRegistrations /></Protected>} />
        <Route path="/volunteer/scan" element={<Protected roles={['volunteer']}><CheckIn /></Protected>} />
        <Route path="/volunteer/certificates" element={<Protected roles={['volunteer']}><VolCertificates /></Protected>} />
        <Route path="/volunteer/profile" element={<Protected roles={['volunteer']}><VolProfile /></Protected>} />

        <Route path="/ngo" element={<Protected roles={['ngo_admin']}><NgoDashboard /></Protected>} />
        <Route path="/ngo/events" element={<Protected roles={['ngo_admin']}><NgoEvents /></Protected>} />
        <Route path="/ngo/events/new" element={<Protected roles={['ngo_admin']}><EventForm /></Protected>} />
        <Route path="/ngo/events/:id/edit" element={<Protected roles={['ngo_admin']}><EventForm /></Protected>} />
        <Route path="/ngo/events/:id" element={<Protected roles={['ngo_admin']}><NgoEventManage /></Protected>} />
        <Route path="/ngo/feedback" element={<Protected roles={['ngo_admin']}><NgoFeedback /></Protected>} />
        <Route path="/ngo/profile" element={<Protected roles={['ngo_admin']}><NgoProfile /></Protected>} />

        <Route path="/admin" element={<Protected roles={['super_admin']}><AdminDashboard /></Protected>} />
        <Route path="/admin/verification" element={<Protected roles={['super_admin']}><AdminVerification /></Protected>} />
        <Route path="/admin/volunteers" element={<Protected roles={['super_admin']}><AdminVolunteers /></Protected>} />
        <Route path="/admin/events" element={<Protected roles={['super_admin']}><AdminEvents /></Protected>} />
        <Route path="/admin/logs" element={<Protected roles={['super_admin']}><AdminLogs /></Protected>} />
      </Route>

      <Route path="*" element={<Navigate to={user ? homeFor(user.role) : '/'} replace />} />
    </Routes>
  );
}
