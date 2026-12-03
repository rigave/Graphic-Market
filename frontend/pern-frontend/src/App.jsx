import { Route, Routes } from "react-router-dom";
import ProtectedRoute from "./routes/ProtectedRoute";
import MainLayout from "./layouts/MainLayout";
import AdminLayout from "./layouts/AdminLayout";
import LoginPage from "./pages/auth/LoginPage";
import RegisterPage from "./pages/auth/RegisterPage";
import VerifyEmailPage from "./pages/auth/VerifyEmailPage";
import ForgotPasswordPage from "./pages/auth/ForgotPasswordPage";
import ResetPasswordPage from "./pages/auth/ResetPasswordPage";
import AuthSuccessPage from "./pages/auth/AuthSuccessPage";
import HomePage from "./pages/store/HomePage";
import ProductListPage from "./pages/store/ProductListPage";
import ProductDetailPage from "./pages/store/ProductDetailPage";
import PricingPage from "./pages/store/PricingPage";
import AiImagePage from "./pages/store/AiImagePage";
import ProfilePage from "./pages/store/ProfilePage";
import AdminProductsPage from "./pages/admin/AdminProductsPage";
import CreateProductPage from "./pages/admin/CreateProductPage";
import AdminDashboardPage from "./pages/admin/AdminDashboardPage";
import EditProductPage from "./pages/admin/EditProductPage";
import ProductTrendPage from "./pages/admin/ProductTrendPage";
import AdminUsersPage from "./pages/admin/AdminUsersPage";

function NotFound() {
  return (
    <div className="container-page py-24 text-center">
      <p className="text-sm text-ink-500">Page not found.</p>
    </div>
  );
}

function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route path="/verify-email" element={<VerifyEmailPage />} />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/reset-password" element={<ResetPasswordPage />} />
      <Route path="/auth/success" element={<AuthSuccessPage />} />

      {/* Store */}
      <Route element={<MainLayout />}>
        <Route path="/" element={<HomePage />} />
        <Route path="/products" element={<ProductListPage />} />
        <Route path="/products/:id" element={<ProductDetailPage />} />
        <Route path="/pricing" element={<PricingPage />} />
        <Route element={<ProtectedRoute />}>
          <Route path="/ai" element={<AiImagePage />} />
          <Route path="/profile" element={<ProfilePage />} />
        </Route>
        <Route path="*" element={<NotFound />} />
      </Route>

      {/* Admin */}
      <Route element={<ProtectedRoute roles={["ADMIN"]} />}>
        <Route element={<AdminLayout />}>
          <Route path="/admin" element={<AdminDashboardPage />} />
          <Route path="/admin/products" element={<AdminProductsPage />} />
          <Route path="/admin/products/new" element={<CreateProductPage />} />
          <Route path="/admin/products/:id/edit" element={<EditProductPage />} />
          <Route path="/admin/products/:id/trend" element={<ProductTrendPage />} />
          <Route path="/admin/users" element={<AdminUsersPage />} />
        </Route>
      </Route>
    </Routes>
  );
}

export default App;
