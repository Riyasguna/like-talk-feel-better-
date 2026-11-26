import type { LanguageCode } from './likeAppCore';

export const TERMS_APP_NAME = 'LIKE - Talk & Feel Better';
export const TERMS_CONTACT_EMAIL = 'support@likeapp.com';
export const TERMS_ACCEPTED_STORAGE_KEY = 'like_app_terms_accepted_v1';
export const TERMS_LAST_UPDATED_EN = 'Updated 25 Nov 2026';
export const TERMS_LAST_UPDATED_TA = 'புதுப்பிக்கப்பட்டது: 25 நவ 2026';

export type TermsSectionId =
  | 'about-like'
  | 'adults-18-plus'
  | 'host-verification'
  | 'not-medical-service'
  | 'otp-login'
  | 'chat-privacy'
  | 'wallet-cashfree-payments'
  | 'no-refund'
  | 'user-rules'
  | 'data-deletion'
  | 'no-data-selling';

export interface TermsSection {
  id: TermsSectionId;
  number: string;
  title: string;
  paragraphs: string[];
}

export interface TermsDocument {
  lang: 'en' | 'ta';
  appName: string;
  contactEmail: string;
  pageTitle: string;
  subtitle: string;
  lastUpdated: string;
  backLabel: string;
  agreeCheckboxLabel: string;
  acceptButtonLabel: string;
  acceptedBadgeLabel: string;
  sections: TermsSection[];
  footerNote: string;
}

const ENGLISH_TERMS: TermsDocument = {
  lang: 'en',
  appName: TERMS_APP_NAME,
  contactEmail: TERMS_CONTACT_EMAIL,
  pageTitle: 'Terms & Conditions',
  subtitle:
    'Please read these Terms & Conditions carefully before using LIKE - Talk & Feel Better.',
  lastUpdated: TERMS_LAST_UPDATED_EN,
  backLabel: 'Back',
  agreeCheckboxLabel: 'I agree to Terms & Conditions',
  acceptButtonLabel: 'Accept',
  acceptedBadgeLabel: 'Terms Accepted',
  sections: [
    {
      id: 'about-like',
      number: '01',
      title: 'About LIKE',
      paragraphs: [
        'LIKE - Talk & Feel Better is a 1-to-1 private Audio, Video, and Chat conversation platform that connects users with verified hosts in their preferred language (including Tamil, English, and 10 other Indian languages).',
      ],
    },
    {
      id: 'adults-18-plus',
      number: '02',
      title: '18+ Only',
      paragraphs: [
        'This platform is strictly for adults aged 18 years and older. By creating an account or using LIKE - Talk & Feel Better, you confirm that you are at least 18 years old. Any minor account will be rejected or terminated immediately.',
      ],
    },
    {
      id: 'host-verification',
      number: '03',
      title: 'Host Verification - DOB, Voice Sample, Masked ID',
      paragraphs: [
        'Every Host (Listener) must complete mandatory 18+ verification before receiving calls or going live: Date of Birth (DOB) age verification, a 30-second voice sample recording, and a masked government ID proof (such as Aadhaar/PAN/Driving License with sensitive digits hidden) reviewed by Admin.',
      ],
    },
    {
      id: 'not-medical-service',
      number: '04',
      title: 'Not Medical Service',
      paragraphs: [
        'LIKE - Talk & Feel Better provides friendly, empathetic conversation and peer listening only. It is not a medical, psychiatric, psychological, clinical therapy, or emergency crisis service. If you experience a medical or mental health emergency, contact a licensed doctor or local emergency helpline immediately.',
      ],
    },
    {
      id: 'otp-login',
      number: '05',
      title: 'OTP Login',
      paragraphs: [
        'Access is secured through 10-digit mobile number OTP verification or Google Sign-In. Your session remains safely logged in on your device until you choose to log out. Keep your OTP confidential and never share it with anyone.',
      ],
    },
    {
      id: 'chat-privacy',
      number: '06',
      title: 'Chat Privacy',
      paragraphs: [
        'Your 1-to-1 chats and calls are private, and your phone number is never disclosed to other users or hosts. Sharing phone numbers, social media handles, or external contact links in chat is strictly prohibited and automatically blocked to protect user privacy.',
      ],
    },
    {
      id: 'wallet-cashfree-payments',
      number: '07',
      title: 'Wallet & Cashfree Payments',
      paragraphs: [
        'Wallet packs (Audio, Video, and Combo packs) and money additions are processed securely via Cashfree Payments. New users receive a 1-minute free call allowance and 3 free chat messages per host; thereafter, per-minute call rates, ₹1.50 per paid message, and virtual gifts are deducted automatically from your wallet.',
      ],
    },
    {
      id: 'no-refund',
      number: '08',
      title: 'No Refund',
      paragraphs: [
        'All wallet recharges, completed call minutes, paid chat messages, and virtual gifts are final and non-refundable. A refund or credit adjustment applies only when a Cashfree payment was debited from your bank/UPI without crediting your wallet.',
      ],
    },
    {
      id: 'user-rules',
      number: '09',
      title: 'User Rules',
      paragraphs: [
        'Users and hosts must behave respectfully at all times. Harassment, abusive language, hate speech, nudity, illegal requests, call recording without consent, fraud, or bypassing platform payments will lead to immediate blocking and permanent account suspension.',
      ],
    },
    {
      id: 'data-deletion',
      number: '10',
      title: 'Data Deletion',
      paragraphs: [
        'You may delete your account and associated personal data anytime from Profile > Settings > Delete Account, or by emailing support@likeapp.com. Once deleted, your profile, wallet data, and active session records are removed.',
      ],
    },
    {
      id: 'no-data-selling',
      number: '11',
      title: 'No Data Selling',
      paragraphs: [
        "We respect your trust and never sell, rent, or trade your personal information, mobile number, chat content, or call logs to advertisers, marketers, or third-party data brokers.",
      ],
    },
  ],
  footerNote: 'LIKE - Talk & Feel Better · support@likeapp.com · Safe 18+ Community',
};

