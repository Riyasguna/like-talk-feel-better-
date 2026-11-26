import type { LanguageCode } from '../utils/likeAppCore';

export interface LikeAppCopy {
  brand: string;
  tagline: string;
  nav: {
    home: string;
    chat: string;
    calls: string;
    wallet: string;
    profile: string;
    admin: string;
    signIn: string;
    becomeListener: string;
  };
  auth: {
    title: string;
    subtitle: string;
    phoneLabel: string;
    phonePlaceholder: string;
    sendOtp: string;
    sendingOtp: string;
    otpSentTo: string;
    changeNumber: string;
    otpLabel: string;
    autoVerifying: string;
    verifyOtp: string;
    resendOtp: string;
    resendIn: string;
    orDivider: string;
    googleButton: string;
    signingInGoogle: string;
    smsHintTitle: string;
    profileSetupTitle: string;
    profileSetupSubtitle: string;
    nameLabel: string;
    ageLabel: string;
    bioLabel: string;
    bioPlaceholder: string;
    photoLabel: string;
    uploadPhoto: string;
    roleQuestion: string;
    roleUser: string;
    roleListener: string;
    saveContinue: string;
    privacyPolicyAgree: string;
  };
  home: {
    heroTitle: string;
    heroSubtitle: string;
    onlineListenersHeading: string;
    noListenersOnline: string;
    noUsersInLanguage: string;
    firstCallFreeBadge: string;
    onlineBadge: string;
    listenerStatusHeading: string;
    audioAvailableTitle: string;
    audioAvailableOnSub: string;
    audioAvailableOffSub: string;
    videoAvailableTitle: string;
    videoAvailableOnSub: string;
    videoAvailableOffSub: string;
    goOnline: string;
    goOffline: string;
    noCallsYet: string;
    audioCall: string;
    videoCall: string;
    chatBtn: string;
    follow: string;
    following: string;
    offline: string;
    liveNow: string;
    sheetUsersHeading: string;
    sheetUsersSub: string;
    yearsOld: string;
    refreshList: string;
    newMemberLabel: string;
  };
  chat: {
    tabTitle: string;
    tabSubtitle: string;
    conversationsHeading: string;
    onlineHostsHeading: string;
    noChatsYet: string;
    startChat: string;
    inputPlaceholder: string;
    freeTag: string;
    freeLeftLabel: string;
    walletBalanceLabel: string;
    isTyping: string;
    sendGift: string;
    giftsTitle: string;
    coinsLabel: string;
    freeMessagesOverNotice: string;
    walletLowChatError: string;
    walletLowGiftError: string;
    lowBalancePopupTitle: string;
    lowBalancePopupBody: string;
    rechargeBtn: string;
    callBtn: string;
    messageHost: string;
  };
  callLogs: {
    title: string;
    subtitle: string;
    tabAudio: string;
    tabVideo: string;
    empty: string;
    completed: string;
    missed: string;
  };
  listenerForm: {
    title: string;
    subtitle: string;
    fullName: string;
    dob: string;
    mustBe18: string;
    profilePhoto: string;
    voiceSample: string;
    voicePromptText: string;
    recordVoice: string;
    stopRecording: string;
    reRecord: string;
    useMicFallback: string;
    idProofType: string;
    idProofPhoto: string;
    topic: string;
    language: string;
    languagesHint: string;
    bio: string;
    submit: string;
    submitting: string;
  };
  call: {
    ringing: string;
    active: string;
    reconnecting: string;
    videoPausedAudioRunning: string;
    mute: string;
    unmute: string;
    cameraOn: string;
    cameraOff: string;
    speaker: string;
    endCall: string;
    lowBalanceWarning: string;
    endedLowBalance: string;
    freeMinuteEnded: string;
    rechargeNow: string;
    liveEarnings: string;
    simulateDrop: string;
    restoreNetwork: string;
    resumeCallBanner: string;
    resumeCallBtn: string;
  };
  wallet: {
    title: string;
    balanceRs: string;
    audioMinutesLeft: string;
    videoMinutesLeft: string;
    packsTitle: string;
    tabAll: string;
    tabAudio: string;
    tabVideo: string;
    tabCombo: string;
    addMoneyBtn: string;
    paymentHistory: string;
    listenerWalletTitle: string;
    totalEarnings: string;
    availableBalance: string;
    withdrawnTotal: string;
    savedUpiLabel: string;
    saveUpiBtn: string;
    withdrawAmountLabel: string;
    withdrawBtn: string;
    withdrawHistory: string;
    noTransactionsYet: string;
  };
  profile: {
    title: string;
    editProfile: string;
    saveProfile: string;
    logout: string;
    listenerStatusCard: string;
    pendingApproval: string;
    rejectedBanner: string;
    approvedGoLive: string;
    goLiveNow: string;
    goOffline: string;
    notificationsTitle: string;
    callHistoryTitle: string;
    noCallHistory: string;
    noFavouritesYet: string;
    applyAgain: string;
    privacyPolicy: string;
    privacyPolicySub: string;
    termsConditions: string;
    termsConditionsSub: string;
  };
  admin: {
    title: string;
    subtitle: string;
    tabApplications: string;
    tabHosts: string;
    tabUsers: string;
    tabEarnings: string;
    tabCalls: string;
    tabPayments: string;
    tabWithdraws: string;
    approve: string;
    reject: string;
    rejectReasonPlaceholder: string;
    blockUser: string;
    unblockUser: string;
    voiceSample: string;
    idProof: string;
  };
}

const EN_COPY: LikeAppCopy = {
  brand: 'LIKE',
  tagline: '1-to-1 Audio & Video Calls',
  nav: {
    home: 'Home',
    chat: 'Chat',
    calls: 'Calls',
    wallet: 'Wallet',
    profile: 'Profile',
    admin: 'Admin',
    signIn: 'Login',
    becomeListener: 'Become a Host',
  },
  auth: {
    title: 'Welcome to LIKE',
    subtitle: 'Sign in with your Mobile Number OTP or Google Account.',
    phoneLabel: '10-Digit Mobile Number',
    phonePlaceholder: '9876543210',
    sendOtp: 'Send 6-Digit OTP',
    sendingOtp: 'Sending SMS OTP...',
    otpSentTo: '6-digit SMS OTP sent to',
    changeNumber: 'Change',
    otpLabel: 'Enter 6-Digit OTP (Auto-verifies on 6th digit)',
    autoVerifying: 'Auto-verifying OTP...',
    verifyOtp: 'Verify & Continue',
    resendOtp: 'Resend OTP',
    resendIn: 'Resend in',
    orDivider: 'OR',
    googleButton: 'Continue with Google',
    signingInGoogle: 'Connecting Google Account...',
    smsHintTitle: 'SMS OTP Received',
    profileSetupTitle: 'Complete Your Profile',
    profileSetupSubtitle: 'Tell hosts who you are with Name, Photo & Age.',
    nameLabel: 'Your Name',
    ageLabel: 'Age (18+)',
    bioLabel: 'Short Bio',
    bioPlaceholder: 'e.g. Love music & meaningful talks',
    photoLabel: 'Profile Photo',
    uploadPhoto: 'Choose Photo',
    roleQuestion: 'How would you like to use LIKE?',
    roleUser: 'User · Make 1-to-1 Audio & Video Calls',
    roleListener: 'Host · Accept Calls & Earn',
    saveContinue: 'Save & Enter LIKE',
    privacyPolicyAgree: 'By continuing, you agree to our',
  },
  home: {
    heroTitle: '1-to-1 Private Audio & Video Calls',
    heroSubtitle:
      'Connect directly with verified hosts in your language · Crystal voice & live video',
    onlineListenersHeading: 'Online Hosts',
    noListenersOnline: 'No Hosts Online Right Now',
    noUsersInLanguage: 'No users online in {language}',
    firstCallFreeBadge: 'First Call 1 Min Free',
    onlineBadge: 'Online',
    listenerStatusHeading: 'Host Status',
    audioAvailableTitle: 'Audio Available',
    audioAvailableOnSub: 'You are online for audio calls',
    audioAvailableOffSub: 'Audio calls are turned off',
    videoAvailableTitle: 'Video Available',
    videoAvailableOnSub: 'You are online for video calls',
    videoAvailableOffSub: 'Video calls are turned off',
    goOnline: 'Go Online',
    goOffline: 'Online · Tap to Go Offline',
    noCallsYet: 'No calls yet',
    audioCall: 'Audio Call',
    videoCall: 'Video Call',
    chatBtn: 'Chat',
    follow: 'Favourite',
    following: 'Favourited',
    offline: 'Offline',
    liveNow: 'Online',
    sheetUsersHeading: 'LIKE Community Members',
    sheetUsersSub: 'Live profiles from LIKE-DATA & recent signups',
    yearsOld: 'yrs',
    refreshList: 'Refresh',
    newMemberLabel: 'New Member',
  },
  chat: {
    tabTitle: 'Chats',
    tabSubtitle: 'First 3 messages FREE per host, then ₹1.50/msg. Send gifts anytime.',
    conversationsHeading: 'Recent Conversations',
    onlineHostsHeading: 'Online Hosts to Chat',
    noChatsYet: 'No conversations yet. Tap Chat on any online host to start.',
    startChat: 'Chat Now',
    inputPlaceholder: 'Type a message...',
    freeTag: 'FREE',
    freeLeftLabel: 'Free Left',
    walletBalanceLabel: 'Wallet Balance',
    isTyping: 'is typing...',
    sendGift: 'Gift',
    giftsTitle: 'Send a Gift (1 Coin = ₹1)',
    coinsLabel: 'Coins',
    freeMessagesOverNotice: 'Free messages over. Rs.1.50 per message will be deducted',
    walletLowChatError: 'Wallet low. Recharge to continue chatting',
    walletLowGiftError: 'Wallet low. Recharge to send gift',
    lowBalancePopupTitle: 'Wallet Empty',
    lowBalancePopupBody: 'Your wallet balance is ₹0. Recharge to continue or switch to a Call.',
    rechargeBtn: 'Recharge',
    callBtn: 'Call',
    messageHost: 'Message',
  },
  callLogs: {
    title: 'Call Logs',
    subtitle: 'Audio and Video 1-to-1 calls with real duration & status.',
    tabAudio: 'Audio Calls',
    tabVideo: 'Video Calls',
    empty: 'No Call History',
    completed: 'Completed',
    missed: 'Missed',
  },
  listenerForm: {
    title: 'Become a Host Application',
    subtitle: 'Manual verification keeps LIKE safe. Applicants under 18 are auto-rejected.',
    fullName: 'Full Name (as on ID)',
    dob: 'Date of Birth (Must be 18+)',
    mustBe18: 'Applicants must be 18+ years old',
    profilePhoto: 'Profile Photo Upload',
    voiceSample: '30-Second Voice Sample Recording',
    voicePromptText: 'Say clearly: "Hi, I want to talk with you"',
    recordVoice: 'Start 30s Recording',
    stopRecording: 'Stop Recording',
    reRecord: 'Re-record Sample',
    useMicFallback: 'Record Test Sample',
    idProofType: 'ID Proof Type',
    idProofPhoto: 'ID Proof Photo Upload (Aadhaar / PAN / Driving License)',
    topic: 'Main Topic',
    language: 'Spoken Languages',
    languagesHint: 'Select 1 or more languages. Your card shows in every selected language.',
    bio: 'Short Intro Bio',
    submit: 'Submit Application',
    submitting: 'Submitting...',
  },
  call: {
    ringing: 'Ringing...',
    active: 'Connected Live',
    reconnecting: 'Reconnecting... (Auto-recovering within 10s)',
    videoPausedAudioRunning: 'Network weak — Audio is still running cleanly. Video will auto-resume.',
    mute: 'Mute',
    unmute: 'Unmute',
    cameraOn: 'Camera On',
    cameraOff: 'Camera Off',
    speaker: 'Speaker',
    endCall: 'End Call',
    lowBalanceWarning: 'Low balance, call will end in 30 sec. Recharge to continue',
    endedLowBalance: 'Call ended due to low balance. Recharge to continue',
    freeMinuteEnded: 'Free 1 minute ended. Recharge to continue.',
    rechargeNow: 'Recharge',
    liveEarnings: 'Live Earnings',
    simulateDrop: 'Test Network Drop',
    restoreNetwork: 'Restore Network',
    resumeCallBanner: 'Active call in progress in background',
    resumeCallBtn: 'Resume Call',
  },
  wallet: {
    title: 'Wallet & Add Money',
    balanceRs: 'Wallet Balance',
    audioMinutesLeft: 'Audio Mins Left',
    videoMinutesLeft: 'Video Mins Left',
    packsTitle: 'Add Money · Audio, Video & Combo Packs',
    tabAll: 'All Packs',
    tabAudio: 'Audio Packs',
    tabVideo: 'Video Packs',
    tabCombo: 'Combo Packs',
    addMoneyBtn: 'Add Money',
    paymentHistory: 'Transaction History',
    listenerWalletTitle: 'Wallet & Host Earnings',
    totalEarnings: 'Total Earnings',
    availableBalance: 'Available Balance',
    withdrawnTotal: 'Total Withdrawn',
    savedUpiLabel: 'Saved UPI ID (Example: name@okhdfcbank)',
    saveUpiBtn: 'Save UPI ID',
    withdrawAmountLabel: 'Withdraw Amount (Min ₹50)',
    withdrawBtn: 'Withdraw to UPI',
    withdrawHistory: 'Transaction History',
    noTransactionsYet: 'No Transactions Yet',
  },
  profile: {
    title: 'Profile',
    editProfile: 'Edit Profile',
    saveProfile: 'Save Changes',
    logout: 'Logout',
    listenerStatusCard: 'Host Verification & Live Status',
    pendingApproval: 'Pending Approval — Admin is reviewing your Photo, Voice Sample & ID Proof.',
    rejectedBanner: 'Your application was rejected',
    approvedGoLive: 'Approved Host — Ready for 1-to-1 Audio & Video calls!',
    goLiveNow: 'Go Online',
    goOffline: 'Go Offline',
    notificationsTitle: 'Notifications',
    callHistoryTitle: 'Call History',
    noCallHistory: 'No Call History',
    noFavouritesYet: 'No Favourites Yet',
    applyAgain: 'Apply Again',
    privacyPolicy: 'Privacy Policy',
    privacyPolicySub: 'Chats & calls privacy, UPI safety, data rights',
    termsConditions: 'Terms & Conditions',
    termsConditionsSub: '18+ rules, host verification, Cashfree & no refund',
  },
  admin: {
    title: 'Owner Admin Dashboard',
    subtitle: 'Manage hosts, users, earnings, calls, and payouts.',
    tabApplications: 'Requests',
    tabHosts: 'Hosts',
    tabUsers: 'Users',
    tabEarnings: 'Earnings',
    tabCalls: 'Calls',
    tabPayments: 'Payments',
    tabWithdraws: 'Withdraws',
    approve: 'APPROVE',
    reject: 'REJECT',
    rejectReasonPlaceholder: 'Optional rejection reason...',
    blockUser: 'Block User',
    unblockUser: 'Unblock',
    voiceSample: 'Play 30s Voice Sample',
    idProof: 'ID Proof Document',
  },
};

