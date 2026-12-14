import React from 'react';
import { fireEvent, render, screen, waitFor, act } from '@testing-library/react';
import QRShield from '../pages/QRShield';
import { scanQR, scanQRPayload } from '../api';

jest.mock('../api', () => ({
  scanQR: jest.fn(),
  scanQRPayload: jest.fn(),
}));

// Mock framer-motion to render children directly
jest.mock('framer-motion', () => ({
  motion: {
    div: ({ children, className, ...props }: React.HTMLAttributes<HTMLDivElement>) => (
      <div className={className} {...props}>
        {children}
      </div>
    ),
  },
  AnimatePresence: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

describe('QR Shield Camera Viewfinder & Controls', () => {
  let mockStream: MediaStream;
  let mockTrackStop: jest.Mock;

  const qr = {
    verdict: 'SAFE',
    raw_payload: 'https://example.com/login',
    payload_type: 'url',
    risk_score: 10,
    englishSummary: 'Private details from the scanned code',
  };

  function provideDetector(detect: jest.Mock) {
    Object.defineProperty(window, 'BarcodeDetector', {
      value: jest.fn(() => ({ detect })), configurable: true,
    });
  }

  async function openCamera() {
    render(<QRShield />);
    fireEvent.click(screen.getByText(/Camera Scanner/i));
    await act(async () => {
      fireEvent.click(screen.getByText(/Open Camera Viewfinder/i));
    });
  }

  afterEach(() => {
    jest.useRealTimers();
    Reflect.deleteProperty(window, 'BarcodeDetector');
  });

  beforeEach(() => {
    jest.clearAllMocks();
    localStorage.clear();

    mockTrackStop = jest.fn();
    mockStream = {
      getTracks: jest.fn().mockReturnValue([
        { stop: mockTrackStop, kind: 'video' },
      ]),
    } as unknown as MediaStream;

    // Mock HTMLMediaElement & HTMLVideoElement methods and dimensions
    window.HTMLMediaElement.prototype.play = jest.fn().mockResolvedValue(undefined);
    window.HTMLMediaElement.prototype.pause = jest.fn();
    Object.defineProperty(HTMLVideoElement.prototype, 'videoWidth', { get: () => 640, configurable: true });
    Object.defineProperty(HTMLVideoElement.prototype, 'videoHeight', { get: () => 480, configurable: true });
    Object.defineProperty(HTMLVideoElement.prototype, 'readyState', { get: () => 4, configurable: true });

    // Mock HTMLCanvasElement for Jest jsdom
    HTMLCanvasElement.prototype.getContext = jest.fn().mockReturnValue({
      drawImage: jest.fn(),
    }) as unknown as typeof HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.toBlob = jest.fn((callback: BlobCallback) => {
      callback(new Blob(['fake-image-bytes'], { type: 'image/jpeg' }));
    });

    // Mock navigator.mediaDevices
    Object.defineProperty(navigator, 'mediaDevices', {
      writable: true,
      value: {
        getUserMedia: jest.fn().mockResolvedValue(mockStream),
        enumerateDevices: jest.fn().mockResolvedValue([
          { deviceId: 'cam1', kind: 'videoinput', label: 'Front Camera' },
        ]),
      },
    });
  });

  it('renders camera tab with starter card and persistent video element', async () => {
    render(<QRShield />);

    // Click Camera Scanner tab
    const cameraTabBtn = screen.getByText(/Camera Scanner/i);
    fireEvent.click(cameraTabBtn);

    // Starter card elements should be visible
    expect(screen.getByText(/Live Camera QR Scanner/i)).toBeInTheDocument();
    expect(screen.getByText(/Open Camera Viewfinder/i)).toBeInTheDocument();

    // Video element must exist in DOM even when inactive
    const video = document.querySelector('video');
    expect(video).toBeInTheDocument();
    expect(video).toHaveAttribute('playsinline');
    expect(video?.muted).toBe(true);
  });

  it('starts camera stream, reveals viewfinder and displays capture controls', async () => {
    provideDetector(jest.fn().mockResolvedValue([]));
    render(<QRShield />);

    // Switch to Camera Scanner tab
    fireEvent.click(screen.getByText(/Camera Scanner/i));

    const startBtn = screen.getByText(/Open Camera Viewfinder/i);
    await act(async () => {
      fireEvent.click(startBtn);
    });

    // Verify getUserMedia was called
    await waitFor(() => {
      expect(navigator.mediaDevices.getUserMedia).toHaveBeenCalled();
    });

    // Viewfinder controls should now be visible
    await waitFor(() => {
      expect(screen.getByText(/Upload one frame/i)).toBeInTheDocument();
      expect(screen.getByText(/Auto-scan ON/i)).toBeInTheDocument();
      expect(screen.getByText(/Stop/i)).toBeInTheDocument();
    });

    // Auto-scan toggle can be switched off/on
    const autoScanBtn = screen.getByText(/Auto-scan ON/i);
    fireEvent.click(autoScanBtn);
    expect(screen.getByText(/Auto-scan OFF/i)).toBeInTheDocument();

    // Stop button stops stream and returns to starter screen
    const stopBtn = screen.getByText(/Stop/i);
    fireEvent.click(stopBtn);
    expect(mockTrackStop).toHaveBeenCalled();

    await waitFor(() => {
      expect(screen.getByText(/Open Camera Viewfinder/i)).toBeInTheDocument();
    });
  });

  it('handles camera permission denial gracefully with retry option', async () => {
    const permError = new Error('Permission denied');
    permError.name = 'NotAllowedError';
    (navigator.mediaDevices.getUserMedia as jest.Mock).mockRejectedValueOnce(permError);

    render(<QRShield />);
    fireEvent.click(screen.getByText(/Camera Scanner/i));

    const startBtn = screen.getByText(/Open Camera Viewfinder/i);
    await act(async () => {
      fireEvent.click(startBtn);
    });

    await waitFor(() => {
      expect(screen.getByText(/Camera permission denied/i)).toBeInTheDocument();
      expect(screen.getByText(/Retry Camera Access/i)).toBeInTheDocument();
    });
  });

  it('uploads only one frame after an explicit request on a browser without a QR detector', async () => {
    jest.useFakeTimers();
    (scanQR as jest.Mock).mockResolvedValueOnce(qr);
    await openCamera();
    expect(screen.getByText(/Auto-scan is off/i)).toBeInTheDocument();
    await act(async () => { jest.advanceTimersByTime(3600); });
    expect(scanQR).not.toHaveBeenCalled();
    expect(scanQRPayload).not.toHaveBeenCalled();

    await act(async () => {
      fireEvent.click(screen.getByText(/Upload one frame/i));
    });
    expect(scanQR).toHaveBeenCalledTimes(1);
    expect(scanQR).toHaveBeenCalledWith(expect.any(Blob));
    expect(screen.getByText(/NO KNOWN THREAT DETECTED/i)).toBeInTheDocument();
    expect(screen.getByText(qr.raw_payload)).toBeInTheDocument();
    expect(mockTrackStop).toHaveBeenCalled();
    expect(localStorage.getItem('veyron-user-activity-v1')).not.toContain(qr.englishSummary);
  });

  it('checks frames locally and sends only a decoded payload on a match', async () => {
    jest.useFakeTimers();
    const detect = jest.fn().mockResolvedValueOnce([]).mockResolvedValueOnce([{ rawValue: qr.raw_payload }]);
    provideDetector(detect);
    (scanQRPayload as jest.Mock).mockResolvedValueOnce(qr);
    await openCamera();
    expect(screen.getByText(/sends the decoded text/i)).toBeInTheDocument();
    await act(async () => { jest.advanceTimersByTime(900); });
    expect(detect).toHaveBeenCalledWith(document.querySelector('video'));
    expect(scanQR).not.toHaveBeenCalled();
    expect(scanQRPayload).not.toHaveBeenCalled();

    await act(async () => { jest.advanceTimersByTime(900); });
    expect(scanQRPayload).toHaveBeenCalledTimes(1);
    expect(scanQRPayload).toHaveBeenCalledWith(qr.raw_payload);
    expect(scanQR).not.toHaveBeenCalled();
    expect(HTMLCanvasElement.prototype.toBlob).not.toHaveBeenCalled();
    expect(mockTrackStop).toHaveBeenCalled();
    expect(screen.getByText(qr.raw_payload)).toBeInTheDocument();
  });

  it('leaves uploads manual if the browser cannot decode QR codes', async () => {
    jest.useFakeTimers();
    provideDetector(jest.fn().mockRejectedValue(new Error('Unsupported format')));
    await openCamera();
    await act(async () => { jest.advanceTimersByTime(900); });
    expect(screen.getByText(/Auto-scan is off/i)).toBeInTheDocument();
    expect(scanQR).not.toHaveBeenCalled();
    expect(scanQRPayload).not.toHaveBeenCalled();
  });

  it('discards a local detection that finishes after Stop', async () => {
    jest.useFakeTimers();
    let finish!: (codes: { rawValue: string }[]) => void;
    provideDetector(jest.fn(() => new Promise((resolve) => { finish = resolve; })));
    await openCamera();
    await act(async () => { jest.advanceTimersByTime(900); });
    fireEvent.click(screen.getByText(/^Stop$/i));
    await act(async () => { finish([{ rawValue: qr.raw_payload }]); });
    expect(scanQRPayload).not.toHaveBeenCalled();
    expect(scanQR).not.toHaveBeenCalled();
  });

  it('ignores a server response when the user changes tabs during upload', async () => {
    let finish!: (value: typeof qr) => void;
    (scanQR as jest.Mock).mockReturnValueOnce(new Promise((resolve) => { finish = resolve; }));
    await openCamera();
    await act(async () => { fireEvent.click(screen.getByText(/Upload one frame/i)); });
    expect(scanQR).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByText(/Payload Inspector/i));
    await act(async () => { finish(qr); });
    expect(mockTrackStop).toHaveBeenCalled();
    expect(screen.queryByText(qr.raw_payload)).not.toBeInTheDocument();
    expect(localStorage.getItem('veyron-user-activity-v1')).toBeNull();
  });

  it('releases a late permission grant after leaving the camera tab', async () => {
    let grant!: (stream: MediaStream) => void;
    (navigator.mediaDevices.getUserMedia as jest.Mock).mockReturnValueOnce(
      new Promise((resolve) => { grant = resolve; })
    );
    await openCamera();
    fireEvent.click(screen.getByText(/Upload Image/i));
    await act(async () => { grant(mockStream); });
    expect(mockTrackStop).toHaveBeenCalled();
    expect(window.HTMLMediaElement.prototype.play).not.toHaveBeenCalled();
  });
});
