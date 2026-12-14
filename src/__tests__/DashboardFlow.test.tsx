import { StrictMode } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import App from '../App';
import { scanLink } from '../api';
import { getUserActivity } from '../lib/userStats';
import LinkScanner from '../pages/LinkScanner';
import DashboardStats from '../components/DashboardStats';

jest.mock('../api', () => ({ scanLink: jest.fn() }));

describe('Dashboard and link scans', () => {
  beforeEach(() => {
    localStorage.clear();
    window.history.replaceState({}, '', '/');
    window.scrollTo = jest.fn();
    jest.mocked(scanLink).mockReset();
  });

  afterEach(() => jest.restoreAllMocks());

  it('submits one request from the dashboard without copying the URL into navigation or history', async () => {
    const raw = 'example.com/sample?ref=private';
    jest.mocked(scanLink).mockResolvedValue({ overall_status: 'Moderate Risk', threat_indicators: [raw] });
    render(<StrictMode><App /></StrictMode>);
    const input = screen.getByRole('textbox', { name: 'Link or domain' });
    fireEvent.change(input, { target: { value: raw } });
    fireEvent.click(screen.getByRole('button', { name: 'Scan link' }));
    expect(await screen.findByRole('heading', { name: 'Security Sources' })).toBeInTheDocument();
    expect(scanLink).toHaveBeenCalledTimes(1);
    expect(scanLink).toHaveBeenCalledWith('https://' + raw);
    expect(window.location.hash).toBe('#/scanner');
    expect(JSON.stringify(getUserActivity())).not.toContain(raw);
    fireEvent.click(screen.getByRole('button', { name: 'Dashboard' }));
    expect(await screen.findByText('Link check · Moderate Risk')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Clear history' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(getUserActivity().completedChecks).toBe(1);
    fireEvent.click(screen.getByRole('button', { name: 'Clear history' }));
    fireEvent.click(screen.getByRole('button', { name: 'Delete all' }));
    expect(getUserActivity().completedChecks).toBe(0);
    expect(screen.getByText(/No checks recorded/)).toBeInTheDocument();
  });

  it('restores the scan button when a request completes', async () => {
    jest.mocked(scanLink).mockResolvedValueOnce({ overall_status: 'Unknown' });
    render(<LinkScanner />);
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'example.org' } });
    const button = screen.getByRole('button', { name: 'Scan link' });
    fireEvent.click(button);
    expect(button).toHaveAttribute('aria-busy', 'true');
    expect(button).toHaveAccessibleName('Scanning');
    expect(button).toBeDisabled();
    expect(await screen.findByRole('heading', { name: 'Security Sources' })).toBeInTheDocument();
    expect(button).toBeEnabled();
    expect(button).not.toHaveAttribute('aria-busy', 'true');
    expect(button).toHaveAccessibleName('Scan link');
  });

  it('does not submit empty inputs or links containing credentials', () => {
    render(<LinkScanner />);
    const submit = screen.getByRole('button', { name: 'Scan link' });
    fireEvent.click(submit);
    expect(screen.getByRole('alert')).toBeInTheDocument();
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'https://user:pass@example.org' } });
    fireEvent.click(submit);
    expect(scanLink).not.toHaveBeenCalled();
  });

  it.each([
    ['Unknown', 'suspicious'], ['Blocked', 'suspicious'], ['Moderate Risk', 'suspicious'],
    ['Dangerous', 'dangerous'], ['Trusted', 'safe'], ['Low Risk', 'safe'], ['Suspicious', 'suspicious'],
  ])('stores %s in its proper history category', async (status, category) => {
    jest.mocked(scanLink).mockResolvedValue({ overall_status: status });
    render(<LinkScanner initialUrl="https://example.org" />);
    await waitFor(() => expect(getUserActivity().recent[0]?.verdict).toBe(category));
    if (status === 'Unknown' || status === 'Blocked') {
      expect(screen.queryByText('Risk Score')).not.toBeInTheDocument();
    }
  });

  it('keeps completed results visible without browser storage', async () => {
    jest.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('Unavailable'); });
    jest.mocked(scanLink).mockResolvedValue({ overall_status: 'Suspicious' });
    render(<LinkScanner initialUrl="https://example.org" />);
    expect(await screen.findByRole('status')).toHaveTextContent('Suspicious');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('ignores incomplete records instead of counting them as low risk', () => {
    localStorage.setItem('veyron-user-activity-v1', JSON.stringify([{}, { tool: 'link', id: 'broken' }]));
    render(<DashboardStats />);
    expect(screen.getByText(/No checks recorded/)).toBeInTheDocument();
  });
});
