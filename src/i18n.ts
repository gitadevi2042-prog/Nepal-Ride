import type { AppLanguage, RideStatus } from './types';

export interface TranslationStrings {
  brandName: string;
  brandSubtitle: string;
  loadingApp: string;
  onboardingTitle1: string;
  onboardingDesc1: string;
  onboardingTitle2: string;
  onboardingDesc2: string;
  getStarted: string;
  navBook: string;
  navRides: string;
  navAssistant: string;
  navVoice: string;
  navProfile: string;
  signInTitle: string;
  signUpTitle: string;
  forgotTitle: string;
  continueWithGoogle: string;
  emailLabel: string;
  passwordLabel: string;
  fullNameLabel: string;
  phoneLabel: string;
  signInBtn: string;
  signUpBtn: string;
  sendResetBtn: string;
  forgotLink: string;
  needAccount: string;
  haveAccount: string;
  backToSignIn: string;
  pickupLabel: string;
  destinationLabel: string;
  useCurrentLocation: string;
  locatingGps: string;
  selectVehicle: string;
  bikeLabel: string;
  bikeSub: string;
  carLabel: string;
  carSub: string;
  fareOfferLabel: string;
  notesLabel: string;
  notesPlaceholder: string;
  findRideBtn: string;
  submittingRide: string;
  recentDestinations: string;
  noRecentDestinations: string;
  rideHistoryShortcut: string;
  mapFallbackTitle: string;
  mapFallbackDesc: string;
  activeRideTitle: string;
  cancelRideBtn: string;
  callDriverBtn: string;
  driverDetailsTitle: string;
  waitingForDriver: string;
  offeredFare: string;
  agreedFare: string;
  ridePinLabel: string;
  encryptedChatTitle: string;
  chatPlaceholder: string;
  sendBtn: string;
  rideHistoryTitle: string;
  noRidesYet: string;
  profileTitle: string;
  saveProfile: string;
  signOut: string;
  securityCenterTitle: string;
  keyFingerprintLabel: string;
  rotateKeysBtn: string;
  emergencyTitle: string;
  assistantTitle: string;
  assistantSubtitle: string;
  assistantPlaceholder: string;
  voiceTitle: string;
  voiceSubtitle: string;
  startLiveVoice: string;
  stopLiveVoice: string;
  rideNowTab: string;
  scheduleLaterTab: string;
  scheduleDateTimeLabel: string;
  scheduleHint: string;
  scheduleRideBtn: string;
  submittingScheduledRide: string;
  scheduledForLabel: string;
  requestDriverNowBtn: string;
  rescheduleBtn: string;
  saveNewTimeBtn: string;
  upcomingScheduledTitle: string;
  allRidesFilter: string;
  scheduledRidesFilter: string;
  activeRidesFilter: string;
  pastRidesFilter: string;
  rateDriverTitle: string;
  rateDriverSubtitle: string;
  ratingLabel: string;
  tipDriverLabel: string;
  customTipLabel: string;
  reviewPlaceholder: string;
  submitRatingBtn: string;
  submittingRatingBtn: string;
  ratingSavedTitle: string;
  totalWithTipLabel: string;
  rateCompletedBannerBtn: string;
  pickupPlaceholder: string;
  destinationPlaceholder: string;
  searchingPlaces: string;
  noPlacesFound: string;
  placeVerifiedGps: string;
  exploreNepalLabel: string;
  exploreNepalHint: string;
  coordsMissingHint: string;
  fixedFareLabel: string;
  fixedFareWaiting: string;
  fixedByDistanceBadge: string;
  roadRouteLabel: string;
  directDistanceLabel: string;
  searchBtnLabel: string;
  mapSearchPickupPlaceholder: string;
  mapSearchDestPlaceholder: string;
  swapLocationsLabel: string;
  statusLabels: Record<RideStatus, string>;
}

