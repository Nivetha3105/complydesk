export const ROLES = {
  COLLEGE: 'college',
  REVIEWER: 'reviewer',
  ADMIN: 'admin',
};

export const ROLE_LABELS = {
  [ROLES.COLLEGE]: 'College',
  [ROLES.REVIEWER]: 'Reviewer',
  [ROLES.ADMIN]: 'Admin',
};

export const APPLICATION_STATUS = {
  DRAFT: 'Draft',
  SUBMITTED: 'Submitted',
  AI_VALIDATION: 'AI Validation',
  UNDER_REVIEW: 'Under Review',
  QUERY_RAISED: 'Query Raised',
  APPROVED: 'Approved',
  REJECTED: 'Rejected',
};

export const APPLICATION_STATUS_FLOW = [
  APPLICATION_STATUS.DRAFT,
  APPLICATION_STATUS.SUBMITTED,
  APPLICATION_STATUS.AI_VALIDATION,
  APPLICATION_STATUS.UNDER_REVIEW,
  APPLICATION_STATUS.QUERY_RAISED,
  APPLICATION_STATUS.APPROVED,
  APPLICATION_STATUS.REJECTED,
];

export const DEFICIENCY_STATUS = {
  OPEN: 'Open',
  FIX_SUBMITTED: 'Fix Submitted',
  CLOSED: 'Closed',
  OVERDUE: 'Overdue',
};

export const DEFICIENCY_SEVERITY = {
  LOW: 'Low',
  MEDIUM: 'Medium',
  HIGH: 'High',
  CRITICAL: 'Critical',
};

export const DOCUMENT_CHECK_RESULT = {
  FOUND: 'Found',
  MISSING: 'Missing',
  MISMATCH: 'Mismatch',
};

export const REQUIRED_DOCUMENTS = [
  'Land Ownership Proof',
  'Building Plan Approval',
  'Fire Safety Certificate',
  'Faculty List',
  'Financial Statement',
  'Affidavit',
];

export const RISK_LEVELS = {
  LOW: 'Low',
  MEDIUM: 'Medium',
  HIGH: 'High',
};

export const NOTIFICATION_TYPES = {
  DEADLINE: 'Deadline',
  QUERY: 'Query',
  STATUS: 'Status',
  SYSTEM: 'System',
};

export const INDIAN_STATES = [
  'Andhra Pradesh',
  'Assam',
  'Bihar',
  'Chhattisgarh',
  'Delhi',
  'Goa',
  'Gujarat',
  'Haryana',
  'Himachal Pradesh',
  'Jharkhand',
  'Karnataka',
  'Kerala',
  'Madhya Pradesh',
  'Maharashtra',
  'Odisha',
  'Punjab',
  'Rajasthan',
  'Tamil Nadu',
  'Telangana',
  'Uttar Pradesh',
  'Uttarakhand',
  'West Bengal',
];

export const APP_NAME = 'ComplyDesk';
export const APP_TAGLINE = 'AICTE Approval Workflow & Compliance Monitor';

export const DEMO_DISCLAIMER =
  'Demonstration prototype. All colleges, people, documents and numbers are fictional demo data.';

export const DEMO_ACCOUNTS = [
  {
    role: ROLES.COLLEGE,
    email: 'demo.college@complydesk.test',
    password: 'demo123',
    name: 'Aarav Kulkarni',
    label: 'College Portal',
  },
  {
    role: ROLES.REVIEWER,
    email: 'demo.reviewer@complydesk.test',
    password: 'demo123',
    name: 'Meera Iyer',
    label: 'Reviewer Desk',
  },
  {
    role: ROLES.ADMIN,
    email: 'demo.admin@complydesk.test',
    password: 'demo123',
    name: 'Rohan Bhatt',
    label: 'Admin Console',
  },
];

export const MAX_UPLOAD_MB = 10;
export const ALLOWED_UPLOAD_TYPES = ['application/pdf', 'image/jpeg', 'image/png'];
