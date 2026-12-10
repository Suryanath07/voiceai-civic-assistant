/**
 * CivicVoice AI - Data Store & Mongoose Schema Manager
 */

const mongoose = require('mongoose');

// Schemas definition
const userSchema = new mongoose.Schema({
  username: { type: String, required: true, unique: true },
  name: { type: String, required: true },
  email: { type: String, required: true },
  password: { type: String, required: true },
  role: { type: String, enum: ['Citizen', 'Admin', 'Volunteer'], default: 'Citizen' },
  avatar: String,
  phone: String,
  ward: String,
  createdAt: { type: Date, default: Date.now }
});

const timelineSchema = new mongoose.Schema({
  stage: { type: String, required: true },
  status: { type: String, required: true },
  note: String,
  actor: { type: String, default: 'System AI' },
  timestamp: { type: Date, default: Date.now }
});

const complaintSchema = new mongoose.Schema({
  id: { type: String, required: true, unique: true },
  title: { type: String, required: true },
  category: { type: String, required: true },
  description: { type: String, required: true },
  location: { type: String, required: true },
  latitude: Number,
  longitude: Number,
  priority: { type: String, enum: ['High', 'Medium', 'Low'], default: 'Medium' },
  status: { type: String, enum: ['Submitted', 'Pending', 'In Progress', 'Resolved', 'Rejected'], default: 'Submitted' },
  voiceTranscript: String,
  photo: String, // Base64 or image URL
  department: String,
  reporterName: { type: String, default: 'Citizen' },
  reporterId: String,
  aiClassification: {
    categoryConfidence: Number,
    priorityConfidence: Number,
    overallConfidence: Number,
    reasons: [String]
  },
  duplicateInfo: {
    isDuplicate: { type: Boolean, default: false },
    matchedComplaintId: String,
    confidence: Number,
    reasons: [String]
  },
  timeline: [timelineSchema],
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now }
});

const volunteerSchema = new mongoose.Schema({
  id: { type: String, required: true, unique: true },
  name: { type: String, required: true },
  area: { type: String, required: true },
  skills: [String],
  availability: { type: String, default: 'Available' },
  rating: { type: Number, default: 4.8 },
  totalAssisted: { type: Number, default: 0 },
  phone: String,
  email: String,
  badge: String
});

const connectionRequestSchema = new mongoose.Schema({
  id: { type: String, required: true, unique: true },
  complaintId: { type: String, required: true },
  complaintTitle: String,
  volunteerId: { type: String, required: true },
  volunteerName: String,
  citizenName: { type: String, default: 'Citizen' },
  assistanceType: { type: String, required: true },
  message: String,
  status: { type: String, enum: ['Requested', 'Accepted', 'In Progress', 'Completed'], default: 'Requested' },
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now }
});

const UserModel = mongoose.model('User', userSchema);
const ComplaintModel = mongoose.model('Complaint', complaintSchema);
const VolunteerModel = mongoose.model('Volunteer', volunteerSchema);
const ConnectionRequestModel = mongoose.model('ConnectionRequest', connectionRequestSchema);

// Standalone / In-Memory Seed Data
const seedUsers = [
  {
    id: 'USR-001',
    username: 'citizen_demo',
    name: 'Sarah Jenkins',
    email: 'sarah.j@civicvoice.org',
    password: 'password123',
    role: 'Citizen',
    phone: '+1 (555) 234-5678',
    ward: 'Ward 4 (Central Ward)'
  },
  {
    id: 'USR-002',
    username: 'admin_demo',
    name: 'Commissioner David Miller',
    email: 'admin@citygov.org',
    password: 'admin123',
    role: 'Admin',
    phone: '+1 (555) 888-9999',
    ward: 'Municipal HQ Command Center'
  }
];

