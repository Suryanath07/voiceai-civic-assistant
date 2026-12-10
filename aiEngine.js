/**
 * CivicVoice AI - Natural Language & Duplicate Detection Engine
 */

// Helper: Calculate Levenshtein distance between two strings
function levenshteinDistance(a, b) {
  const matrix = [];
  const lenA = a.length;
  const lenB = b.length;

  for (let i = 0; i <= lenB; i++) matrix[i] = [i];
  for (let j = 0; j <= lenA; j++) matrix[0][j] = j;

  for (let i = 1; i <= lenB; i++) {
    for (let j = 1; j <= lenA; j++) {
      if (b.charAt(i - 1) === a.charAt(j - 1)) {
        matrix[i][j] = matrix[i - 1][j - 1];
      } else {
        matrix[i][j] = Math.min(
          matrix[i - 1][j - 1] + 1, // substitution
          matrix[i][j - 1] + 1,     // insertion
          matrix[i - 1][j] + 1      // deletion
        );
      }
    }
  }
  return matrix[lenB][lenA];
}

// Text similarity percentage (0 - 100)
function textSimilarityScore(str1, str2) {
  const s1 = (str1 || '').toLowerCase().trim();
  const s2 = (str2 || '').toLowerCase().trim();
  if (!s1 || !s2) return 0;
  if (s1 === s2) return 100;

  const maxLen = Math.max(s1.length, s2.length);
  if (maxLen === 0) return 100;

  const dist = levenshteinDistance(s1, s2);
  const score = Math.max(0, (1 - dist / maxLen) * 100);
  return Math.round(score);
}

