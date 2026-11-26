import type { LanguageCode } from './likeAppCore';

export const PRIVACY_APP_NAME = 'LIKE - Talk & Feel Better';
export const PRIVACY_CONTACT_EMAIL = 'support@likeapp.com';
export const PRIVACY_LAST_UPDATED_EN = 'Updated 23 Nov 2026';
export const PRIVACY_LAST_UPDATED_TA = 'புதுப்பிக்கப்பட்டது: 23 நவ 2026';

export type PrivacyPolicySectionId =
  | 'data-we-collect'
  | 'how-we-use-data'
  | 'chat-call-privacy'
  | 'payment-wallet-data'
  | 'data-sharing'
  | 'data-safety'
  | 'user-rights'
  | 'delete-account'
  | 'contact-us';

export interface PrivacyPolicySection {
  id: PrivacyPolicySectionId;
  number: string;
  title: string;
  paragraphs: string[];
  bullets?: string[];
}

export interface PrivacyPolicyDocument {
  lang: 'en' | 'ta';
  appName: string;
  contactEmail: string;
  pageTitle: string;
  subtitle: string;
  lastUpdated: string;
  backLabel: string;
  highlights: Array<{ title: string; detail: string }>;
  sections: PrivacyPolicySection[];
  emailCtaLabel: string;
  footerNote: string;
}

const ENGLISH_POLICY: PrivacyPolicyDocument = {
  lang: 'en',
  appName: PRIVACY_APP_NAME,
  contactEmail: PRIVACY_CONTACT_EMAIL,
  pageTitle: 'Privacy Policy',
  subtitle:
    'How LIKE - Talk & Feel Better protects your conversations, wallet, and personal information.',
  lastUpdated: PRIVACY_LAST_UPDATED_EN,
  backLabel: 'Back',
  highlights: [
    {
      title: 'Private Chats & Calls',
      detail: 'Your 1-to-1 chats, audio calls, and video calls stay strictly private.',
    },
    {
      title: 'No Data Selling',
      detail: "We don't sell user data to advertisers, brokers, or third parties.",
    },
    {
      title: 'Secure Payment & UPI',
      detail: 'All wallet recharges and UPI payouts use secure, verified gateways.',
    },
    {
      title: 'Delete Anytime',
      detail: 'You can delete your account and personal data anytime from Settings.',
    },
  ],
  sections: [
    {
      id: 'data-we-collect',
      number: '01',
      title: 'Data We Collect',
      paragraphs: [
        'When you use LIKE - Talk & Feel Better, we collect only the details required to create your account, connect you with verified hosts, and keep the platform safe for adults (18+).',
      ],
      bullets: [
        'Account Details: Your 10-digit mobile number for OTP login or basic Google account profile info if you sign in with Google.',
        'Profile Information: Name, age (18+), short bio, preferred spoken languages, and optional profile photo.',
        'Host Verification (Hosts Only): Date of birth confirmation (18+), short 30-second voice sample, and masked ID proof for approval.',
        'Usage & Call Records: Call duration, timestamps, wallet pack purchases, chat counts, and technical connection logs.',
      ],
    },
    {
      id: 'how-we-use-data',
      number: '02',
      title: 'How We Use Data',
      paragraphs: [
        'Your information is used strictly to run LIKE - Talk & Feel Better smoothly and reliably.',
      ],
      bullets: [
        'Authenticating your session safely and keeping you signed in until you log out.',
        'Matching callers with online hosts who speak the same selected language.',
        'Processing wallet recharges, free trial minutes/messages, virtual gifts, and host earnings accurately.',
        'Preventing fraud, enforcing 18+ safety rules, and responding to customer support requests.',
      ],
    },
    {
      id: 'chat-call-privacy',
      number: '03',
      title: 'Chat & Call Privacy',
      paragraphs: [
        'All 1-to-1 chats, audio calls, and video calls on LIKE - Talk & Feel Better are private between you and your chosen host or caller.',
        'We never share your mobile number with other users or hosts, and our built-in chat safety filter blocks sharing phone numbers or external contact links so your identity remains protected.',
      ],
    },
    {
      id: 'payment-wallet-data',
      number: '04',
      title: 'Payment & Wallet Data',
      paragraphs: [
        'Your payment and UPI details are secure. Wallet recharges (Audio, Video, and Combo packs) are handled through Cashfree secure checkout.',
        'LIKE - Talk & Feel Better never stores your UPI PIN, debit/credit card number, CVV, or net-banking passwords. For hosts withdrawing earnings, only the payout UPI ID, payout reference, and fee summary are saved to process transfers.',
      ],
    },
    {
      id: 'data-sharing',
      number: '05',
      title: 'Data Sharing',
      paragraphs: [
        "We don't sell user data. Your personal details, chat messages, and call history are never sold or rented to marketing networks or data brokers.",
        'Essential service data is shared only with trusted infrastructure partners needed to deliver real-time audio/video calling, SMS OTP verification, and secure Cashfree payments, or when legally required by law enforcement.',
      ],
    },
    {
      id: 'data-safety',
      number: '06',
      title: 'Data Safety',
      paragraphs: [
        'We protect your information with encrypted HTTPS and WebSocket connections, masked ID handling, strict server-side access checks, and instant Block & Report safety tools.',
      ],
    },
    {
      id: 'user-rights',
      number: '07',
      title: 'User Rights',
      paragraphs: [
        'You stay in full control of your account data on LIKE - Talk & Feel Better:',
      ],
      bullets: [
        'Edit your name, bio, photo, and spoken languages anytime from Profile.',
        'Turn notifications or call ringtones ON/OFF and manage blocked users inside Profile > Settings.',
        'Request clarification or data support anytime by writing to support@likeapp.com.',
      ],
    },
    {
      id: 'delete-account',
      number: '08',
      title: 'Delete Account',
      paragraphs: [
        'You can delete your account anytime directly inside the app via Profile > Settings > Delete Account.',
        'Once confirmed, your profile, wallet balance, saved preferences, and session records are permanently removed from active systems. You can also request account deletion by emailing support@likeapp.com.',
      ],
    },
    {
      id: 'contact-us',
      number: '09',
      title: 'Contact Us',
      paragraphs: [
        'If you have any questions about this Privacy Policy, your data safety, or your account on LIKE - Talk & Feel Better, please contact our privacy & support team:',
      ],
      bullets: [
        'App Name: LIKE - Talk & Feel Better',
        'Support Email: support@likeapp.com',
        'Support Hours: Chennai · 10:00 AM – 8:00 PM (Mon–Sun)',
      ],
    },
  ],
  emailCtaLabel: 'Email support@likeapp.com',
  footerNote: 'LIKE - Talk & Feel Better · Safe, Private & 18+ Verified Platform',
};

