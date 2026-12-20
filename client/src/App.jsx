import { Route, Routes } from "react-router-dom";
import Layout from "./components/Layout.jsx";
import RequireRole from "./components/RequireRole.jsx";
import AdminDashboard from "./pages/admin/AdminDashboard.jsx";
import Users from "./pages/admin/Users.jsx";
import EventMonitor from "./pages/organizer/EventMonitor.jsx";
import ManageEvents from "./pages/organizer/ManageEvents.jsx";
import OrganizerDashboard from "./pages/organizer/OrganizerDashboard.jsx";
import Invitations from "./pages/participant/Invitations.jsx";
import Notifications from "./pages/participant/Notifications.jsx";
import ParticipantDashboard from "./pages/participant/ParticipantDashboard.jsx";
import Profile from "./pages/participant/Profile.jsx";
import TeamDetails from "./pages/participant/TeamDetails.jsx";
import Teams from "./pages/participant/Teams.jsx";
import Auth from "./pages/public/Auth.jsx";
import EventDetails from "./pages/public/EventDetails.jsx";
import Events from "./pages/public/Events.jsx";
import Home from "./pages/public/Home.jsx";
import NotFound from "./pages/public/NotFound.jsx";
import JudgeDashboard from "./pages/judge/JudgeDashboard.jsx";

const guard = (roles, page) => <RequireRole roles={roles}>{page}</RequireRole>;
const PARTICIPANT = ["Participant"];
const MANAGERS = ["Organizer", "Admin"];

/** Route table — one URL per view. */
export default function App() {
  return (
    <Layout>
      <Routes>
        {/* Public */}
        <Route path="/" element={<Home />} />
        <Route path="/events" element={<Events />} />
        <Route path="/events/:code" element={<EventDetails />} />
        <Route path="/signin" element={<Auth mode="signin" />} />
        <Route path="/register" element={<Auth mode="register" />} />

        {/* Participant */}
        <Route path="/participant" element={guard(PARTICIPANT, <ParticipantDashboard />)} />
        <Route path="/teams" element={guard(PARTICIPANT, <Teams />)} />
        <Route path="/teams/:id" element={guard(PARTICIPANT, <TeamDetails />)} />
        <Route path="/invitations" element={guard(PARTICIPANT, <Invitations />)} />
        <Route path="/notifications" element={guard(PARTICIPANT, <Notifications />)} />
        <Route path="/profile" element={guard(["Participant", "Judge"], <Profile />)} />
        <Route path="/judge" element={guard(["Judge"], <JudgeDashboard />)} />

        {/* Organizer */}
        <Route path="/organizer" element={guard(["Organizer"], <OrganizerDashboard />)} />
        <Route path="/manage-events" element={guard(MANAGERS, <ManageEvents />)} />
        <Route path="/manage-events/:code" element={guard(MANAGERS, <EventMonitor />)} />

        {/* Admin */}
        <Route path="/admin" element={guard(["Admin"], <AdminDashboard />)} />
        <Route path="/users" element={guard(["Admin"], <Users />)} />

        <Route path="*" element={<NotFound />} />
      </Routes>
    </Layout>
  );
}
