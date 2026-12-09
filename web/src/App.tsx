import { BrowserRouter, Route, Routes } from 'react-router';
import { AuthProvider } from './auth/AuthContext';
import { Layout } from './components/Layout';
import { RequireAuth } from './components/RequireAuth';
import { AdminDisputesPage } from './pages/AdminDisputesPage';
import { LoginPage } from './pages/LoginPage';
import { MyPage } from './pages/MyPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { RequestDetailPage } from './pages/RequestDetailPage';
import { RequestFormPage } from './pages/RequestFormPage';
import { RequestListPage } from './pages/RequestListPage';
import { SignupPage } from './pages/SignupPage';

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route element={<Layout />}>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/signup" element={<SignupPage />} />
            <Route
              path="/"
              element={
                <RequireAuth>
                  <RequestListPage />
                </RequireAuth>
              }
            />
            <Route
              path="/requests/new"
              element={
                <RequireAuth role="STUDENT">
                  <RequestFormPage />
                </RequireAuth>
              }
            />
            <Route
              path="/requests/:id"
              element={
                <RequireAuth>
                  <RequestDetailPage />
                </RequireAuth>
              }
            />
            <Route
              path="/requests/:id/edit"
              element={
                <RequireAuth role="STUDENT">
                  <RequestFormPage />
                </RequireAuth>
              }
            />
            <Route
              path="/me"
              element={
                <RequireAuth>
                  <MyPage />
                </RequireAuth>
              }
            />
            <Route
              path="/admin/disputes"
              element={
                <RequireAuth role="ADMIN">
                  <AdminDisputesPage />
                </RequireAuth>
              }
            />
            <Route path="*" element={<NotFoundPage />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
