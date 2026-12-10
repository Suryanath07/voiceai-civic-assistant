const express = require('express');
const cors = require('cors');
const path = require('path');
const dotenv = require('dotenv');
const mongoose = require('mongoose');

dotenv.config();

const { checkForDuplicates, processAiClassification } = require('./aiEngine');
let {
  UserModel,
  ComplaintModel,
  VolunteerModel,
  ConnectionRequestModel,
  memoryComplaints,
  memoryVolunteers,
  memoryRequests,
  memoryUsers
} = require('./dataStore');

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json({ limit: '15mb' }));
app.use(express.urlencoded({ extended: true, limit: '15mb' }));
app.use(express.static(path.join(__dirname, 'public')));

// Database Connection Manager (MongoDB with smooth In-Memory Engine Fallback)
let useMongo = false;
const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/civicvoice_ai';

mongoose.connect(MONGODB_URI, { serverSelectionTimeoutMS: 2000 })
  .then(() => {
    console.log(' Connected to MongoDB Database (CivicVoice AI)');
    useMongo = true;
  })
  .catch(() => {
    console.log(' Running with high-performance In-Memory Data Engine (Standalone Mode).');
  });

// Helper functions for unified Mongo/Memory operations
async function getAllComplaints() {
  if (useMongo) {
    try {
      const dbData = await ComplaintModel.find().sort({ createdAt: -1 }).lean();
      if (dbData && dbData.length > 0) return dbData;
    } catch (e) {
      console.error('Mongo query error, falling back to memory store:', e.message);
    }
  }
  return memoryComplaints;
}

async function getComplaintById(id) {
  if (useMongo) {
    try {
      const found = await ComplaintModel.findOne({ id }).lean();
      if (found) return found;
    } catch (e) {}
  }
  return memoryComplaints.find(c => c.id === id || c._id === id);
}

async function createComplaint(data) {
  if (useMongo) {
    try {
      const doc = new ComplaintModel(data);
      const saved = await doc.save();
      return saved.toObject();
    } catch (e) {
      console.error('Mongo save error, saving to memory store:', e.message);
    }
  }
  memoryComplaints.unshift(data);
  return data;
}

async function updateComplaintStatus(id, newStatus, actorName = 'Admin Command Center') {
  const complaint = await getComplaintById(id);
  if (!complaint) return null;

  const now = new Date().toISOString();
  const timelineItem = {
    stage: newStatus,
    status: 'Completed',
    note: `Status updated to ${newStatus}`,
    actor: actorName,
    timestamp: now
  };

  if (useMongo) {
    try {
      const updated = await ComplaintModel.findOneAndUpdate(
        { id },
        { 
          $set: { status: newStatus, updatedAt: now },
          $push: { timeline: timelineItem }
        },
        { new: true }
      ).lean();
      if (updated) return updated;
    } catch (e) {}
  }

  complaint.status = newStatus;
  complaint.updatedAt = now;
  if (!complaint.timeline) complaint.timeline = [];
  complaint.timeline.push(timelineItem);
  return complaint;
}

async function updateComplaintDepartment(id, department) {
  const complaint = await getComplaintById(id);
  if (!complaint) return null;

  const now = new Date().toISOString();
  if (useMongo) {
    try {
      const updated = await ComplaintModel.findOneAndUpdate(
        { id },
        { $set: { department, updatedAt: now } },
        { new: true }
      ).lean();
      if (updated) return updated;
    } catch (e) {}
  }
  complaint.department = department;
  complaint.updatedAt = now;
  return complaint;
}

// REST API ENDPOINTS

// Health Check
app.get('/api/health', (req, res) => {
  res.json({
    status: 'OK',
    app: 'CivicVoice AI Platform',
    version: '2.0-Production',
    dbMode: useMongo ? 'MongoDB Connected' : 'In-Memory Standalone Engine',
    timestamp: new Date().toISOString()
  });
});

