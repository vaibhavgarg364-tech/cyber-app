import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import CyberSaathi from '../components/CyberSaathi';
import { chatWithSaathi } from '../api';
import { normalizeChatActions, resolveSafeChatAction } from '../lib/veyronFeatures';

jest.mock('../api', () => ({
  chatWithSaathi: jest.fn().mockResolvedValue({ response: 'Backend reply' }),
}));

describe('CyberSaathi chat', () => {
  beforeEach(() => {
    (chatWithSaathi as unknown as jest.Mock).mockResolvedValue({ response: 'Backend reply' });
  });

  it('shows intro and language preference prompt', () => {
    render(<CyberSaathi autoOpen />);
    expect(screen.getByText(/Hello! I am CyberSaathi/i)).toBeInTheDocument();
  });

  it('sends message and shows backend response', async () => {
    render(<CyberSaathi autoOpen />);
    const input = screen.getByPlaceholderText(/Ask CyberSaathi anything/i);
    fireEvent.change(input, { target: { value: 'I got a scam call' } });
    fireEvent.keyDown(input, { key: 'Enter', code: 'Enter' });

    await waitFor(() => {
      expect(screen.getByText(/Backend reply/i)).toBeInTheDocument();
    });
  });

  it('renders Listen button on assistant message and allows replaying', async () => {
    render(<CyberSaathi autoOpen />);
    const listenButtons = screen.getAllByRole('button', { name: /Listen to this response/i });
    expect(listenButtons.length).toBeGreaterThanOrEqual(1);
    fireEvent.click(listenButtons[0]);
    // Verifies button click does not throw
  });

  it('prevents duplicate submissions on rapid enter presses', async () => {
    const chatMock = chatWithSaathi as unknown as jest.Mock;
    chatMock.mockClear();

    render(<CyberSaathi autoOpen />);
    const input = screen.getByPlaceholderText(/Ask CyberSaathi anything/i);
    fireEvent.change(input, { target: { value: 'Single request check' } });
    fireEvent.keyDown(input, { key: 'Enter', code: 'Enter' });
    fireEvent.keyDown(input, { key: 'Enter', code: 'Enter' });

    await waitFor(() => {
      expect(chatMock).toHaveBeenCalledTimes(1);
    });
  });

  it('renders allowlisted Veyron tool actions, filters unsafe targets, and dispatches navigation event', async () => {
    const chatMock = chatWithSaathi as unknown as jest.Mock;
    chatMock.mockResolvedValueOnce({
      response: 'Do not scan refund QR codes. Inspect safely first.',
      incidentStage: 'PREVENTION',
      isEmergency: false,
      recommendedActions: [
        { type: 'navigate', target: 'qrshield', featureId: 'qr_shield', label: 'Inspect in QR Shield' },
        { type: 'link', target: 'javascript:alert(1)', label: 'XSS' },
        { type: 'link', target: 'https://evil-phish.example', label: 'Bad External' },
        { type: 'navigate', target: 'admin_panel', label: 'Unknown Route' },
      ],
    });

    const navEvents: string[] = [];
    const listener = (e: Event) => {
      navEvents.push((e as CustomEvent<{ page: string }>).detail.page);
    };
    window.addEventListener('cybersaathi:navigate', listener);

    try {
      render(<CyberSaathi autoOpen />);
      const input = screen.getByPlaceholderText(/Ask CyberSaathi anything/i);
      fireEvent.change(input, {
        target: { value: 'Someone sent a QR code saying I will receive a Rs 4,500 refund.' },
      });
      fireEvent.keyDown(input, { key: 'Enter', code: 'Enter' });

      await waitFor(() => {
        expect(screen.getByTestId('chat-action-qrshield')).toBeInTheDocument();
      });

      expect(screen.queryByText('XSS')).not.toBeInTheDocument();
      expect(screen.queryByText('Bad External')).not.toBeInTheDocument();
      expect(screen.queryByText('Unknown Route')).not.toBeInTheDocument();
      expect(screen.queryByText(/Crisis\? Call 1930/i)).not.toBeInTheDocument();

      fireEvent.click(screen.getByTestId('chat-action-qrshield'));
      expect(navEvents).toEqual(['qrshield']);
    } finally {
      window.removeEventListener('cybersaathi:navigate', listener);
    }
  });

  it('rejects prompt-injected links and Veyron Pro promotion during emergency state', () => {
    expect(resolveSafeChatAction({ type: 'link', target: 'javascript:alert(1)', label: 'bad' })).toBeNull();
    expect(resolveSafeChatAction({ type: 'link', target: 'https://evil.example', label: 'bad' })).toBeNull();
    expect(resolveSafeChatAction({ type: 'navigate', target: 'unknown-route', label: 'bad' })).toBeNull();

    const filtered = normalizeChatActions(
      {
        isEmergency: true,
        recommendedActions: [
          { type: 'navigate', target: 'pro', featureId: 'veyron_pro', label: 'Upgrade to Pro' },
          { type: 'call', target: '1930', label: 'Call Cyber Helpline 1930' },
          { type: 'call', target: '1930', label: 'Duplicate 1930' },
        ],
      },
      'en'
    );
    expect(filtered).toHaveLength(1);
    expect(filtered[0].target).toBe('1930');
  });
});