const TAMIL_POLICY: PrivacyPolicyDocument = {
  lang: 'ta',
  appName: PRIVACY_APP_NAME,
  contactEmail: PRIVACY_CONTACT_EMAIL,
  pageTitle: 'தனியுரிமைக் கொள்கை',
  subtitle:
    'LIKE - Talk & Feel Better உங்கள் உரையாடல்கள், வாலட் மற்றும் தனிப்பட்ட தகவல்களை எவ்வாறு பாதுகாக்கிறது.',
  lastUpdated: PRIVACY_LAST_UPDATED_TA,
  backLabel: 'பின்செல்',
  highlights: [
    {
      title: 'தனிப்பட்ட அரட்டை & அழைப்புகள்',
      detail: 'உங்கள் 1-to-1 அரட்டைகள், ஆடியோ மற்றும் வீடியோ அழைப்புகள் முற்றிலும் தனிப்பட்டவை.',
    },
    {
      title: 'தகவல் விற்பனை இல்லை',
      detail: 'பயனர் தகவல்களை நாங்கள் யாருக்கும் விற்பனை செய்வதில்லை.',
    },
    {
      title: 'பாதுகாப்பான UPI கட்டணம்',
      detail: 'அனைத்து வாலட் ரீசார்ஜ் மற்றும் UPI பணம் எடுப்புகளும் பாதுகாப்பானவை.',
    },
    {
      title: 'எப்போதும் கணக்கை நீக்கலாம்',
      detail: 'நீங்கள் எப்போது வேண்டுமானாலும் Settings வழியாக உங்கள் கணக்கை நீக்கலாம்.',
    },
  ],
  sections: [
    {
      id: 'data-we-collect',
      number: '01',
      title: 'நாம் சேகரிக்கும் தகவல்கள் (Data We Collect)',
      paragraphs: [
        'LIKE - Talk & Feel Better செயலியில் உங்கள் கணக்கை உருவாக்கவும், உங்கள் மொழி ஹோஸ்ட்களுடன் இணைக்கவும், 18+ பாதுகாப்பை உறுதி செய்யவும் தேவையான தகவல்கள் மட்டுமே சேகரிக்கப்படுகின்றன.',
      ],
      bullets: [
        'கணக்கு விவரம்: OTP உள்நுழைவுக்கான 10-இலக்க மொபைல் எண் அல்லது Google உள்நுழைவு அடிப்படைத் தகவல்.',
        'சுயவிவரம்: பெயர், வயது (18+), சிறிய அறிமுகம் (Bio), பேசும் மொழிகள் மற்றும் விருப்ப சுயவிவரப் படம்.',
        'ஹோஸ்ட் சரிபார்ப்பு (ஹோஸ்ட்களுக்கு மட்டும்): 18+ பிறந்த தேதி, 30 வினாடி குரல் மாதிரி மற்றும் மறைக்கப்பட்ட அடையாள அட்டை.',
        'பயன்பாட்டு பதிவுகள்: அழைப்பு நேரம், வாலட் ரீசார்ஜ் விவரம், அரட்டை எண்ணிக்கை மற்றும் இணைப்பு பதிவுகள்.',
      ],
    },
    {
      id: 'how-we-use-data',
      number: '02',
      title: 'தகவல்களை பயன்படுத்தும் விதம் (How We Use Data)',
      paragraphs: [
        'LIKE - Talk & Feel Better சேவையை விரைவாகவும் பாதுகாப்பாகவும் வழங்க மட்டுமே உங்கள் தகவல்கள் பயன்படுத்தப்படுகின்றன.',
      ],
      bullets: [
        'உங்கள் கணக்கை பாதுகாப்பாக சரிபார்க்கவும் Logout செய்யும் வரை உள்நுழைந்திருக்கவும்.',
        'நீங்கள் தேர்ந்தெடுத்த மொழியில் ஆன்லைனில் உள்ள ஹோஸ்ட்களுடன் இணைக்க.',
        'வாலட் ரீசார்ஜ், இலவச நிமிடங்கள்/செய்திகள், பரிசுகள் மற்றும் ஹோஸ்ட் வருமானத்தை சரியாக கணக்கிட.',
        'மோசடிகளை தடுக்க, 18+ விதிகளை பின்பற்ற மற்றும் வாடிக்கையாளர் உதவி வழங்க.',
      ],
    },
    {
      id: 'chat-call-privacy',
      number: '03',
      title: 'அரட்டை & அழைப்பு தனியுரிமை (Chat & Call Privacy)',
      paragraphs: [
        'LIKE - Talk & Feel Better-இல் உள்ள உங்கள் அனைத்து 1-to-1 அரட்டைகளும் ஆடியோ/வீடியோ அழைப்புகளும் முற்றிலும் தனிப்பட்டவை (Chats and Calls are private).',
        'உங்கள் மொபைல் எண் மற்ற பயனர்களுக்கோ ஹோஸ்ட்களுக்கோ பகிரப்படாது. மேலும் அரட்டையில் போன் எண் பகிர்வதை எங்கள் பாதுகாப்பு அமைப்பு தானாக தடுக்கிறது.',
      ],
    },
    {
      id: 'payment-wallet-data',
      number: '04',
      title: 'கட்டணம் & வாலட் தகவல் (Payment & Wallet Data)',
      paragraphs: [
        'உங்கள் கட்டணமும் UPI பரிவர்த்தனைகளும் பாதுகாப்பானவை (Payment UPI is secure). வாலட் ரீசார்ஜ் பாதுகாப்பான Cashfree கட்டண சேவை மூலம் செயல்படுத்தப்படுகிறது.',
        'உங்கள் UPI PIN, கார்டு எண், CVV அல்லது வங்கி கடவுச்சொற்களை LIKE - Talk & Feel Better ஒருபோதும் சேமிப்பதில்லை. ஹோஸ்ட் பணம் எடுப்புக்கு உங்கள் UPI ID மட்டுமே சேமிக்கப்படுகிறது.',
      ],
    },
    {
      id: 'data-sharing',
      number: '05',
      title: 'தகவல் பகிர்வு (Data Sharing)',
      paragraphs: [
        'நாங்கள் பயனர் தகவல்களை விற்பனை செய்வதில்லை (We do not sell user data). உங்கள் விவரங்கள் விளம்பர நிறுவனங்களுக்கோ மூன்றாம் தரப்பினருக்கோ விற்கப்படாது.',
        'நேரலை அழைப்பு, SMS OTP மற்றும் Cashfree கட்டணத்தை இயக்க தேவையான நம்பகமான தொழில்நுட்ப சேவைகளுடன் மட்டுமே அவசியமான தகவல் பகிரப்படும்.',
      ],
    },
    {
      id: 'data-safety',
      number: '06',
      title: 'தகவல் பாதுகாப்பு (Data Safety)',
      paragraphs: [
        'மறைகுறியாக்கப்பட்ட HTTPS / WebSocket இணைப்புகள், மறைக்கப்பட்ட ID சரிபார்ப்பு, மற்றும் உடனடி Block & Report வசதிகள் மூலம் உங்கள் கணக்கு பாதுகாக்கப்படுகிறது.',
      ],
    },
    {
      id: 'user-rights',
      number: '07',
      title: 'பயனர் உரிமைகள் (User Rights)',
      paragraphs: [
        'LIKE - Talk & Feel Better செயலியில் உங்கள் தகவல்கள் மீது உங்களுக்கு முழு உரிமை உள்ளது:',
      ],
      bullets: [
        'சுயவிவரத்தில் உங்கள் பெயர், படம், Bio மற்றும் மொழிகளை எப்போதும் திருத்தலாம்.',
        'Profile > Settings வழியாக Notifications, Call Ringtone மற்றும் Blocked List-ஐ கட்டுப்படுத்தலாம்.',
        'தகவல் குறித்த சந்தேகங்களுக்கு support@likeapp.com மின்னஞ்சலில் தொடர்பு கொள்ளலாம்.',
      ],
    },
    {
      id: 'delete-account',
      number: '08',
      title: 'கணக்கை நீக்குதல் (Delete Account)',
      paragraphs: [
        'நீங்கள் எப்போது வேண்டுமானாலும் உங்கள் கணக்கை நீக்கலாம் (User can delete account anytime). Profile > Settings > Delete Account மூலம் உடனடியாக கணக்கை நீக்கலாம்.',
        'கணக்கை நீக்கும்போது உங்கள் சுயவிவரம், வாலட் விவரம் மற்றும் தனிப்பட்ட தகவல்கள் நீக்கப்படும். support@likeapp.com வழியாகவும் கோரிக்கை அனுப்பலாம்.',
      ],
    },
    {
      id: 'contact-us',
      number: '09',
      title: 'தொடர்பு கொள்ள (Contact Us)',
      paragraphs: [
        'LIKE - Talk & Feel Better தனியுரிமைக் கொள்கை அல்லது உங்கள் கணக்கு குறித்து ஏதேனும் கேள்விகள் இருந்தால் எங்களைத் தொடர்பு கொள்ளவும்:',
      ],
      bullets: [
        'செயலி பெயர்: LIKE - Talk & Feel Better',
        'ஆதரவு மின்னஞ்சல்: support@likeapp.com',
        'நேரம்: சென்னை · காலை 10:00 – இரவு 8:00 (திங்கள்–ஞாயிறு)',
      ],
    },
  ],
  emailCtaLabel: 'மின்னஞ்சல்: support@likeapp.com',
  footerNote: 'LIKE - Talk & Feel Better · பாதுகாப்பான & தனிப்பட்ட 18+ தளம்',
};

export function getPrivacyPolicyDocument(
  language: LanguageCode | string,
): PrivacyPolicyDocument {
  return language === 'ta' ? TAMIL_POLICY : ENGLISH_POLICY;
}