const seedVolunteers = [
  {
    id: 'VOL-101',
    name: 'Central Road Safety Squad',
    area: 'Central Chennai / Ward 4',
    skills: ['Road Safety', 'Traffic Awareness', 'Pothole Patching', 'Safety Audits'],
    availability: 'Available Now',
    rating: 4.9,
    totalAssisted: 38,
    phone: '+91 98400 11223',
    email: 'contact@roadsafety-squad.org',
    badge: 'Verified Lead Helper'
  },
  {
    id: 'VOL-102',
    name: 'EcoClean Community Action',
    area: 'North & East Ward',
    skills: ['Sanitation Drive', 'Park Cleanup', 'Waste Sorting', 'Community Awareness'],
    availability: 'Available (Weekends)',
    rating: 4.8,
    totalAssisted: 52,
    phone: '+91 98400 44556',
    email: 'action@ecoclean.org',
    badge: 'Green Community Partner'
  },
  {
    id: 'VOL-103',
    name: 'Urban Light & Electrical Watch',
    area: 'South Ward',
    skills: ['Electrical Inspection', 'Streetlight Audits', 'Dark Zone Tagging'],
    availability: 'On-Call Evening',
    rating: 4.7,
    totalAssisted: 24,
    phone: '+91 98400 77889',
    email: 'lightwatch@urbanhelpers.org',
    badge: 'Certified Safety Group'
  },
  {
    id: 'VOL-104',
    name: 'Flood & Drainage Emergency Taskforce',
    area: 'All City Wards',
    skills: ['Water Pump Operation', 'Drain Debris Removal', 'Flood Hazard Warning'],
    availability: 'On Call 24/7',
    rating: 5.0,
    totalAssisted: 89,
    phone: '+91 98400 99000',
    email: 'floodresponse@civichelpers.org',
    badge: 'Emergency Response First Responder'
  }
];