const TA_COPY: LikeAppCopy = {
  brand: 'LIKE',
  tagline: '1-to-1 ஆடியோ & வீடியோ அழைப்புகள்',
  nav: {
    home: 'முகப்பு',
    chat: 'அரட்டை',
    calls: 'அழைப்புகள்',
    wallet: 'வாலட்',
    profile: 'சுயவிவரம்',
    admin: 'நிர்வாகம்',
    signIn: 'உள்நுழைக',
    becomeListener: 'ஹோஸ்ட் ஆக சேரவும்',
  },
  auth: {
    title: 'LIKE-க்கு வரவேற்கிறோம்',
    subtitle: 'மொபைல் எண் OTP அல்லது Google கணக்கு மூலம் உள்நுழையவும்.',
    phoneLabel: '10-இலக்க மொபைல் எண்',
    phonePlaceholder: '9876543210',
    sendOtp: '6-இலக்க OTP அனுப்பு',
    sendingOtp: 'SMS OTP அனுப்பப்படுகிறது...',
    otpSentTo: '6-இலக்க OTP அனுப்பப்பட்டது:',
    changeNumber: 'மாற்று',
    otpLabel: '6-இலக்க OTP உள்ளிடவும் (தானாக சரிபார்க்கப்படும்)',
    autoVerifying: 'OTP சரிபார்க்கப்படுகிறது...',
    verifyOtp: 'சரிபார்த்து தொடரவும்',
    resendOtp: 'மீண்டும் அனுப்பு',
    resendIn: 'மீண்டும்',
    orDivider: 'அல்லது',
    googleButton: 'Google மூலம் தொடரவும்',
    signingInGoogle: 'Google கணக்கு இணைக்கப்படுகிறது...',
    smsHintTitle: 'SMS OTP வந்தது',
    profileSetupTitle: 'சுயவிவரத்தை முழுமையாக்குங்கள்',
    profileSetupSubtitle: 'உங்கள் பெயர், புகைப்படம் மற்றும் வயதை உள்ளிடவும்.',
    nameLabel: 'உங்கள் பெயர்',
    ageLabel: 'வயது (18+)',
    bioLabel: 'சிறிய அறிமுகம் (Bio)',
    bioPlaceholder: 'எ.கா: இசை & நல்ல உரையாடல்கள் பிடிக்கும்',
    photoLabel: 'சுயவிவரப் படம்',
    uploadPhoto: 'படம் தேர்ந்தெடுக்கவும்',
    roleQuestion: 'நீங்கள் எப்படி பயன்படுத்த விரும்புகிறீர்கள்?',
    roleUser: 'பயனர் · 1-to-1 ஆடியோ & வீடியோ அழைப்பு',
    roleListener: 'ஹோஸ்ட் · அழைப்புகள் & வருமானம்',
    saveContinue: 'சேமித்து தொடரவும்',
    privacyPolicyAgree: 'தொடர்வதன் மூலம் நீங்கள் எங்கள் விதிமுறைகளுக்கு ஒப்புக்கொள்கிறீர்கள்:',
  },
  home: {
    heroTitle: '1-to-1 தனிப்பட்ட ஆடியோ & வீடியோ அழைப்புகள்',
    heroSubtitle:
      'உங்கள் மொழியில் அங்கீகரிக்கப்பட்ட ஹோஸ்ட்களுடன் நேரடியாக பேசுங்கள்',
    onlineListenersHeading: 'ஆன்லைன் ஹோஸ்ட்கள்',
    noListenersOnline: 'இப்போது யாரும் ஆன்லைனில் இல்லை',
    noUsersInLanguage: '{language} மொழியில் யாரும் ஆன்லைனில் இல்லை',
    firstCallFreeBadge: 'முதல் அழைப்பு 1 நிமிடம் இலவசம்',
    onlineBadge: 'Online',
    listenerStatusHeading: 'ஹோஸ்ட் நிலை',
    audioAvailableTitle: 'ஆடியோ அழைப்பு',
    audioAvailableOnSub: 'ஆடியோ அழைப்புகளுக்கு ஆன்லைனில் உள்ளீர்கள்',
    audioAvailableOffSub: 'ஆடியோ அழைப்புகள் நிறுத்தப்பட்டுள்ளன',
    videoAvailableTitle: 'வீடியோ அழைப்பு',
    videoAvailableOnSub: 'வீடியோ அழைப்புகளுக்கு ஆன்லைனில் உள்ளீர்கள்',
    videoAvailableOffSub: 'வீடியோ அழைப்புகள் நிறுத்தப்பட்டுள்ளன',
    goOnline: 'ஆன்லைன் செல்',
    goOffline: 'ஆன்லைன் · ஆஃப்லைன் செல்ல தட்டவும்',
    noCallsYet: 'அழைப்புகள் இல்லை',
    audioCall: 'ஆடியோ அழைப்பு',
    videoCall: 'வீடியோ அழைப்பு',
    chatBtn: 'அரட்டை',
    follow: 'பிடித்தம்',
    following: 'பிடித்தவர்',
    offline: 'ஆஃப்லைன்',
    liveNow: 'Online',
    sheetUsersHeading: 'LIKE உறுப்பினர்கள்',
    sheetUsersSub: 'LIKE-DATA & புதிய உறுப்பினர் சுயவிவரங்கள்',
    yearsOld: 'வயது',
    refreshList: 'புதுப்பி',
    newMemberLabel: 'புதிய உறுப்பினர்',
  },
  chat: {
    tabTitle: 'அரட்டைகள்',
    tabSubtitle: 'முதல் 3 செய்திகள் இலவசம், பின் ₹1.50/செய்தி. பரிசுகள் அனுப்பலாம்.',
    conversationsHeading: 'சமீபத்திய உரையாடல்கள்',
    onlineHostsHeading: 'ஆன்லைன் ஹோஸ்ட்கள்',
    noChatsYet: 'இன்னும் உரையாடல்கள் இல்லை. ஆன்லைன் ஹோஸ்டிடம் பேசத் தொடங்குங்கள்.',
    startChat: 'அரட்டை தொடங்கு',
    inputPlaceholder: 'செய்தி தட்டச்சு செய்யவும்...',
    freeTag: 'இலவசம்',
    freeLeftLabel: 'மீதமுள்ள இலவசம்',
    walletBalanceLabel: 'வாலட் இருப்பு',
    isTyping: 'தட்டச்சு செய்கிறார்...',
    sendGift: 'பரிசு',
    giftsTitle: 'பரிசு அனுப்பவும் (1 Coin = ₹1)',
    coinsLabel: 'Coins',
    freeMessagesOverNotice: 'இலவச செய்திகள் முடிந்தன. இனி ₹1.50/செய்தி கழிக்கப்படும்',
    walletLowChatError: 'வாலட் இருப்பு குறைவு. தொடர்ந்து பேச ரீசார்ஜ் செய்யவும்',
    walletLowGiftError: 'வாலட் இருப்பு குறைவு. பரிசு அனுப்ப ரீசார்ஜ் செய்யவும்',
    lowBalancePopupTitle: 'வாலட் இருப்பு 0',
    lowBalancePopupBody: 'வாலட் இருப்பு ₹0. தொடர ரீசார்ஜ் செய்யவும் அல்லது அழைப்பு மேற்கொள்ளவும்.',
    rechargeBtn: 'ரீசார்ஜ்',
    callBtn: 'அழைப்பு',
    messageHost: 'செய்தி',
  },
  callLogs: {
    title: 'அழைப்பு வரலாறு',
    subtitle: 'ஆடியோ & வீடியோ 1-to-1 அழைப்புகள்.',
    tabAudio: 'ஆடியோ அழைப்புகள்',
    tabVideo: 'வீடியோ அழைப்புகள்',
    empty: 'அழைப்பு வரலாறு இல்லை',
    completed: 'முடிந்தது',
    missed: 'தவறியது',
  },
  listenerForm: {
    title: 'ஹோஸ்ட் விண்ணப்பம்',
    subtitle: '18 வயதுக்கு குறைவானவர்கள் தானாக நிராகரிக்கப்படுவார்கள்.',
    fullName: 'முழு பெயர்',
    dob: 'பிறந்த தேதி (18+ கட்டாயம்)',
    mustBe18: 'விண்ணப்பதாரர் 18+ வயது நிரம்பியவராக இருக்க வேண்டும்',
    profilePhoto: 'சுயவிவர புகைப்படம்',
    voiceSample: '30 வினாடி குரல் மாதிரி பதிவு',
    voicePromptText: '"Hi, I want to talk with you" என்று தெளிவாகப் பேசவும்',
    recordVoice: '30 வினாடி பதிவு தொடங்கு',
    stopRecording: 'பதிவை நிறுத்து',
    reRecord: 'மீண்டும் பதிவு செய்',
    useMicFallback: 'மாதிரி குரல் பதிவு',
    idProofType: 'அடையாள அட்டை வகை',
    idProofPhoto: 'அடையாள அட்டை படம் (Aadhaar / PAN / Driving License)',
    topic: 'முக்கிய தலைப்பு',
    language: 'பேசும் மொழிகள்',
    languagesHint: 'ஒன்று அல்லது அதற்கு மேற்பட்ட மொழிகளைத் தேர்ந்தெடுக்கவும்.',
    bio: 'அறிமுகம்',
    submit: 'விண்ணப்பத்தை சமர்ப்பிக்கவும்',
    submitting: 'சமர்ப்பிக்கப்படுகிறது...',
  },
  call: {
    ringing: 'அழைக்கிறது...',
    active: 'நேரலையில் இணைந்தது',
    reconnecting: 'மீண்டும் இணைகிறது... (10 வினாடிக்குள் தானாக இணையும்)',
    videoPausedAudioRunning: 'நெட்வொர்க் குறைவு — ஆடியோ தொடர்ந்து ஓடுகிறது.',
    mute: 'மியூட்',
    unmute: 'அன்மியூட்',
    cameraOn: 'கேமரா ஆன்',
    cameraOff: 'கேமரா ஆஃப்',
    speaker: 'ஸ்பீக்கர்',
    endCall: 'அழைப்பை முடி',
    lowBalanceWarning: 'குறைந்த இருப்பு, 30 வினாடியில் அழைப்பு முடியும். தொடர ரீசார்ஜ் செய்யவும்',
    endedLowBalance: 'குறைந்த இருப்பால் அழைப்பு துண்டிக்கப்பட்டது. தொடர ரீசார்ஜ் செய்யவும்',
    freeMinuteEnded: '1 நிமிட இலவச அழைப்பு முடிந்தது. தொடர ரீசார்ஜ் செய்யவும்.',
    rechargeNow: 'ரீசார்ஜ்',
    liveEarnings: 'நேரடி வருமானம்',
    simulateDrop: 'நெட்வொர்க் சோதனை',
    restoreNetwork: 'நெட்வொர்க் மீட்க',
    resumeCallBanner: 'செயலில் உள்ள அழைப்பு பின்னணியில் உள்ளது',
    resumeCallBtn: 'அழைப்பைத் தொடரவும்',
  },
  wallet: {
    title: 'வாலட் & ரீசார்ஜ்',
    balanceRs: 'வாலட் இருப்பு',
    audioMinutesLeft: 'ஆடியோ நிமிடங்கள்',
    videoMinutesLeft: 'வீடியோ நிமிடங்கள்',
    packsTitle: 'ஆடியோ, வீடியோ & காம்போ பேக்குகள்',
    tabAll: 'அனைத்தும்',
    tabAudio: 'ஆடியோ',
    tabVideo: 'வீடியோ',
    tabCombo: 'காம்போ',
    addMoneyBtn: 'பணம் சேர்',
    paymentHistory: 'பரிவர்த்தனை வரலாறு',
    listenerWalletTitle: 'ஹோஸ்ட் வருமானம் & UPI பணம் எடுப்பு',
    totalEarnings: 'மொத்த வருமானம்',
    availableBalance: 'எடுக்கக்கூடிய இருப்பு',
    withdrawnTotal: 'எடுத்த மொத்தம்',
    savedUpiLabel: 'சேமிக்கப்பட்ட UPI ID (எ.கா: name@okhdfcbank)',
    saveUpiBtn: 'UPI சேமி',
    withdrawAmountLabel: 'எடுக்கும் தொகை (குறைந்தபட்சம் ₹50)',
    withdrawBtn: 'UPI க்கு அனுப்பு',
    withdrawHistory: 'பணம் எடுத்த வரலாறு',
    noTransactionsYet: 'பரிவர்த்தனைகள் இல்லை',
  },
  profile: {
    title: 'சுயவிவரம்',
    editProfile: 'சுயவிவரம் திருத்து',
    saveProfile: 'சேமிக்கவும்',
    logout: 'வெளியேறு (Logout)',
    listenerStatusCard: 'ஹோஸ்ட் சரிபார்ப்பு நிலை',
    pendingApproval: 'நிர்வாக ஒப்புதலுக்காக காத்திருக்கிறது.',
    rejectedBanner: 'உங்கள் விண்ணப்பம் நிராகரிக்கப்பட்டது',
    approvedGoLive: 'அங்கீகரிக்கப்பட்டது — நீங்கள் இப்போது ஆன்லைனில் செல்லலாம்!',
    goLiveNow: 'ஆன்லைன் செல்',
    goOffline: 'ஆஃப்லைன் செல்',
    notificationsTitle: 'அறிவிப்புகள்',
    callHistoryTitle: 'அழைப்பு வரலாறு',
    noCallHistory: 'அழைப்பு வரலாறு இல்லை',
    noFavouritesYet: 'பிடித்தவர்கள் இல்லை',
    applyAgain: 'மீண்டும் விண்ணப்பிக்கவும்',
    privacyPolicy: 'தனியுரிமைக் கொள்கை (Privacy Policy)',
    privacyPolicySub: 'அரட்டை & அழைப்பு பாதுகாப்பு, UPI & கணக்கு நீக்கம்',
    termsConditions: 'விதிமுறைகள் & நிபந்தனைகள் (Terms)',
    termsConditionsSub: '18+ விதிகள், ஹோஸ்ட் சரிபார்ப்பு, Cashfree & பணம் திரும்ப இல்லை',
  },
  admin: {
    title: 'உரிமையாளர் நிர்வாக குழு',
    subtitle: 'ஹோஸ்ட்கள், பயனர்கள், வருமானம், அழைப்புகள் & பணம் எடுப்பை நிர்வகிக்கவும்.',
    tabApplications: 'விண்ணப்பங்கள்',
    tabHosts: 'ஹோஸ்ட்கள்',
    tabUsers: 'பயனர்கள்',
    tabEarnings: 'வருமானம்',
    tabCalls: 'அழைப்புகள்',
    tabPayments: 'கட்டணங்கள்',
    tabWithdraws: 'பணம் எடுப்பு',
    approve: 'ஒப்புதல் (APPROVE)',
    reject: 'நிராகரி (REJECT)',
    rejectReasonPlaceholder: 'நிராகரிப்பு காரணம்...',
    blockUser: 'முடக்கு (Block)',
    unblockUser: 'திற (Unblock)',
    voiceSample: '30 வினாடி குரல் மாதிரி',
    idProof: 'அடையாள அட்டை',
  },
};