// App Frontend Configuration Endpoint
app.get('/api/config', (req, res) => {
  res.json({
    googleMapsApiKey: process.env.GOOGLE_MAPS_API_KEY || '',
    duplicateRadiusMeters: parseInt(process.env.DUPLICATE_RADIUS_METERS || '100', 10)
  });
});


// Auth System (Login & Register & Role Demo)
app.post('/api/auth/login', (req, res) => {
  const { username, password } = req.body;
  const user = memoryUsers.find(u => u.username === username && u.password === password);
  if (!user) {
    return res.status(401).json({ error: 'Invalid username or password credentials.' });
  }
  res.json({
    token: `token_${user.id}_${Date.now()}`,
    user: {
      id: user.id,
      username: user.username,
      name: user.name,
      email: user.email,
      role: user.role,
      ward: user.ward,
      phone: user.phone
    }
  });
});

app.post('/api/auth/register', (req, res) => {
  const { username, name, email, password, role, ward, phone } = req.body;
  if (!username || !email || !password) {
    return res.status(400).json({ error: 'Username, email and password are required fields.' });
  }

  const existing = memoryUsers.find(u => u.username === username || u.email === email);
  if (existing) {
    return res.status(400).json({ error: 'Username or email already registered.' });
  }

  const newUser = {
    id: `USR-${100 + memoryUsers.length + 1}`,
    username,
    name: name || username,
    email,
    password,
    role: role || 'Citizen',
    ward: ward || 'City Ward',
    phone: phone || ''
  };

  memoryUsers.push(newUser);
  res.status(201).json({
    token: `token_${newUser.id}_${Date.now()}`,
    user: newUser
  });
});

// CORE FEATURE 01: AI Duplicate Complaint Check Endpoint
app.post('/api/reports/duplicate-check', async (req, res) => {
  try {
    const { title, description, category, location, latitude, longitude } = req.body;
    const existingComplaints = await getAllComplaints();

    const candidate = {
      title: title || '',
      description: description || '',
      category: category || '',
      location: location || '',
      latitude: latitude ? parseFloat(latitude) : null,
      longitude: longitude ? parseFloat(longitude) : null
    };

    const duplicateAnalysis = checkForDuplicates(candidate, existingComplaints);
    res.json({
      success: true,
      candidate,
      analysis: duplicateAnalysis
    });
  } catch (err) {
    console.error('Duplicate check error:', err);
    res.status(500).json({ error: err.message });
  }
});