const seedComplaints = [
  {
    id: 'REP-1001',
    title: 'Pothole on 5th Avenue & Elm St',
    category: 'Roads & Infrastructure',
    description: 'Hazardous deep pothole causing vehicle damage and traffic swerving near the school intersection.',
    location: '5th Ave & Elm St, Ward 4',
    latitude: 13.0839,
    longitude: 80.2700,
    priority: 'High',
    status: 'In Progress',
    voiceTranscript: 'There is a huge dangerous pothole on 5th Avenue near Elm Street. Cars are swerving into oncoming traffic to avoid it.',
    photo: 'https://images.unsplash.com/photo-1515162816999-a0c47dc192f7?auto=format&fit=crop&w=600&q=80',
    department: 'Public Works & Roads Department',
    reporterName: 'Sarah Jenkins',
    aiClassification: {
      categoryConfidence: 96,
      priorityConfidence: 92,
      overallConfidence: 94,
      reasons: ['Urgent hazard keyword "dangerous" detected', 'Road infrastructure term "pothole" matched', 'School zone commuter impact']
    },
    duplicateInfo: {
      isDuplicate: false,
      confidence: 0,
      reasons: []
    },
    timeline: [
      { stage: 'Submitted', status: 'Completed', note: 'Report filed via Voice AI Assistant', actor: 'Citizen Sarah', timestamp: new Date(Date.now() - 86400000 * 2).toISOString() },
      { stage: 'AI Classified', status: 'Completed', note: 'AI classified as High Priority (Roads & Infrastructure)', actor: 'CivicVoice AI', timestamp: new Date(Date.now() - 86400000 * 2 + 1800000).toISOString() },
      { stage: 'Duplicate Checked', status: 'Completed', note: 'No duplicate found. Proceeded to queue.', actor: 'AI Engine', timestamp: new Date(Date.now() - 86400000 * 2 + 3600000).toISOString() },
      { stage: 'Assigned', status: 'Completed', note: 'Assigned to Public Works Dispatch Crew #4', actor: 'Admin Miller', timestamp: new Date(Date.now() - 86400000 * 1).toISOString() },
      { stage: 'In Progress', status: 'Active', note: 'Asphalt repair truck dispatched to site', actor: 'Public Works', timestamp: new Date(Date.now() - 43200000).toISOString() }
    ],
    createdAt: new Date(Date.now() - 86400000 * 2).toISOString(),
    updatedAt: new Date(Date.now() - 43200000).toISOString()
  },
  {
    id: 'REP-1002',
    title: 'Uncollected Trash Bins in Oakwood Park',
    category: 'Sanitation & Waste',
    description: 'Overflowing public trash containers emitting odor and attracting stray animals near the park east gate.',
    location: 'Oakwood Park East Entrance, Ward 2',
    latitude: 13.0780,
    longitude: 80.2600,
    priority: 'Medium',
    status: 'Submitted',
    voiceTranscript: 'Trash cans near Oakwood Park east entrance have not been emptied since weekend. Garbage is spilling over.',
    photo: 'https://images.unsplash.com/photo-1530587191325-3db32d826c18?auto=format&fit=crop&w=600&q=80',
    department: 'Sanitation & Solid Waste Management',
    reporterName: 'Voice AI Citizen',
    aiClassification: {
      categoryConfidence: 94,
      priorityConfidence: 84,
      overallConfidence: 90,
      reasons: ['Sanitation term "trash cans" matched', 'Park public health hygiene impact identified']
    },
    duplicateInfo: {
      isDuplicate: false,
      confidence: 0,
      reasons: []
    },
    timeline: [
      { stage: 'Submitted', status: 'Completed', note: 'Report logged by citizen voice prompt', actor: 'Voice AI', timestamp: new Date(Date.now() - 86400000 * 1).toISOString() },
      { stage: 'AI Classified', status: 'Completed', note: 'Assigned Medium Priority Sanitation pickup', actor: 'CivicVoice AI', timestamp: new Date(Date.now() - 86400000 * 1 + 1200000).toISOString() },
      { stage: 'Duplicate Checked', status: 'Completed', note: 'Verified non-duplicate report', actor: 'AI Engine', timestamp: new Date(Date.now() - 86400000 * 1 + 2400000).toISOString() },
      { stage: 'Assigned', status: 'Pending', note: 'Awaiting Sanitation Supervisor dispatch', actor: 'System', timestamp: new Date(Date.now() - 86400000 * 1 + 3600000).toISOString() }
    ],
    createdAt: new Date(Date.now() - 86400000 * 1).toISOString(),
    updatedAt: new Date(Date.now() - 86400000 * 1).toISOString()
  },
  {
    id: 'REP-1003',
    title: 'Flickering Streetlight on Pine Street',
    category: 'Public Lighting',
    description: 'Streetlight pole #42 flickering continuously, causing dark unsafe pedestrian stretches at night.',
    location: '142 Pine Street, Ward 5',
    latitude: 13.0900,
    longitude: 80.2800,
    priority: 'Low',
    status: 'Resolved',
    voiceTranscript: 'The streetlight outside 142 Pine Street has been flickering and going dark at night.',
    photo: '',
    department: 'Electrical & Public Lighting Bureau',
    reporterName: 'Local Resident',
    aiClassification: {
      categoryConfidence: 92,
      priorityConfidence: 80,
      overallConfidence: 87,
      reasons: ['Streetlight lighting keyword matched', 'Standard maintenance low priority queue']
    },
    duplicateInfo: {
      isDuplicate: false,
      confidence: 0,
      reasons: []
    },
    timeline: [
      { stage: 'Submitted', status: 'Completed', note: 'Citizen submission', actor: 'Resident', timestamp: new Date(Date.now() - 86400000 * 5).toISOString() },
      { stage: 'AI Classified', status: 'Completed', note: 'Classified Public Lighting', actor: 'CivicVoice AI', timestamp: new Date(Date.now() - 86400000 * 5 + 1000000).toISOString() },
      { stage: 'Assigned', status: 'Completed', note: 'Assigned to Electrical Crew 2', actor: 'Admin', timestamp: new Date(Date.now() - 86400000 * 4).toISOString() },
      { stage: 'In Progress', status: 'Completed', note: 'Bulb and fixture replacement active', actor: 'Electric Crew', timestamp: new Date(Date.now() - 86400000 * 2).toISOString() },
      { stage: 'Resolved', status: 'Completed', note: 'New LED streetlight fixture installed and verified', actor: 'Inspector Wire', timestamp: new Date(Date.now() - 86400000 * 1).toISOString() }
    ],
    createdAt: new Date(Date.now() - 86400000 * 5).toISOString(),
    updatedAt: new Date(Date.now() - 86400000 * 1).toISOString()
  },
  {
    id: 'REP-1004',
    title: 'Severe Waterlogging & Clogged Storm Drain',
    category: 'Water & Utilities',
    description: 'Heavy rain accumulation flooded the main market road due to blocked storm drainage outlet.',
    location: 'Market Road Cross & 3rd Main, Ward 4',
    latitude: 13.0850,
    longitude: 80.2720,
    priority: 'High',
    status: 'Submitted',
    voiceTranscript: 'Market road is completely flooded with knee-deep water because the storm drain is clogged with plastic.',
    photo: 'https://images.unsplash.com/photo-1547683905-f686c993aae5?auto=format&fit=crop&w=600&q=80',
    department: 'Water & Sewage Authority',
    reporterName: 'Market Merchants Assoc',
    aiClassification: {
      categoryConfidence: 95,
      priorityConfidence: 94,
      overallConfidence: 95,
      reasons: ['Critical flooding keyword "flooded" detected', 'Traffic & commercial access disruption hazard']
    },
    duplicateInfo: {
      isDuplicate: false,
      confidence: 0,
      reasons: []
    },
    timeline: [
      { stage: 'Submitted', status: 'Completed', note: 'High priority flood report', actor: 'Citizen', timestamp: new Date(Date.now() - 86400000 * 0.5).toISOString() },
      { stage: 'AI Classified', status: 'Completed', note: 'Classified High Priority Waterlogging', actor: 'CivicVoice AI', timestamp: new Date(Date.now() - 86400000 * 0.5 + 600000).toISOString() }
    ],
    createdAt: new Date(Date.now() - 86400000 * 0.5).toISOString(),
    updatedAt: new Date(Date.now() - 86400000 * 0.5).toISOString()
  },
  {
    id: 'REP-1005',
    title: 'Exposed Live Electrical Wire Near School',
    category: 'Public Lighting',
    description: 'Damaged electrical junction box with dangling wires near St. Jude School main entrance.',
    location: 'St. Jude School Entrance, Ward 3',
    latitude: 13.0810,
    longitude: 80.2680,
    priority: 'High',
    status: 'In Progress',
    voiceTranscript: 'Dangling electric wire sparking near St Jude school gate, children walking right past it.',
    photo: '',
    department: 'Electrical & Public Lighting Bureau',
    reporterName: 'School Principal',
    aiClassification: {
      categoryConfidence: 96,
      priorityConfidence: 98,
      overallConfidence: 97,
      reasons: ['Extreme shock hazard keyword "sparking" detected', 'Child safety zone proximity']
    },
    duplicateInfo: {
      isDuplicate: false,
      confidence: 0,
      reasons: []
    },
    timeline: [
      { stage: 'Submitted', status: 'Completed', note: 'Urgent hazard report', actor: 'School Admin', timestamp: new Date(Date.now() - 86400000 * 1.5).toISOString() },
      { stage: 'AI Classified', status: 'Completed', note: 'Emergency High Priority', actor: 'CivicVoice AI', timestamp: new Date(Date.now() - 86400000 * 1.5 + 300000).toISOString() },
      { stage: 'Assigned', status: 'Completed', note: 'Emergency Line Crew dispatched', actor: 'Admin Miller', timestamp: new Date(Date.now() - 86400000 * 1.5 + 900000).toISOString() },
      { stage: 'In Progress', status: 'Active', note: 'Power isolated, wire insulation in progress', actor: 'Emergency Electrical Team', timestamp: new Date(Date.now() - 86400000 * 0.8).toISOString() }
    ],
    createdAt: new Date(Date.now() - 86400000 * 1.5).toISOString(),
    updatedAt: new Date(Date.now() - 86400000 * 0.8).toISOString()
  }
];

