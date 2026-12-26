import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { LiveMatchProvider } from './context/LiveMatchContext';
import Navbar from './components/Navbar';
import ProtectedRoute from './components/ProtectedRoute';
import HomePage from './pages/HomePage';
import LiveMatchPage from './pages/LiveMatchPage';
import PredictionsPage from './pages/PredictionsPage';
import LeaderboardPage from './pages/LeaderboardPage';
import ChatPage from './pages/ChatPage';
import AskMatchPage from './pages/AskMatchPage';
import LoginPage from './pages/LoginPage';
import SignupPage from './pages/SignupPage';

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <LiveMatchProvider>
          <div className="min-h-screen bg-[#0B1120] text-white">
            <Navbar />
            <main>
              <Routes>
                <Route path="/" element={<HomePage />} />
                <Route path="/live" element={<LiveMatchPage />} />
                <Route
                  path="/predictions"
                  element={
                    <ProtectedRoute>
                      <PredictionsPage />
                    </ProtectedRoute>
                  }
                />
                <Route path="/leaderboard" element={<LeaderboardPage />} />
                <Route path="/chat" element={<ChatPage />} />
                <Route path="/ask" element={<AskMatchPage />} />
                <Route path="/login" element={<LoginPage />} />
                <Route path="/signup" element={<SignupPage />} />
              </Routes>
            </main>
          </div>
        </LiveMatchProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}
