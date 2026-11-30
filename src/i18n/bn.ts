import { format, parseISO, isValid } from 'date-fns';
import { bn as bnLocale } from 'date-fns/locale';
import type {
  FeedbackAuthorType,
  FeedbackCategory,
  IncidentType,
  UserRole,
  ValidityLevel,
  VehicleStatus,
  VehicleType,
} from '../types';

const BENGALI_DIGITS = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];

export function toBengaliDigits(input: string | number | null | undefined): string {
  if (input === null || input === undefined) return '';
  return String(input).replace(/\d/g, (digit) => BENGALI_DIGITS[Number(digit)] ?? digit);
}

export function formatBnDate(isoDate?: string | null): string {
  if (!isoDate) return 'নির্ধারিত নয়';
  try {
    const parsed = parseISO(isoDate);
    if (!isValid(parsed)) return isoDate;
    const formatted = format(parsed, 'dd MMM, yyyy', { locale: bnLocale });
    return toBengaliDigits(formatted);
  } catch {
    return isoDate;
  }
}

export function formatBnDateTime(isoDate?: string | null): string {
  if (!isoDate) return 'নির্ধারিত নয়';
  try {
    const parsed = parseISO(isoDate);
    if (!isValid(parsed)) return isoDate;
    const formatted = format(parsed, 'dd MMM yyyy, hh:mm a', { locale: bnLocale });
    return toBengaliDigits(formatted);
  } catch {
    return isoDate;
  }
}