const en: TranslationStrings = {
  brandName: 'Nepal Ride',
  brandSubtitle: 'PROJECT RIDE NEPAL',
  loadingApp: 'Connecting to Nepal Ride services...',
  onboardingTitle1: 'Convenient rides across Nepal',
  onboardingDesc1:
    'Book reliable bikes and cars from Kathmandu to Pokhara with transparent NPR fare offers and real GPS pickup coordinates.',
  onboardingTitle2: 'Live matching & end-to-end encrypted chat',
  onboardingDesc2:
    'Track real-time driver acceptance from Firestore, call your matched driver directly, and message with ECDH P-256 + AES-256-GCM encryption.',
  getStarted: 'Get Started',
  navBook: 'Book Ride',
  navRides: 'My Rides',
  navAssistant: 'Assistant',
  navVoice: 'Live Voice',
  navProfile: 'Profile',
  signInTitle: 'Sign in to Nepal Ride',
  signUpTitle: 'Create customer account',
  forgotTitle: 'Reset your password',
  continueWithGoogle: 'Continue with Google',
  emailLabel: 'Email address',
  passwordLabel: 'Password',
  fullNameLabel: 'Full name',
  phoneLabel: 'Nepal mobile number (+977)',
  signInBtn: 'Sign In',
  signUpBtn: 'Create Account',
  sendResetBtn: 'Send Reset Link',
  forgotLink: 'Forgot password?',
  needAccount: 'New to Nepal Ride? Create an account',
  haveAccount: 'Already have an account? Sign in',
  backToSignIn: 'Back to Sign In',
  pickupLabel: 'Source (Customer Pickup)',
  destinationLabel: 'Destination',
  useCurrentLocation: 'Use Current GPS',
  locatingGps: 'Reading GPS...',
  selectVehicle: 'Choose vehicle category',
  bikeLabel: 'Bike',
  bikeSub: 'Fast city commuter',
  carLabel: 'Car',
  carSub: 'Comfortable 4-seater',
  fareOfferLabel: 'Fare offer (NPR)',
  notesLabel: 'Pickup note for driver (optional)',
  notesPlaceholder: 'e.g., Waiting near main gate, wearing blue jacket',
  findRideBtn: 'Find a Ride',
  submittingRide: 'Requesting Ride...',
  recentDestinations: 'Recent destinations',
  noRecentDestinations: 'Your completed and recent destinations will appear here.',
  rideHistoryShortcut: 'View Ride History',
  mapFallbackTitle: 'GPS & Coordinate Picker Ready',
  mapFallbackDesc:
    'Interactive Google Maps tiles require VITE_GOOGLE_MAPS_API_KEY. Use live browser GPS, Nepal landmarks, or exact latitude/longitude below.',
  activeRideTitle: 'Active Ride Request',
  cancelRideBtn: 'Cancel Ride',
  callDriverBtn: 'Call Driver',
  driverDetailsTitle: 'Matched Driver',
  waitingForDriver: 'Listening for a verified driver to accept your ride in Firestore...',
  offeredFare: 'Your Offer',
  agreedFare: 'Agreed Fare',
  ridePinLabel: 'Pickup Verification PIN',
  encryptedChatTitle: 'End-to-End Encrypted Driver Chat',
  chatPlaceholder: 'Send an encrypted note...',
  sendBtn: 'Send',
  rideHistoryTitle: 'Ride History',
  noRidesYet: 'You have not requested any rides yet.',
  profileTitle: 'Customer Profile',
  saveProfile: 'Save Changes',
  signOut: 'Log Out',
  securityCenterTitle: 'End-to-End Encryption & Safety',
  keyFingerprintLabel: 'ECDH P-256 Key Fingerprint',
  rotateKeysBtn: 'Rotate Encryption Keys',
  emergencyTitle: 'Nepal Emergency Contacts',
  assistantTitle: 'Nepal Ride AI Assistant',
  assistantSubtitle: 'Powered by real-time Google Search grounding for routes, traffic updates, Nepal travel rules, and fare tips.',
  assistantPlaceholder: 'Ask about traffic in Kathmandu, airport rules, weather, or Nepal Ride...',
  voiceTitle: 'Gemini Live Voice Experience',
  voiceSubtitle: 'Speak naturally in English or Nepali for real-time voice guidance, bilingual translation, and conversational trip support.',
  startLiveVoice: 'Start Live Voice Session',
  stopLiveVoice: 'End Voice Session',
  rideNowTab: 'Ride Now',
  scheduleLaterTab: 'Schedule Later',
  scheduleDateTimeLabel: 'Pickup date & time',
  scheduleHint: 'Book up to 30 days ahead. Saved to Firestore until dispatched.',
  scheduleRideBtn: 'Schedule Ride',
  submittingScheduledRide: 'Scheduling Ride...',
  scheduledForLabel: 'Scheduled Pickup',
  requestDriverNowBtn: 'Request Driver Now',
  rescheduleBtn: 'Reschedule Time',
  saveNewTimeBtn: 'Update Pickup Time',
  upcomingScheduledTitle: 'Upcoming Scheduled Ride',
  allRidesFilter: 'All',
  scheduledRidesFilter: 'Scheduled',
  activeRidesFilter: 'Active',
  pastRidesFilter: 'Past',
  rateDriverTitle: 'Trip Completed — Rate & Tip Your Driver',
  rateDriverSubtitle: 'Your feedback and optional NPR tip are saved directly to this ride record.',
  ratingLabel: 'How was your ride?',
  tipDriverLabel: 'Add a tip for your driver (NPR)',
  customTipLabel: 'Custom tip (NPR)',
  reviewPlaceholder: 'Share feedback on driving, punctuality, or vehicle condition (optional)...',
  submitRatingBtn: 'Submit Rating & Tip',
  submittingRatingBtn: 'Saving Review...',
  ratingSavedTitle: 'Thank you for rating your ride',
  totalWithTipLabel: 'Total Fare + Tip',
  rateCompletedBannerBtn: 'Rate & Tip Driver',
  pickupPlaceholder: 'Search any chowk, street, or municipality in Nepal...',
  destinationPlaceholder: 'Search destination chowk, street, or city across Nepal...',
  searchingPlaces: 'Searching places across Nepal...',
  noPlacesFound: 'No matching chowk, street, or municipality found in Nepal.',
  placeVerifiedGps: 'Verified Google Places coordinates',
  exploreNepalLabel: 'Nepal Cities & Municipalities',
  exploreNepalHint: 'Tap a city or hub to search its chowks, streets & wards',
  coordsMissingHint: 'Select a suggested Nepal place or drop a map pin to set coordinates.',
  fixedFareLabel: 'Fixed Ride Fare (NPR)',
  fixedFareWaiting: 'Set pickup & destination to calculate fixed fare',
  fixedByDistanceBadge: 'Fixed by destination distance',
  roadRouteLabel: 'Road route',
  directDistanceLabel: 'Direct distance',
  searchBtnLabel: 'Search',
  mapSearchPickupPlaceholder: 'Search source (customer pickup) on map...',
  mapSearchDestPlaceholder: 'Search destination to reach on map...',
  swapLocationsLabel: 'Swap Source & Destination',
  statusLabels: {
    scheduled: 'Scheduled',
    searching: 'Searching for Driver',
    accepted: 'Driver Accepted',
    driver_arriving: 'Driver Arriving',
    in_progress: 'Trip in Progress',
    completed: 'Completed',
    cancelled: 'Cancelled',
  },
};

