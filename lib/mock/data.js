import {
  APPLICATION_STATUS,
  DEFICIENCY_STATUS,
  DEFICIENCY_SEVERITY,
  DOCUMENT_CHECK_RESULT,
  RISK_LEVELS,
  INDIAN_STATES,
  REQUIRED_DOCUMENTS,
} from '../constants';

// Deterministic pseudo-random so mock data is stable between reloads.
function mulberry32(seed) {
  let a = seed;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = mulberry32(20260412);
const pick = (arr) => arr[Math.floor(rand() * arr.length)];
const randInt = (min, max) => min + Math.floor(rand() * (max - min + 1));
const today = new Date('2026-04-12T09:00:00+05:30');
const daysFromNow = (d) =>
  new Date(today.getTime() + d * 24 * 60 * 60 * 1000).toISOString();
const pad = (n, w = 4) => String(n).padStart(w, '0');

const COLLEGE_NAMES = [
  ['Sunrise Institute of Technology', 'Karnataka'],
  ['River Valley Engineering College', 'Maharashtra'],
  ['Ganga College of Pharmacy', 'Uttar Pradesh'],
  ['Deccan Business School', 'Telangana'],
  ['Coastal Institute of Maritime Studies', 'Kerala'],
  ['Shanti Niketan Polytechnic', 'Bihar'],
  ['Aruna Womens Engineering College', 'Tamil Nadu'],
  ['Highland Institute of Management', 'Himachal Pradesh'],
  ['Sabarmati Design Academy', 'Gujarat'],
  ['Kaveri College of Nursing', 'Karnataka'],
  ['Eastern Hills Law College', 'Assam'],
  ['Pratap College of Education', 'Rajasthan'],
  ['Lotus International Business School', 'West Bengal'],
  ['Narmada Institute of Computer Applications', 'Madhya Pradesh'],
  ['Bharat College of Agriculture', 'Punjab'],
  ['Trident Institute of Hotel Management', 'Goa'],
  ['Sahyadri College of Physiotherapy', 'Maharashtra'],
  ['Vaishali Institute of Paramedical Sciences', 'Bihar'],
  ['Konark Architecture College', 'Odisha'],
  ['Neem Tree Teachers Training College', 'Chhattisgarh'],
  ['Palar Institute of Technology', 'Andhra Pradesh'],
  ['Tawi Engineering College', 'Jharkhand'],
  ['Sutlej College of Law', 'Punjab'],
  ['Godavari Institute of Biotechnology', 'Telangana'],
  ['Fern Valley Community College', 'Uttarakhand'],
];

const CONTACT_NAMES = [
  'Aarav Kulkarni', 'Diya Sharma', 'Kabir Nair', 'Ananya Rao',
  'Rohan Bhatt', 'Ishita Bose', 'Vikram Malhotra', 'Sana Qureshi',
  'Aditya Menon', 'Priya Deshpande', 'Nikhil Chandra', 'Fatima Sheikh',
  'Arjun Pillai', 'Kavya Reddy', 'Sameer Joshi', 'Tanvi Kapoor',
  'Harsh Vardhan', 'Neha Ganguly', 'Devika Pillai', 'Yash Thakur',
  'Lakshmi Subramanian', 'Imran Khan', 'Gauri Apte', 'Rahul Verma',
  'Sneha Rawat',
];

const COURSES = [
  ['B.Tech Computer Science', 240],
  ['B.Tech Mechanical', 120],
  ['MBA', 180],
  ['B.Pharm', 100],
  ['B.Arch', 80],
  ['BBA', 160],
  ['M.Tech Structural Engineering', 60],
  ['B.Sc Nursing', 90],
  ['LLB Honors', 120],
  ['B.Ed', 100],
];

export const mockColleges = COLLEGE_NAMES.map(([name, state], i) => {
  const openDef = randInt(0, 9);
  const overdue = randInt(0, Math.max(openDef, 1));
  const risk =
    overdue >= 4 ? RISK_LEVELS.HIGH : overdue >= 2 ? RISK_LEVELS.MEDIUM : RISK_LEVELS.LOW;
  return {
    id: `CLG-${pad(i + 1)}`,
    name,
    state: state || pick(INDIAN_STATES),
    contactPerson: CONTACT_NAMES[i % CONTACT_NAMES.length],
    email: `registrar.${name.split(' ')[0].toLowerCase()}@demo-college.test`,
    openDeficiencies: openDef,
    overdueDeficiencies: Math.min(overdue, openDef),
    lastActivity: daysFromNow(-randInt(0, 40)),
    applicationsCount: randInt(1, 5),
    risk,
  };
});

export const mockApplications = Array.from({ length: 40 }, (_, i) => {
  const college = mockColleges[i % mockColleges.length];
  const status = Object.values(APPLICATION_STATUS)[i % 7];
  const course = pick(COURSES);
  const statusIndex = Object.values(APPLICATION_STATUS).indexOf(status);
  return {
    id: `APP-2026-${pad(i + 1)}`,
    collegeId: college.id,
    collegeName: college.name,
    state: college.state,
    course: course[0],
    intake: course[1],
    status,
    submittedAt: daysFromNow(-(40 - i) * 0.9 - 2),
    updatedAt: daysFromNow(-randInt(0, 12)),
    deadline: daysFromNow(randInt(-4, 30)),
    reviewer: statusIndex >= 3 ? pick(CONTACT_NAMES) : null,
    risk: college.risk,
  };
});

export const mockDeficiencies = Array.from({ length: 60 }, (_, i) => {
  const app = mockApplications[randInt(0, mockApplications.length - 1)];
  const statuses = Object.values(DEFICIENCY_STATUS);
  const status = i < 14 ? DEFICIENCY_STATUS.OVERDUE : statuses[randInt(0, 2)];
  const deadlineDays = status === DEFICIENCY_STATUS.OVERDUE ? -randInt(1, 8) : randInt(1, 28);
  return {
    id: `DEF-${pad(i + 1, 3)}`,
    applicationId: app.id,
    applicationRef: `${app.id} · ${app.collegeName}`,
    collegeId: app.collegeId,
    title: pick([
      'Signature page missing on affidavit',
      'Faculty list does not match intake ratio',
      'Fire certificate expired',
      'Land document name mismatch',
      'Financial statement unsigned',
      'Building plan not countersigned',
    ]),
    severity: pick(Object.values(DEFICIENCY_SEVERITY)),
    status,
    deadline: daysFromNow(deadlineDays),
    description:
      'The uploaded document could not be verified against the application record. Please re-upload a clear, complete copy.',
    raisedBy: 'Meera Iyer',
  };
});

export const mockAiFindings = mockApplications.slice(0, 12).flatMap((app, i) =>
  REQUIRED_DOCUMENTS.slice(0, 3).map((docType, j) => {
    const result =
      (i + j) % 7 === 0
        ? DOCUMENT_CHECK_RESULT.MISSING
        : (i + j) % 5 === 0
          ? DOCUMENT_CHECK_RESULT.MISMATCH
          : DOCUMENT_CHECK_RESULT.FOUND;
    return {
      id: `AIF-${pad(i * 3 + j + 1, 3)}`,
      applicationId: app.id,
      documentType: docType,
      fileName: `${docType.replace(/\s+/g, '_').toLowerCase()}_scan.pdf`,
      result,
      confidence: result === DOCUMENT_CHECK_RESULT.FOUND ? randInt(86, 99) : randInt(52, 84),
      explanation:
        result === DOCUMENT_CHECK_RESULT.FOUND
          ? 'Document structure, institution name and signature block match the expected template.'
          : result === DOCUMENT_CHECK_RESULT.MISSING
            ? 'No readable page detected for this document type inside the uploaded bundle.'
            : 'Institution name on the document does not match the application record exactly.',
      extractedFields: {
        name: result === DOCUMENT_CHECK_RESULT.MISSING ? null : app.collegeName,
        date: result === DOCUMENT_CHECK_RESULT.MISSING ? null : '12-2025',
        signaturePresent: result !== DOCUMENT_CHECK_RESULT.MISSING,
      },
    };
  })
);

export const mockNotifications = Array.from({ length: 18 }, (_, i) => {
  const types = ['Deadline', 'Query', 'Status', 'System'];
  const type = types[i % 4];
  const titles = {
    Deadline: 'Deadline approaching',
    Query: 'New query from reviewer',
    Status: 'Application status changed',
    System: 'System announcement',
  };
  return {
    id: `NTF-${pad(i + 1, 3)}`,
    type,
    title: titles[type],
    body:
      type === 'Deadline'
        ? 'Fire Safety Certificate fix is due in 3 days.'
        : type === 'Query'
          ? 'Reviewer asked for a clarification on the faculty list.'
          : type === 'Status'
            ? 'APP-2026-0004 moved to Under Review.'
            : 'Scheduled maintenance this Sunday, 11pm to 1am.',
    read: i % 3 !== 0,
    createdAt: daysFromNow(-randInt(0, 10)),
  };
});

export const mockUsers = CONTACT_NAMES.slice(0, 12).map((name, i) => ({
  id: `USR-${pad(i + 1, 3)}`,
  name,
  email: `${name.split(' ')[0].toLowerCase()}@complydesk.test`,
  role: ['college', 'reviewer', 'admin'][i % 3],
  status: i === 4 ? 'Inactive' : 'Active',
  lastLogin: daysFromNow(-randInt(0, 20)),
}));

export const mockAuditLog = Array.from({ length: 40 }, (_, i) => ({
  id: `LOG-${pad(i + 1, 3)}`,
  user: pick(CONTACT_NAMES),
  role: pick(['college', 'reviewer', 'admin']),
  action: pick([
    'Approved application',
    'Rejected application',
    'Raised query',
    'Uploaded document',
    'Added deficiency',
    'Changed alert rule',
    'Logged in',
    'Exported report',
  ]),
  target: `APP-2026-${pad(randInt(1, 40))}`,
  createdAt: daysFromNow(-randInt(0, 45)),
}));

export const mockApplicationTrend = Array.from({ length: 12 }, (_, i) => ({
  month: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][i],
  applications: 18 + Math.round(22 * Math.abs(Math.sin(i * 0.9))) + randInt(0, 8),
}));

export const mockReviewerWorkload = ['Meera Iyer', 'Vikram Malhotra', 'Sana Qureshi', 'Arjun Pillai'].map(
  (name, i) => ({
    name,
    assigned: [8, 6, 5, 3][i],
    nearSla: [2, 1, 0, 1][i],
  })
);

export const mockDeficiencyByCategory = REQUIRED_DOCUMENTS.map((doc, i) => ({
  category: doc,
  count: [18, 12, 15, 9, 6, 3][i] ?? randInt(2, 14),
}));
