import { fireEvent, render, screen } from '@testing-library/react';
import Emergency from '../pages/Emergency';
import { shareEmergencyDraft } from '../lib/supabase';

jest.mock('../lib/supabase', () => ({
  canShareEmergencyDraft: true,
  shareEmergencyDraft: jest.fn(),
}));

function openDraft() {
  const onOpenChat = jest.fn();
  render(<Emergency onOpenChat={onOpenChat} setPage={jest.fn()} />);
  fireEvent.click(screen.getByRole('button', { name: /show next steps/i }));
  fireEvent.click(screen.getByRole('button', { name: /upi \/ bank fraud/i }));
  fireEvent.click(screen.getByRole('button', { name: /generate complaint draft/i }));
  return onOpenChat;
}

describe('Emergency complaint template', () => {
  const writeText = jest.fn();

  beforeEach(() => {
    jest.resetAllMocks();
    jest.requireMock('../lib/supabase').canShareEmergencyDraft = true;
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
  });

  it('immediately shows a local template and keeps it visible underneath chat', () => {
    const onOpenChat = openDraft();
    expect(screen.getByText(/complaint regarding online UPI/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /continue with CyberSaathi/i }));
    expect(onOpenChat).toHaveBeenCalledTimes(1);
    expect(screen.getByText(/complaint regarding online UPI/i)).toBeInTheDocument();
    expect(shareEmergencyDraft).not.toHaveBeenCalled();
  });

  it('supports copying without Supabase configuration', async () => {
    jest.requireMock('../lib/supabase').canShareEmergencyDraft = false;
    writeText.mockResolvedValueOnce(undefined);
    openDraft();
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /copy complaint/i }));
    expect(await screen.findByText('Copied')).toBeInTheDocument();
    expect(writeText).toHaveBeenCalledWith(expect.stringContaining('Online UPI/Banking Fraud'));
    expect(shareEmergencyDraft).not.toHaveBeenCalled();
  });

  it('reports denied clipboard access without claiming a successful copy', async () => {
    writeText.mockRejectedValueOnce(new Error('No clipboard permission'));
    openDraft();
    fireEvent.click(screen.getByRole('button', { name: /copy complaint/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/copy it manually/i);
    expect(screen.queryByText('Copied')).not.toBeInTheDocument();
  });

  it('requires consent and an explicit submission, and keeps the draft available after failure', async () => {
    (shareEmergencyDraft as jest.Mock).mockRejectedValueOnce(new Error('Offline')).mockResolvedValueOnce(undefined);
    openDraft();
    const share = screen.getByRole('button', { name: /share with Veyron/i });
    expect(share).toBeDisabled();
    const consent = screen.getByRole('checkbox');
    expect(consent).not.toBeChecked();
    expect(consent).toHaveAccessibleDescription(/session ID in Supabase/i);
    fireEvent.click(consent);
    expect(shareEmergencyDraft).not.toHaveBeenCalled();
    fireEvent.click(share);
    expect(await screen.findByRole('alert')).toHaveTextContent(/could not confirm sharing/i);
    expect(screen.getByText(/complaint regarding online UPI/i)).toBeInTheDocument();
    expect(shareEmergencyDraft).toHaveBeenCalledWith('upi', expect.stringContaining('Online UPI/Banking Fraud'));
    fireEvent.click(share);
    expect(await screen.findByRole('status')).toHaveTextContent(/shared with Veyron/i);
    expect(shareEmergencyDraft).toHaveBeenCalledTimes(2);
    expect(share).not.toBeInTheDocument();
  });
});