const seedRequests = [
  {
    id: 'REQ-201',
    complaintId: 'REP-1001',
    complaintTitle: 'Pothole on 5th Avenue & Elm St',
    volunteerId: 'VOL-101',
    volunteerName: 'Central Road Safety Squad',
    citizenName: 'Sarah Jenkins',
    assistanceType: 'Temporary Warning Signboard & Traffic Safety Guard',
    message: 'Can your team place reflector cones around this pothole until the public works asphalt crew arrives tomorrow morning?',
    status: 'Accepted',
    createdAt: new Date(Date.now() - 86400000 * 1).toISOString(),
    updatedAt: new Date(Date.now() - 43200000).toISOString()
  },
  {
    id: 'REQ-202',
    complaintId: 'REP-1004',
    complaintTitle: 'Severe Waterlogging & Clogged Storm Drain',
    volunteerId: 'VOL-104',
    volunteerName: 'Flood & Drainage Emergency Taskforce',
    citizenName: 'Market Merchants Assoc',
    assistanceType: 'Debris Removal & Emergency Drain Unblocking',
    message: 'The water level is rising. Please help clear plastic bags trapped in the iron drainage grate.',
    status: 'In Progress',
    createdAt: new Date(Date.now() - 10800000).toISOString(),
    updatedAt: new Date(Date.now() - 3600000).toISOString()
  }
];

// In-Memory Data Store Handlers
let memoryComplaints = [...seedComplaints];
let memoryVolunteers = [...seedVolunteers];
let memoryRequests = [...seedRequests];
let memoryUsers = [...seedUsers];

module.exports = {
  UserModel,
  ComplaintModel,
  VolunteerModel,
  ConnectionRequestModel,
  memoryComplaints,
  memoryVolunteers,
  memoryRequests,
  memoryUsers
};
