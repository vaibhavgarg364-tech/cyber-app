import BusyLabel from '../components/ui/BusyLabel';
import CopyButton from '../components/ui/CopyButton';
import { useState, useRef, useEffect, useCallback } from 'react';
import {
  QrCode, Camera, Upload, ShieldCheck, ShieldAlert, AlertTriangle, CheckCircle,
  ExternalLink, Wifi, Globe, UserCheck, FileText,
  RotateCcw, Info, Lock, Unlock, Zap, ZapOff, LucideIcon,
} from 'lucide-react';
import { useLang } from '../context/LanguageContext';
import { scanQR, scanQRPayload } from '../api';
import { recordUserActivity } from '../lib/userStats';
import { ActionButton, PageHeader, PageShell, Surface } from '../components/ui/DesignSystem';

type Tab = 'camera' | 'upload' | 'text';
type RiskLabel = 'HIGH RISK' | 'SUSPICIOUS' | 'NO KNOWN THREAT DETECTED' | 'INSUFFICIENT EVIDENCE' | 'SCAN FAILED';
type PayloadType = 'url' | 'upi' | 'wifi' | 'contact' | 'text';

interface QrScanResult {
  payload_type: PayloadType;
  raw_payload?: string;
  verdict: string;
  risk_level?: RiskLabel;
  risk_score: number;
  action_url?: string;
  parsed_data: {
    payee_name?: string;
    payee_vpa?: string;
    amount?: number | string;
    transaction_note?: string;
    ssid?: string;
    security_type?: string;
    hostname?: string;
    overall_status?: string;
    name?: string;
    organization?: string;
    phone_numbers?: string[];
    [key: string]: unknown;
  };
  threat_indicators: string[];
  recommendations: string[];
  englishSummary?: string;
  hindiSummary?: string;
}

function normalizeRiskLabel(raw?: string): RiskLabel {
  const s = (raw || '').toUpperCase().trim();
  if (s === 'UNSAFE' || s.includes('HIGH') || s.includes('DANGER') || s.includes('MALICIOUS') || s.includes('BLOCKED')) return 'HIGH RISK';
  if (s.includes('SUSPICIOUS') || s.includes('RISKY')) return 'SUSPICIOUS';
  if (s.includes('FAIL')) return 'SCAN FAILED';
  if (s.includes('INSUFFICIENT')) return 'INSUFFICIENT EVIDENCE';
  if (s.includes('NO KNOWN') || s === 'SAFE' || s.includes('CLEAN') || s.includes('TRUSTED') || s.includes('LOW')) return 'NO KNOWN THREAT DETECTED';
  return 'INSUFFICIENT EVIDENCE';
}

function mapQRVerdict(v?: string): 'safe' | 'suspicious' | 'dangerous' {
  const norm = normalizeRiskLabel(v);
  if (norm === 'NO KNOWN THREAT DETECTED') return 'safe';
  if (norm === 'HIGH RISK') return 'dangerous';
  return 'suspicious';
}

type QRDetector = { detect: (source: HTMLVideoElement) => Promise<Array<{ rawValue?: string }>> };

function createQRDetector(): QRDetector | null {
  const Detector = (window as Window & {
    BarcodeDetector?: new (options: { formats: string[] }) => QRDetector;
  }).BarcodeDetector;
  try {
    return Detector ? new Detector({ formats: ['qr_code'] }) : null;
  } catch {
    return null;
  }
}

function saveScanSummary(data: QrScanResult) {
  // A decoded QR summary can contain payment, Wi-Fi, or contact details.
  const label = normalizeRiskLabel(data.risk_level || data.verdict);
  recordUserActivity('qr', mapQRVerdict(label), label);
}

