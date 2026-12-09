import { lazy, Suspense } from 'react';
import { Routes, Route } from 'react-router-dom';
import { ProtectedRoute, PublicOnly, HomeRedirect } from './routes/ProtectedRoute.jsx';
import Login from './pages/Login.jsx';
import Register from './pages/Register.jsx';
import RoleHome from './pages/RoleHome.jsx';
import StatusPage from './pages/StatusPage.jsx';
import NotFound from './pages/NotFound.jsx';
import DoctorList from './pages/DoctorList.jsx';
import DoctorProfile from './pages/DoctorProfile.jsx';
import BookAppointment from './pages/BookAppointment.jsx';
import MyAppointments from './pages/MyAppointments.jsx';
import PatientDashboard from './pages/PatientDashboard.jsx';
import DoctorQueue from './pages/DoctorQueue.jsx';
import DoctorAppointments from './pages/DoctorAppointments.jsx';
import PrescriptionEditor from './pages/PrescriptionEditor.jsx';
import PrescriptionView from './pages/PrescriptionView.jsx';
import PrescriptionList from './pages/PrescriptionList.jsx';
import Pharmacy from './pages/Pharmacy.jsx';
import Cart from './pages/Cart.jsx';
import MyOrders from './pages/MyOrders.jsx';
import PharmacyDashboard from './pages/PharmacyDashboard.jsx';
import PharmacyMedicines from './pages/PharmacyMedicines.jsx';
import PharmacyOrders from './pages/PharmacyOrders.jsx';
// the charts library is large, so the admin dashboard is only downloaded when an admin opens it
const AdminDashboard = lazy(() => import('./pages/AdminDashboard.jsx'));
import AdminUsers from './pages/AdminUsers.jsx';
import AdminAppointments from './pages/AdminAppointments.jsx';
import AdminBookPicker from './pages/AdminBookPicker.jsx';
import Profile from './pages/Profile.jsx';
import LabBookings from './pages/LabBookings.jsx';
import ForgotPassword from './pages/ForgotPassword.jsx';

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<HomeRedirect />} />
      <Route path="/login" element={<PublicOnly><Login /></PublicOnly>} />
      <Route path="/register" element={<PublicOnly><Register /></PublicOnly>} />
      <Route path="/forgot-password" element={<PublicOnly><ForgotPassword /></PublicOnly>} />
      <Route path="/status" element={<StatusPage />} />

      <Route element={<ProtectedRoute roles={['PATIENT']} />}>
        <Route path="/patient" element={<PatientDashboard />} />
        <Route path="/patient/doctors" element={<DoctorList />} />
        <Route path="/patient/doctors/:id" element={<DoctorProfile />} />
        <Route path="/patient/doctors/:id/book" element={<BookAppointment />} />
        <Route path="/patient/appointments" element={<MyAppointments />} />
        <Route path="/patient/prescriptions" element={<PrescriptionList />} />
        <Route path="/patient/lab" element={<LabBookings />} />
        <Route path="/patient/pharmacy" element={<Pharmacy />} />
        <Route path="/patient/cart" element={<Cart />} />
        <Route path="/patient/orders" element={<MyOrders />} />
        <Route path="/patient/prescriptions/:id" element={<PrescriptionView />} />
        <Route path="/patient/appointments/:id/reschedule" element={<BookAppointment mode="reschedule" />} />
      </Route>
      <Route element={<ProtectedRoute roles={['DOCTOR']} />}>
        <Route path="/doctor" element={<DoctorQueue />} />
        <Route path="/doctor/appointments" element={<DoctorAppointments />} />
        <Route path="/doctor/lab" element={<LabBookings />} />
        <Route path="/doctor/appointments/:appointmentId/prescription" element={<PrescriptionEditor mode="create" />} />
        <Route path="/doctor/prescriptions" element={<PrescriptionList />} />
        <Route path="/doctor/prescriptions/:id" element={<PrescriptionView />} />
        <Route path="/doctor/prescriptions/:id/edit" element={<PrescriptionEditor mode="edit" />} />
      </Route>
      <Route element={<ProtectedRoute roles={['PHARMACIST']} />}>
        <Route path="/pharmacy" element={<PharmacyDashboard />} />
        <Route path="/pharmacy/medicines" element={<PharmacyMedicines />} />
        <Route path="/pharmacy/orders" element={<PharmacyOrders />} />
      </Route>
      <Route element={<ProtectedRoute roles={['ADMIN']} />}>
        <Route path="/admin" element={<Suspense fallback={<p role="status" className="text-ink-soft">Loading…</p>}><AdminDashboard /></Suspense>} />
        <Route path="/admin/doctors" element={<AdminUsers kind="DOCTOR" />} />
        <Route path="/admin/patients" element={<AdminUsers kind="PATIENT" />} />
        <Route path="/admin/staff" element={<AdminUsers kind="STAFF" />} />
        <Route path="/admin/appointments" element={<AdminAppointments />} />
        <Route path="/admin/appointments/new" element={<AdminBookPicker />} />
        <Route path="/admin/book/:id" element={<BookAppointment />} />
        <Route path="/admin/appointments/:id/reschedule" element={<BookAppointment mode="reschedule" />} />
        <Route path="/admin/prescriptions" element={<PrescriptionList />} />
        <Route path="/admin/prescriptions/:id" element={<PrescriptionView />} />
        <Route path="/admin/lab" element={<LabBookings />} />
        <Route path="/admin/orders" element={<PharmacyOrders />} />
        <Route path="/admin/medicines" element={<PharmacyMedicines />} />
      </Route>
      <Route element={<ProtectedRoute roles={['PATIENT', 'DOCTOR', 'PHARMACIST', 'ADMIN']} />}>
        <Route path="/profile" element={<Profile />} />
      </Route>
      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}
