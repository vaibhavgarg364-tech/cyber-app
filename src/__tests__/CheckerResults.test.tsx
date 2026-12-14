import { fireEvent, render, screen } from '@testing-library/react';
import { checkApp, checkEmail } from '../api';
import { recordUserActivity } from '../lib/userStats';
import AppChecker from '../pages/AppChecker';
import SpamChecker from '../pages/SpamChecker';

jest.mock('../api', () => ({ checkEmail: jest.fn(), checkApp: jest.fn() }));
jest.mock('../lib/userStats', () => ({ recordUserActivity: jest.fn() }));

function submitEmail(response: object) {
  jest.mocked(checkEmail).mockResolvedValueOnce(response);
  render(<SpamChecker />);
  fireEvent.change(screen.getByLabelText('Email address'), { target: { value: 'test@example.com' } });
  fireEvent.click(screen.getByRole('button', { name: 'Check Email' }));
}

function submitApp(response: object) {
  jest.mocked(checkApp).mockResolvedValueOnce(response);
  render(<AppChecker />);
  const input = screen.getByLabelText('App name or Play Store link');
  fireEvent.change(input, { target: { value: 'Sample App' } });
  fireEvent.click(screen.getByRole('button', { name: 'Check App' }));
  return input;
}

describe('Checker result accuracy', () => {
  beforeEach(() => jest.clearAllMocks());

  it.each([
    { is_safe: true, breaches: [], warning: 'Providers unavailable', risk_score: 0 },
    { is_safe: false, breaches_found: true, breaches: [{ service: 'Example', date: 'Active Account' }] },
    {},
  ])('keeps inconclusive results out of local history (%#)', async (response) => {
    submitEmail(response);
    expect(await screen.findByRole('status')).toHaveTextContent('Check incomplete');
    expect(screen.queryByText(/Risk score/)).not.toBeInTheDocument();
    expect(recordUserActivity).not.toHaveBeenCalled();
  });

  it('shows actual matches even when a source is unavailable', async () => {
    submitEmail({
      warning: 'Provider unavailable',
      breaches: [{ service: 'Example', source: 'Digital Footprint (OSINT)' }, { service: 'Sample breach' }],
    });
    expect(await screen.findByRole('status')).toHaveTextContent('Breach records found');
    expect(screen.getByText('Sample breach')).toBeInTheDocument();
    expect(screen.queryByText('Example')).not.toBeInTheDocument();
    expect(screen.getByText(/Some sources were unavailable/)).toBeInTheDocument();
    expect(recordUserActivity).toHaveBeenCalledWith('email', 'dangerous', expect.any(String));
  });

  it('keeps the email action busy until the response arrives and allows retry after failure', async () => {
    let fail!: (reason: Error) => void;
    jest.mocked(checkEmail).mockReturnValueOnce(new Promise((_, reject) => { fail = reject; }));
    render(<SpamChecker />);
    fireEvent.change(screen.getByLabelText('Email address'), { target: { value: 'test@example.org' } });
    const button = screen.getByRole('button', { name: 'Check Email' });
    fireEvent.click(button);
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute('aria-busy', 'true');
    expect(button).toHaveAccessibleName('Checking');
    fireEvent.click(button);
    expect(checkEmail).toHaveBeenCalledTimes(1);
    fail(new Error('Lookup unavailable'));
    expect(await screen.findByRole('alert')).toHaveTextContent('Lookup unavailable');
    expect(button).toBeEnabled();
    expect(button).not.toHaveAttribute('aria-busy', 'true');
    expect(button).toHaveAccessibleName('Check Email');
  });

  it('keeps supported legacy clean results', async () => {
    submitEmail({ isSafe: true, breachesFound: [], riskScore: 0 });
    expect(await screen.findByRole('status')).toHaveTextContent('No matching breaches found');
    expect(recordUserActivity).toHaveBeenCalledWith('email', 'safe', expect.any(String));
  });

  it('separates a successful store lookup from publisher verification', async () => {
    const input = submitApp({
      verdict: 'official', lookupStatus: 'confirmed', developer: 'Example', rating: 4.8,
      recommendation: 'Looks official.', playStoreLink: 'https://play.google.com/store/apps/details?id=com.example',
    });
    expect(input).toHaveAttribute('readonly');
    fireEvent.submit(input.closest('form')!);
    expect(checkApp).toHaveBeenCalledTimes(1);
    expect(await screen.findByRole('status')).toHaveTextContent('Play Store listing found');
    expect(screen.getByRole('link', { name: /View listing/ })).toBeInTheDocument();
    expect(screen.queryByText(/verified|looks official/i)).not.toBeInTheDocument();
    expect(input).not.toHaveAttribute('readonly');
    expect(recordUserActivity).toHaveBeenCalledWith('app', 'suspicious', expect.not.stringContaining('Sample App'));
  });

  it('marks a catalog result without a live lookup as unconfirmed', async () => {
    submitApp({ verdict: 'official', developer: 'Example', lookupStatus: 'unavailable' });
    expect(await screen.findByRole('status')).toHaveTextContent('Listing unconfirmed');
    expect(screen.queryByText(/verified|live play store/i)).not.toBeInTheDocument();
    expect(recordUserActivity).not.toHaveBeenCalled();
  });

  it('records impersonation warnings without storing the app name', async () => {
    submitApp({ verdict: 'fake', lookupStatus: 'confirmed', developer: 'Sample developer' });
    expect(await screen.findByRole('status')).toHaveTextContent('Possible impersonation');
    expect(recordUserActivity).toHaveBeenCalledWith('app', 'dangerous', 'Possible impersonation');
  });
});