export default function QRShield() {
  const { t } = useLang();
  const [activeTab, setActiveTab] = useState<Tab>('upload');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<QrScanResult | null>(null);

  const [dragOver, setDragOver] = useState(false);
  const [uploadedPreview, setUploadedPreview] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [manualText, setManualText] = useState('');

  const videoRef = useRef<HTMLVideoElement>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [isStartingCamera, setIsStartingCamera] = useState(false);
  const [detector, setDetector] = useState(createQRDetector);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [videoDevices, setVideoDevices] = useState<MediaDeviceInfo[]>([]);
  const [currentDeviceIndex, setCurrentDeviceIndex] = useState(0);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [scanFeedback, setScanFeedback] = useState<string | null>(null);
  const [autoScanEnabled, setAutoScanEnabled] = useState(true);
  const [isCapturing, setIsCapturing] = useState(false);
  const streamRef = useRef<MediaStream | null>(null);
  const requestId = useRef(0);


  const stopCamera = useCallback(() => {
    // Invalidate pending camera permissions, frame detection, and server responses.
    requestId.current += 1;
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setIsCapturing(false);
    setCameraActive(false);
    setIsStartingCamera(false);
    setLoading(false);
  }, []);

  useEffect(() => stopCamera, [stopCamera]);

  function switchTab(tab: Tab) {
    if (activeTab === tab) return;
    stopCamera();
    setActiveTab(tab);
    setResult(null);
    setError(null);
    setCameraError(null);
    setScanFeedback(null);
  }

  async function startCamera(targetIndex?: number, mode = facingMode) {
    stopCamera();
    const id = requestId.current;
    setCameraError(null);
    setScanFeedback(null);
    setResult(null);
    setError(null);
    setIsStartingCamera(true);
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error(t('This browser cannot access the camera.', 'यह ब्राउज़र कैमरे का उपयोग नहीं कर सकता।'));
      }
      const deviceId = targetIndex === undefined ? undefined : videoDevices[targetIndex]?.deviceId;
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          ...(deviceId ? { deviceId: { exact: deviceId } } : { facingMode: mode }),
          width: { ideal: 1280 }, height: { ideal: 720 },
        },
      });
      if (requestId.current !== id) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      streamRef.current = stream;
      const video = videoRef.current;
      if (!video) throw new Error(t('Camera preview unavailable.', 'कैमरा प्रीव्यू उपलब्ध नहीं है।'));
      video.srcObject = stream;
      await video.play();
      if (requestId.current !== id) return;
      setCameraActive(true);

      if (navigator.mediaDevices.enumerateDevices) {
        const activeId = stream.getTracks()[0]?.getSettings?.().deviceId;
        const devices = await navigator.mediaDevices.enumerateDevices().catch(() => []);
        if (requestId.current !== id) return;
        const inputs = devices.filter((d) => d.kind === 'videoinput');
        const index = inputs.findIndex((d) => d.deviceId === activeId);
        setVideoDevices(inputs);
        setCurrentDeviceIndex(index >= 0 ? index : targetIndex ?? 0);
      }
    } catch (err: unknown) {
      if (requestId.current !== id) return;
      stopCamera();
      setCameraError(err instanceof Error && err.name === 'NotAllowedError'
        ? t('Camera permission denied. Allow access in your browser settings and try again.', 'कैमरे की अनुमति नहीं मिली। ब्राउज़र सेटिंग में कैमरे की अनुमति देकर फिर से कोशिश करें।')
        : t('Could not open the camera. Try again or upload an image.', 'कैमरा नहीं खुला। फिर से कोशिश करें या छवि अपलोड करें।'));
    } finally {
      if (requestId.current === id) setIsStartingCamera(false);
    }
  }

  function switchCamera() {
    if (videoDevices.length > 1) {
      void startCamera((currentDeviceIndex + 1) % videoDevices.length);
    } else {
      const mode = facingMode === 'environment' ? 'user' : 'environment';
      setFacingMode(mode);
      void startCamera(undefined, mode);
    }
  }

  const handleAnalyzePayload = useCallback(async (payloadToScan?: string) => {
    const text = (payloadToScan || manualText).trim();
    if (!text) return;
    const id = ++requestId.current;
    setError(null);
    setResult(null);
    setLoading(true);
    try {
      const data = await scanQRPayload(text);
      if (requestId.current !== id) return;
      setResult(data);
      saveScanSummary(data);
    } catch (err: unknown) {
      if (requestId.current === id) {
        setError(err instanceof Error ? err.message : t('Could not check this QR code.', 'इस क्यूआर कोड की जाँच नहीं हो सकी।'));
      }
    } finally {
      if (requestId.current === id) setLoading(false);
    }
  }, [manualText, t]);

  useEffect(() => {
    if (!cameraActive || !detector || !autoScanEnabled || isCapturing || loading || result) return;
    const id = requestId.current;
    let cancelled = false;
    let detecting = false;
    const interval = window.setInterval(async () => {
      const video = videoRef.current;
      if (detecting || id !== requestId.current || !video || video.readyState < 2) return;
      detecting = true;
      try {
        const codes = await detector.detect(video);
        const text = codes[0]?.rawValue?.trim();
        if (cancelled || id !== requestId.current || !text) return;
        stopCamera();
        void handleAnalyzePayload(text);
      } catch {
        // Browsers can expose BarcodeDetector without supporting QR codes.
        if (!cancelled && id === requestId.current) setDetector(null);
      } finally {
        detecting = false;
      }
    }, 900);
    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, [cameraActive, detector, autoScanEnabled, isCapturing, loading, result, stopCamera, handleAnalyzePayload]);

  // A frame may leave the device only after a deliberate upload button press.
  async function captureCameraFrame() {
    const video = videoRef.current;
    if (!video || !cameraActive || isCapturing) return;
    if (!video.videoWidth || !video.videoHeight || video.readyState < 2) {
      setScanFeedback(t('The camera is still starting. Try again in a moment.', 'कैमरा शुरू हो रहा है। कुछ देर बाद फिर कोशिश करें।'));
      return;
    }
    const id = ++requestId.current;
    setIsCapturing(true);
    setScanFeedback(null);
    try {
      const canvas = document.createElement('canvas');
      const scale = Math.min(1, 1280 / Math.max(video.videoWidth, video.videoHeight));
      canvas.width = Math.round(video.videoWidth * scale);
      canvas.height = Math.round(video.videoHeight * scale);
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Camera unavailable');
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.90));
      if (requestId.current !== id) return;
      if (!blob) throw new Error('Frame unavailable');
      const data = await scanQR(blob);
      if (requestId.current !== id) return;
      if (!data?.raw_payload) {
        setScanFeedback(t('No QR code found. Move closer and try again.', 'क्यूआर कोड नहीं मिला। पास जाकर फिर कोशिश करें।'));
        return;
      }
      stopCamera();
      setResult(data);
      saveScanSummary(data);
    } catch {
      if (requestId.current === id) {
        setScanFeedback(t('Could not check this frame. Check your connection and try a clearer image.', 'फ़्रेम की जाँच नहीं हो सकी। अपना कनेक्शन जाँचें और अधिक स्पष्ट छवि के साथ फिर कोशिश करें।'));
      }
    } finally {
      if (requestId.current === id) setIsCapturing(false);
    }
  }

  const handleFileUpload = async (file: File) => {
    if (!file) return;
    const id = ++requestId.current;
    if (file.size > 10 * 1024 * 1024) {
      setResult(null);
      setLoading(false);
      setUploadedPreview(null);
      setError(t('File size exceeds 10MB limit. Please upload a smaller image file.', 'फ़ाइल 10MB सीमा से अधिक है। कृपया छोटी छवि अपलोड करें।'));
      return;
    }
    setError(null);
    setResult(null);

    const reader = new FileReader();
    reader.onload = () => {
      if (id === requestId.current) setUploadedPreview(reader.result as string);
    };
    reader.readAsDataURL(file);

    setLoading(true);
    try {
      const data = await scanQR(file);
      if (id !== requestId.current) return;
      setResult(data);
      saveScanSummary(data);
    } catch (err: unknown) {
      if (id === requestId.current) {
        setError(err instanceof Error ? err.message : t('Could not read this image.', 'इस छवि को पढ़ा नहीं जा सका।'));
      }
    } finally {
      if (id === requestId.current) setLoading(false);
    }
  };

  const loadSample = (sampleText: string) => {
    setManualText(sampleText);
    handleAnalyzePayload(sampleText);
  };

  const verdictStyles: Record<RiskLabel, {
    bg: string;
    badge: string;
    icon: LucideIcon;
    title: string;
    meterBg: string;
  }> = {
    'HIGH RISK': {
      bg: 'bg-red-50 border-red-200 text-red-700',
      badge: 'bg-red-50 text-red-700 border-red-200',
      icon: ShieldAlert,
      title: t('HIGH RISK', 'उच्च जोखिम - खतरा संभावित'),
      meterBg: 'bg-red-500',
    },
    'SUSPICIOUS': {
      bg: 'bg-amber-50 border-amber-200 text-amber-800',
      badge: 'bg-amber-50 text-amber-800 border-amber-200',
      icon: AlertTriangle,
      title: t('SUSPICIOUS', 'संदिग्ध - सावधानी बरतें'),
      meterBg: 'bg-amber-500',
    },
    'NO KNOWN THREAT DETECTED': {
      bg: 'bg-emerald-50 border-emerald-200 text-emerald-700',
      badge: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      icon: CheckCircle,
      title: t('NO KNOWN THREAT DETECTED', 'कोई ज्ञात खतरा नहीं मिला'),
      meterBg: 'bg-emerald-500',
    },
    'INSUFFICIENT EVIDENCE': {
      bg: 'bg-veyron-surface border-veyron-edge text-veyron-secondary',
      badge: 'bg-veyron-raised text-veyron-secondary border-veyron-edge',
      icon: Info,
      title: t('INSUFFICIENT EVIDENCE', 'अपर्याप्त साक्ष्य - असत्यापित'),
      meterBg: 'bg-slate-400',
    },
    'SCAN FAILED': {
      bg: 'bg-rose-50 border-rose-200 text-rose-700',
      badge: 'bg-rose-50 text-rose-700 border-rose-200',
      icon: AlertTriangle,
      title: t('SCAN FAILED', 'स्कैन असफल'),
      meterBg: 'bg-rose-500',
    },
  };

  const cameraNotice = detector && autoScanEnabled
    ? t(
      'Auto-scan reads codes on this device and sends the decoded text to Veyron for analysis. Only the upload button sends a camera frame.',
      'ऑटो-स्कैन इस डिवाइस पर कोड पढ़ता है और जाँच के लिए उसका टेक्स्ट वेरॉन को भेजता है। कैमरे का फ़्रेम केवल अपलोड बटन दबाने पर भेजा जाता है।'
    )
    : t(
      'Auto-scan is off. Use the upload button to send one camera frame to Veyron for analysis.',
      'ऑटो-स्कैन बंद है। जाँच के लिए कैमरे का एक फ़्रेम वेरॉन को भेजने के लिए अपलोड बटन दबाएँ।'
    );

  const currentLabel = normalizeRiskLabel(result?.risk_level || result?.verdict);
  const showScore = currentLabel !== 'SCAN FAILED' && currentLabel !== 'INSUFFICIENT EVIDENCE'
    && Number.isFinite(result?.risk_score);
  const vConfig = result ? verdictStyles[currentLabel] : verdictStyles['NO KNOWN THREAT DETECTED'];

  return (
    <PageShell maxWidth="4xl">
      <PageHeader
        tool="qrshield"
        title={t('QR Shield', 'क्यूआर शील्ड')}
        subtitle={t(
          'Preview links, UPI payments, Wi-Fi and contact details before you act.',
          'भुगतान करने या लिंक खोलने से पहले यूआरएल, यूपीआई, वाई-फाई और संपर्क पेलोड की सुरक्षा जांचें।'
        )}
      />

      {/* Input Method Selector */}
      <div className="grid grid-cols-3 gap-1 p-1 bg-veyron-surface border border-veyron-line rounded-[10px] mb-6">
        <button
          type="button"
          onClick={() => switchTab('upload')}
          aria-pressed={activeTab === 'upload'}
          className={`flex flex-col sm:flex-row items-center justify-start sm:justify-center gap-1 sm:gap-2 py-2 sm:py-0 sm:h-10 px-1.5 sm:px-3 rounded-[7px] text-[11px] sm:text-sm font-medium transition-colors sm:whitespace-nowrap ${
            activeTab === 'upload'
              ? 'bg-blue-50 text-veyron-brand border border-blue-200'
              : 'text-veyron-secondary hover:text-veyron-brand border border-transparent'
          }`}
        >
          <Upload className="w-4 h-4 flex-shrink-0" strokeWidth={1.75} />
          <span>{t('Upload Image', 'छवि अपलोड')}</span>
        </button>
        <button
          type="button"
          onClick={() => switchTab('camera')}
          aria-pressed={activeTab === 'camera'}
          className={`flex flex-col sm:flex-row items-center justify-start sm:justify-center gap-1 sm:gap-2 py-2 sm:py-0 sm:h-10 px-1.5 sm:px-3 rounded-[7px] text-[11px] sm:text-sm font-medium transition-colors sm:whitespace-nowrap ${
            activeTab === 'camera'
              ? 'bg-blue-50 text-veyron-brand border border-blue-200'
              : 'text-veyron-secondary hover:text-veyron-brand border border-transparent'
          }`}
        >
          <Camera className="w-4 h-4 flex-shrink-0" strokeWidth={1.75} />
          <span>{t('Camera Scanner', 'कैमरा स्कैनर')}</span>
        </button>
        <button
          type="button"
          onClick={() => switchTab('text')}
          aria-pressed={activeTab === 'text'}
          className={`flex flex-col sm:flex-row items-center justify-start sm:justify-center gap-1 sm:gap-2 py-2 sm:py-0 sm:h-10 px-1.5 sm:px-3 rounded-[7px] text-[11px] sm:text-sm font-medium transition-colors sm:whitespace-nowrap ${
            activeTab === 'text'
              ? 'bg-blue-50 text-veyron-brand border border-blue-200'
              : 'text-veyron-secondary hover:text-veyron-brand border border-transparent'
          }`}
        >
          <FileText className="w-4 h-4 flex-shrink-0" strokeWidth={1.75} />
          <span>{t('Payload Inspector', 'पेलोड जांच')}</span>
        </button>
      </div>

      {/* Main Input Panels */}
      {activeTab === 'upload' && (
        <Surface className="p-5 sm:p-6 mb-8 text-center">
          <div
            onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragOver(false);
              if (e.dataTransfer.files?.[0]) handleFileUpload(e.dataTransfer.files[0]);
            }}
            onClick={() => fileInputRef.current?.click()}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                fileInputRef.current?.click();
              }
            }}
            className={`border border-dashed rounded-[10px] p-5 sm:p-8 cursor-pointer transition-colors ${
              dragOver
                ? 'border-veyron-brand bg-blue-50'
                : 'border-veyron-edge hover:border-veyron-brand bg-veyron-canvas hover:bg-blue-50'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              onClick={e => { e.stopPropagation(); e.currentTarget.value = ''; }}
              accept="image/png,image/jpeg,image/webp,image/jpg"
              className="hidden"
              onChange={(e) => {
                if (e.target.files?.[0]) handleFileUpload(e.target.files[0]);
              }}
            />

            {uploadedPreview ? (
              <div className="flex flex-col items-center">
                <img
                  src={uploadedPreview}
                  alt="Uploaded QR Code"
                  className="max-h-48 rounded-[8px] border border-veyron-line mb-4 object-contain"
                />
                <p className="text-xs text-veyron-secondary">{t('Click or drag another image to replace', 'बदलने के लिए दूसरी छवि चुनें')}</p>
              </div>
            ) : (
              <div className="flex flex-col items-center">
                <div className="w-12 h-12 rounded-[10px] bg-veyron-raised border border-veyron-line flex items-center justify-center text-veyron-brand mb-4">
                  <QrCode className="w-6 h-6" strokeWidth={1.75} />
                </div>
                <h3 className="font-medium text-base text-veyron-ink mb-1">
                  {t('Upload a QR code image', 'क्यूआर कोड छवि यहाँ खींचें')}
                </h3>
                <p className="text-veyron-muted text-[13px] sm:text-sm mb-5">
                  {t('PNG, JPG or WebP up to 10 MB', 'PNG, JPG या WebP, अधिकतम 10 MB')}
                </p>
                <span className="inline-flex items-center px-5 h-11 bg-veyron-brand text-white rounded-control text-sm font-semibold">
                  {t('Choose image', 'फ़ाइल चुनें')}
                </span>
              </div>
            )}
          </div>
        </Surface>
      )}

      {activeTab === 'camera' && (
        <Surface className={loading || result ? 'hidden' : 'p-5 sm:p-6 mb-8 text-center'}>
          {cameraError ? (
            <div role="alert" className="p-6 bg-red-50 border border-red-200 rounded-[10px] text-red-800 text-sm max-w-md mx-auto">
              <ShieldAlert className="w-7 h-7 text-red-700 mx-auto mb-2" strokeWidth={1.75} />
              <p className="font-medium">{t('Camera Error', 'कैमरा त्रुटि')}</p>
              <p className="mt-1 text-xs text-red-800">{cameraError}</p>
              <ActionButton
                type="button"
                variant="danger"
                size="sm"
                onClick={() => startCamera()}
                busyLabel={isStartingCamera && t('Starting camera', 'कैमरा शुरू हो रहा है')}
                className="mt-4"
              >
                {t('Retry Camera Access', 'कैमरा पुनः प्रारंभ करें')}
              </ActionButton>
            </div>
          ) : (
            <div className="relative max-w-md mx-auto">
              {cameraActive && (
                <div className="flex items-center justify-between gap-3 mb-3 text-left">
                  <p className="text-sm text-veyron-ink">
                    {isCapturing
                      ? t('Checking frame…', 'फ़्रेम की जाँच हो रही है…')
                      : detector && autoScanEnabled
                        ? t('Align the QR code in the frame', 'क्यूआर कोड को फ़्रेम में रखें')
                        : t('Ready to capture', 'कैमरा तैयार है')}
                  </p>
                  {detector && (
                    <button
                      type="button"
                      aria-pressed={autoScanEnabled}
                      disabled={isCapturing}
                      onClick={() => setAutoScanEnabled((prev) => !prev)}
                      className={`px-2.5 py-2 rounded-[6px] text-xs font-medium border flex items-center gap-1.5 flex-shrink-0 transition-colors ${
                        autoScanEnabled
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : 'bg-veyron-raised text-veyron-secondary border-veyron-edge'
                      }`}
                    >
                      {autoScanEnabled ? <Zap className="w-3 h-3" /> : <ZapOff className="w-3 h-3" />}
                      <span>{autoScanEnabled ? t('Auto-scan on', 'ऑटो-स्कैन चालू') : t('Auto-scan off', 'ऑटो-स्कैन बंद')}</span>
                    </button>
                  )}
                </div>
              )}

              {/* Persistent Video Viewfinder (always mounted so videoRef stays valid) */}
              <div className={`relative rounded-[12px] overflow-hidden border border-veyron-line bg-black ${cameraActive ? 'block' : 'hidden'}`}>
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className="w-full h-80 object-cover"
                />

                <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
                  <div className="w-52 h-52 border border-veyron-edge rounded-[12px] relative">
                    <div className="absolute -top-0.5 -left-0.5 w-5 h-5 border-t-2 border-l-2 border-veyron-brand rounded-tl-[6px]" />
                    <div className="absolute -top-0.5 -right-0.5 w-5 h-5 border-t-2 border-r-2 border-veyron-brand rounded-tr-[6px]" />
                    <div className="absolute -bottom-0.5 -left-0.5 w-5 h-5 border-b-2 border-l-2 border-veyron-brand rounded-bl-[6px]" />
                    <div className="absolute -bottom-0.5 -right-0.5 w-5 h-5 border-b-2 border-r-2 border-veyron-brand rounded-br-[6px]" />
                  </div>
                </div>
              </div>

              {cameraActive ? (
                <>
                  <p className="mt-3 text-sm leading-relaxed text-veyron-secondary">{cameraNotice}</p>
                  {scanFeedback && (
                    <div role="alert" className="mt-3 p-3 bg-amber-50 border border-amber-200 rounded-[8px] text-amber-800 text-xs flex items-center justify-between gap-2 text-left">
                      <div className="flex items-center gap-2">
                        <AlertTriangle className="w-4 h-4 text-amber-800 flex-shrink-0" />
                        <span>{scanFeedback}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setScanFeedback(null)}
                        className="text-amber-800 hover:text-amber-950 text-xs px-1"
                        aria-label={t('Dismiss feedback', 'संदेश हटाएँ')}
                      >
                        ✕
                      </button>
                    </div>
                  )}

                  <div className="grid grid-cols-2 sm:grid-cols-[1fr_auto_auto] gap-2.5 mt-3">
                    <ActionButton
                      type="button"
                      variant="primary"
                      size="md"
                      onClick={captureCameraFrame}
                      busyLabel={(isCapturing || loading) && t('Checking', 'जाँच जारी')}
                      className="col-span-2 sm:col-span-1"
                    >
                      <Upload className="w-4 h-4" />
                      <span>{t('Upload one frame', 'एक फ़्रेम अपलोड करें')}</span>
                    </ActionButton>

                    <ActionButton
                      type="button"
                      variant="secondary"
                      size="md"
                      onClick={switchCamera}
                      title={t('Switch camera', 'कैमरा बदलें')}
                      aria-label={t('Switch camera', 'कैमरा बदलें')}
                    >
                      <RotateCcw className="w-4 h-4" />
                    </ActionButton>

                    <ActionButton
                      type="button"
                      variant="danger"
                      size="md"
                      onClick={stopCamera}
                    >
                      {t('Stop', 'बंद करें')}
                    </ActionButton>
                  </div>
                </>
              ) : (
                <div className="py-10 flex flex-col items-center">
                  <div className="w-12 h-12 rounded-[10px] bg-veyron-raised border border-veyron-line flex items-center justify-center text-veyron-brand mb-4">
                    <Camera className="w-6 h-6" strokeWidth={1.75} />
                  </div>
                  <h3 className="font-medium text-base text-veyron-ink mb-1.5">
                    {t('Live Camera QR Scanner', 'लाइव कैमरा क्यूआर स्कैनर')}
                  </h3>
                  <p className="text-veyron-secondary text-sm max-w-sm mb-6">
                    {cameraNotice}
                  </p>
                  <ActionButton
                    type="button"
                    variant="primary"
                    size="md"
                    onClick={() => startCamera()}
                    busyLabel={isStartingCamera && t('Starting camera', 'कैमरा शुरू हो रहा है')}
                  >
                    <Camera className="w-4 h-4" />
                    <span>{t('Open Camera Viewfinder', 'कैमरा प्रारंभ करें')}</span>
                  </ActionButton>
                </div>
              )}
            </div>
          )}
        </Surface>
      )}

      {activeTab === 'text' && (
        <Surface className="p-5 sm:p-6 mb-8">
          <label htmlFor="qr-payload-input" className="block text-sm font-medium text-veyron-secondary mb-2">
            {t('QR code text', 'कच्चा क्यूआर पेलोड टेक्स्ट')}
          </label>
          <textarea
            id="qr-payload-input"
            value={manualText}
            onChange={(e) => {
              requestId.current += 1;
              setLoading(false);
              setResult(null);
              setError(null);
              setManualText(e.target.value);
            }}
            placeholder={t(
              'Paste raw payload (e.g. upi://pay?pa=... or https://... or WIFI:T:WPA;S:...)',
              'कच्चा पेलोड यहाँ चिपकाएँ (उदा. upi://pay?... या https://... या WIFI:...)'
            )}
            rows={3}
            className="w-full v-input p-3 text-sm font-mono resize-none mb-4"
          />

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 text-xs text-veyron-muted">
              <span>{t('Try a sample', 'उदाहरण देखें')}</span>
              <button
                type="button"
                onClick={() => loadSample('upi://pay?pa=electricity-bill-refund@okhdfcbank&pn=Electricity%20Refund%20Officer&am=45000&cu=INR')}
                className="px-2.5 py-1 bg-veyron-raised border border-veyron-line rounded-[6px] text-red-700 hover:border-red-200"
              >
                UPI Fraud
              </button>
              <button
                type="button"
                onClick={() => loadSample('WIFI:T:nopass;S:Airport_Free_WiFi;P:;;')}
                className="px-2.5 py-1 bg-veyron-raised border border-veyron-line rounded-[6px] text-amber-800 hover:border-amber-200"
              >
                Open Wi-Fi
              </button>
              <button
                type="button"
                onClick={() => loadSample('https://example.org')}
                className="px-2.5 py-1 bg-veyron-raised border border-veyron-line rounded-[6px] text-emerald-700 hover:border-emerald-200"
              >
                {t('Example URL', 'उदाहरण URL')}
              </button>
            </div>

            <ActionButton
              type="button"
              variant="primary"
              size="md"
              onClick={() => handleAnalyzePayload()}
              busyLabel={loading && t('Checking', 'जाँच जारी')}
              disabled={!manualText.trim()}
              className="ml-auto"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>{t('Analyze Payload', 'पेलोड का विश्लेषण करें')}</span>
            </ActionButton>
          </div>
        </Surface>
      )}

      {loading && activeTab === 'text' && (
        <span role="status" className="sr-only">{t('Checking QR code', 'क्यूआर कोड की जाँच जारी')}</span>
      )}
      {loading && activeTab !== 'text' && (
        <div role="status" className="flex justify-center py-5">
          <span className="busy-surface rounded-control px-5 py-3 text-sm font-semibold">
            <BusyLabel>{t('Checking QR code', 'क्यूआर कोड की जाँच जारी')}</BusyLabel>
          </span>
        </div>
      )}

      {/* Error */}
      {error && !loading && (
        <div role="alert" className="p-4 bg-red-50 border border-red-200 rounded-[10px] mb-6 text-red-800 text-sm flex items-start gap-3">
          <AlertTriangle className="w-4 h-4 text-red-700 flex-shrink-0 mt-0.5" />
          <div>
            <p className="font-medium">{t('Scan Alert', 'स्कैन चेतावनी')}</p>
            <p className="mt-0.5 text-xs text-red-800">{error}</p>
          </div>
        </div>
      )}

      {/* Report */}
      {result && !loading && (
        <div className="space-y-5">
          {/* Verdict Banner */}
          <div role="status" className={`p-5 sm:p-6 rounded-card border ${vConfig.bg}`}>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3.5">
                <div className="w-11 h-11 rounded-[10px] bg-veyron-canvas/60 border border-veyron-line flex items-center justify-center flex-shrink-0">
                  <vConfig.icon className="w-6 h-6" strokeWidth={1.75} />
                </div>
                <div>
                  <span className={`inline-block px-2 py-0.5 rounded-[5px] text-[11px] font-mono font-semibold uppercase border mb-1 ${vConfig.badge}`}>
                    {(result.payload_type || 'generic').toUpperCase()} PAYLOAD
                  </span>
                  <h2 className="font-display text-xl font-semibold tracking-tight">{vConfig.title}</h2>
                </div>
              </div>

              {showScore && <div className="sm:text-right sm:border-l sm:border-veyron-line sm:pl-6">
                <div className="text-xs text-veyron-secondary mb-0.5">
                  {t('Fraud Risk Score', 'धोखाधड़ी जोखिम स्कोर')}
                </div>
                <div className="text-2xl font-semibold font-mono tabular-nums text-veyron-ink">
                  {result.risk_score}<span className="text-sm text-veyron-muted font-normal">/100</span>
                </div>
              </div>}
            </div>

            {showScore && <div className="w-full bg-veyron-canvas rounded-full h-2 mt-4 overflow-hidden border border-veyron-line">
              <div
                className={`h-full ${vConfig.meterBg} transition-[width] duration-500 ease-out-strong`}
                style={{ width: `${Math.max(0, Math.min(100, result.risk_score))}%` }}
              />
            </div>}
          </div>

          {/* QR code details */}
          <Surface className="p-5 sm:p-6">
            <h3 className="text-sm font-medium text-veyron-ink mb-4 flex items-center gap-2 pb-2.5 border-b border-veyron-line">
              <Info className="w-4 h-4 text-veyron-brand" strokeWidth={1.75} />
              {t('QR code details', 'QR कोड की जानकारी')}
            </h3>

            {result.payload_type === 'upi' && (
              <div className="space-y-4">
                <div className="p-4 rounded-[10px] bg-amber-50 border border-amber-200 text-amber-800 text-xs flex items-start gap-3">
                  <ShieldAlert className="w-4 h-4 text-amber-800 flex-shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold text-sm text-amber-800">
                      {t('Universal UPI Safety Advisory', 'सार्वभौमिक यूपीआई सुरक्षा सलाह')}
                    </p>
                    <p className="mt-1 leading-relaxed text-amber-800">
                      {t(
                        'Scanning a QR code only authorizes debiting money from your account. Never scan a QR code or enter your UPI PIN to receive money, rewards, or refunds.',
                        'क्यूआर कोड स्कैन करने का उपयोग केवल खाते से पैसे काटने के लिए होता है। पैसे या रिफंड प्राप्त करने के लिए कभी भी पिन दर्ज न करें।'
                      )}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                  <div className="p-3 bg-veyron-raised rounded-[10px] border border-veyron-line">
                    <span className="text-xs text-veyron-muted block">{t('Payee Name', 'प्राप्तकर्ता का नाम')}</span>
                    <span className="font-medium text-veyron-ink">{result.parsed_data?.payee_name || t('Not specified', 'निर्दिष्ट नहीं')}</span>
                  </div>
                  <div className="p-3 bg-veyron-raised rounded-[10px] border border-veyron-line">
                    <span className="text-xs text-veyron-muted block">{t('Payee UPI ID (VPA)', 'प्राप्तकर्ता यूपीआई आईडी')}</span>
                    <span className="font-mono text-veyron-brand">{result.parsed_data?.payee_vpa || 'N/A'}</span>
                  </div>
                  <div className="p-3 bg-veyron-raised rounded-[10px] border border-veyron-line">
                    <span className="text-xs text-veyron-muted block">{t('Requested Amount', 'अनुरोधित राशि')}</span>
                    <span className="font-semibold font-mono text-base text-emerald-700 tabular-nums">
                      {result.parsed_data?.amount ? `₹${result.parsed_data.amount.toLocaleString('en-IN')}` : t('User Entered (Custom)', 'कस्टम (उपयोगकर्ता द्वारा)')}
                    </span>
                  </div>
                  <div className="p-3 bg-veyron-raised rounded-[10px] border border-veyron-line">
                    <span className="text-xs text-veyron-muted block">{t('Transaction Note', 'लेनदेन नोट')}</span>
                    <span className="text-veyron-secondary">{result.parsed_data?.transaction_note || t('None provided', 'कोई नहीं')}</span>
                  </div>
                </div>
              </div>
            )}

            {result.payload_type === 'wifi' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                <div className="p-3 bg-veyron-raised rounded-[10px] border border-veyron-line">
                  <span className="text-xs text-veyron-muted block">{t('Network SSID Name', 'नेटवर्क नाम (SSID)')}</span>
                  <span className="font-medium text-veyron-ink flex items-center gap-2 mt-0.5">
                    <Wifi className="w-4 h-4 text-veyron-brand" />
                    {result.parsed_data?.ssid || 'Hidden Network'}
                  </span>
                </div>
                <div className="p-3 bg-veyron-raised rounded-[10px] border border-veyron-line">
                  <span className="text-xs text-veyron-muted block">{t('Security Encryption', 'सुरक्षा एन्क्रिप्शन')}</span>
                  <span className={`font-medium flex items-center gap-1.5 mt-0.5 ${result.parsed_data?.security_type === 'NOPASS' ? 'text-red-700' : 'text-emerald-700'}`}>
                    {result.parsed_data?.security_type === 'NOPASS' ? <Unlock className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
                    {result.parsed_data?.security_type || 'Unknown'}
                  </span>
                </div>
              </div>
            )}

            {result.payload_type === 'url' && (
              <div className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                  <div className="p-3 bg-veyron-raised rounded-[10px] border border-veyron-line">
                    <span className="text-xs text-veyron-muted block">{t('Target Hostname', 'होस्टनेम')}</span>
                    <span className="font-medium text-veyron-ink flex items-center gap-2 mt-0.5">
                      <Globe className="w-4 h-4 text-veyron-brand" />
                      {result.parsed_data?.hostname || 'Analyzed Host'}
                    </span>
                  </div>
                  <div className="p-3 bg-veyron-raised rounded-[10px] border border-veyron-line">
                    <span className="text-xs text-veyron-muted block">{t('Reputation Status', 'प्रतिष्ठा स्थिति')}</span>
                    <span className="font-medium text-veyron-brand mt-0.5 block">{result.parsed_data?.overall_status || 'Analyzed'}</span>
                  </div>
                </div>
                <div className="p-3 bg-veyron-raised rounded-[10px] border border-veyron-line">
                  <span className="text-xs text-veyron-muted block mb-1">{t('Destination URL', 'गंतव्य लिंक')}</span>
                  <span className="font-mono text-xs text-veyron-ink break-all">{result.action_url || result.raw_payload}</span>
                </div>
              </div>
            )}

            {result.payload_type === 'contact' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                <div className="p-3 bg-veyron-raised rounded-[10px] border border-veyron-line">
                  <span className="text-xs text-veyron-muted block">{t('Contact Name', 'नाम')}</span>
                  <span className="font-medium text-veyron-ink flex items-center gap-2 mt-0.5">
                    <UserCheck className="w-4 h-4 text-veyron-brand" />
                    {result.parsed_data?.name || 'Contact'}
                  </span>
                </div>
                {result.parsed_data?.organization && (
                  <div className="p-3 bg-veyron-raised rounded-[10px] border border-veyron-line">
                    <span className="text-xs text-veyron-muted block">{t('Organization', 'संगठन')}</span>
                    <span className="text-veyron-secondary mt-0.5 block">{result.parsed_data.organization}</span>
                  </div>
                )}
                {result.parsed_data?.phone_numbers && result.parsed_data.phone_numbers.length > 0 && (
                  <div className="p-3 bg-veyron-raised rounded-[10px] border border-veyron-line">
                    <span className="text-xs text-veyron-muted block">{t('Phone Numbers', 'फ़ोन नंबर')}</span>
                    <span className="font-mono text-veyron-brand mt-0.5 block">{result.parsed_data.phone_numbers.join(', ')}</span>
                  </div>
                )}
              </div>
            )}

            {result.payload_type === 'text' && (
              <div className="p-4 bg-veyron-canvas rounded-[10px] border border-veyron-line font-mono text-xs text-veyron-ink break-all">
                {result.raw_payload}
              </div>
            )}
          </Surface>

          {/* Threat Indicators */}
          {result.threat_indicators?.length > 0 && (
            <Surface className="p-5 sm:p-6">
              <h3 className="text-sm font-medium text-veyron-ink mb-3 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-800" strokeWidth={1.75} />
                {t('Threat Indicators Detected', 'पहचाने गए खतरे के संकेत')}
              </h3>
              <ul className="space-y-2">
                {result.threat_indicators.map((ind, i) => (
                  <li key={i} className="flex items-start gap-2.5 text-sm text-veyron-secondary bg-red-50 border border-red-200 rounded-[8px] px-3 py-2">
                    <span className="w-1.5 h-1.5 rounded-full bg-red-400 mt-2 flex-shrink-0" />
                    <span>{ind}</span>
                  </li>
                ))}
              </ul>
            </Surface>
          )}

          {/* Recommendations */}
          {result.recommendations?.length > 0 && (
            <Surface className="p-5 sm:p-6">
              <h3 className="text-sm font-medium text-veyron-ink mb-3 flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-700" strokeWidth={1.75} />
                {t('Security Recommendations', 'सुरक्षा सिफारिशें')}
              </h3>
              <ul className="space-y-2.5">
                {result.recommendations.map((rec, i) => (
                  <li key={i} className="flex items-start gap-2.5 text-sm text-veyron-secondary">
                    <span className="w-5 h-5 rounded-[6px] bg-veyron-raised border border-veyron-line text-veyron-brand flex items-center justify-center font-mono text-[11px] flex-shrink-0 mt-0.5 tabular-nums">
                      {i + 1}
                    </span>
                    <span>{rec}</span>
                  </li>
                ))}
              </ul>
            </Surface>
          )}

          {/* Zero-Trust Action Bar */}
          <Surface raised className="p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <CopyButton text={result.action_url || result.raw_payload || ''} label={t('Copy payload', 'पेलोड कॉपी करें')} />

              {result.payload_type === 'url' && result.action_url && (
                <ActionButton
                  type="button"
                  variant={currentLabel === 'HIGH RISK' ? 'danger' : 'primary'}
                  size="sm"
                  onClick={() => {
                    const target = result.action_url || '';
                    try {
                      const parsed = new URL(target);
                      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
                        alert(`Security Alert: Blocked non-web URI scheme (${parsed.protocol}). Only standard http:// and https:// URLs can be opened.`);
                        return;
                      }
                    } catch {
                      alert('Security Alert: Malformed URL format. Navigation aborted.');
                      return;
                    }

                    if (currentLabel === 'HIGH RISK' || currentLabel === 'SUSPICIOUS') {
                      const conf = window.confirm(
                        `SECURITY WARNING: This URL is rated as ${currentLabel}. Opening external untrusted destinations may compromise your device or personal data.\n\nDestination: ${target}\n\nDo you explicitly wish to proceed?`
                      );
                      if (!conf) return;
                    }
                    window.open(target, '_blank', 'noopener,noreferrer');
                  }}
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>{t('Open Destination (External Tab)', 'गंतव्य खोलें (बाहरी टैब)')}</span>
                </ActionButton>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 ml-auto">
              <ActionButton
                type="button"
                variant="primary"
                size="sm"
                onClick={() => {
                  setActiveTab('camera');
                  void startCamera();
                }}
              >
                <Camera className="w-3.5 h-3.5" />
                <span>{t('Scan Again with Camera', 'कैमरे से पुनः स्कैन करें')}</span>
              </ActionButton>

              <ActionButton
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => { setResult(null); setUploadedPreview(null); setManualText(''); setScanFeedback(null); }}
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{t('Reset Scanner', 'रीसेट करें')}</span>
              </ActionButton>
            </div>
          </Surface>
        </div>
      )}
    </PageShell>
  );
}
