import { BrowserRouter, Routes, Route, Navigate, useParams } from 'react-router-dom'
import { AppProvider } from './context/AppContext.jsx'
import ConnectPage from './pages/ConnectPage.jsx'
import AnalysisPage from './pages/AnalysisPage.jsx'
import OverviewPage from './pages/OverviewPage.jsx'
import FindingsPage from './pages/FindingsPage.jsx'
import CostPage from './pages/CostPage.jsx'
import RemediationPage from './pages/RemediationPage.jsx'
import DiagramPage from './pages/DiagramPage.jsx'
import HistoryPage from './pages/HistoryPage.jsx'

function LegacyRedirect({ target }) {
  const { jobId } = useParams()
  return <Navigate to={`/${target}/${jobId}`} replace />
}

export default function App() {
  return (
    <AppProvider>
      <BrowserRouter>
        <Routes>
          {/* Entry */}
          <Route path="/" element={<ConnectPage />} />
          <Route path="/run/:jobId" element={<AnalysisPage />} />

          {/* Dashboard pages */}
          <Route path="/overview/:jobId" element={<OverviewPage />} />
          <Route path="/findings/:jobId" element={<FindingsPage />} />
          <Route path="/cost/:jobId" element={<CostPage />} />
          <Route path="/remediation/:jobId" element={<RemediationPage />} />
          <Route path="/diagram/:jobId" element={<DiagramPage />} />
          <Route path="/history" element={<HistoryPage />} />

          {/* Legacy redirects */}
          <Route path="/security/:jobId" element={<LegacyRedirect target="findings" />} />
          <Route path="/architecture/:jobId" element={<LegacyRedirect target="overview" />} />
          <Route path="/report/:jobId" element={<LegacyRedirect target="overview" />} />
          <Route path="/plan/:jobId" element={<LegacyRedirect target="remediation" />} />
          <Route path="/services/:jobId" element={<LegacyRedirect target="overview" />} />

          {/* Catch-all */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AppProvider>
  )
}
