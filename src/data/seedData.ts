import { ScamScenario, UserProfile } from '../types';

export const DEFAULT_PROFILE: UserProfile = {
  name: 'Student',
  username: '',
  school: '',
  grade: '10th',
  stream: 'Science',
  subjects: ['Maths', 'Science'],
  vibe: 'hype',
  xp: 0,
  streakDays: 0,
  moodValue: 3,
  moodHistory: [],
  darkMode: true,
  language: 'en',
  studyReminders: true,
  parentalDigest: true,
  onboarded: false,
  focusMinutes: 0,
  quizCorrect: 0,
  quizTotal: 0,
  examName: '',
  examDate: '',
  projectTitle: '',
  projectDueDate: '',
  topicStats: [],
};

// Interactive cybersecurity training drills (real-world Indian student scam patterns)
export const CYBER_TRAINING_DRILLS: ScamScenario[] = [
  {
    id: 'drill-scholarship-otp',
    category: 'OTP Phishing',
    sender: 'SMS • Unknown Sender',
    message:
      '"Congrats! You won a FREE CBSE Scholarship tablet. Click bit.ly/claim-now & enter the 6-digit OTP sent to your phone!"',
    isScam: true,
    xp: 50,
    correctFeedback: 'Spot on! Never share OTPs or tap shortened links from unknown numbers.',
    wrongFeedback: 'Watch out! Genuine scholarships never ask for an OTP via unknown SMS links.',
  },
  {
    id: 'drill-upi-admit-card',
    category: 'UPI Urgency Fraud',
    sender: 'DM • @cbse_official_help99',
    message: '"Your board admit card is blocked! Pay ₹499 via UPI in 10 mins to unlock immediately."',
    isScam: true,
    xp: 50,
    correctFeedback: 'Sharp eyes! CBSE never demands urgent UPI payments over social media DMs.',
    wrongFeedback: 'Careful! Artificial urgency + UPI payment demands on DMs are classic fraud.',
  },
  {
    id: 'drill-erp-notice',
    category: 'Safe Verification',
    sender: 'Official School Noticeboard',
    message:
      '"Class 10 timetable has been published on our verified school portal. Please log in directly via our school website—no external links attached."',
    isScam: false,
    xp: 50,
    correctFeedback:
      'Correct! Informational notices directing you to type your official school URL with zero OTP or payment asks are safe.',
    wrongFeedback:
      'Actually this one is legitimate—it asks for zero OTPs, zero fees, and includes no suspicious redirect link.',
  },
  {
    id: 'drill-upi-collect-qr',
    category: 'QR Collect Trap',
    sender: 'Marketplace Buyer • WhatsApp',
    message:
      '"I want to buy your old textbook for ₹300. Scan this QR code and enter your UPI PIN to RECEIVE the money."',
    isScam: true,
    xp: 50,
    correctFeedback: 'Nailed it! You NEVER enter your UPI PIN or scan a QR code to RECEIVE money—only to pay!',
    wrongFeedback: 'Major trap! Entering a UPI PIN after scanning a QR code always DEDUCTS money from your account.',
  },
  {
    id: 'drill-gaming-login',
    category: 'Credential Harvesting',
    sender: 'Discord DM • FreeSkinsBot',
    message: '"Claim 5,000 free game coins! Just sign in with your Google email & password at free-coins-claim.xyz"',
    isScam: true,
    xp: 50,
    correctFeedback: 'Great catch! Third-party sites asking for your Google password are stealing accounts.',
    wrongFeedback: 'Never enter your Google password on unknown giveaway sites—it compromises your entire account.',
  },
];