// Keyword extraction & Jaccard token overlap
function extractKeywords(text) {
  const stopWords = new Set([
    'a', 'an', 'the', 'is', 'are', 'was', 'were', 'in', 'on', 'at', 'to', 'for', 'of', 'with',
    'and', 'or', 'near', 'there', 'this', 'that', 'it', 'my', 'by', 'from', 'please', 'help',
    'issue', 'problem', 'reported', 'street', 'road', 'avenue', 'lane'
  ]);
  const tokens = (text || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(t => t.length > 2 && !stopWords.has(t));
  return new Set(tokens);
}

function keywordOverlapScore(text1, text2) {
  const set1 = extractKeywords(text1);
  const set2 = extractKeywords(text2);
  if (set1.size === 0 || set2.size === 0) return { score: 0, sharedKeywords: [] };

  const intersection = [];
  set1.forEach(word => {
    if (set2.has(word)) intersection.push(word);
  });

  const unionSize = new Set([...set1, ...set2]).size;
  const score = Math.round((intersection.length / (unionSize || 1)) * 100);
  return { score, sharedKeywords: intersection };
}

// Haversine distance formula (in km)
function haversineDistance(lat1, lon1, lat2, lon2) {
  if (lat1 == null || lon1 == null || lat2 == null || lon2 == null) return null;
  const R = 6371; // Radius of Earth in km
  const dLat = (lat2 - lat1) * (Math.PI / 180);
  const dLon = (lon2 - lon1) * (Math.PI / 180);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * (Math.PI / 180)) *
      Math.cos(lat2 * (Math.PI / 180)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c; // Distance in KM
}

/**
 * Modular AI Duplicate Check Engine
 * Compares candidate complaint against existing list of complaints
 */
function checkForDuplicates(candidate, existingComplaints = []) {
  if (!existingComplaints || existingComplaints.length === 0) {
    return {
      hasDuplicate: false,
      highestConfidence: 0,
      state: 'NO_DUPLICATE',
      message: 'No duplicate complaints found in the system.',
      bestMatch: null
    };
  }

  const matches = [];

  existingComplaints.forEach(existing => {
    // 1. Text Similarity (Title & Description)
    const titleSim = textSimilarityScore(candidate.title, existing.title);
    const descSim = textSimilarityScore(candidate.description, existing.description);
    const textScore = Math.max(titleSim * 0.4 + descSim * 0.6, titleSim);

    // 2. Keyword Similarity
    const fullTextCand = `${candidate.title} ${candidate.description}`;
    const fullTextExist = `${existing.title} ${existing.description}`;
    const { score: kwScore, sharedKeywords } = keywordOverlapScore(fullTextCand, fullTextExist);

    // 3. Category Match
    const categoryMatch = (candidate.category && existing.category && candidate.category.toLowerCase() === existing.category.toLowerCase());
    const categoryScore = categoryMatch ? 100 : 0;

    // 4. Location Name Similarity
    const locSim = textSimilarityScore(candidate.location, existing.location);

    // 5. GPS Proximity (uses configurable DUPLICATE_RADIUS_METERS, default 100m)
    const targetRadiusMeters = parseFloat(process.env.DUPLICATE_RADIUS_METERS || '100');
    const targetRadiusKm = targetRadiusMeters / 1000.0;

    let distanceKm = null;
    let proximityScore = 0;
    if (candidate.latitude && candidate.longitude && existing.latitude && existing.longitude) {
      distanceKm = haversineDistance(
        parseFloat(candidate.latitude),
        parseFloat(candidate.longitude),
        parseFloat(existing.latitude),
        parseFloat(existing.longitude)
      );
      if (distanceKm !== null) {
        if (distanceKm <= targetRadiusKm) proximityScore = 100;
        else if (distanceKm <= targetRadiusKm * 3) proximityScore = 85;
        else if (distanceKm <= targetRadiusKm * 10) proximityScore = 60;
        else if (distanceKm <= targetRadiusKm * 30) proximityScore = 30;
        else proximityScore = 0;
      }
    }

    // Weighted Overall Duplicate Confidence Score
    // Weights: Text: 30%, Keywords: 25%, Category: 15%, Location text: 15%, GPS Proximity: 15%
    let overallConfidence = Math.round(
      (textScore * 0.30) +
      (kwScore * 0.25) +
      (categoryScore * 0.15) +
      (locSim * 0.15) +
      (proximityScore * 0.15)
    );

    // If both GPS and Category match heavily, boost confidence
    if (categoryMatch && proximityScore >= 85 && (descSim > 40 || kwScore > 30)) {
      overallConfidence = Math.min(99, overallConfidence + 15);
    }

    // Reason Breakdown
    const reasons = [];
    if (descSim > 50 || titleSim > 60) reasons.push('Similar title & description content');
    if (kwScore > 30 && sharedKeywords.length > 0) reasons.push(`Overlapping keywords: ${sharedKeywords.slice(0, 4).join(', ')}`);
    if (categoryMatch) reasons.push(`Same municipal category (${existing.category})`);
    if (locSim > 50) reasons.push(`Matching street/location name ("${existing.location}")`);
    if (distanceKm !== null && distanceKm <= 1.0) {
      const meters = Math.round(distanceKm * 1000);
      reasons.push(`Nearby GPS location (approx ${meters < 1000 ? meters + 'm' : distanceKm.toFixed(1) + 'km'} away)`);
    }

    if (overallConfidence >= 35) {
      matches.push({
        complaint: existing,
        confidence: overallConfidence,
        distanceKm,
        reasons,
        scores: { textScore, kwScore, categoryScore, locSim, proximityScore }
      });
    }
  });

  // Sort matches by highest confidence
  matches.sort((a, b) => b.confidence - a.confidence);

  if (matches.length === 0) {
    return {
      hasDuplicate: false,
      highestConfidence: 0,
      state: 'NO_DUPLICATE',
      message: 'No duplicate complaints found in the system.',
      bestMatch: null,
      matches: []
    };
  }

  const bestMatch = matches[0];
  let state = 'NO_DUPLICATE';
  let message = 'No potential duplicates detected.';

  if (bestMatch.confidence >= 75) {
    state = 'HIGH_CONFIDENCE_DUPLICATE';
    message = 'High-confidence duplicate detected! An existing complaint already covers this exact issue in this area.';
  } else if (bestMatch.confidence >= 50) {
    state = 'SIMILAR_COMPLAINT_FOUND';
    message = 'Similar complaint found. Please review before proceeding.';
  }

  return {
    hasDuplicate: state !== 'NO_DUPLICATE',
    highestConfidence: bestMatch.confidence,
    state,
    message,
    bestMatch: {
      id: bestMatch.complaint.id || bestMatch.complaint._id,
      title: bestMatch.complaint.title,
      category: bestMatch.complaint.category,
      location: bestMatch.complaint.location,
      status: bestMatch.complaint.status,
      createdAt: bestMatch.complaint.createdAt,
      confidence: bestMatch.confidence,
      reasons: bestMatch.reasons,
      distanceKm: bestMatch.distanceKm
    },
    allMatches: matches.slice(0, 3)
  };
}

/**
 * AI Voice & Text Query Classification Engine with Explainable AI reasoning
 */
function processAiClassification(text) {
  const query = (text || '').toLowerCase().trim();

  // Explainable factors array
  const positiveFactors = [];
  let category = 'General Civic Query';
  let department = 'Citizen Relations & Municipal Helpdesk';
  let priority = 'Medium';
  let categoryConfidence = 85;
  let priorityConfidence = 80;
  let suggestedTitle = 'Civic Issue Report';
  let actionRequired = 'CREATE_REPORT';

  // Emergency / High priority hazards
  const isDanger = query.includes('accident') || query.includes('crash') || query.includes('burst') || query.includes('hazard') || query.includes('fire') || query.includes('deep') || query.includes('swerv') || query.includes('urgent');

  if (isDanger) {
    positiveFactors.push('Urgent hazard or safety threat keyword detected');
    priority = 'High';
    priorityConfidence = 94;
  }

  // 1. Roads & Infrastructure
  if (query.includes('pothole') || query.includes('road') || query.includes('street') || query.includes('asphalt') || query.includes('crack') || query.includes('divider') || query.includes('traffic') || query.includes('signal') || query.includes('bridge')) {
    category = 'Roads & Infrastructure';
    department = 'Public Works & Roads Department';
    suggestedTitle = query.includes('pothole') ? 'Road Pothole Hazard' : 'Road Infrastructure Repair Request';
    categoryConfidence = 96;

    if (query.includes('pothole')) positiveFactors.push('Key infrastructure term "pothole" detected');
    if (query.includes('traffic') || query.includes('signal')) positiveFactors.push('Traffic movement & commuter impact identified');
    positiveFactors.push('Auto-routed to Public Works & Roads Department');
  }
  // 2. Water & Utilities
  else if (query.includes('water') || query.includes('pipe') || query.includes('leak') || query.includes('drainage') || query.includes('sewage') || query.includes('flood') || query.includes('overflow')) {
    category = 'Water & Utilities';
    department = 'Water & Sewage Authority';
    suggestedTitle = query.includes('leak') || query.includes('burst') ? 'Water Pipe Leak / Pipe Burst' : 'Drainage & Sewage Overflow';
    categoryConfidence = 95;

    if (query.includes('burst') || query.includes('flood')) {
      priority = 'High';
      priorityConfidence = 92;
      positiveFactors.push('Critical utility leakage / flooding risk identified');
    } else {
      positiveFactors.push('Water supply and drainage infrastructure issue');
    }
    positiveFactors.push('Auto-routed to Water & Sewage Authority');
  }
  // 3. Sanitation & Waste
  else if (query.includes('trash') || query.includes('garbage') || query.includes('waste') || query.includes('dump') || query.includes('clean') || query.includes('smell') || query.includes('litter') || query.includes('bin')) {
    category = 'Sanitation & Waste';
    department = 'Sanitation & Solid Waste Management';
    suggestedTitle = 'Uncollected Sanitation & Waste Cleanup';
    categoryConfidence = 94;
    priorityConfidence = 84;

    if (query.includes('smell') || query.includes('overflow')) {
      positiveFactors.push('Public health and hygiene risk detected');
      priority = 'Medium';
    }
    positiveFactors.push('Auto-routed to Sanitation & Solid Waste Department');
  }
  // 4. Public Lighting
  else if (query.includes('light') || query.includes('lamp') || query.includes('dark') || query.includes('power') || query.includes('flicker') || query.includes('electric') || query.includes('pole')) {
    category = 'Public Lighting';
    department = 'Electrical & Public Lighting Bureau';
    suggestedTitle = 'Broken / Flickering Streetlight Repair';
    categoryConfidence = 92;

    if (query.includes('dark') || query.includes('night')) {
      positiveFactors.push('Nighttime safety and visibility factor identified');
      priority = 'Medium';
    } else {
      priority = 'Low';
    }
    positiveFactors.push('Auto-routed to Electrical & Public Lighting Bureau');
  }
  // 5. Civic Info / Payments
  else if (query.includes('tax') || query.includes('pay') || query.includes('bill') || query.includes('permit') || query.includes('license') || query.includes('office') || query.includes('hours')) {
    category = 'Municipal Services';
    department = 'City Treasury & Customer Service';
    suggestedTitle = 'Municipal Information & Payment Inquiry';
    categoryConfidence = 90;
    priority = 'Low';
    priorityConfidence = 90;
    actionRequired = 'INFO_ONLY';

    positiveFactors.push('Administrative query detected (No physical dispatch required)');
  }
  // General Fallback
  else {
    positiveFactors.push('Natural Language Processing (NLP) matched general civic domain');
    positiveFactors.push('Forwarded to Citizen Relations Helpdesk');
  }

  // Calculate overall AI Confidence
  const overallConfidence = Math.round((categoryConfidence * 0.6) + (priorityConfidence * 0.4));

  return {
    category,
    department,
    priority,
    suggestedTitle,
    actionRequired,
    confidence: {
      category: categoryConfidence,
      priority: priorityConfidence,
      overall: overallConfidence
    },
    explainableAi: {
      summary: `Classified as ${priority} Priority under ${category}`,
      factors: positiveFactors,
      reasoningText: `The AI assistant analyzed the description "${text.slice(0, 60)}..." and extracted key safety indicators. ${positiveFactors.join('. ')}.`
    }
  };
}

module.exports = {
  textSimilarityScore,
  keywordOverlapScore,
  haversineDistance,
  checkForDuplicates,
  processAiClassification
};
