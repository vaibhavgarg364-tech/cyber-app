import { BookOpen, FileText, Link2, Mail, QrCode, ScanFace, SearchCheck, Smartphone } from 'lucide-react';

export const linkTool = { key: 'scanner', icon: Link2, en: 'Link scanner', hi: 'लिंक स्कैनर' };

export const checks = [
  {
    key: 'qrshield', icon: QrCode, en: 'QR Shield', hi: 'क्यूआर शील्ड',
    desc: 'Preview links and payment details in a QR code.',
    descHi: 'QR कोड में मौजूद भुगतान विवरण और लिंक देखें।',
  },
  {
    key: 'spam', icon: Mail, en: 'Email breach check', hi: 'ईमेल लीक जाँच',
    desc: 'Find out if your email was exposed in a data breach.',
    descHi: 'देखें कि आपका ईमेल किसी ज्ञात डेटा लीक में शामिल है या नहीं।',
  },
  {
    key: 'deepfake', icon: ScanFace, en: 'Deepfake detector', hi: 'डीपफेक डिटेक्टर',
    desc: 'Check photos and videos for signs of AI editing.',
    descHi: 'फ़ोटो और वीडियो में AI से किए बदलावों के संकेत खोजें।',
  },
  {
    key: 'app', icon: Smartphone, en: 'App checker', hi: 'ऐप चेकर',
    desc: 'Review an Android app’s publisher and permissions.',
    descHi: 'Android ऐप के प्रकाशक और अनुमतियों की जाँच करें।',
  },
] as const;

export const explainer = { key: 'rootcause', icon: SearchCheck, en: 'Scam explainer', hi: 'धोखाधड़ी का विश्लेषण' };
export const complaints = { key: 'complaints', icon: FileText, en: 'Complaint hub', hi: 'शिकायत केंद्र' };
export const learn = { key: 'awareness', icon: BookOpen, en: 'Learn', hi: 'सीखें' };
export const tools = [linkTool, ...checks, explainer];
