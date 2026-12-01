import { lazy, Suspense, useContext, useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
    Route,
    Navigate,
    createBrowserRouter,
    createRoutesFromElements,
    RouterProvider,
    useNavigate,
} from "react-router-dom";
import LoadingIndicator from "./components/LoadingIndicator";
import { UserContext } from "./layouts/UserContext";
import { logout } from "./lib/allauth";
import { clearTokens } from "./lib/auth";

const CompetitionAttendance = lazy(() => import("./pages/CompetitionAttendance"));
const CompetitionGrades = lazy(() => import("./pages/CompetitionGrades"));
const CompetitionInvitation = lazy(() => import("./pages/CompetitionInvitation"));
const ConfirmEmail = lazy(() => import("./pages/ConfirmEmail"));
const EventOverview = lazy(() => import("./pages/EventOverview"));
const EventCreate = lazy(() => import("./pages/EventCreate"));
const EventDetail = lazy(() => import("./pages/EventDetail"));
const EventEdit = lazy(() => import("./pages/EventEdit"));
const EventApplicationsOverview = lazy(() => import("./pages/EventApplicationsOverview"));
const Login = lazy(() => import("./pages/Login"));
const MainLayout = lazy(() => import("./layouts/MainLayout"));
const PastEvents = lazy(() => import("./pages/PastEvents"));
const NotFound = lazy(() => import("./components/NotFound"));
const Onboarding = lazy(() => import("./pages/Onboarding"));
const PendingAccounts = lazy(() => import("./pages/PendingAccounts"));
const ProtectedRoute = lazy(() => import("./components/ProtectedRoute"));
const Register = lazy(() => import("./pages/Register"));
const Security = lazy(() => import("./pages/Security"));
const UserApplications = lazy(() => import("./pages/UserApplications"));
const UserProfile = lazy(() => import("./pages/UserProfile"));
const Users = lazy(() => import("./pages/Users"));
const UserCreate = lazy(() => import("./pages/UserCreate"));
const SetPassword = lazy(() => import("./pages/SetPassword"));
const ForgotPassword = lazy(() => import("./pages/ForgotPassword"));
const ResetPassword = lazy(() => import("./pages/ResetPassword"));

/**
 * Ends the session on the server, which also revokes the tokens, then
 * forgets everything loaded for the user; the theme is kept.
 */
function Logout() {
    const { setUser } = useContext(UserContext);
    const queryClient = useQueryClient();
    const navigate = useNavigate();
    // The user is forgotten before leaving, or the login page would still see them.
    useEffect(() => {
        logout()
            .catch(() => {
                /* The tokens are cleared locally anyway. */
            })
            .finally(() => {
                queryClient.clear();
                setUser({ id: undefined, isAuthenticated: false });
                navigate("/login", { replace: true });
            });
    }, [queryClient, setUser, navigate]);
    return <LoadingIndicator />;
}

/** Registering is for new users, so whoever is logged in is logged out. */
function RegisterandLogout() {
    const { user, setUser } = useContext(UserContext);
    clearTokens();
    useEffect(() => {
        if (user.isAuthenticated) setUser({ id: undefined, isAuthenticated: false });
    }, [user.isAuthenticated, setUser]);
    return <Register />;
}