const TAMIL_TERMS: TermsDocument = {
  lang: 'ta',
  appName: TERMS_APP_NAME,
  contactEmail: TERMS_CONTACT_EMAIL,
  pageTitle: 'விதிமுறைகள் & நிபந்தனைகள்',
  subtitle:
    'LIKE - Talk & Feel Better செயலியைப் பயன்படுத்தும் முன் கீழ்க்காணும் விதிமுறைகளைப் படிக்கவும்.',
  lastUpdated: TERMS_LAST_UPDATED_TA,
  backLabel: 'பின்செல்',
  agreeCheckboxLabel: 'I agree to Terms & Conditions (விதிமுறைகளை ஏற்கிறேன்)',
  acceptButtonLabel: 'Accept (ஏற்கிறேன்)',
  acceptedBadgeLabel: 'ஏற்கப்பட்டது',
  sections: [
    {
      id: 'about-like',
      number: '01',
      title: 'LIKE பற்றி (About LIKE)',
      paragraphs: [
        'LIKE - Talk & Feel Better என்பது தமிழ் உள்ளிட்ட 12 மொழிகளில் அங்கீகரிக்கப்பட்ட ஹோஸ்ட்களுடன் 1-to-1 தனிப்பட்ட ஆடியோ, வீடியோ மற்றும் அரட்டை மூலம் பேச உதவும் தளமாகும்.',
      ],
    },
    {
      id: 'adults-18-plus',
      number: '02',
      title: '18+ வயது மட்டும் (18+ Only)',
      paragraphs: [
        'இந்த செயலி 18 வயது மற்றும் அதற்கு மேற்பட்ட பெரியவர்களுக்கு மட்டுமே. 18 வயதுக்கு குறைவானவர்கள் கணக்கு தொடங்குவது அனுமதிக்கப்படாது; கண்டறியப்பட்டால் உடனடியாக நீக்கப்படும்.',
      ],
    },
    {
      id: 'host-verification',
      number: '03',
      title: 'ஹோஸ்ட் சரிபார்ப்பு - DOB, Voice Sample, Masked ID',
      paragraphs: [
        'அழைப்புகளை ஏற்கும் முன் ஒவ்வொரு ஹோஸ்டும் பிறந்த தேதி (18+ DOB), 30 வினாடி குரல் மாதிரி (Voice Sample) மற்றும் மறைக்கப்பட்ட அடையாள அட்டை (Masked ID Proof) சமர்ப்பித்து நிர்வாக ஒப்புதல் பெற வேண்டும்.',
      ],
    },
    {
      id: 'not-medical-service',
      number: '04',
      title: 'மருத்துவ சேவை அல்ல (Not Medical Service)',
      paragraphs: [
        'LIKE - Talk & Feel Better என்பது நட்புரீதியான உரையாடல் தளம் மட்டுமே. இது மருத்துவம், மனநல சிகிச்சை அல்லது அவசர மருத்துவ சேவை அல்ல. அவசர நிலைகளில் தகுதியான மருத்துவர் அல்லது அவசர உதவி எண்ணை தொடர்பு கொள்ளவும்.',
      ],
    },
    {
      id: 'otp-login',
      number: '05',
      title: 'OTP உள்நுழைவு (OTP Login)',
      paragraphs: [
        'உங்கள் 10-இலக்க மொபைல் எண் OTP அல்லது Google கணக்கு மூலம் பாதுகாப்பாக உள்நுழையலாம். Logout செய்யும் வரை அமர்வு சேமிக்கப்படும். உங்கள் OTP-ஐ யாருடனும் பகிர வேண்டாம்.',
      ],
    },
    {
      id: 'chat-privacy',
      number: '06',
      title: 'அரட்டை தனியுரிமை (Chat Privacy)',
      paragraphs: [
        'உங்கள் 1-to-1 அரட்டைகளும் அழைப்புகளும் முற்றிலும் தனிப்பட்டவை. மொபைல் எண் அல்லது வெளிப்புற தொடர்பு விவரங்களை அரட்டையில் பகிர்வது தடைசெய்யப்பட்டு தானாக தடுக்கப்படும்.',
      ],
    },
    {
      id: 'wallet-cashfree-payments',
      number: '07',
      title: 'வாலட் & Cashfree கட்டணங்கள்',
      paragraphs: [
        'Audio, Video மற்றும் Combo பேக் ரீசார்ஜ்கள் பாதுகாப்பான Cashfree Payments மூலம் செயல்படுத்தப்படுகின்றன. புதிய பயனர்களுக்கு 1 நிமிடம் இலவச அழைப்பு & 3 இலவச செய்திகள் வழங்கப்படும்; அதன்பின் கட்டணம் வாலட்டிலிருந்து கழிக்கப்படும்.',
      ],
    },
    {
      id: 'no-refund',
      number: '08',
      title: 'பணம் திரும்ப வழங்கப்படாது (No Refund)',
      paragraphs: [
        'வாலட் ரீசார்ஜ், பயன்படுத்திய அழைப்பு நிமிடங்கள், கட்டணச் செய்திகள் மற்றும் பரிசுகளுக்கு பணம் திரும்ப வழங்கப்படாது (No Refund). Cashfree கட்டணம் தோல்வியடைந்து வாலட்டில் வராதபோது மட்டுமே சரி செய்யப்படும்.',
      ],
    },
    {
      id: 'user-rules',
      number: '09',
      title: 'பயனர் விதிகள் (User Rules)',
      paragraphs: [
        'அனைவரும் மரியாதையுடன் நடந்து கொள்ள வேண்டும். தவறான பேச்சு, தொல்லை, அனுமதியின்றி அழைப்பு பதிவு செய்தல் அல்லது விதிகளை மீறுவது நிரந்தர கணக்கு முடக்கத்திற்கு வழிவகுக்கும்.',
      ],
    },
    {
      id: 'data-deletion',
      number: '10',
      title: 'தகவல் நீக்கம் (Data Deletion)',
      paragraphs: [
        'நீங்கள் எப்போது வேண்டுமானாலும் Profile > Settings > Delete Account வழியாக அல்லது support@likeapp.com மின்னஞ்சல் மூலம் உங்கள் கணக்கையும் தகவல்களையும் நீக்கலாம்.',
      ],
    },
    {
      id: 'no-data-selling',
      number: '11',
      title: 'தகவல் விற்பனை இல்லை (No Data Selling)',
      paragraphs: [
        'பயனர் தகவல்கள், மொபைல் எண், அரட்டை அல்லது அழைப்பு விவரங்களை நாங்கள் விளம்பரதாரர்களுக்கோ மூன்றாம் தரப்பினருக்கோ ஒருபோதும் விற்பனை செய்வதில்லை.',
      ],
    },
  ],
  footerNote: 'LIKE - Talk & Feel Better · support@likeapp.com · பாதுகாப்பான 18+ தளம்',
};