interface LocalizedOverrides {
  tagline: string;
  nav: LikeAppCopy['nav'];
  authTitle: string;
  authSubtitle: string;
  sendOtp: string;
  verifyOtp: string;
  googleButton: string;
  saveContinue: string;
  home: Partial<LikeAppCopy['home']>;
  chat: Partial<LikeAppCopy['chat']>;
  callLogs: Partial<LikeAppCopy['callLogs']>;
  call: Partial<LikeAppCopy['call']>;
  wallet: Partial<LikeAppCopy['wallet']>;
  profile: Partial<LikeAppCopy['profile']>;
  admin: Partial<LikeAppCopy['admin']>;
}

function buildLocalizedCopy(o: LocalizedOverrides): LikeAppCopy {
  return {
    ...EN_COPY,
    tagline: o.tagline,
    nav: o.nav,
    auth: {
      ...EN_COPY.auth,
      title: o.authTitle,
      subtitle: o.authSubtitle,
      sendOtp: o.sendOtp,
      verifyOtp: o.verifyOtp,
      googleButton: o.googleButton,
      saveContinue: o.saveContinue,
    },
    home: { ...EN_COPY.home, ...o.home },
    chat: { ...EN_COPY.chat, ...o.chat },
    callLogs: { ...EN_COPY.callLogs, ...o.callLogs },
    call: { ...EN_COPY.call, ...o.call },
    wallet: { ...EN_COPY.wallet, ...o.wallet },
    profile: { ...EN_COPY.profile, ...o.profile },
    admin: { ...EN_COPY.admin, ...o.admin },
  };
}