const ne: TranslationStrings = {
  brandName: 'नेपाल राइड',
  brandSubtitle: 'PROJECT RIDE NEPAL',
  loadingApp: 'नेपाल राइड सेवामा जडान हुँदैछ...',
  onboardingTitle1: 'नेपालभर सहज र भरपर्दो यात्रा',
  onboardingDesc1:
    'काठमाडौँदेखि पोखरासम्म पारदर्शी भाडा प्रस्ताव (NPR) र वास्तविक GPS स्थानसहित बाइक वा कार बुक गर्नुहोस्।',
  onboardingTitle2: 'प्रत्यक्ष चालक मिलान र सुरक्षित च्याट',
  onboardingDesc2:
    'Firestore बाट तुरुन्त चालक स्वीकृति हेर्नुहोस्, चालकलाई कल गर्नुहोस् र इन्क्रिप्टेड च्याट प्रयोग गर्नुहोस्।',
  getStarted: 'सुरु गर्नुहोस्',
  navBook: 'राइड बुक',
  navRides: 'मेरा यात्राहरू',
  navAssistant: 'सहायक',
  navVoice: 'प्रत्यक्ष आवाज',
  navProfile: 'प्रोफाइल',
  signInTitle: 'नेपाल राइडमा साइन इन गर्नुहोस्',
  signUpTitle: 'ग्राहक खाता बनाउनुहोस्',
  forgotTitle: 'पासवर्ड रिसेट गर्नुहोस्',
  continueWithGoogle: 'Google बाट जारी राख्नुहोस्',
  emailLabel: 'इमेल ठेगाना',
  passwordLabel: 'पासवर्ड',
  fullNameLabel: 'पूरा नाम',
  phoneLabel: 'मोबाइल नम्बर (+977)',
  signInBtn: 'साइन इन',
  signUpBtn: 'खाता खोल्नुहोस्',
  sendResetBtn: 'रिसेट लिङ्क पठाउनुहोस्',
  forgotLink: 'पासवर्ड बिर्सनुभयो?',
  needAccount: 'नयाँ हुनुहुन्छ? खाता खोल्नुहोस्',
  haveAccount: 'पहिले नै खाता छ? साइन इन गर्नुहोस्',
  backToSignIn: 'साइन इनमा फर्कनुहोस्',
  pickupLabel: 'स्रोत (ग्राहक पिकअप स्थान)',
  destinationLabel: 'गन्तव्य स्थान',
  useCurrentLocation: 'हालको GPS प्रयोग गर्नुहोस्',
  locatingGps: 'GPS खोज्दैछ...',
  selectVehicle: 'सवारी साधन छान्नुहोस्',
  bikeLabel: 'बाइक',
  bikeSub: 'छिटो शहर यात्रा',
  carLabel: 'कार',
  carSub: 'आरामदायी ४-सिटर',
  fareOfferLabel: 'भाडा प्रस्ताव (रु. NPR)',
  notesLabel: 'चालकको लागि नोट (ऐच्छिक)',
  notesPlaceholder: 'जस्तै: मुख्य गेट नजिकै पर्खिरहेको छु',
  findRideBtn: 'राइड खोज्नुहोस्',
  submittingRide: 'अनुरोध पठाउँदैछ...',
  recentDestinations: 'भर्खरका गन्तव्यहरू',
  noRecentDestinations: 'तपाईंको हालका गन्तव्यहरू यहाँ देखिनेछन्।',
  rideHistoryShortcut: 'यात्रा इतिहास हेर्नुहोस्',
  mapFallbackTitle: 'GPS र स्थान चयन तयार छ',
  mapFallbackDesc:
    'प्रत्यक्ष Google Maps टाइल्सका लागि VITE_GOOGLE_MAPS_API_KEY आवश्यक छ। तल GPS वा नेपालका प्रमुख स्थान छान्नुहोस्।',
  activeRideTitle: 'सक्रिय राइड अनुरोध',
  cancelRideBtn: 'राइड रद्द गर्नुहोस्',
  callDriverBtn: 'चालकलाई कल गर्नुहोस्',
  driverDetailsTitle: 'मिलान भएका चालक',
  waitingForDriver: 'चालकले तपाईंको अनुरोध स्वीकार गर्न प्रतीक्षा गर्दैछ...',
  offeredFare: 'तपाईंको प्रस्ताव',
  agreedFare: 'तय भएको भाडा',
  ridePinLabel: 'पिकअप पिन कोड',
  encryptedChatTitle: 'इन्क्रिप्टेड चालक च्याट',
  chatPlaceholder: 'सुरक्षित सन्देश लेख्नुहोस्...',
  sendBtn: 'पठाउनुहोस्',
  rideHistoryTitle: 'यात्रा इतिहास',
  noRidesYet: 'तपाईंले अहिलेसम्म कुनै राइड अनुरोध गर्नुभएको छैन।',
  profileTitle: 'ग्राहक प्रोफाइल',
  saveProfile: 'परिवर्तन सुरक्षित गर्नुहोस्',
  signOut: 'लग आउट',
  securityCenterTitle: 'इन्क्रिप्सन र सुरक्षा केन्द्र',
  keyFingerprintLabel: 'ECDH P-256 सुरक्षा फिंगरप्रिन्ट',
  rotateKeysBtn: 'सुरक्षा कुञ्जी नवीकरण गर्नुहोस्',
  emergencyTitle: 'नेपाल आपतकालीन नम्बरहरू',
  assistantTitle: 'नेपाल राइड AI सहायक',
  assistantSubtitle: 'ट्राफिक, मौसम, नियम र यात्रा सम्बन्धी ताजा जानकारी Google Search सहित।',
  assistantPlaceholder: 'काठमाडौँको ट्राफिक वा यात्रा नियमबारे सोध्नुहोस्...',
  voiceTitle: 'प्रत्यक्ष आवाज र अनुवाद सेवा',
  voiceSubtitle: 'नेपाली वा अंग्रेजीमा सिधै बोल्नुहोस् र तुरुन्त आवाजमा उत्तर वा अनुवाद सुन्नुहोस्।',
  startLiveVoice: 'आवाज सत्र सुरु गर्नुहोस्',
  stopLiveVoice: 'सत्र अन्त्य गर्नुहोस्',
  rideNowTab: 'अहिले यात्रा',
  scheduleLaterTab: 'पछिको लागि तालिका',
  scheduleDateTimeLabel: 'पिकअप मिति र समय',
  scheduleHint: '३० दिन अगाडिसम्म राइड तालिका बुक गर्न सकिन्छ।',
  scheduleRideBtn: 'राइड तालिका बनाउनुहोस्',
  submittingScheduledRide: 'तालिका सुरक्षित हुँदैछ...',
  scheduledForLabel: 'तोकिएको पिकअप समय',
  requestDriverNowBtn: 'अहिले नै चालक खोज्नुहोस्',
  rescheduleBtn: 'समय परिवर्तन गर्नुहोस्',
  saveNewTimeBtn: 'नयाँ समय सुरक्षित गर्नुहोस्',
  upcomingScheduledTitle: 'आगामी तालिकाबद्ध राइड',
  allRidesFilter: 'सबै',
  scheduledRidesFilter: 'तालिकाबद्ध',
  activeRidesFilter: 'सक्रिय',
  pastRidesFilter: 'विगतका',
  rateDriverTitle: 'यात्रा सम्पन्न — चालकलाई मूल्याङ्कन र टिप दिनुहोस्',
  rateDriverSubtitle: 'तपाईंको प्रतिक्रिया र ऐच्छिक टिप (NPR) सिधै Firestore मा सुरक्षित हुन्छ।',
  ratingLabel: 'तपाईंको यात्रा कस्तो रह्यो?',
  tipDriverLabel: 'चालकको लागि टिप थप्नुहोस् (NPR)',
  customTipLabel: 'अन्य टिप रकम (NPR)',
  reviewPlaceholder: 'चालकको व्यवहार, समयपालन वा सवारी अवस्थाबारे प्रतिक्रिया लेख्नुहोस्...',
  submitRatingBtn: 'मूल्याङ्कन र टिप पठाउनुहोस्',
  submittingRatingBtn: 'सुरक्षित हुँदैछ...',
  ratingSavedTitle: 'मूल्याङ्कन र टिपको लागि धन्यवाद',
  totalWithTipLabel: 'कुल भाडा + टिप',
  rateCompletedBannerBtn: 'मूल्याङ्कन र टिप',
  pickupPlaceholder: 'नेपालको जुनसुकै चोक, सडक वा नगरपालिका खोज्नुहोस्...',
  destinationPlaceholder: 'नेपालभरको गन्तव्य चोक, सडक वा शहर खोज्नुहोस्...',
  searchingPlaces: 'नेपालभरका स्थानहरू खोज्दैछ...',
  noPlacesFound: 'नेपालमा मिल्दो चोक, सडक वा नगरपालिका भेटिएन।',
  placeVerifiedGps: 'प्रमाणित स्थान निर्देशांक',
  exploreNepalLabel: 'नेपालका शहर र नगरपालिकाहरू',
  exploreNepalHint: 'चोक, सडक र वडा खोज्न शहर वा स्थान छान्नुहोस्',
  coordsMissingHint: 'निर्देशांक सेट गर्न सुझाव गरिएको स्थान छान्नुहोस् वा नक्सामा पिन राख्नुहोस्।',
  fixedFareLabel: 'तोकिएको निश्चित भाडा (NPR)',
  fixedFareWaiting: 'निश्चित भाडा गणना गर्न पिकअप र गन्तव्य छान्नुहोस्',
  fixedByDistanceBadge: 'गन्तव्य दूरी अनुसार निश्चित भाडा',
  roadRouteLabel: 'सडक दूरी',
  directDistanceLabel: 'सीधा दूरी',
  searchBtnLabel: 'खोज्नुहोस्',
  mapSearchPickupPlaceholder: 'नक्सामा स्रोत (ग्राहक पिकअप) खोज्नुहोस्...',
  mapSearchDestPlaceholder: 'पुग्ने गन्तव्य नक्सामा खोज्नुहोस्...',
  swapLocationsLabel: 'स्रोत र गन्तव्य साट्नुहोस्',
  statusLabels: {
    scheduled: 'तालिकाबद्ध',
    searching: 'चालक खोज्दैछ',
    accepted: 'चालकले स्वीकार गर्‍यो',
    driver_arriving: 'चालक आउँदैछन्',
    in_progress: 'यात्रा जारी छ',
    completed: 'यात्रा सम्पन्न',
    cancelled: 'रद्द गरियो',
  },
};

export const translations: Record<AppLanguage, TranslationStrings> = { en, ne };

export function formatNPR(amount: number | null | undefined): string {
  if (amount == null || Number.isNaN(amount)) return '—';
  return `NPR ${new Intl.NumberFormat('en-NP').format(Math.round(amount))}`;
}