export function getTermsDocument(language: LanguageCode | string): TermsDocument {
  return language === 'ta' ? TAMIL_TERMS : ENGLISH_TERMS;
}

export function readAcceptedTermsState(
  storage: Pick<Storage, 'getItem'> | undefined =
    typeof window !== 'undefined' ? window.localStorage : undefined,
): { accepted: boolean; acceptedAtMs: number | null } {
  if (!storage) return { accepted: false, acceptedAtMs: null };
  try {
    const raw = storage.getItem(TERMS_ACCEPTED_STORAGE_KEY);
    if (!raw) return { accepted: false, acceptedAtMs: null };
    const parsed = JSON.parse(raw) as { accepted?: boolean; acceptedAtMs?: number };
    return {
      accepted: Boolean(parsed.accepted),
      acceptedAtMs:
        typeof parsed.acceptedAtMs === 'number' ? parsed.acceptedAtMs : null,
    };
  } catch {
    return { accepted: false, acceptedAtMs: null };
  }
}

export function saveAcceptedTermsState(
  nowMs: number = Date.now(),
  storage: Pick<Storage, 'setItem'> | undefined =
    typeof window !== 'undefined' ? window.localStorage : undefined,
): void {
  if (!storage) return;
  try {
    storage.setItem(
      TERMS_ACCEPTED_STORAGE_KEY,
      JSON.stringify({ accepted: true, acceptedAtMs: nowMs }),
    );
  } catch {
    // Ignore storage errors
  }
}