export const LIKE_APP_COPY: Record<LanguageCode, LikeAppCopy> = {
  ta: TA_COPY,
  en: EN_COPY,
  hi: buildLocalizedCopy({
    tagline: '1-to-1 ऑडियो और वीडियो कॉल',
    nav: {
      home: 'होम',
      chat: 'चैट',
      calls: 'कॉल्स',
      wallet: 'वॉलेट',
      profile: 'प्रोफ़ाइल',
      admin: 'एडमिन',
      signIn: 'लॉगिन',
      becomeListener: 'होस्ट बनें',
    },
    authTitle: 'LIKE में आपका स्वागत है',
    authSubtitle: 'मोबाइल नंबर OTP या Google अकाउंट से साइन इन करें।',
    sendOtp: '6-अंकों का OTP भेजें',
    verifyOtp: 'सत्यापित करें और आगे बढ़ें',
    googleButton: 'Google से जारी रखें',
    saveContinue: 'सेव करें और आगे बढ़ें',
    home: {
      heroTitle: '1-to-1 प्राइवेट ऑडियो और वीडियो कॉल',
      heroSubtitle: 'अपनी भाषा में सत्यापित होस्ट्स से तुरंत बात करें',
      onlineListenersHeading: 'ऑनलाइन होस्ट',
      noListenersOnline: 'अभी कोई होस्ट ऑनलाइन नहीं है',
      noUsersInLanguage: '{language} में कोई ऑनलाइन नहीं है',
      firstCallFreeBadge: 'पहली कॉल 1 मिनट मुफ़्त',
      onlineBadge: 'Online',
      goOnline: 'ऑनलाइन जाएं',
      goOffline: 'ऑनलाइन · ऑफलाइन करने के लिए टैप करें',
      audioCall: 'ऑडियो कॉल',
      videoCall: 'वीडियो कॉल',
      chatBtn: 'चैट',
      follow: 'पसंद',
      following: 'पसंदीदा',
      offline: 'ऑफ़लाइन',
    },
    chat: {
      tabTitle: 'चैट्स',
      tabSubtitle: 'पहले 3 संदेश मुफ़्त, फिर ₹1.50/संदेश। कभी भी गिफ्ट भेजें।',
      conversationsHeading: 'हाल की बातचीत',
      onlineHostsHeading: 'चैट के लिए ऑनलाइन होस्ट',
      noChatsYet: 'अभी कोई चैट नहीं है। शुरू करने के लिए ऑनलाइन होस्ट पर टैप करें।',
      startChat: 'चैट शुरू करें',
      inputPlaceholder: 'संदेश लिखें...',
      freeTag: 'मुफ़्त',
      freeLeftLabel: 'मुफ़्त बाकी',
      walletBalanceLabel: 'वॉलेट बैलेंस',
      isTyping: 'टाइप कर रहे हैं...',
      sendGift: 'गिफ्ट',
      giftsTitle: 'गिफ्ट भेजें (1 Coin = ₹1)',
      freeMessagesOverNotice: 'मुफ़्त संदेश समाप्त। अब ₹1.50 प्रति संदेश कटेगा',
      walletLowChatError: 'वॉलेट कम है। चैट जारी रखने के लिए रिचार्ज करें',
      walletLowGiftError: 'वॉलेट कम है। गिफ्ट भेजने के लिए रिचार्ज करें',
      rechargeBtn: 'रिचार्ज',
      callBtn: 'कॉल',
    },
    callLogs: {
      title: 'कॉल लॉग्स',
      tabAudio: 'ऑडियो कॉल',
      tabVideo: 'वीडियो कॉल',
      empty: 'कोई कॉल इतिहास नहीं',
      completed: 'पूर्ण',
      missed: 'मिस्ड',
    },
    call: {
      ringing: 'रिंग हो रहा है...',
      active: 'लाइव कनेक्टेड',
      mute: 'म्यूट',
      unmute: 'अनम्यूट',
      endCall: 'कॉल समाप्त',
      lowBalanceWarning: 'कम बैलेंस, कॉल 30 सेकंड में समाप्त होगी। जारी रखने के लिए रिचार्ज करें',
      endedLowBalance: 'कम बैलेंस के कारण कॉल समाप्त। जारी रखने के लिए रिचार्ज करें',
      freeMinuteEnded: 'मुफ़्त 1 मिनट समाप्त। जारी रखने के लिए रिचार्ज करें।',
      rechargeNow: 'रिचार्ज',
    },
    wallet: {
      title: 'वॉलेट और पैसे जोड़ें',
      balanceRs: 'वॉलेट बैलेंस',
      totalEarnings: 'कुल कमाई',
      availableBalance: 'उपलब्ध बैलेंस',
      withdrawBtn: 'UPI में निकालें',
      paymentHistory: 'लेनदेन इतिहास',
      noTransactionsYet: 'कोई लेनदेन नहीं',
    },
    profile: {
      title: 'प्रोफ़ाइल',
      editProfile: 'प्रोफ़ाइल संपादित करें',
      saveProfile: 'बदलाव सेव करें',
      logout: 'लॉगआउट',
      notificationsTitle: 'सूचनाएं',
      callHistoryTitle: 'कॉल इतिहास',
    },
    admin: {
      title: 'एडमिन डैशबोर्ड',
      tabHosts: 'होस्ट्स',
      tabUsers: 'यूज़र्स',
      tabEarnings: 'कमाई',
      tabCalls: 'कॉल्स',
      tabWithdraws: 'निकासी',
    },
  }),
  te: buildLocalizedCopy({
    tagline: '1-to-1 ఆడియో & వీడియో కాల్స్',
    nav: {
      home: 'హోమ్',
      chat: 'చాట్',
      calls: 'కాల్స్',
      wallet: 'వాలెట్',
      profile: 'ప్రొఫైల్',
      admin: 'అడ్మిన్',
      signIn: 'లాగిన్',
      becomeListener: 'హోస్ట్ అవ్వండి',
    },
    authTitle: 'LIKE కి స్వాగతం',
    authSubtitle: 'మొబైల్ OTP లేదా Google ఖాతాతో సైన్ ఇన్ చేయండి.',
    sendOtp: '6-అంకెల OTP పంపండి',
    verifyOtp: 'ధృవీకరించి కొనసాగండి',
    googleButton: 'Google తో కొనసాగండి',
    saveContinue: 'సేవ్ చేసి కొనసాగండి',
    home: {
      heroTitle: '1-to-1 ప్రైవేట్ ఆడియో & వీడియో కాల్స్',
      heroSubtitle: 'మీ భాషలో ధృవీకరించబడిన హోస్ట్‌లతో వెంటనే మాట్లాడండి',
      onlineListenersHeading: 'ఆన్‌లైన్ హోస్ట్‌లు',
      noListenersOnline: 'ప్రస్తుతం హోస్ట్‌లు ఎవరూ ఆన్‌లైన్‌లో లేరు',
      noUsersInLanguage: '{language} భాషలో ఎవరూ ఆన్‌లైన్‌లో లేరు',
      firstCallFreeBadge: 'మొదటి కాల్ 1 నిమిషం ఉచితం',
      onlineBadge: 'Online',
      goOnline: 'ఆన్‌లైన్ వెళ్ళండి',
      audioCall: 'ఆడియో కాల్',
      videoCall: 'వీడియో కాల్',
      chatBtn: 'చాట్',
      follow: 'ఇష్టం',
      following: 'ఇష్టమైనది',
      offline: 'ఆఫ్‌లైన్',
    },
    chat: {
      tabTitle: 'చాట్స్',
      tabSubtitle: 'మొదటి 3 మెసేజ్‌లు ఉచితం, తర్వాత ₹1.50/మెసేజ్.',
      inputPlaceholder: 'సందేశం టైప్ చేయండి...',
      freeTag: 'ఉచితం',
      freeLeftLabel: 'ఉచితం మిగిలింది',
      walletBalanceLabel: 'వాలెట్ బ్యాలెన్స్',
      isTyping: 'టైప్ చేస్తున్నారు...',
      sendGift: 'గిఫ్ట్',
      giftsTitle: 'గిఫ్ట్ పంపండి (1 Coin = ₹1)',
      freeMessagesOverNotice: 'ఉచిత మెసేజ్‌లు ముగిశాయి. ప్రతి మెసేజ్‌కి ₹1.50 కట్ అవుతుంది',
      walletLowChatError: 'వాలెట్ తక్కువగా ఉంది. చాట్ కొనసాగించడానికి రీఛార్జ్ చేయండి',
      walletLowGiftError: 'వాలెట్ తక్కువగా ఉంది. గిఫ్ట్ పంపడానికి రీఛార్జ్ చేయండి',
      rechargeBtn: 'రీఛార్జ్',
      callBtn: 'కాల్',
    },
    callLogs: {
      title: 'కాల్ లాగ్స్',
      tabAudio: 'ఆడియో కాల్స్',
      tabVideo: 'వీడియో కాల్స్',
      empty: 'కాల్ చరిత్ర లేదు',
    },
    call: {
      ringing: 'రింగ్ అవుతోంది...',
      active: 'లైవ్ కనెక్ట్ అయింది',
      endCall: 'కాల్ ముగించు',
      lowBalanceWarning: 'తక్కువ బ్యాలెన్స్, 30 సెకన్లలో కాల్ ముగుస్తుంది. కొనసాగించడానికి రీఛార్జ్ చేయండి',
      endedLowBalance: 'తక్కువ బ్యాలెన్స్ కారణంగా కాల్ ముగిసింది. కొనసాగించడానికి రీఛార్జ్ చేయండి',
      rechargeNow: 'రీఛార్జ్',
    },
    wallet: {
      title: 'వాలెట్ & రీఛార్జ్',
      balanceRs: 'వాలెట్ బ్యాలెన్స్',
      totalEarnings: 'మొత్తం సంపాదన',
      availableBalance: 'అందుబాటులో ఉన్న బ్యాలెన్స్',
      withdrawBtn: 'UPI కి విత్‌డ్రా',
      noTransactionsYet: 'లావాదేవీలు లేవు',
    },
    profile: {
      title: 'ప్రొఫైల్',
      editProfile: 'ప్రొఫైల్ మార్చండి',
      saveProfile: 'సేవ్ చేయండి',
      logout: 'లాగ్అవుట్',
      notificationsTitle: 'నోటిఫికేషన్లు',
    },
    admin: {
      title: 'అడ్మిన్ డ్యాష్‌బోర్డ్',
      tabHosts: 'హోస్ట్‌లు',
      tabUsers: 'యూజర్లు',
      tabEarnings: 'సంపాదన',
      tabCalls: 'కాల్స్',
      tabWithdraws: 'విత్‌డ్రాలు',
    },
  }),
  ml: buildLocalizedCopy({
    tagline: '1-to-1 ഓഡിയോ & വീഡിയോ കോളുകൾ',
    nav: {
      home: 'ഹോം',
      chat: 'ചാറ്റ്',
      calls: 'കോളുകൾ',
      wallet: 'വാലറ്റ്',
      profile: 'പ്രൊഫൈൽ',
      admin: 'അഡ്മിൻ',
      signIn: 'ലോഗിൻ',
      becomeListener: 'ഹോസ്റ്റ് ആകുക',
    },
    authTitle: 'LIKE-ലേക്ക് സ്വാഗതം',
    authSubtitle: 'മൊബൈൽ നമ്പർ OTP അല്ലെങ്കിൽ Google വഴി സൈൻ ഇൻ ചെയ്യുക.',
    sendOtp: '6-അക്ക OTP അയക്കുക',
    verifyOtp: 'പരിശോധിച്ച് തുടരുക',
    googleButton: 'Google വഴി തുടരുക',
    saveContinue: 'സേവ് ചെയ്ത് തുടരുക',
    home: {
      heroTitle: '1-to-1 സ്വകാര്യ ഓഡിയോ & വീഡിയോ കോളുകൾ',
      heroSubtitle: 'നിങ്ങളുടെ ഭാഷയിലുള്ള ഹോസ്റ്റുകളുമായി ഉടൻ സംസാരിക്കുക',
      onlineListenersHeading: 'ഓൺലൈൻ ഹോസ്റ്റുകൾ',
      noUsersInLanguage: '{language} ഭാഷയിൽ ആരും ഓൺലൈനിൽ ഇല്ല',
      firstCallFreeBadge: 'ആദ്യ കോൾ 1 മിനിറ്റ് സൗജന്യം',
      onlineBadge: 'Online',
      goOnline: 'ഓൺലൈൻ പോകുക',
      audioCall: 'ഓഡിയോ കോൾ',
      videoCall: 'വീഡിയോ കോൾ',
      chatBtn: 'ചാറ്റ്',
      offline: 'ഓഫ്‌ലൈൻ',
    },
    chat: {
      tabTitle: 'ചാറ്റുകൾ',
      inputPlaceholder: 'സന്ദേശം ടൈപ്പ് ചെയ്യുക...',
      freeTag: 'സൗജന്യം',
      freeLeftLabel: 'സൗജന്യം ബാക്കി',
      walletBalanceLabel: 'വാലറ്റ് ബാലൻസ്',
      isTyping: 'ടൈപ്പ് ചെയ്യുന്നു...',
      sendGift: 'ഗിഫ്റ്റ്',
      giftsTitle: 'ഗിഫ്റ്റ് അയക്കുക (1 Coin = ₹1)',
      freeMessagesOverNotice: 'സൗജന്യ സന്ദേശങ്ങൾ അവസാനിച്ചു. ഇനി ₹1.50 വീതം കുറയ്ക്കും',
      walletLowChatError: 'ബാലൻസ് കുറവാണ്. തുടരാൻ റീചാർജ് ചെയ്യുക',
      walletLowGiftError: 'ബാലൻസ് കുറവാണ്. ഗിഫ്റ്റ് അയക്കാൻ റീചാർജ് ചെയ്യുക',
      rechargeBtn: 'റീചാർജ്',
      callBtn: 'കോൾ',
    },
    callLogs: {
      title: 'കോൾ ചരിത്രം',
      tabAudio: 'ഓഡിയോ കോളുകൾ',
      tabVideo: 'വീഡിയോ കോളുകൾ',
      empty: 'കോൾ ചരിത്രമില്ല',
    },
    call: {
      ringing: 'റിംഗ് ചെയ്യുന്നു...',
      active: 'ലൈവ് കണക്റ്റഡ്',
      endCall: 'കോൾ അവസാനിപ്പിക്കുക',
      lowBalanceWarning: 'കുറഞ്ഞ ബാലൻസ്, 30 സെക്കൻഡിൽ കോൾ അവസാനിക്കും. തുടരാൻ റീചാർജ് ചെയ്യുക',
      endedLowBalance: 'ബാലൻസ് കുറവായതിനാൽ കോൾ അവസാനിച്ചു. തുടരാൻ റീചാർജ് ചെയ്യുക',
      rechargeNow: 'റീചാർജ്',
    },
    wallet: {
      title: 'വാലറ്റ് & റീചാർജ്',
      balanceRs: 'വാലറ്റ് ബാലൻസ്',
      withdrawBtn: 'UPI വഴി പിൻവലിക്കുക',
    },
    profile: {
      title: 'പ്രൊഫൈൽ',
      editProfile: 'പ്രൊഫൈൽ എഡിറ്റ്',
      saveProfile: 'സേവ് ചെയ്യുക',
      logout: 'ലോഗൗട്ട്',
    },
    admin: {
      title: 'അഡ്മിൻ ഡാഷ്ബോർഡ്',
      tabHosts: 'ഹോസ്റ്റുകൾ',
      tabUsers: 'ഉപയോക്താക്കൾ',
      tabEarnings: 'വരുമാനം',
      tabCalls: 'കോളുകൾ',
      tabWithdraws: 'പിൻവലിക്കൽ',
    },
  }),
  kn: buildLocalizedCopy({
    tagline: '1-to-1 ಆಡಿಯೋ & ವಿಡಿಯೋ ಕರೆಗಳು',
    nav: {
      home: 'ಮುಖಪುಟ',
      chat: 'ಚಾಟ್',
      calls: 'ಕರೆಗಳು',
      wallet: 'ವಾಲೆಟ್',
      profile: 'ಪ್ರೊಫೈಲ್',
      admin: 'ನಿರ್ವಾಹಕ',
      signIn: 'ಲಾಗಿನ್',
      becomeListener: 'ಹೋಸ್ಟ್ ಆಗಿ',
    },
    authTitle: 'LIKE ಗೆ ಸ್ವಾಗತ',
    authSubtitle: 'ಮೊಬೈಲ್ ಸಂಖ್ಯೆ OTP ಅಥವಾ Google ಖಾತೆಯೊಂದಿಗೆ ಸೈನ್ ಇನ್ ಮಾಡಿ.',
    sendOtp: '6-ಅಂಕಿಯ OTP ಕಳುಹಿಸಿ',
    verifyOtp: 'ಪರಿಶೀಲಿಸಿ ಮತ್ತು ಮುಂದುವರಿಸಿ',
    googleButton: 'Google ನೊಂದಿಗೆ ಮುಂದುವರಿಸಿ',
    saveContinue: 'ಉಳಿಸಿ ಮತ್ತು ಮುಂದುವರಿಸಿ',
    home: {
      heroTitle: '1-to-1 ಖಾಸಗಿ ಆಡಿಯೋ & ವಿಡಿಯೋ ಕರೆಗಳು',
      heroSubtitle: 'ನಿಮ್ಮ ಭಾಷೆಯ ಹೋಸ್ಟ್‌ಗಳೊಂದಿಗೆ ನೇರವಾಗಿ ಮಾತನಾಡಿ',
      onlineListenersHeading: 'ಆನ್‌ಲೈನ್ ಹೋಸ್ಟ್‌ಗಳು',
      noUsersInLanguage: '{language} ನಲ್ಲಿ ಯಾರೂ ಆನ್‌ಲೈನ್ ಇಲ್ಲ',
      firstCallFreeBadge: 'ಮೊದಲ ಕರೆ 1 ನಿಮಿಷ ಉಚಿತ',
      onlineBadge: 'Online',
      goOnline: 'ಆನ್‌ಲೈನ್ ಹೋಗಿ',
      audioCall: 'ಆಡಿಯೋ ಕರೆ',
      videoCall: 'ವಿಡಿಯೋ ಕರೆ',
      chatBtn: 'ಚಾಟ್',
    },
    chat: {
      tabTitle: 'ಚಾಟ್‌ಗಳು',
      inputPlaceholder: 'ಸಂದೇಶ ಟೈಪ್ ಮಾಡಿ...',
      freeTag: 'ಉಚಿತ',
      freeLeftLabel: 'ಉಚಿತ ಬಾಕಿ',
      walletBalanceLabel: 'ವಾಲೆಟ್ ಬ್ಯಾಲೆನ್ಸ್',
      isTyping: 'ಟೈಪ್ ಮಾಡುತ್ತಿದ್ದಾರೆ...',
      sendGift: 'ಗಿಫ್ಟ್',
      giftsTitle: 'ಗಿಫ್ಟ್ ಕಳುಹಿಸಿ (1 Coin = ₹1)',
      freeMessagesOverNotice: 'ಉಚಿತ ಸಂದೇಶಗಳು ಮುಗಿದಿವೆ. ಪ್ರತಿ ಸಂದೇಶಕ್ಕೆ ₹1.50 ಕಡಿತವಾಗುತ್ತದೆ',
      walletLowChatError: 'ವಾಲೆಟ್ ಕಡಿಮೆ ಇದೆ. ಚಾಟ್ ಮುಂದುವರಿಸಲು ರೀಚಾರ್ಜ್ ಮಾಡಿ',
      walletLowGiftError: 'ವಾಲೆಟ್ ಕಡಿಮೆ ಇದೆ. ಗಿಫ್ಟ್ ಕಳುಹಿಸಲು ರೀಚಾರ್ಜ್ ಮಾಡಿ',
      rechargeBtn: 'ರೀಚಾರ್ಜ್',
      callBtn: 'ಕರೆ',
    },
    callLogs: {
      title: 'ಕರೆ ದಾಖಲೆಗಳು',
      tabAudio: 'ಆಡಿಯೋ ಕರೆಗಳು',
      tabVideo: 'ವಿಡಿಯೋ ಕರೆಗಳು',
      empty: 'ಕರೆ ಇತಿಹಾಸವಿಲ್ಲ',
    },
    call: {
      ringing: 'ರಿಂಗ್ ಆಗುತ್ತಿದೆ...',
      active: 'ಲೈವ್ ಸಂಪರ್ಕಗೊಂಡಿದೆ',
      endCall: 'ಕರೆ ಮುಗಿಸಿ',
      lowBalanceWarning: 'ಕಡಿಮೆ ಬ್ಯಾಲೆನ್ಸ್, 30 ಸೆಕೆಂಡ್‌ಗಳಲ್ಲಿ ಕರೆ ಕೊನೆಗೊಳ್ಳುತ್ತದೆ. ಮುಂದುವರಿಸಲು ರೀಚಾರ್ಜ್ ಮಾಡಿ',
      endedLowBalance: 'ಕಡಿಮೆ ಬ್ಯಾಲೆನ್ಸ್ ಕಾರಣದಿಂದ ಕರೆ ಕೊನೆಗೊಂಡಿತು. ಮುಂದುವರಿಸಲು ರೀಚಾರ್ಜ್ ಮಾಡಿ',
      rechargeNow: 'ರೀಚಾರ್ಜ್',
    },
    wallet: {
      title: 'ವಾಲೆಟ್ & ರೀಚಾರ್ಜ್',
      balanceRs: 'ವಾಲೆಟ್ ಬ್ಯಾಲೆನ್ಸ್',
      withdrawBtn: 'UPI ಗೆ ವಿತ್‌ಡ್ರಾ',
    },
    profile: {
      title: 'ಪ್ರೊಫೈಲ್',
      editProfile: 'ಪ್ರೊಫೈಲ್ ತಿದ್ದು',
      saveProfile: 'ಉಳಿಸಿ',
      logout: 'ಲಾಗ್‌ಔಟ್',
    },
    admin: {
      title: 'ನಿರ್ವಾಹಕ ಡ್ಯಾಶ್‌ಬೋರ್ಡ್',
      tabHosts: 'ಹೋಸ್ಟ್‌ಗಳು',
      tabUsers: 'ಬಳಕೆದಾರರು',
      tabEarnings: 'ಗಳಿಕೆ',
      tabCalls: 'ಕರೆಗಳು',
      tabWithdraws: 'ವಿತ್‌ಡ್ರಾಗಳು',
    },
  }),
  bn: buildLocalizedCopy({
    tagline: '1-to-1 অডিও এবং ভিডিও কল',
    nav: {
      home: 'হোম',
      chat: 'চ্যাট',
      calls: 'কল',
      wallet: 'ওয়ালেট',
      profile: 'প্রোফাইল',
      admin: 'অ্যাডমিন',
      signIn: 'লগইন',
      becomeListener: 'হোস্ট হন',
    },
    authTitle: 'LIKE-এ স্বাগতম',
    authSubtitle: 'মোবাইল নম্বর OTP বা Google অ্যাকাউন্ট দিয়ে সাইন ইন করুন।',
    sendOtp: '6-সংখ্যার OTP পাঠান',
    verifyOtp: 'যাচাই করুন ও এগিয়ে যান',
    googleButton: 'Google দিয়ে চালিয়ে যান',
    saveContinue: 'সংরক্ষণ করুন ও প্রবেশ করুন',
    home: {
      heroTitle: '1-to-1 প্রাইভেট অডিও ও ভিডিও কল',
      heroSubtitle: 'আপনার ভাষার যাচাইকৃত হোস্টদের সাথে কথা বলুন',
      onlineListenersHeading: 'অনলাইন হোস্ট',
      noUsersInLanguage: '{language} ভাষায় কেউ অনলাইনে নেই',
      firstCallFreeBadge: 'প্রথম কল ১ মিনিট ফ্রি',
      onlineBadge: 'Online',
      goOnline: 'অনলাইন যান',
      audioCall: 'অডিও কল',
      videoCall: 'ভিডিও কল',
      chatBtn: 'চ্যাট',
    },
    chat: {
      tabTitle: 'চ্যাট',
      inputPlaceholder: 'বার্তা লিখুন...',
      freeTag: 'ফ্রি',
      freeLeftLabel: 'ফ্রি বাকি',
      walletBalanceLabel: 'ওয়ালেট ব্যালেন্স',
      isTyping: 'টাইপ করছেন...',
      sendGift: 'গিফট',
      giftsTitle: 'গিফট পাঠান (1 Coin = ₹1)',
      freeMessagesOverNotice: 'ফ্রি মেসেজ শেষ। প্রতি মেসেজে ₹1.50 কাটা হবে',
      walletLowChatError: 'ব্যালেন্স কম। চ্যাট চালিয়ে যেতে রিচার্জ করুন',
      walletLowGiftError: 'ব্যালেন্স কম। গিফট পাঠাতে রিচার্জ করুন',
      rechargeBtn: 'রিচার্জ',
      callBtn: 'কল',
    },
    callLogs: {
      title: 'কল লগ',
      tabAudio: 'অডিও কল',
      tabVideo: 'ভিডিও কল',
      empty: 'কোনো কল ইতিহাস নেই',
    },
    call: {
      ringing: 'রিং হচ্ছে...',
      active: 'লাইভ সংযুক্ত',
      endCall: 'কল শেষ করুন',
      lowBalanceWarning: 'ব্যালেন্স কম, ৩০ সেকেন্ডে কল শেষ হবে। চালিয়ে যেতে রিচার্জ করুন',
      endedLowBalance: 'ব্যালেন্স কম হওয়ায় কল শেষ হয়েছে। চালিয়ে যেতে রিচার্জ করুন',
      rechargeNow: 'রিচার্জ',
    },
    wallet: {
      title: 'ওয়ালেট ও রিচার্জ',
      balanceRs: 'ওয়ালেট ব্যালেন্স',
      withdrawBtn: 'UPI তে তুলুন',
    },
    profile: {
      title: 'প্রোফাইল',
      editProfile: 'প্রোফাইল এডিট',
      saveProfile: 'সংরক্ষণ করুন',
      logout: 'লগআউট',
    },
    admin: {
      title: 'অ্যাডমিন ড্যাশবোর্ড',
      tabHosts: 'হোস্ট',
      tabUsers: 'ব্যবহারকারী',
      tabEarnings: 'আয়',
      tabCalls: 'কল',
      tabWithdraws: 'উত্তোলন',
    },
  }),
  mr: buildLocalizedCopy({
    tagline: '1-to-1 ऑडिओ आणि व्हिडिओ कॉल',
    nav: {
      home: 'होम',
      chat: 'चॅट',
      calls: 'कॉल्स',
      wallet: 'वॉलेट',
      profile: 'प्रोफाइल',
      admin: 'अॅडमिन',
      signIn: 'लॉगिन',
      becomeListener: 'होस्ट बना',
    },
    authTitle: 'LIKE मध्ये स्वागत आहे',
    authSubtitle: 'मोबाईल OTP किंवा Google खात्याने साइन इन करा.',
    sendOtp: '6-अंकी OTP पाठवा',
    verifyOtp: 'पडताळणी करा व पुढे जा',
    googleButton: 'Google सह सुरू ठेवा',
    saveContinue: 'सेव्ह करा व पुढे जा',
    home: {
      heroTitle: '1-to-1 खाजगी ऑडिओ आणि व्हिडिओ कॉल',
      heroSubtitle: 'तुमच्या भाषेतील होस्टशी थेट संवाद साधा',
      onlineListenersHeading: 'ऑनलाइन होस्ट',
      noUsersInLanguage: '{language} मध्ये कोणीही ऑनलाइन नाही',
      firstCallFreeBadge: 'पहिला कॉल १ मिनिट मोफत',
      onlineBadge: 'Online',
      goOnline: 'ऑनलाइन जा',
      audioCall: 'ऑडिओ कॉल',
      videoCall: 'व्हिडिओ कॉल',
      chatBtn: 'चॅट',
    },
    chat: {
      tabTitle: 'चॅट्स',
      inputPlaceholder: 'संदेश टाइप करा...',
      freeTag: 'मोफत',
      freeLeftLabel: 'मोफत शिल्लक',
      walletBalanceLabel: 'वॉलेट शिल्लक',
      isTyping: 'टाइप करत आहे...',
      sendGift: 'भेट',
      giftsTitle: 'भेट पाठवा (1 Coin = ₹1)',
      freeMessagesOverNotice: 'मोफत संदेश संपले. यापुढे ₹1.50 प्रति संदेश कापले जातील',
      walletLowChatError: 'शिल्लक कमी आहे. चॅट सुरू ठेवण्यासाठी रिचार्ज करा',
      walletLowGiftError: 'शिल्लक कमी आहे. भेट पाठवण्यासाठी रिचार्ज करा',
      rechargeBtn: 'रिचार्ज',
      callBtn: 'कॉल',
    },
    callLogs: {
      title: 'कॉल इतिहास',
      tabAudio: 'ऑडिओ कॉल',
      tabVideo: 'व्हिडिओ कॉल',
      empty: 'कोणताही कॉल इतिहास नाही',
    },
    call: {
      ringing: 'रिंग वाजत आहे...',
      active: 'लाइव्ह जोडलेले',
      endCall: 'कॉल संपवा',
      lowBalanceWarning: 'कमी शिल्लक, ३० सेकंदात कॉल बंद होईल. सुरू ठेवण्यासाठी रिचार्ज करा',
      endedLowBalance: 'कमी शिल्लकेमुळे कॉल बंद झाला. सुरू ठेवण्यासाठी रिचार्ज करा',
      rechargeNow: 'रिचार्ज',
    },
    wallet: {
      title: 'वॉलेट आणि रिचार्ज',
      balanceRs: 'वॉलेट शिल्लक',
      withdrawBtn: 'UPI वर काढा',
    },
    profile: {
      title: 'प्रोफाइल',
      editProfile: 'प्रोफाइल बदला',
      saveProfile: 'बदल सेव्ह करा',
      logout: 'लॉगआउट',
    },
    admin: {
      title: 'अॅडमिन डॅशबोर्ड',
      tabHosts: 'होस्ट',
      tabUsers: 'वापरकर्ते',
      tabEarnings: 'कमाई',
      tabCalls: 'कॉल्स',
      tabWithdraws: 'पैसे काढणे',
    },
  }),
  gu: buildLocalizedCopy({
    tagline: '1-to-1 ઓડિયો અને વિડિયો કોલ્સ',
    nav: {
      home: 'હોમ',
      chat: 'ચેટ',
      calls: 'કોલ્સ',
      wallet: 'વોલેટ',
      profile: 'પ્રોફાઇલ',
      admin: 'એડમિન',
      signIn: 'લોગિન',
      becomeListener: 'હોસ્ટ બનો',
    },
    authTitle: 'LIKE માં આપનું સ્વાગત છે',
    authSubtitle: 'મોબાઇલ નંબર OTP અથવા Google એકાઉન્ટથી સાઇન ઇન કરો.',
    sendOtp: '6-અંકનો OTP મોકલો',
    verifyOtp: 'ચકાસો અને આગળ વધો',
    googleButton: 'Google સાથે ચાલુ રાખો',
    saveContinue: 'સેવ કરો અને આગળ વધો',
    home: {
      heroTitle: '1-to-1 ખાનગી ઓડિયો અને વિડિયો કોલ્સ',
      heroSubtitle: 'તમારી ભાષાના હોસ્ટ સાથે સીધી વાત કરો',
      onlineListenersHeading: 'ઓનલાઇન હોસ્ટ',
      noUsersInLanguage: '{language} માં કોઈ ઓનલાઇન નથી',
      firstCallFreeBadge: 'પ્રથમ કોલ 1 મિનિટ મફત',
      onlineBadge: 'Online',
      goOnline: 'ઓનલાઇન જાઓ',
      audioCall: 'ઓડિયો કોલ',
      videoCall: 'વિડિયો કોલ',
      chatBtn: 'ચેટ',
    },
    chat: {
      tabTitle: 'ચેટ્સ',
      inputPlaceholder: 'સંદેશ લખો...',
      freeTag: 'મફત',
      freeLeftLabel: 'મફત બાકી',
      walletBalanceLabel: 'વોલેટ બેલેન્સ',
      isTyping: 'ટાઇપ કરી રહ્યા છે...',
      sendGift: 'ગિફ્ટ',
      giftsTitle: 'ગિફ્ટ મોકલો (1 Coin = ₹1)',
      freeMessagesOverNotice: 'મફત મેસેજ પૂરા થયા. હવે મેસેજ દીઠ ₹1.50 કપાશે',
      walletLowChatError: 'વોલેટ ઓછું છે. ચેટ ચાલુ રાખવા રિચાર્જ કરો',
      walletLowGiftError: 'વોલેટ ઓછું છે. ગિફ્ટ મોકલવા રિચાર્જ કરો',
      rechargeBtn: 'રિચાર્જ',
      callBtn: 'કોલ',
    },
    callLogs: {
      title: 'કોલ લોગ્સ',
      tabAudio: 'ઓડિયો કોલ્સ',
      tabVideo: 'વિડિયો કોલ્સ',
      empty: 'કોઈ કોલ ઇતિહાસ નથી',
    },
    call: {
      ringing: 'રિંગ વાગી રહી છે...',
      active: 'લાઇવ જોડાયેલ',
      endCall: 'કોલ સમાપ્ત કરો',
      lowBalanceWarning: 'ઓછું બેલેન્સ, 30 સેકન્ડમાં કોલ સમાપ્ત થશે. ચાલુ રાખવા રિચાર્જ કરો',
      endedLowBalance: 'ઓછા બેલેન્સના કારણે કોલ કપાયો. ચાલુ રાખવા રિચાર્જ કરો',
      rechargeNow: 'રિચાર્જ',
    },
    wallet: {
      title: 'વોલેટ અને રિચાર્જ',
      balanceRs: 'વોલેટ બેલેન્સ',
      withdrawBtn: 'UPI માં ઉપાડો',
    },
    profile: {
      title: 'પ્રોફાઇલ',
      editProfile: 'પ્રોફાઇલ સુધારો',
      saveProfile: 'સેવ કરો',
      logout: 'લોગઆઉટ',
    },
    admin: {
      title: 'એડમિન ડેશબોર્ડ',
      tabHosts: 'હોસ્ટ',
      tabUsers: 'યુઝર્સ',
      tabEarnings: 'કમાણી',
      tabCalls: 'કોલ્સ',
      tabWithdraws: 'ઉપાડ',
    },
  }),
  pa: buildLocalizedCopy({
    tagline: '1-to-1 ਆਡੀਓ ਅਤੇ ਵੀਡੀਓ ਕਾਲਾਂ',
    nav: {
      home: 'ਹੋਮ',
      chat: 'ਚੈਟ',
      calls: 'ਕਾਲਾਂ',
      wallet: 'ਵਾਲਿਟ',
      profile: 'ਪ੍ਰੋਫਾਈਲ',
      admin: 'ਐਡਮਿਨ',
      signIn: 'ਲਾਗਇਨ',
      becomeListener: 'ਹੋਸਟ ਬਣੋ',
    },
    authTitle: 'LIKE ਵਿੱਚ ਜੀ ਆਇਆਂ ਨੂੰ',
    authSubtitle: 'ਮੋਬਾਈਲ ਨੰਬਰ OTP ਜਾਂ Google ਖਾਤੇ ਨਾਲ ਸਾਈਨ ਇਨ ਕਰੋ।',
    sendOtp: '6-ਅੰਕਾਂ ਦਾ OTP ਭੇਜੋ',
    verifyOtp: 'ਪੁਸ਼ਟੀ ਕਰੋ ਅਤੇ ਅੱਗੇ ਵਧੋ',
    googleButton: 'Google ਨਾਲ ਜਾਰੀ ਰੱਖੋ',
    saveContinue: 'ਸੇਵ ਕਰੋ ਅਤੇ ਦਾਖਲ ਹੋਵੋ',
    home: {
      heroTitle: '1-to-1 ਪ੍ਰਾਈਵੇਟ ਆਡੀਓ ਅਤੇ ਵੀਡੀਓ ਕਾਲਾਂ',
      heroSubtitle: 'ਆਪਣੀ ਭਾਸ਼ਾ ਦੇ ਪ੍ਰਮਾਣਿਤ ਹੋਸਟਾਂ ਨਾਲ ਗੱਲ ਕਰੋ',
      onlineListenersHeading: 'ਆਨਲਾਈਨ ਹੋਸਟ',
      noUsersInLanguage: '{language} ਵਿੱਚ ਕੋਈ ਆਨਲਾਈਨ ਨਹੀਂ ਹੈ',
      firstCallFreeBadge: 'ਪਹਿਲੀ ਕਾਲ 1 ਮਿੰਟ ਮੁਫ਼ਤ',
      onlineBadge: 'Online',
      goOnline: 'ਆਨਲਾਈਨ ਜਾਓ',
      audioCall: 'ਆਡੀਓ ਕਾਲ',
      videoCall: 'ਵੀਡੀਓ ਕਾਲ',
      chatBtn: 'ਚੈਟ',
    },
    chat: {
      tabTitle: 'ਚੈਟਾਂ',
      inputPlaceholder: 'ਸੁਨੇਹਾ ਲਿਖੋ...',
      freeTag: 'ਮੁਫ਼ਤ',
      freeLeftLabel: 'ਮੁਫ਼ਤ ਬਾਕੀ',
      walletBalanceLabel: 'ਵਾਲਿਟ ਬੈਲੈਂਸ',
      isTyping: 'ਟਾਈਪ ਕਰ ਰਹੇ ਹਨ...',
      sendGift: 'ਗਿਫ਼ਟ',
      giftsTitle: 'ਗਿਫ਼ਟ ਭੇਜੋ (1 Coin = ₹1)',
      freeMessagesOverNotice: 'ਮੁਫ਼ਤ ਸੁਨੇਹੇ ਖਤਮ। ਹੁਣ ₹1.50 ਪ੍ਰਤੀ ਸੁਨੇਹਾ ਕੱਟਿਆ ਜਾਵੇਗਾ',
      walletLowChatError: 'ਬੈਲੈਂਸ ਘੱਟ ਹੈ। ਚੈਟ ਜਾਰੀ ਰੱਖਣ ਲਈ ਰੀਚਾਰਜ ਕਰੋ',
      walletLowGiftError: 'ਬੈਲੈਂਸ ਘੱਟ ਹੈ। ਗਿਫ਼ਟ ਭੇਜਣ ਲਈ ਰੀਚਾਰਜ ਕਰੋ',
      rechargeBtn: 'ਰੀਚਾਰਜ',
      callBtn: 'ਕਾਲ',
    },
    callLogs: {
      title: 'ਕਾਲ ਲਾਗ',
      tabAudio: 'ਆਡੀਓ ਕਾਲਾਂ',
      tabVideo: 'ਵੀਡੀਓ ਕਾਲਾਂ',
      empty: 'ਕੋਈ ਕਾਲ ਇਤਿਹਾਸ ਨਹੀਂ',
    },
    call: {
      ringing: 'ਰਿੰਗ ਹੋ ਰਹੀ ਹੈ...',
      active: 'ਲਾਈਵ ਜੁੜਿਆ',
      endCall: 'ਕਾਲ ਬੰਦ ਕਰੋ',
      lowBalanceWarning: 'ਘੱਟ ਬੈਲੈਂਸ, ਕਾਲ 30 ਸਕਿੰਟਾਂ ਵਿੱਚ ਖਤਮ ਹੋਵੇਗੀ। ਜਾਰੀ ਰੱਖਣ ਲਈ ਰੀਚਾਰਜ ਕਰੋ',
      endedLowBalance: 'ਘੱਟ ਬੈਲੈਂਸ ਕਾਰਨ ਕਾਲ ਖਤਮ। ਜਾਰੀ ਰੱਖਣ ਲਈ ਰੀਚਾਰਜ ਕਰੋ',
      rechargeNow: 'ਰੀਚਾਰਜ',
    },
    wallet: {
      title: 'ਵਾਲਿਟ ਅਤੇ ਰੀਚਾਰਜ',
      balanceRs: 'ਵਾਲਿਟ ਬੈਲੈਂਸ',
      withdrawBtn: 'UPI ਵਿੱਚ ਕਢਵਾਓ',
    },
    profile: {
      title: 'ਪ੍ਰੋਫਾਈਲ',
      editProfile: 'ਪ੍ਰੋਫਾਈਲ ਸੋਧੋ',
      saveProfile: 'ਸੇਵ ਕਰੋ',
      logout: 'ਲਾਗਆਉਟ',
    },
    admin: {
      title: 'ਐਡਮਿਨ ਡੈਸ਼ਬੋਰਡ',
      tabHosts: 'ਹੋਸਟ',
      tabUsers: 'ਯੂਜ਼ਰ',
      tabEarnings: 'ਕਮਾਈ',
      tabCalls: 'ਕਾਲਾਂ',
      tabWithdraws: 'ਨਿਕਾਸੀ',
    },
  }),
  or: buildLocalizedCopy({
    tagline: '1-to-1 ଅଡିଓ ଏବଂ ଭିଡିଓ କଲ୍',
    nav: {
      home: 'ହୋମ୍',
      chat: 'ଚାଟ୍',
      calls: 'କଲ୍',
      wallet: 'ୱାଲେଟ୍',
      profile: 'ପ୍ରୋଫାଇଲ୍',
      admin: 'ଆଡମିନ୍',
      signIn: 'ଲଗଇନ୍',
      becomeListener: 'ହୋଷ୍ଟ ହୁଅନ୍ତୁ',
    },
    authTitle: 'LIKE କୁ ସ୍ୱାଗତ',
    authSubtitle: 'ମୋବାଇଲ୍ OTP କିମ୍ବା Google ଆକାଉଣ୍ଟ ସହ ସାଇନ୍ ଇନ୍ କରନ୍ତୁ।',
    sendOtp: '6-ଅଙ୍କ OTP ପଠାନ୍ତୁ',
    verifyOtp: 'ଯାଞ୍ଚ କରି ଆଗକୁ ବଢନ୍ତୁ',
    googleButton: 'Google ସହ ଜାରି ରଖନ୍ତୁ',
    saveContinue: 'ସେଭ୍ କରି ପ୍ରବେଶ କରନ୍ତୁ',
    home: {
      heroTitle: '1-to-1 ପ୍ରାଇଭେଟ୍ ଅଡିଓ ଏବଂ ଭିଡିଓ କଲ୍',
      heroSubtitle: 'ଆପଣଙ୍କ ଭାଷାର ହୋଷ୍ଟଙ୍କ ସହ ସିଧାସଳଖ କଥା ହୁଅନ୍ତୁ',
      onlineListenersHeading: 'ଅନଲାଇନ୍ ହୋଷ୍ଟ',
      noUsersInLanguage: '{language} ରେ କେହି ଅନଲାଇନ୍ ନାହାନ୍ତି',
      firstCallFreeBadge: 'ପ୍ରଥମ କଲ୍ ୧ ମିନିଟ୍ ମାଗଣା',
      onlineBadge: 'Online',
      goOnline: 'ଅନଲାଇନ୍ ଯାଆନ୍ତୁ',
      audioCall: 'ଅଡିଓ କଲ୍',
      videoCall: 'ଭିଡିଓ କଲ୍',
      chatBtn: 'ଚାଟ୍',
    },
    chat: {
      tabTitle: 'ଚାଟ୍',
      inputPlaceholder: 'ବାର୍ତ୍ତା ଲେଖନ୍ତୁ...',
      freeTag: 'ମାଗଣା',
      freeLeftLabel: 'ମାଗଣା ବାକି',
      walletBalanceLabel: 'ୱାଲେଟ୍ ବାଲାନ୍ସ',
      isTyping: 'ଟାଇପ୍ କରୁଛନ୍ତି...',
      sendGift: 'ଉପହାର',
      giftsTitle: 'ଉପହାର ପଠାନ୍ତୁ (1 Coin = ₹1)',
      freeMessagesOverNotice: 'ମାଗଣା ବାର୍ତ୍ତା ଶେଷ। ଏବେ ₹1.50 ପ୍ରତି ବାର୍ତ୍ତା କଟିବ',
      walletLowChatError: 'ବାଲାନ୍ସ କମ୍ ଅଛି। ଚାଟ୍ ଜାରି ରଖିବାକୁ ରିଚାର୍ଜ କରନ୍ତୁ',
      walletLowGiftError: 'ବାଲାନ୍ସ କମ୍ ଅଛି। ଉପହାର ପଠାଇବାକୁ ରିଚାର୍ଜ କରନ୍ତୁ',
      rechargeBtn: 'ରିଚାର୍ଜ',
      callBtn: 'କଲ୍',
    },
    callLogs: {
      title: 'କଲ୍ ଇତିହାସ',
      tabAudio: 'ଅଡିଓ କଲ୍',
      tabVideo: 'ଭିଡିଓ କଲ୍',
      empty: 'କୌଣସି କଲ୍ ଇତିହାସ ନାହିଁ',
    },
    call: {
      ringing: 'ରିଙ୍ଗ ହେଉଛି...',
      active: 'ଲାଇଭ୍ ସଂଯୁକ୍ତ',
      endCall: 'କଲ୍ ଶେଷ କରନ୍ତୁ',
      lowBalanceWarning: 'କମ୍ ବାଲାନ୍ସ, ୩୦ ସେକେଣ୍ଡରେ କଲ୍ ଶେଷ ହେବ। ଜାରି ରଖିବାକୁ ରିଚାର୍ଜ କରନ୍ତୁ',
      endedLowBalance: 'କମ୍ ବାଲାନ୍ସ ଯୋଗୁଁ କଲ୍ କଟିଲା। ଜାରି ରଖିବାକୁ ରିଚାର୍ଜ କରନ୍ତୁ',
      rechargeNow: 'ରିଚାର୍ଜ',
    },
    wallet: {
      title: 'ୱାଲେଟ୍ ଏବଂ ରିଚାର୍ଜ',
      balanceRs: 'ୱାଲେଟ୍ ବାଲାନ୍ସ',
      withdrawBtn: 'UPI କୁ ଉଠାନ୍ତୁ',
    },
    profile: {
      title: 'ପ୍ରୋଫାଇଲ୍',
      editProfile: 'ପ୍ରୋଫାଇଲ୍ ଏଡିଟ୍',
      saveProfile: 'ସେଭ୍ କରନ୍ତୁ',
      logout: 'ଲଗଆଉଟ୍',
    },
    admin: {
      title: 'ଆଡମିନ୍ ଡ୍ୟାଶବୋର୍ଡ',
      tabHosts: 'ହୋଷ୍ଟ',
      tabUsers: 'ୟୁଜର୍',
      tabEarnings: 'ଆୟ',
      tabCalls: 'କଲ୍',
      tabWithdraws: 'ଉଠାଣ',
    },
  }),
  bho: buildLocalizedCopy({
    tagline: '1-to-1 ऑडियो आ वीडियो कॉल',
    nav: {
      home: 'होम',
      chat: 'चैट',
      calls: 'कॉल',
      wallet: 'वॉलेट',
      profile: 'प्रोफाइल',
      admin: 'एडमिन',
      signIn: 'लॉगिन',
      becomeListener: 'होस्ट बनीं',
    },
    authTitle: 'LIKE में राउर स्वागत बा',
    authSubtitle: 'मोबाइल नंबर OTP या Google अकाउंट से लॉगिन करीं।',
    sendOtp: '6-अंक के OTP भेजीं',
    verifyOtp: 'वेरिफाई करीं आ आगे बढ़ीं',
    googleButton: 'Google से जारी राखीं',
    saveContinue: 'सेव करीं आ आगे बढ़ीं',
    home: {
      heroTitle: '1-to-1 प्राइवेट ऑडियो आ वीडियो कॉल',
      heroSubtitle: 'अपना भाषा के होस्ट से तुरंत बात करीं',
      onlineListenersHeading: 'ऑनलाइन होस्ट',
      noUsersInLanguage: '{language} में अभी केहू ऑनलाइन नइखे',
      firstCallFreeBadge: 'पहिला कॉल 1 मिनट फ्री',
      onlineBadge: 'Online',
      goOnline: 'ऑनलाइन जाईं',
      audioCall: 'ऑडियो कॉल',
      videoCall: 'वीडियो कॉल',
      chatBtn: 'चैट',
    },
    chat: {
      tabTitle: 'चैट',
      inputPlaceholder: 'संदेश लिखीं...',
      freeTag: 'फ्री',
      freeLeftLabel: 'फ्री बाचल',
      walletBalanceLabel: 'वॉलेट बैलेंस',
      isTyping: 'टाइप करत बानी...',
      sendGift: 'गिफ्ट',
      giftsTitle: 'गिफ्ट भेजीं (1 Coin = ₹1)',
      freeMessagesOverNotice: 'फ्री मैसेज खतम हो गइल। अब ₹1.50 प्रति मैसेज कटी',
      walletLowChatError: 'बैलेंस कम बा। बात जारी राखे खातिर रिचार्ज करीं',
      walletLowGiftError: 'बैलेंस कम बा। गिफ्ट भेजे खातिर रिचार्ज करीं',
      rechargeBtn: 'रिचार्ज',
      callBtn: 'कॉल',
    },
    callLogs: {
      title: 'कॉल इतिहास',
      tabAudio: 'ऑडियो कॉल',
      tabVideo: 'वीडियो कॉल',
      empty: 'कवनो कॉल इतिहास नइखे',
    },
    call: {
      ringing: 'घंटी बजत बा...',
      active: 'लाइव जुड़ल बा',
      endCall: 'कॉल बंद करीं',
      lowBalanceWarning: 'कम बैलेंस बा, 30 सेकंड में कॉल कट जाई। जारी राखे खातिर रिचार्ज करीं',
      endedLowBalance: 'कम बैलेंस के चलते कॉल कट गइल। जारी राखे खातिर रिचार्ज करीं',
      rechargeNow: 'रिचार्ज',
    },
    wallet: {
      title: 'वॉलेट आ रिचार्ज',
      balanceRs: 'वॉलेट बैलेंस',
      withdrawBtn: 'UPI में निकालीं',
    },
    profile: {
      title: 'प्रोफाइल',
      editProfile: 'प्रोफाइल बदलीं',
      saveProfile: 'सेव करीं',
      logout: 'लॉगआउट',
    },
    admin: {
      title: 'एडमिन डैशबोर्ड',
      tabHosts: 'होस्ट',
      tabUsers: 'यूज़र',
      tabEarnings: 'कमाई',
      tabCalls: 'कॉल',
      tabWithdraws: 'निकासी',
    },
  }),
};