function App() {
    const router = createBrowserRouter(
        createRoutesFromElements(
            <>
                <Route path="/" element={<MainLayout />}>
                    <Route index element={<Navigate to="/events/" />} />
                    <Route
                        path="events/"
                        element={
                            <Suspense fallback={<LoadingIndicator />}>
                                <ProtectedRoute>
                                    <EventOverview />
                                </ProtectedRoute>
                            </Suspense>
                        }
                    />
                    <Route
                        path="events/new"
                        element={
                            <Suspense fallback={<LoadingIndicator />}>
                                <ProtectedRoute>
                                    <EventCreate />
                                </ProtectedRoute>
                            </Suspense>
                        }
                    />
                    <Route
                        path="events/past"
                        element={
                            <Suspense fallback={<LoadingIndicator />}>
                                <ProtectedRoute>
                                    <PastEvents />
                                </ProtectedRoute>
                            </Suspense>
                        }
                    />
                    <Route
                        path="events/:pk/details"
                        element={
                            <Suspense fallback={<LoadingIndicator />}>
                                <ProtectedRoute>
                                    <EventApplicationsOverview />
                                </ProtectedRoute>
                            </Suspense>
                        }
                    />
                    <Route
                        path="events/:pk/edit"
                        element={
                            <Suspense fallback={<LoadingIndicator />}>
                                <ProtectedRoute>
                                    <EventEdit />
                                </ProtectedRoute>
                            </Suspense>
                        }
                    />
                    <Route
                        path="events/:pk"
                        element={
                            <Suspense fallback={<LoadingIndicator />}>
                                <ProtectedRoute>
                                    <EventDetail />
                                </ProtectedRoute>
                            </Suspense>
                        }
                    />
                    <Route
                        path="competitions/:pk/attendance/grades"
                        element={
                            <Suspense fallback={<LoadingIndicator />}>
                                <ProtectedRoute>
                                    <CompetitionGrades />
                                </ProtectedRoute>
                            </Suspense>
                        }
                    />
                    <Route
                        path="competitions/:pk/attendance"
                        element={
                            <Suspense fallback={<LoadingIndicator />}>
                                <ProtectedRoute>
                                    <CompetitionAttendance />
                                </ProtectedRoute>
                            </Suspense>
                        }
                    />
                    <Route
                        path="competitions/:pk/invitation"
                        element={
                            <Suspense fallback={<LoadingIndicator />}>
                                <ProtectedRoute>
                                    <CompetitionInvitation />
                                </ProtectedRoute>
                            </Suspense>
                        }
                    />
                    <Route
                        path="users"
                        element={
                            <Suspense fallback={<LoadingIndicator />}>
                                <ProtectedRoute>
                                    <Users />
                                </ProtectedRoute>
                            </Suspense>
                        }
                    />
                    <Route
                        path="users/new"
                        element={
                            <Suspense fallback={<LoadingIndicator />}>
                                <ProtectedRoute>
                                    <UserCreate />
                                </ProtectedRoute>
                            </Suspense>
                        }
                    />
                    <Route
                        path="profile"
                        element={
                            <Suspense fallback={<LoadingIndicator />}>
                                <ProtectedRoute>
                                    <UserProfile />
                                </ProtectedRoute>
                            </Suspense>
                        }
                    />
                    <Route
                        path="applications"
                        element={
                            <Suspense fallback={<LoadingIndicator />}>
                                <ProtectedRoute>
                                    <UserApplications />
                                </ProtectedRoute>
                            </Suspense>
                        }
                    />
                    <Route
                        path="security"
                        element={
                            <Suspense fallback={<LoadingIndicator />}>
                                <ProtectedRoute>
                                    <Security />
                                </ProtectedRoute>
                            </Suspense>
                        }
                    />
                    <Route
                        path="onboarding"
                        element={
                            <Suspense fallback={<LoadingIndicator />}>
                                <ProtectedRoute>
                                    <Onboarding />
                                </ProtectedRoute>
                            </Suspense>
                        }
                    />
                    <Route
                        path="users/pending"
                        element={
                            <Suspense fallback={<LoadingIndicator />}>
                                <ProtectedRoute>
                                    <PendingAccounts />
                                </ProtectedRoute>
                            </Suspense>
                        }
                    />
                    <Route
                        path="confirm-email"
                        element={
                            <Suspense fallback={<LoadingIndicator />}>
                                <ConfirmEmail />
                            </Suspense>
                        }
                    />
                    <Route
                        path="set-password"
                        element={
                            <Suspense fallback={<LoadingIndicator />}>
                                <SetPassword />
                            </Suspense>
                        }
                    />
                    <Route
                        path="forgot-password"
                        element={
                            <Suspense fallback={<LoadingIndicator />}>
                                <ForgotPassword />
                            </Suspense>
                        }
                    />
                    <Route
                        path="reset-password"
                        element={
                            <Suspense fallback={<LoadingIndicator />}>
                                <ResetPassword />
                            </Suspense>
                        }
                    />
                    <Route
                        path="login"
                        element={
                            <Suspense fallback={<LoadingIndicator />}>
                                <Login />
                            </Suspense>
                        }
                    />
                    <Route path="logout" element={<Logout />} />
                    <Route
                        path="register"
                        element={
                            <Suspense fallback={<LoadingIndicator />}>
                                <RegisterandLogout />
                            </Suspense>
                        }
                    />
                    <Route
                        path="*"
                        element={
                            <Suspense fallback={<LoadingIndicator />}>
                                <NotFound />
                            </Suspense>
                        }
                    />
                </Route>
            </>,
        ),
    );

    return <RouterProvider router={router} />;
}

export default App;