export const bn = {
  app: {
    name: 'মাদরাসা ট্রান্সপোর্ট পোর্টাল',
    madrasaDefault: 'মাদরাসাতুস সুন্নাহ',
    subtitle: 'বহিরাগত পরিবহন ও গেট পাস ব্যবস্থাপনা',
    demoModeBanner:
      'আপনি বর্তমানে লোকাল ডেমো মোডে আছেন। ক্লাউডে সংরক্ষণ করতে গুগল বা ইমেইল দিয়ে সাইন-ইন করুন।',
    offlineBanner: 'ইন্টারনেট সংযোগ বিচ্ছিন্ন — সর্বশেষ সংরক্ষিত তথ্য দেখানো হচ্ছে।',
    loadDemoBtn: 'ডেমো ডেটা লোড করুন',
    loading: 'তথ্য লোড হচ্ছে...',
    save: 'সংরক্ষণ করুন',
    cancel: 'বাতিল করুন',
    close: 'বন্ধ করুন',
    edit: 'সম্পাদনা',
    archive: 'আর্কাইভ করুন',
    restore: 'পুনরুদ্ধার করুন',
    delete: 'স্থায়ীভাবে মুছুন',
    print: 'প্রিন্ট করুন',
    exportCsv: 'CSV ডাউনলোড',
    searchPlaceholder: 'খুঁজুন...',
    noData: 'কোনো তথ্য পাওয়া যায়নি',
    confirmTitle: 'নিশ্চিতকরণ',
    confirmProceed: 'হ্যাঁ, নিশ্চিত করুন',
    lightMode: 'লাইট মোড',
    darkMode: 'ডার্ক মোড',
    signOut: 'লগআউট',
    notifications: 'সতর্কতা কেন্দ্র',
    markAllRead: 'সব পঠিত চিহ্নিত করুন',
  },
  nav: {
    dashboard: 'ড্যাশবোর্ড',
    vehicles: 'বহিরাগত গাড়ি',
    drivers: 'চালক ও মালিক',
    gatePass: 'গেট পাস ও আবেদন',
    students: 'শিক্ষার্থী তালিকা',
    feedback: 'অভিযোগ ও মতামত',
    reports: 'রিপোর্ট',
    settings: 'সেটিংস ও অডিট',
    guardianPortal: 'অভিভাবক মতামত ফর্ম',
    applyPortal: 'অনলাইন আবেদন পোর্টাল',
  },
  roles: {
    admin: 'প্রিন্সিপাল / অ্যাডমিন',
    staff: 'অফিস সহকারী',
    viewer: 'গেট গার্ড / দর্শক',
  } satisfies Record<UserRole, string>,
  vehicleTypes: {
    microbus: 'মাইক্রোবাস',
    cng: 'সিএনজি অটোরিকশা',
    auto: 'ইজিবাইক / অটো',
    van: 'স্কুল ভ্যান',
    bus: 'মিনি বাস / বাস',
    other: 'অন্যান্য',
  } satisfies Record<VehicleType, string>,
  vehicleStatus: {
    pending: 'অনুমোদনের অপেক্ষায়',
    active: 'সক্রিয়',
    suspended: 'স্থগিত',
    rejected: 'বাতিলকৃত',
  } satisfies Record<VehicleStatus, string>,
  validity: {
    valid: 'বৈধ কাগজপত্র',
    expiring: 'মেয়াদ শীঘ্রই শেষ',
    expired: 'মেয়াদ উত্তীর্ণ',
    missing: 'তথ্য নেই',
  } satisfies Record<ValidityLevel | 'missing', string>,
  feedbackAuthors: {
    guardian: 'অভিভাবক',
    staff: 'অফিস স্টাফ',
    teacher: 'উস্তায / শিক্ষক',
  } satisfies Record<FeedbackAuthorType, string>,
  feedbackCategories: {
    punctuality: 'সময়ানুবর্তিতা',
    behavior: 'চালকের আচরণ',
    safety: 'সড়ক নিরাপত্তা',
    overcrowding: 'অতিরিক্ত শিক্ষার্থী',
    cleanliness: 'পরিষ্কার-পরিচ্ছন্নতা',
    other: 'অন্যান্য',
  } satisfies Record<FeedbackCategory, string>,
  incidentTypes: {
    accident: 'দুর্ঘটনা',
    complaint: 'জরুরি অভিযোগ',
    violation: 'নিয়ম ভঙ্গ',
    breakdown: 'যান্ত্রিক ত্রুটি',
  } satisfies Record<IncidentType, string>,
  auth: {
    title: 'মাদরাসা ট্রান্সপোর্ট পোর্টাল',
    subtitle: 'মাদরাসাতুস সুন্নাহ — বহিরাগত পরিবহন নিয়ন্ত্রণ ও গেট পাস সিস্টেম',
    googleLogin: 'গুগল অ্যাকাউন্ট দিয়ে প্রবেশ করুন',
    emailLabel: 'ইমেইল ঠিকানা',
    passwordLabel: 'পাসওয়ার্ড',
    nameLabel: 'পূর্ণ নাম',
    emailLogin: 'ইমেইল দিয়ে প্রবেশ করুন',
    emailRegister: 'নতুন অ্যাকাউন্ট তৈরি করুন',
    switchToRegister: 'নতুন স্টাফ অ্যাকাউন্ট খুলতে চান?',
    switchToLogin: 'আগে থেকেই অ্যাকাউন্ট আছে? লগইন করুন',
    demoSectionTitle: 'তাৎক্ষণিক ডেমো প্রিভিউ (সাইন-ইন ছাড়া পরীক্ষা করুন)',
    demoAdmin: 'অ্যাডমিন হিসেবে দেখুন',
    demoStaff: 'অফিস সহকারী হিসেবে দেখুন',
    demoViewer: 'গেট গার্ড হিসেবে দেখুন',
    emailAuthNote:
      'বিঃদ্রঃ ইমেইল/পাসওয়ার্ড লগইন সচল করতে Firebase Console থেকে Email/Password Provider চালু থাকতে হবে। গুগল লগইন সরাসরি কাজ করে।',
  },
  dashboard: {
    title: 'সার্বিক পরিবহন চিত্র',
    subtitle: 'বহিরাগত গাড়ি, কাগজপত্রের মেয়াদ ও শিক্ষার্থী যাতায়াত পর্যবেক্ষণ',
    totalVehicles: 'মোট নিবন্ধিত গাড়ি',
    activeVehicles: 'সক্রিয় গাড়ি',
    validDocs: 'বৈধ ডকুমেন্ট',
    expiringSoon: '৩০ দিনে মেয়াদ শেষ',
    expiredDocs: 'মেয়াদ উত্তীর্ণ',
    suspendedVehicles: 'স্থগিত গাড়ি',
    totalStudents: 'বহিরাগত গাড়ির শিক্ষার্থী',
    needsAttentionTitle: 'জরুরি মনোযোগ প্রয়োজন (মেয়াদ ও অনুমোদন)',
    needsAttentionEmpty: 'আলহামদুলিল্লাহ, এই মুহূর্তে কোনো গাড়ির কাগজপত্রে মেয়াদ সংক্রান্ত সমস্যা নেই।',
    overcapacityTitle: 'আসন সংখ্যার চেয়ে অতিরিক্ত শিক্ষার্থী',
    overcapacityEmpty: 'কোনো গাড়িতে অতিরিক্ত শিক্ষার্থী নেই।',
    vehiclesByType: 'গাড়ির ধরন অনুযায়ী সংখ্যা',
    studentsPerVehicle: 'গাড়িপ্রতি শিক্ষার্থীর সংখ্যা ও ধারণক্ষমতা',
    recentFeedback: 'সাম্প্রতিক মতামত ও অভিযোগ',
    recentIncidents: 'সাম্প্রতিক ঘটনা ও রেকর্ড',
    callDriver: 'চালককে কল',
  },
  gatePass: {
    declarationText:
      'আমি অঙ্গীকার করছি যে, মাদরাসাতুস সুন্নাহর সকল নিয়ম-শৃঙ্খলা মেনে চলব, সর্বদা বৈধ ড্রাইভিং লাইসেন্স ও গাড়ির ফিটনেস সনদ সঙ্গে রাখব এবং নির্ধারিত আসন সংখ্যার অতিরিক্ত শিক্ষার্থী বহন করব না।',
    checklistLabels: {
      nidCopy: 'জাতীয় পরিচয়পত্রের (NID) কপি সংযুক্ত',
      licenseCopy: 'বৈধ ড্রাইভিং লাইসেন্সের কপি সংযুক্ত',
      registrationCopy: 'গাড়ির রেজিস্ট্রেশন সনদের কপি সংযুক্ত',
      fitnessCopy: 'ফিটনেস সনদের কপি সংযুক্ত',
      studentList: 'বহনকৃত শিক্ষার্থীদের তালিকা প্রদান করা হয়েছে',
      declarationSigned: 'মাদরাসার নিয়ম-কানুন মানার অঙ্গীকারনামায় সম্মতি',
    },
  },
  errors: {
    invalidMobile: 'সঠিক ১১ সংখ্যার বাংলাদেশি মোবাইল নম্বর দিন (যেমন: 01712345678)',
    invalidNid: 'সঠিক জাতীয় পরিচয়পত্র নম্বর দিন (১০, ১৩ অথবা ১৭ সংখ্যা)',
    requiredField: 'এই তথ্যটি প্রদান করা আবশ্যক',
    duplicatePlate: 'এই গাড়ির নম্বরটি পূর্বেই নিবন্ধিত রয়েছে',
    duplicateGatePass: 'এই গেট পাস নম্বরটি পূর্বেই ব্যবহৃত হয়েছে',
    fileTooLarge: 'ফাইলের আকার সর্বোচ্চ ৫ মেগাবাইট হতে পারবে',
    invalidFileType: 'শুধুমাত্র JPG, PNG অথবা PDF ফাইল আপলোড করা যাবে',
    overCapacityBlocked:
      'গাড়ির নির্ধারিত আসন পূর্ণ হয়ে গেছে। অতিরিক্ত শিক্ষার্থী যুক্ত করতে অ্যাডমিনের বিশেষ অনুমতি (Override) প্রয়োজন।',
    permissionDenied: 'এই কাজটি করার অনুমতি আপনার অ্যাকাউন্টে নেই।',
  },
  toasts: {
    saved: 'তথ্য সফলভাবে সংরক্ষিত হয়েছে',
    approved: 'গেট পাস অনুমোদিত ও সক্রিয় করা হয়েছে',
    suspended: 'গাড়ির গেট পাস স্থগিত করা হয়েছে',
    rejected: 'আবেদন বাতিল করা হয়েছে',
    renewed: 'গেট পাস সফলভাবে নবায়ন করা হয়েছে',
    studentAssigned: 'শিক্ষার্থীকে গাড়িতে যুক্ত করা হয়েছে',
    studentRemoved: 'শিক্ষার্থীকে গাড়ি থেকে সরানো হয়েছে',
    feedbackAdded: 'মতামত সফলভাবে যুক্ত হয়েছে',
    feedbackResolved: 'অভিযোগ সমাধান হিসেবে চিহ্নিত হয়েছে',
    incidentAdded: 'ঘটনার বিবরণ সংরক্ষিত হয়েছে',
    demoLoaded: 'ডেমো ডেটা সফলভাবে লোড করা হয়েছে',
    archived: 'তথ্য আর্কাইভ করা হয়েছে',
    csvImported: 'শিক্ষার্থী তালিকা সফলভাবে ইম্পোর্ট হয়েছে',
  },
};