// Get all civic complaints (with search, category, priority, status filter)
app.get('/api/reports', async (req, res) => {
  try {
    let complaints = await getAllComplaints();
    const { category, priority, status, search } = req.query;

    if (category && category !== 'ALL') {
      complaints = complaints.filter(c => c.category === category);
    }
    if (priority && priority !== 'ALL') {
      complaints = complaints.filter(c => c.priority === priority);
    }
    if (status && status !== 'ALL') {
      complaints = complaints.filter(c => c.status === status);
    }
    if (search) {
      const q = search.toLowerCase();
      complaints = complaints.filter(c =>
        (c.title + c.description + c.location + c.id + (c.voiceTranscript || '')).toLowerCase().includes(q)
      );
    }

    res.json(complaints);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get single complaint details & timeline
app.get('/api/reports/:id', async (req, res) => {
  try {
    const complaint = await getComplaintById(req.params.id);
    if (!complaint) {
      return res.status(404).json({ error: 'Complaint not found.' });
    }
    res.json(complaint);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Submit a new civic complaint (Integrated with AI Classification & Duplicate Guard)
app.post('/api/reports', async (req, res) => {
  try {
    const {
      title,
      description,
      category,
      priority,
      location,
      latitude,
      longitude,
      photo,
      voiceTranscript,
      reporterName,
      bypassDuplicateCheck
    } = req.body;

    const existingComplaints = await getAllComplaints();

    // 1. Run AI Classification
    const fullText = `${title || ''} ${description || ''} ${voiceTranscript || ''}`;
    const aiResult = processAiClassification(fullText);

    const finalCategory = category || aiResult.category;
    const finalPriority = priority || aiResult.priority;
    const finalTitle = title || aiResult.suggestedTitle;
    const finalDescription = description || voiceTranscript || 'Civic issue report submitted via CivicVoice AI platform.';

    // 2. Run Duplicate Check
    const candidate = {
      title: finalTitle,
      description: finalDescription,
      category: finalCategory,
      location: location || 'City Ward',
      latitude: latitude ? parseFloat(latitude) : null,
      longitude: longitude ? parseFloat(longitude) : null
    };

    const dupCheck = checkForDuplicates(candidate, existingComplaints);

    // High Confidence Duplicate Prevention Rule
    if (!bypassDuplicateCheck && dupCheck.state === 'HIGH_CONFIDENCE_DUPLICATE') {
      return res.status(409).json({
        error: 'Potential Duplicate Complaint Detected',
        duplicateBlocked: true,
        duplicateAnalysis: dupCheck
      });
    }

    const complaintId = 'REP-' + (1000 + existingComplaints.length + 1);
    const now = new Date().toISOString();

    const newReport = {
      id: complaintId,
      _id: complaintId,
      title: finalTitle,
      category: finalCategory,
      description: finalDescription,
      location: location || 'Ward 4 (Auto Geo-tagged)',
      latitude: candidate.latitude || 13.0827,
      longitude: candidate.longitude || 80.2707,
      priority: finalPriority,
      status: 'Submitted',
      voiceTranscript: voiceTranscript || '',
      photo: photo || '',
      department: aiResult.department,
      reporterName: reporterName || 'Citizen User',
      aiClassification: {
        categoryConfidence: aiResult.confidence.category,
        priorityConfidence: aiResult.confidence.priority,
        overallConfidence: aiResult.confidence.overall,
        reasons: aiResult.explainableAi.factors
      },
      duplicateInfo: {
        isDuplicate: dupCheck.hasDuplicate,
        matchedComplaintId: dupCheck.bestMatch ? dupCheck.bestMatch.id : null,
        confidence: dupCheck.highestConfidence,
        reasons: dupCheck.bestMatch ? dupCheck.bestMatch.reasons : []
      },
      timeline: [
        { stage: 'Submitted', status: 'Completed', note: 'Report successfully logged into municipal registry', actor: reporterName || 'Citizen', timestamp: now },
        { stage: 'AI Classified', status: 'Completed', note: `AI tagged ${finalCategory} (${finalPriority} Priority)`, actor: 'CivicVoice AI', timestamp: now },
        { stage: 'Duplicate Checked', status: 'Completed', note: dupCheck.hasDuplicate ? `Similar report flagged (${dupCheck.highestConfidence}% match)` : 'No duplicate issues detected', actor: 'AI Guard Engine', timestamp: now },
        { stage: 'Assigned', status: 'Pending', note: `Routed to ${aiResult.department}`, actor: 'System Auto-Router', timestamp: now }
      ],
      createdAt: now,
      updatedAt: now
    };

    const saved = await createComplaint(newReport);
    res.status(201).json({
      success: true,
      message: 'Complaint successfully registered!',
      complaint: saved,
      duplicateAnalysis: dupCheck
    });
  } catch (err) {
    console.error('Error creating report:', err);
    res.status(500).json({ error: err.message });
  }
});

// Update Complaint Status (Admin / Command Center)
app.patch('/api/reports/:id/status', async (req, res) => {
  try {
    const { status, actor } = req.body;
    if (!status) return res.status(400).json({ error: 'Status field is required.' });

    const updated = await updateComplaintStatus(req.params.id, status, actor || 'Admin Command Center');
    if (!updated) return res.status(404).json({ error: 'Report not found.' });

    res.json({ success: true, complaint: updated });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Update Complaint Department Assignment
app.patch('/api/reports/:id/assign', async (req, res) => {
  try {
    const { department } = req.body;
    if (!department) return res.status(400).json({ error: 'Department is required.' });

    const updated = await updateComplaintDepartment(req.params.id, department);
    if (!updated) return res.status(404).json({ error: 'Report not found.' });

    res.json({ success: true, complaint: updated });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// CORE FEATURE 02: Interactive Road-Safety Intelligence Map Data Endpoint
app.get('/api/map/markers', async (req, res) => {
  try {
    const complaints = await getAllComplaints();

    // Map markers payload with severity indicators, report counts & clustering metadata
    const markers = complaints.map(c => ({
      id: c.id,
      title: c.title,
      category: c.category,
      priority: c.priority,
      status: c.status,
      location: c.location,
      latitude: c.latitude || 13.0827,
      longitude: c.longitude || 80.2707,
      photo: c.photo,
      createdAt: c.createdAt,
      reportCount: (c.duplicateInfo && c.duplicateInfo.isDuplicate) ? 2 : 1,
      severityColor: c.priority === 'High' ? '🔴 HIGH' : c.priority === 'Medium' ? '🟠 MEDIUM' : '🟢 LOW'
    }));

    // Cluster calculation: find high risk dense zones
    const activeIssues = complaints.filter(c => c.status !== 'Resolved');
    const highRiskIssues = activeIssues.filter(c => c.priority === 'High');
    const resolvedIssues = complaints.filter(c => c.status === 'Resolved');

    res.json({
      success: true,
      totalMarkers: markers.length,
      analytics: {
        activeSafetyIssues: activeIssues.length,
        highRiskLocations: highRiskIssues.length,
        reportsThisWeek: complaints.length,
        resolvedIssues: resolvedIssues.length
      },
      markers
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// CORE FEATURE 03: Community Helpers & Volunteer Directory Endpoints
app.get('/api/volunteers', (req, res) => {
  const { area, skill, availability, search } = req.query;
  let volunteers = memoryVolunteers;

  if (area && area !== 'ALL') {
    volunteers = volunteers.filter(v => v.area.toLowerCase().includes(area.toLowerCase()));
  }
  if (skill && skill !== 'ALL') {
    volunteers = volunteers.filter(v => v.skills.some(s => s.toLowerCase().includes(skill.toLowerCase())));
  }
  if (availability && availability !== 'ALL') {
    volunteers = volunteers.filter(v => v.availability.toLowerCase().includes(availability.toLowerCase()));
  }
  if (search) {
    const q = search.toLowerCase();
    volunteers = volunteers.filter(v => (v.name + v.area + v.skills.join(' ')).toLowerCase().includes(q));
  }

  res.json(volunteers);
});

// Connect Citizen Complaint with Community Helper
app.post('/api/community/connect', (req, res) => {
  try {
    const { complaintId, volunteerId, assistanceType, message, citizenName } = req.body;
    if (!volunteerId || !assistanceType) {
      return res.status(400).json({ error: 'Volunteer group and assistance type are required.' });
    }

    const volunteer = memoryVolunteers.find(v => v.id === volunteerId);
    const complaint = memoryComplaints.find(c => c.id === complaintId);

    const requestId = 'REQ-' + (200 + memoryRequests.length + 1);
    const now = new Date().toISOString();

    const newRequest = {
      id: requestId,
      complaintId: complaintId || 'N/A',
      complaintTitle: complaint ? complaint.title : 'Direct Community Request',
      volunteerId,
      volunteerName: volunteer ? volunteer.name : 'Community Volunteer Team',
      citizenName: citizenName || 'Citizen User',
      assistanceType,
      message: message || 'Request for volunteer support on reported civic issue.',
      status: 'Requested',
      createdAt: now,
      updatedAt: now
    };

    memoryRequests.unshift(newRequest);
    res.status(201).json({
      success: true,
      message: 'Connection request sent successfully to Community Helper group!',
      request: newRequest
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get Community Connection Requests
app.get('/api/community/requests', (req, res) => {
  res.json(memoryRequests);
});

// Update Request Lifecycle (Requested -> Accepted -> In Progress -> Completed)
app.patch('/api/community/requests/:id/status', (req, res) => {
  const { status } = req.body;
  const item = memoryRequests.find(r => r.id === req.params.id);
  if (!item) return res.status(404).json({ error: 'Request not found.' });

  item.status = status;
  item.updatedAt = new Date().toISOString();
  res.json({ success: true, request: item });
});

// VOICE AI Assistant Endpoint
app.post('/api/voice/assistant', async (req, res) => {
  try {
    const { voiceTranscript, language } = req.body;
    if (!voiceTranscript) {
      return res.status(400).json({ error: 'voiceTranscript parameter is required.' });
    }

    const classification = processAiClassification(voiceTranscript);
    const existingComplaints = await getAllComplaints();

    // Check duplicate candidate
    const dupCheck = checkForDuplicates({
      title: classification.suggestedTitle,
      description: voiceTranscript,
      category: classification.category,
      location: 'Ward 4 (Voice Tagged)'
    }, existingComplaints);

    res.json({
      success: true,
      query: voiceTranscript,
      language: language || 'en-US',
      timestamp: new Date().toISOString(),
      aiResponse: {
        intent: classification.category.toUpperCase().replace(/\s+/g, '_'),
        category: classification.category,
        department: classification.department,
        suggestedPriority: classification.priority,
        suggestedTitle: classification.suggestedTitle,
        replyText: classification.explainableAi.reasoningText,
        actionRequired: classification.actionRequired,
        explainableAi: classification.explainableAi,
        confidence: classification.confidence,
        duplicateAnalysis: dupCheck
      }
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Admin Command Center Statistics & Analytics
app.get('/api/stats', async (req, res) => {
  try {
    const reports = await getAllComplaints();
    const total = reports.length;
    const resolved = reports.filter(r => r.status === 'Resolved').length;
    const inProgress = reports.filter(r => r.status === 'In Progress').length;
    const pending = reports.filter(r => r.status === 'Submitted' || r.status === 'Pending').length;
    const highPriority = reports.filter(r => r.priority === 'High').length;
    const duplicateAlerts = reports.filter(r => r.duplicateInfo && r.duplicateInfo.isDuplicate).length;

    res.json({
      totalReports: total,
      resolved,
      inProgress,
      pending,
      highPriority,
      duplicateAlerts,
      communityConnections: memoryRequests.length,
      avgResolutionTimeDays: 1.4,
      satisfactionRate: '98%'
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Analytics charts data
app.get('/api/analytics', async (req, res) => {
  try {
    const reports = await getAllComplaints();

    const categoryCounts = {};
    const priorityCounts = { High: 0, Medium: 0, Low: 0 };
    const statusCounts = { Submitted: 0, Pending: 0, 'In Progress': 0, Resolved: 0 };

    reports.forEach(r => {
      categoryCounts[r.category] = (categoryCounts[r.category] || 0) + 1;
      if (priorityCounts[r.priority] !== undefined) priorityCounts[r.priority]++;
      if (statusCounts[r.status] !== undefined) statusCounts[r.status]++;
    });

    res.json({
      categories: categoryCounts,
      priorities: priorityCounts,
      statuses: statusCounts,
      totalCount: reports.length
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// SPA Fallback Route
app.use((req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Launch Express Server
app.listen(PORT, () => {
  console.log(`\n==================================================`);
  console.log(` CivicVoice AI Command Server Active on Port ${PORT}`);
  console.log(` Product Identity: "Report smarter. Make communities safer."`);
  console.log(` Platform Dashboard: http://localhost:${PORT}`);
  console.log(` Healthcheck:       http://localhost:${PORT}/api/health`);
  console.log(`==================================================\n`);
});
