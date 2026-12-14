import { fireEvent, render, screen } from '@testing-library/react';
import DashboardStats from '../components/DashboardStats';
import { LanguageProvider } from '../context/LanguageContext';
import { formatActivityPresentation, getUserActivity, UserActivity } from '../lib/userStats';

const STORAGE_KEY = 'veyron-user-activity-v1';

function renderDashboard() {
  return render(
    <LanguageProvider>
      <DashboardStats />
    </LanguageProvider>
  );
}

describe('DashboardStats & userStats formatting', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('renders clean empty state when zero records exist', () => {
    renderDashboard();
    expect(screen.getByText(/Local Scan Activity/i)).toBeInTheDocument();
    expect(screen.getByText(/No checks recorded in this browser yet/i)).toBeInTheDocument();
  });

  it('formats raw deepfake uncertainty logs into citizen language while preserving raw telemetry behind an accessible toggle', () => {
    const rawLog =
      'Content Type: landscape_or_object. Verdict: UNCERTAIN. Level: LEVEL_6_UNCERTAIN. Fusion: 0.47. Specialized: 0.45. Forensic: 0.18.';
    const records: UserActivity[] = [
      {
        id: 'df-1',
        tool: 'deepfake',
        verdict: 'suspicious',
        summary: rawLog,
        timestamp: new Date().toISOString(),
      },
    ];
    localStorage.setItem(STORAGE_KEY, JSON.stringify(records));

    renderDashboard();

    expect(screen.getByText(/Recent Browser Scan Activity/i)).toBeInTheDocument();
    expect(screen.getByText(/1 recorded locally/i)).toBeInTheDocument();
    expect(screen.getByText('Image authenticity uncertain')).toBeInTheDocument();
    expect(screen.getByTestId('activity-meta')).toHaveTextContent(/Deepfake Detector/i);
    expect(screen.queryByTestId('activity-technical-detail')).not.toBeInTheDocument();

    const toggle = screen.getByTestId('activity-details-toggle');
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(toggle);

    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByTestId('activity-technical-detail')).toHaveTextContent('LEVEL_6_UNCERTAIN');
  });

  it('handles 100 stored records accurately without changing counts or crashing on mixed long URLs & Hindi', () => {
    const now = Date.now();
    const list: UserActivity[] = [
      {
        id: 'link-long',
        tool: 'link',
        verdict: 'dangerous',
        summary:
          'High-risk credential harvesting domain flagged at https://very-long-phishing-bank-verification-domain.example.com/auth/login?token=1234567890abcdef',
        timestamp: new Date(now).toISOString(),
      },
      {
        id: 'qr-hi',
        tool: 'qr',
        verdict: 'safe',
        summary: 'संदिग्ध UPI रिफंड अनुरोध नहीं मिला — सत्यापित QR कोड',
        timestamp: new Date(now - 60_000).toISOString(),
      },
    ];
    for (let i = 2; i < 100; i++) {
      list.push({
        id: `rec-${i}`,
        tool: 'email',
        verdict: i % 3 === 0 ? 'dangerous' : i % 3 === 1 ? 'suspicious' : 'safe',
        summary: `Record ${i}`,
        timestamp: new Date(now - i * 60_000).toISOString(),
      });
    }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list));

    const stats = getUserActivity();
    expect(stats.completedChecks).toBe(100);
    expect(stats.recent).toHaveLength(6);

    renderDashboard();
    expect(screen.getByText(/100 recorded locally/i)).toBeInTheDocument();
    expect(screen.getAllByTestId('activity-meta')).toHaveLength(3);
    expect(screen.getByText(/संदिग्ध UPI रिफंड अनुरोध/i)).toBeInTheDocument();
  });

  it('never converts uncertainty verdict into definitive safe or fake verdict', () => {
    const formatted = formatActivityPresentation(
      {
        id: 'u1',
        tool: 'deepfake',
        verdict: 'suspicious',
        summary: 'Content Type: portrait_face. Verdict: UNCERTAIN. Level: LEVEL_6_UNCERTAIN. Fusion: 0.49.',
        timestamp: new Date().toISOString(),
      },
      'en'
    );
    expect(formatted.headline.toLowerCase()).toContain('uncertain');
    expect(formatted.technicalDetail).toContain('LEVEL_6_UNCERTAIN');
  });
});
