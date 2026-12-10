/**
 * CivicVoice AI - Single Page Application Client Engine
 */

// Global State
let currentView = 'home';
let currentRole = 'Citizen';
let allReportsData = [];
let allVolunteersData = [];
let allRequestsData = [];
let lastDuplicateAnalysis = null;
let currentAiVoiceResponse = null;

// Leaflet Map Global Objects
let leafletMap = null;
let markerClusterGroup = null;
let mapMarkersList = [];

// Speech API Objects
let recognition = null;
let isRecording = false;
let animFrameId = null;
const synth = window.speechSynthesis;

// Chart.js Instances
let chartCategoryInstance = null;
let chartStatusInstance = null;

// DOM Content Loaded Handler
document.addEventListener('DOMContentLoaded', () => {
  fetchAppConfig();
  initSpeechRecognition();
  loadAllData();
  setupRoleState();
});

// Toast Notification Engine
function showToast(message, type = 'info') {
  const container = document.getElementById('toast-container');
  if (!container) return;

  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;
  
  const icon = type === 'success' ? 'fa-circle-check' :
               type === 'warning' ? 'fa-triangle-exclamation' :
               type === 'error' ? 'fa-circle-xmark' : 'fa-circle-info';

  toast.innerHTML = `<i class="fa-solid ${icon}"></i> <span>${message}</span>`;
  container.appendChild(toast);

  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateX(100%)';
    toast.style.transition = 'all 0.3s ease';
    setTimeout(() => toast.remove(), 300);
  }, 4000);
}

// Single Page Application Navigation Router
function navigateTo(viewId) {
  currentView = viewId;

  // Update navbar links active state
  document.querySelectorAll('.nav-link').forEach(btn => btn.classList.remove('active'));
  const activeNavBtn = document.getElementById(`nav-${viewId}`);
  if (activeNavBtn) activeNavBtn.classList.add('active');

  // Update view pages visibility
  document.querySelectorAll('.view-page').forEach(page => page.classList.remove('active'));
  const targetPage = document.getElementById(`view-${viewId}`);
  if (targetPage) targetPage.classList.add('active');

  // Scroll to top
  window.scrollTo({ top: 0, behavior: 'smooth' });

  // View specific initializations
  if (viewId === 'map') {
    setTimeout(initGoogleMap, 100);
  } else if (viewId === 'community') {
    loadVolunteers();
    loadCommunityRequests();
  } else if (viewId === 'citizen') {
    renderCitizenDashboard();
  } else if (viewId === 'admin') {
    renderAdminDashboard();
  } else if (viewId === 'home') {
    loadHomeStats();
  }
}

// Role Switcher Simulator
function handleRoleSwitch(role) {
  currentRole = role;
  showToast(`Switched presentation mode to: ${role}`, 'info');
  setupRoleState();
  if (currentView === 'citizen') renderCitizenDashboard();
  if (currentView === 'admin') renderAdminDashboard();
}

function setupRoleState() {
  const citizenWelcome = document.getElementById('citizen-welcome-name');
  if (citizenWelcome) {
    citizenWelcome.innerText = currentRole === 'Admin' ? 'Commissioner Miller (Admin)' : 'Sarah Jenkins';
  }
}

// Data Fetching Central Hub
async function loadAllData() {
  await Promise.all([
    loadReportsData(),
    loadVolunteersData(),
    loadRequestsData(),
    loadHomeStats()
  ]);
}

async function loadReportsData() {
  try {
    const res = await fetch('/api/reports');
    allReportsData = await res.json();
  } catch (err) {
    console.error('Failed to load reports:', err);
  }
}

async function loadVolunteersData() {
  try {
    const res = await fetch('/api/volunteers');
    allVolunteersData = await res.json();
  } catch (err) {
    console.error('Failed to load volunteers:', err);
  }
}

async function loadRequestsData() {
  try {
    const res = await fetch('/api/community/requests');
    allRequestsData = await res.json();
  } catch (err) {
    console.error('Failed to load community requests:', err);
  }
}

async function loadHomeStats() {
  try {
    const res = await fetch('/api/stats');
    const stats = await res.json();

    document.getElementById('home-stat-total').innerText = stats.totalReports || 0;
    document.getElementById('home-stat-resolved').innerText = stats.resolved || 0;
    document.getElementById('home-stat-high').innerText = stats.highPriority || 0;
    document.getElementById('home-stat-connections').innerText = stats.communityConnections || 0;
  } catch (err) {
    console.error('Failed to load home stats:', err);
  }
}

/* ==================================================
   CORE FEATURE 01: AI DUPLICATE COMPLAINT DETECTION
   ================================================== */

async function handleDuplicateCheckSubmit(event) {
  event.preventDefault();

  const title = document.getElementById('dup-title').value.trim();
  const category = document.getElementById('dup-category').value;
  const location = document.getElementById('dup-location').value.trim();
  const latitude = document.getElementById('dup-lat').value;
  const longitude = document.getElementById('dup-lng').value;
  const description = document.getElementById('dup-description').value.trim();

  const runBtn = document.getElementById('run-dup-btn');
  runBtn.disabled = true;
  runBtn.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i> AI Comparing Complaints...`;

  try {
    const res = await fetch('/api/reports/duplicate-check', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title, category, location, latitude, longitude, description })
    });

    const data = await res.json();
    if (data.success) {
      lastDuplicateAnalysis = data.analysis;
      renderDuplicateResult(data.analysis);
      showToast(data.analysis.message, data.analysis.hasDuplicate ? 'warning' : 'success');
    }
  } catch (err) {
    console.error('Error running duplicate check:', err);
    showToast('Failed to connect to duplicate check service.', 'error');
  } finally {
    runBtn.disabled = false;
    runBtn.innerHTML = `<i class="fa-solid fa-wand-magic-sparkles"></i> Run AI Duplicate Check`;
  }
}

function renderDuplicateResult(analysis) {
  const container = document.getElementById('duplicate-result-container');
  if (!analysis) return;

  const isHigh = analysis.state === 'HIGH_CONFIDENCE_DUPLICATE';
  const isSimilar = analysis.state === 'SIMILAR_COMPLAINT_FOUND';
  const isNone = analysis.state === 'NO_DUPLICATE';

  const bannerClass = isHigh ? 'banner-high' : isSimilar ? 'banner-similar' : 'banner-none';
  const bannerIcon = isHigh ? 'fa-triangle-exclamation' : isSimilar ? 'fa-circle-exclamation' : 'fa-circle-check';
  const bannerTitle = isHigh ? 'Potential Duplicate Detected' : isSimilar ? 'Similar Complaint Found' : 'No Duplicate Issues Found';

  const confidenceColor = analysis.highestConfidence >= 75 ? 'var(--accent-rose)' :
                          analysis.highestConfidence >= 50 ? 'var(--accent-amber)' : 'var(--accent-emerald)';

  let html = `
    <div class="result-box">
      <div class="state-banner ${bannerClass}">
        <div class="state-banner-icon"><i class="fa-solid ${bannerIcon}"></i></div>
        <div class="state-banner-text">
          <h4>${bannerTitle}</h4>
          <p>${analysis.message}</p>
        </div>
      </div>

      <div class="confidence-bar-wrapper">
        <div class="confidence-label-row">
          <span>AI Duplicate Match Confidence:</span>
          <strong style="color: ${confidenceColor};">${analysis.highestConfidence}%</strong>
        </div>
        <div class="progress-bar-bg">
          <div class="progress-bar-fill" style="width: ${analysis.highestConfidence}%; background: ${confidenceColor};"></div>
        </div>
      </div>
  `;

  if (analysis.bestMatch) {
    const match = analysis.bestMatch;
    const matchDate = new Date(match.createdAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });

    html += `
      <div class="matched-complaint-card">
        <div class="matched-header">
          <span class="matched-id">${match.id}</span>
          <span class="status-badge status-${(match.status||'Submitted').replace(/\s+/g, '-')}">${match.status}</span>
        </div>
        <h4 class="matched-title">${match.title}</h4>
        <div class="matched-meta">
          <span><i class="fa-solid fa-folder"></i> ${match.category}</span>
          <span><i class="fa-solid fa-location-dot"></i> ${match.location}</span>
          <span><i class="fa-solid fa-calendar"></i> ${matchDate}</span>
        </div>

        <div class="reasons-checklist">
          <h5><i class="fa-solid fa-list-check"></i> WHY IT WAS CONSIDERED SIMILAR:</h5>
          ${match.reasons.map(r => `
            <div class="reason-item">
              <i class="fa-solid fa-check-double"></i> <span>${r}</span>
            </div>
          `).join('')}
        </div>
      </div>
    `;
  }

  html += `
    <div class="dup-actions-bar">
      ${analysis.bestMatch ? `
        <button class="btn btn-secondary" onclick="openComplaintDetailModal('${analysis.bestMatch.id}')">
          <i class="fa-solid fa-eye"></i> View Existing Complaint
        </button>
      ` : ''}

      ${isHigh ? `
        <button class="btn btn-outline" onclick="submitCandidateReportAnyway(true)">
          Submit Anyway
        </button>
      ` : `
        <button class="btn btn-primary" onclick="submitCandidateReportAnyway(false)">
          <i class="fa-solid fa-paper-plane"></i> File Official Complaint
        </button>
      `}

      <button class="btn btn-icon" title="Reset Form" onclick="resetDuplicateForm()">
        <i class="fa-solid fa-rotate-left"></i>
      </button>
    </div>
  </div>
  `;

  container.innerHTML = html;
}

async function submitCandidateReportAnyway(bypass) {
  const title = document.getElementById('dup-title').value.trim();
  const category = document.getElementById('dup-category').value;
  const location = document.getElementById('dup-location').value.trim();
  const latitude = document.getElementById('dup-lat').value;
  const longitude = document.getElementById('dup-lng').value;
  const description = document.getElementById('dup-description').value.trim();

  const photoPreview = document.getElementById('dup-photo-preview');
  const photo = photoPreview.querySelector('img') ? photoPreview.querySelector('img').src : '';

  try {
    const res = await fetch('/api/reports', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title,
        category,
        location,
        latitude,
        longitude,
        description,
        photo,
        reporterName: currentRole === 'Admin' ? 'Admin Commander' : 'Sarah Jenkins',
        bypassDuplicateCheck: bypass
      })
    });

    const data = await res.json();
    if (res.ok) {
      showToast('Complaint successfully registered in municipal system!', 'success');
      resetDuplicateForm();
      await loadAllData();
      navigateTo('citizen');
    } else if (data.duplicateBlocked) {
      showToast('High-confidence duplicate blocked. Review existing complaint or click Submit Anyway.', 'warning');
    }
  } catch (err) {
    console.error('Submit error:', err);
    showToast('Failed to submit complaint.', 'error');
  }
}

function resetDuplicateForm() {
  document.getElementById('duplicate-check-form').reset();
  document.getElementById('dup-photo-preview').innerHTML = '';
  document.getElementById('duplicate-result-container').innerHTML = `
    <div class="empty-state">
      <i class="fa-solid fa-shield-halved empty-icon"></i>
      <h4>AI Guard Standing By</h4>
      <p>Enter complaint details on the left and click "Run AI Duplicate Check" to compare against existing municipal issues.</p>
    </div>
  `;
}

/* ==================================================
   CORE FEATURE 02: GOOGLE MAPS ROAD-SAFETY INTELLIGENCE MAP
   ================================================== */

let appConfig = { googleMapsApiKey: '', duplicateRadiusMeters: 100 };
let googleMap = null;
let googleMarkerClusterer = null;
let gmapMarkers = [];
let googleMapsScriptLoaded = false;
let googleMapsLoadFailed = false;

// User Live Location Tracking State
let userLocationMarker = null;
let userLocationAccuracyCircle = null;
let userLocationInfoWindow = null;
let userWatchId = null;
let isLiveTrackingActive = false;
let currentUserLocation = null;

async function fetchAppConfig() {
  try {
    const res = await fetch('/api/config');
    appConfig = await res.json();
  } catch (e) {
    console.warn('Could not fetch app config:', e);
  }
}

async function loadGoogleMapsScript() {
  if (googleMapsScriptLoaded) return true;
  if (!appConfig.googleMapsApiKey || appConfig.googleMapsApiKey.includes('YOUR_GOOGLE_MAPS_API_KEY')) {
    googleMapsLoadFailed = true;
    return false;
  }

  return new Promise((resolve) => {
    window.gm_authFailure = function() {
      console.error('Google Maps API authentication failed. Check your API key.');
      googleMapsLoadFailed = true;
      showGoogleMapFallbackOverlay();
      resolve(false);
    };

    const script = document.createElement('script');
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(appConfig.googleMapsApiKey)}&libraries=places`;
    script.async = true;
    script.defer = true;
    script.onload = () => {
      googleMapsScriptLoaded = true;
      googleMapsLoadFailed = false;
      setupGooglePlacesAutocomplete();
      resolve(true);
    };
    script.onerror = () => {
      googleMapsLoadFailed = true;
      showGoogleMapFallbackOverlay();
      resolve(false);
    };
    document.head.appendChild(script);
  });
}

function showGoogleMapFallbackOverlay() {
  const fallback = document.getElementById('map-fallback-overlay');
  if (fallback) fallback.style.display = 'flex';
}

function hideGoogleMapFallbackOverlay() {
  const fallback = document.getElementById('map-fallback-overlay');
  if (fallback) fallback.style.display = 'none';
}

async function retryGoogleMapsLoad() {
  showToast('Re-verifying Google Maps configuration...', 'info');
  await fetchAppConfig();
  if (appConfig.googleMapsApiKey && !appConfig.googleMapsApiKey.includes('YOUR_GOOGLE_MAPS_API_KEY')) {
    googleMapsLoadFailed = false;
    const loaded = await loadGoogleMapsScript();
    if (loaded) {
      hideGoogleMapFallbackOverlay();
      initGoogleMap();
      showToast('Google Maps loaded successfully!', 'success');
      return;
    }
  }
  showGoogleMapFallbackOverlay();
  showToast('Google Maps key is still missing or invalid in .env', 'warning');
}

async function initGoogleMap() {
  const mapElement = document.getElementById('safety-map');
  if (!mapElement) return;

  if (!googleMapsScriptLoaded) {
    if (!appConfig.googleMapsApiKey) await fetchAppConfig();
    const success = await loadGoogleMapsScript();
    if (!success || googleMapsLoadFailed) {
      showGoogleMapFallbackOverlay();
      fetchMapMarkersAnalyticsOnly();
      return;
    }
  }

  hideGoogleMapFallbackOverlay();

  if (googleMap) {
    google.maps.event.trigger(googleMap, 'resize');
    renderGoogleMapMarkers();
    return;
  }

  const defaultCenter = { lat: 13.0827, lng: 80.2707 };
  
  googleMap = new google.maps.Map(mapElement, {
    center: defaultCenter,
    zoom: 13,
    styles: [
      { elementType: 'geometry', stylers: [{ color: '#1d2c4d' }] },
      { elementType: 'labels.text.fill', stylers: [{ color: '#8ec3b9' }] },
      { elementType: 'labels.text.stroke', stylers: [{ color: '#1a3646' }] },
      { featureType: 'administrative.country', elementType: 'geometry.stroke', stylers: [{ color: '#4b687a' }] },
      { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#304a7d' }] },
      { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#0e1626' }] }
    ],
    disableDefaultUI: false,
    zoomControl: true,
    mapTypeControl: false,
    streetViewControl: false
  });

  renderGoogleMapMarkers();

  // Initial position check to drop live location pin if geolocation is available
  if ('geolocation' in navigator) {
    navigator.geolocation.getCurrentPosition(
      pos => {
        const { latitude, longitude, accuracy } = pos.coords;
        updateUserLiveLocationMarker(latitude, longitude, accuracy, false);
      },
      () => {},
      { enableHighAccuracy: true, timeout: 5000, maximumAge: 30000 }
    );
  }
}

async function fetchMapMarkersAnalyticsOnly() {
  try {
    const res = await fetch('/api/map/markers');
    const data = await res.json();
    if (data.success && data.analytics) {
      updateMapAnalytics(data.analytics);
    }
  } catch (e) {}
}

async function renderGoogleMapMarkers() {
  if (!googleMap) return;

  if (googleMarkerClusterer) {
    googleMarkerClusterer.clearMarkers();
  }
  gmapMarkers.forEach(m => m.setMap(null));
  gmapMarkers = [];

  try {
    const res = await fetch('/api/map/markers');
    const data = await res.json();

    if (data.success && data.markers) {
      updateMapAnalytics(data.analytics);

      const markersArray = [];
      data.markers.forEach(item => {
        const isHigh = item.priority === 'High';
        const isMedium = item.priority === 'Medium';
        const color = isHigh ? '#f43f5e' : isMedium ? '#f59e0b' : '#10b981';

        const marker = new google.maps.Marker({
          position: { lat: parseFloat(item.latitude), lng: parseFloat(item.longitude) },
          title: item.title,
          icon: {
            path: google.maps.SymbolPath.CIRCLE,
            scale: 8,
            fillColor: color,
            fillOpacity: 1,
            strokeColor: '#ffffff',
            strokeWeight: 2
          }
        });

        const popupContent = `
          <div class="gmaps-popup-card">
            <span class="gmaps-popup-badge ${item.priority.toLowerCase()}">${item.severityColor}</span>
            <h4>${item.title}</h4>
            <div class="gmaps-popup-detail"><strong>Category:</strong> ${item.category}</div>
            <div class="gmaps-popup-detail"><strong>Location:</strong> ${item.location}</div>
            <div class="gmaps-popup-detail"><strong>Status:</strong> ${item.status}</div>
            <div class="gmaps-popup-detail"><strong>Report Count:</strong> ${item.reportCount}</div>
            <button class="btn btn-secondary btn-sm" style="margin-top:8px; width:100%;" onclick="openComplaintDetailModal('${item.id}')">
              <i class="fa-solid fa-eye"></i> Inspect Complaint
            </button>
          </div>
        `;

        const infoWindow = new google.maps.InfoWindow({ content: popupContent });

        marker.addListener('click', () => {
          infoWindow.open(googleMap, marker);
        });

        marker.itemData = item;
        gmapMarkers.push(marker);
        markersArray.push(marker);
      });

      if (window.markerClusterer && window.markerClusterer.MarkerClusterer) {
        googleMarkerClusterer = new window.markerClusterer.MarkerClusterer({
          map: googleMap,
          markers: markersArray
        });
      } else {
        markersArray.forEach(m => m.setMap(googleMap));
      }
    }
  } catch (err) {
    console.error('Failed to load Google Map markers:', err);
  }
}

function updateMapAnalytics(stats) {
  if (!stats) return;
  document.getElementById('map-stat-active').innerText = stats.activeSafetyIssues || 0;
  document.getElementById('map-stat-high').innerText = stats.highRiskLocations || 0;
  document.getElementById('map-stat-total').innerText = stats.reportsThisWeek || 0;
  document.getElementById('map-stat-resolved').innerText = stats.resolvedIssues || 0;
}

function filterMapMarkers() {
  const query = document.getElementById('map-search').value.toLowerCase();
  const cat = document.getElementById('map-filter-category').value;
  const prio = document.getElementById('map-filter-priority').value;
  const stat = document.getElementById('map-filter-status').value;

  gmapMarkers.forEach(marker => {
    const item = marker.itemData;
    if (!item) return;
    const matchesSearch = (item.title + item.location + item.category + item.id).toLowerCase().includes(query);
    const matchesCat = cat === 'ALL' || item.category === cat;
    const matchesPrio = prio === 'ALL' || item.priority === prio;
    const matchesStat = stat === 'ALL' || item.status === stat;

    const visible = matchesSearch && matchesCat && matchesPrio && matchesStat;
    marker.setVisible(visible);
  });
}

function setupGooglePlacesAutocomplete() {
  if (typeof google === 'undefined' || !google.maps || !google.maps.places) return;

  const searchInput = document.getElementById('map-search');
  if (searchInput) {
    const autocomplete = new google.maps.places.Autocomplete(searchInput);
    autocomplete.addListener('place_changed', () => {
      const place = autocomplete.getPlace();
      if (place.geometry && place.geometry.location) {
        if (googleMap) {
          googleMap.setCenter(place.geometry.location);
          googleMap.setZoom(15);
        }
        filterMapMarkers();
      }
    });
  }

  const dupLocationInput = document.getElementById('dup-location');
  if (dupLocationInput) {
    const autoDup = new google.maps.places.Autocomplete(dupLocationInput);
    autoDup.addListener('place_changed', () => {
      const place = autoDup.getPlace();
      if (place.geometry && place.geometry.location) {
        document.getElementById('dup-lat').value = place.geometry.location.lat();
        document.getElementById('dup-lng').value = place.geometry.location.lng();
      }
    });
  }

  const manualLocationInput = document.getElementById('manual-location');
  if (manualLocationInput) {
    new google.maps.places.Autocomplete(manualLocationInput);
  }
}

function fetchDeviceLocation(latId, lngId, locationId) {
  if (!('geolocation' in navigator)) {
    showToast('Geolocation is not supported by your browser.', 'warning');
    return;
  }

  showToast('Fetching your GPS coordinates...', 'info');
  navigator.geolocation.getCurrentPosition(
    position => {
      const lat = position.coords.latitude;
      const lng = position.coords.longitude;
      if (latId) document.getElementById(latId).value = lat.toFixed(6);
      if (lngId) document.getElementById(lngId).value = lng.toFixed(6);

      if (typeof google !== 'undefined' && google.maps && google.maps.Geocoder) {
        const geocoder = new google.maps.Geocoder();
        geocoder.geocode({ location: { lat, lng } }, (results, status) => {
          if (status === 'OK' && results[0] && locationId) {
            document.getElementById(locationId).value = results[0].formatted_address;
          }
        });
      } else if (locationId && !document.getElementById(locationId).value) {
        document.getElementById(locationId).value = `Ward GPS (${lat.toFixed(4)}, ${lng.toFixed(4)})`;
      }
      showToast('GPS Location captured successfully!', 'success');
    },
    err => {
      console.warn('Geolocation permission denied:', err);
      showToast('Location permission denied. Please enter address manually.', 'warning');
    },
    { enableHighAccuracy: true, timeout: 10000 }
  );
}

function getLiveLocationIcon() {
  if (typeof google === 'undefined' || !google.maps) return null;
  return {
    path: 'M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5c-1.38 0-2.5-1.12-2.5-2.5s1.12-2.5 2.5-2.5 2.5 1.12 2.5 2.5-1.12 2.5-2.5 2.5z',
    fillColor: '#00f2fe',
    fillOpacity: 1,
    scale: 1.8,
    strokeColor: '#ffffff',
    strokeWeight: 2.5,
    anchor: new google.maps.Point(12, 22)
  };
}

function updateUserLiveLocationMarker(lat, lng, accuracy = 20, autoPan = false) {
  if (!googleMap || typeof google === 'undefined' || !google.maps) return;

  currentUserLocation = {
    lat: lat,
    lng: lng,
    accuracy: accuracy,
    address: currentUserLocation ? currentUserLocation.address : null
  };

  const pos = { lat: lat, lng: lng };

  // Update or create accuracy circle
  if (!userLocationAccuracyCircle) {
    userLocationAccuracyCircle = new google.maps.Circle({
      map: googleMap,
      center: pos,
      radius: accuracy || 30,
      fillColor: '#00f2fe',
      fillOpacity: 0.15,
      strokeColor: '#00f2fe',
      strokeOpacity: 0.7,
      strokeWeight: 1.5,
      clickable: false
    });
  } else {
    userLocationAccuracyCircle.setCenter(pos);
    userLocationAccuracyCircle.setRadius(accuracy || 30);
    userLocationAccuracyCircle.setMap(googleMap);
  }

  // Update or create user location pin marker
  const icon = getLiveLocationIcon();

  if (!userLocationMarker) {
    userLocationMarker = new google.maps.Marker({
      position: pos,
      map: googleMap,
      title: 'Your Live Location Pin',
      icon: icon,
      zIndex: 99999
    });

    userLocationMarker.addListener('click', () => {
      showUserLocationInfoWindow(true);
    });
  } else {
    userLocationMarker.setPosition(pos);
    userLocationMarker.setMap(googleMap);
  }

  if (autoPan && googleMap) {
    googleMap.panTo(pos);
  }

  // Reverse Geocode address if missing
  if (google.maps.Geocoder) {
    const geocoder = new google.maps.Geocoder();
    geocoder.geocode({ location: pos }, (results, status) => {
      if (status === 'OK' && results[0]) {
        currentUserLocation.address = results[0].formatted_address;
        if (userLocationInfoWindow && userLocationInfoWindow.getMap()) {
          showUserLocationInfoWindow(false);
        }
        updateLiveLocationPillUI();
      }
    });
  }

  updateLiveLocationPillUI();
}

function showUserLocationInfoWindow(autoOpen = true) {
  if (!googleMap || !userLocationMarker || !currentUserLocation) return;

  const lat = currentUserLocation.lat;
  const lng = currentUserLocation.lng;
  const accuracy = currentUserLocation.accuracy || 0;
  const address = currentUserLocation.address || 'Locating address...';

  const popupHtml = `
    <div class="gmaps-popup-card user-location-card">
      <div class="user-location-header">
        <span class="user-location-badge"><i class="fa-solid fa-satellite-dish fa-spin"></i> Live GPS Pin</span>
        <span class="user-accuracy-badge">±${Math.round(accuracy)}m</span>
      </div>
      <h4 style="color:#00f2fe; margin-top:8px; display:flex; align-items:center; gap:6px;">
        <i class="fa-solid fa-crosshairs"></i> You Are Here
      </h4>
      <div class="gmaps-popup-detail" style="margin-top:6px;">
        <i class="fa-solid fa-location-dot text-cyan"></i> <strong>Address:</strong><br>${address}
      </div>
      <div class="gmaps-popup-detail" style="font-family:monospace; font-size:0.75rem; color:#94a3b8; margin-top:4px;">
        Lat: ${lat.toFixed(6)}, Lng: ${lng.toFixed(6)}
      </div>
      <button class="btn btn-primary btn-sm" style="margin-top:10px; width:100%; font-size:0.8rem;" onclick="reportIssueFromLiveLocation(${lat}, ${lng})">
        <i class="fa-solid fa-triangle-exclamation"></i> Report Issue Here
      </button>
    </div>
  `;

  if (!userLocationInfoWindow) {
    userLocationInfoWindow = new google.maps.InfoWindow({
      content: popupHtml
    });
  } else {
    userLocationInfoWindow.setContent(popupHtml);
  }

  if (autoOpen) {
    userLocationInfoWindow.open(googleMap, userLocationMarker);
  }
}

function updateLiveLocationPillUI() {
  const pill = document.getElementById('live-location-status-pill');
  const pillAddr = document.getElementById('live-pill-address');
  const pillAcc = document.getElementById('live-pill-accuracy');

  if (!pill || !currentUserLocation) return;

  pill.style.display = 'flex';

  if (pillAddr) {
    const shortAddr = currentUserLocation.address
      ? currentUserLocation.address.split(',')[0]
      : `${currentUserLocation.lat.toFixed(4)}, ${currentUserLocation.lng.toFixed(4)}`;
    pillAddr.innerText = shortAddr;
  }

  if (pillAcc) {
    pillAcc.innerText = `±${Math.round(currentUserLocation.accuracy || 0)}m`;
  }
}

function toggleLiveTracking() {
  if (!('geolocation' in navigator)) {
    showToast('Geolocation is not supported by your browser.', 'warning');
    return;
  }

  const btn = document.getElementById('btn-toggle-live-tracking');
  const btnText = document.getElementById('live-tracking-text');

  if (isLiveTrackingActive) {
    if (userWatchId !== null) {
      navigator.geolocation.clearWatch(userWatchId);
      userWatchId = null;
    }
    isLiveTrackingActive = false;

    if (btn) btn.classList.remove('btn-live-tracking-active');
    if (btnText) btnText.innerText = 'Track Live';
    showToast('Live GPS location tracking paused', 'info');
  } else {
    isLiveTrackingActive = true;
    if (btn) btn.classList.add('btn-live-tracking-active');
    if (btnText) btnText.innerText = 'Tracking Live';

    showToast('Starting continuous live GPS tracking...', 'info');

    userWatchId = navigator.geolocation.watchPosition(
      pos => {
        const { latitude, longitude, accuracy } = pos.coords;
        updateUserLiveLocationMarker(latitude, longitude, accuracy, false);
      },
      err => {
        console.warn('Live tracking watch error:', err);
        showToast('GPS signal weak or permission denied', 'warning');
      },
      {
        enableHighAccuracy: true,
        maximumAge: 3000,
        timeout: 15000
      }
    );
  }
}

function centerMapOnUser() {
  if (!('geolocation' in navigator)) {
    showToast('Geolocation is not supported by your browser.', 'warning');
    return;
  }

  showToast('Locating your live position...', 'info');

  navigator.geolocation.getCurrentPosition(
    pos => {
      const { latitude, longitude, accuracy } = pos.coords;
      if (googleMap) {
        googleMap.setCenter({ lat: latitude, lng: longitude });
        googleMap.setZoom(16);
      }
      updateUserLiveLocationMarker(latitude, longitude, accuracy, true);
      showUserLocationInfoWindow(true);
      showToast('Centered safety map on your live location pin!', 'success');
    },
    err => {
      console.warn('Geolocation permission denied:', err);
      showToast('Location permission denied. Please check your browser settings.', 'warning');
    },
    { enableHighAccuracy: true, timeout: 10000 }
  );
}

function reportIssueFromLiveLocation(lat, lng) {
  navigateTo('duplicate');
  const latInput = document.getElementById('dup-lat');
  const lngInput = document.getElementById('dup-lng');
  const locationInput = document.getElementById('dup-location');

  if (latInput) latInput.value = lat.toFixed(6);
  if (lngInput) lngInput.value = lng.toFixed(6);
  if (locationInput) {
    locationInput.value = (currentUserLocation && currentUserLocation.address)
      ? currentUserLocation.address
      : `Live GPS (${lat.toFixed(4)}, ${lng.toFixed(4)})`;
  }
  showToast('Pre-filled report location with your live GPS position!', 'success');
  const titleInput = document.getElementById('dup-title');
  if (titleInput) titleInput.focus();
}

function resetMapFilters() {
  document.getElementById('map-search').value = '';
  document.getElementById('map-filter-category').value = 'ALL';
  document.getElementById('map-filter-priority').value = 'ALL';
  document.getElementById('map-filter-status').value = 'ALL';
  filterMapMarkers();
}

/* ==================================================
   CORE FEATURE 03: COMMUNITY HELPERS & VOLUNTEERS
   ================================================== */

async function loadVolunteers() {
  await loadVolunteersData();
  renderVolunteersGrid(allVolunteersData);
}

function renderVolunteersGrid(volunteers) {
  const container = document.getElementById('volunteers-grid');
  if (!container) return;

  if (!volunteers || volunteers.length === 0) {
    container.innerHTML = `<div style="grid-column:1/-1; text-align:center; color:var(--text-muted); padding:3rem;">No volunteer groups matched your filter criteria.</div>`;
    return;
  }

  container.innerHTML = volunteers.map(v => `
    <div class="volunteer-card">
      <div class="vol-header">
        <div>
          <h4 class="vol-name">${v.name}</h4>
          <div class="vol-area"><i class="fa-solid fa-location-dot"></i> ${v.area}</div>
        </div>
        <span class="vol-badge">${v.badge || 'Verified Group'}</span>
      </div>

      <div class="vol-skills">
        ${v.skills.map(s => `<span class="skill-tag">${s}</span>`).join('')}
      </div>

      <div style="font-size:0.83rem; color:var(--text-muted); margin-bottom:14px;">
        <i class="fa-solid fa-clock"></i> ${v.availability} • Assisted <strong>${v.totalAssisted}</strong> issues
      </div>

      <div class="vol-footer">
        <span class="vol-rating"><i class="fa-solid fa-star"></i> ${v.rating} / 5.0</span>
        <button class="btn btn-success btn-sm" onclick="openCommunityConnectModal('${v.id}')">
          <i class="fa-solid fa-link"></i> Connect
        </button>
      </div>
    </div>
  `).join('');
}

function filterVolunteers() {
  const query = document.getElementById('volunteer-search').value.toLowerCase();
  const area = document.getElementById('vol-filter-area').value;
  const skill = document.getElementById('vol-filter-skill').value;
  const avail = document.getElementById('vol-filter-avail').value;

  const filtered = allVolunteersData.filter(v => {
    const matchesSearch = (v.name + v.area + v.skills.join(' ')).toLowerCase().includes(query);
    const matchesArea = area === 'ALL' || v.area.toLowerCase().includes(area.toLowerCase());
    const matchesSkill = skill === 'ALL' || v.skills.some(s => s.toLowerCase().includes(skill.toLowerCase()));
    const matchesAvail = avail === 'ALL' || v.availability.toLowerCase().includes(avail.toLowerCase());
    return matchesSearch && matchesArea && matchesSkill && matchesAvail;
  });

  renderVolunteersGrid(filtered);
}

function openCommunityConnectModal(volId) {
  const volunteer = allVolunteersData.find(v => v.id === volId);
  if (!volunteer) return;

  document.getElementById('conn-vol-id').value = volunteer.id;
  document.getElementById('conn-vol-name').value = volunteer.name;

  // Populate user complaint select dropdown
  const select = document.getElementById('conn-complaint-select');
  select.innerHTML = allReportsData.map(c => `
    <option value="${c.id}">${c.id} - ${c.title} (${c.status})</option>
  `).join('');

  document.getElementById('community-connect-modal').classList.add('active');
}

function closeCommunityConnectModal() {
  document.getElementById('community-connect-modal').classList.remove('active');
}

async function handleCommunityConnectSubmit(event) {
  event.preventDefault();

  const volunteerId = document.getElementById('conn-vol-id').value;
  const complaintId = document.getElementById('conn-complaint-select').value;
  const assistanceType = document.getElementById('conn-type').value.trim();
  const message = document.getElementById('conn-message').value.trim();

  try {
    const res = await fetch('/api/community/connect', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        volunteerId,
        complaintId,
        assistanceType,
        message,
        citizenName: currentRole === 'Admin' ? 'Admin Commander' : 'Sarah Jenkins'
      })
    });

    if (res.ok) {
      showToast('Connection request sent to volunteer taskforce!', 'success');
      closeCommunityConnectModal();
      await loadRequestsData();
      loadCommunityRequests();
    }
  } catch (err) {
    console.error('Failed to send connect request:', err);
    showToast('Failed to send request.', 'error');
  }
}

async function loadCommunityRequests() {
  await loadRequestsData();
  const container = document.getElementById('requests-list-container');
  if (!container) return;

  if (!allRequestsData || allRequestsData.length === 0) {
    container.innerHTML = `<div style="text-align:center; color:var(--text-muted); padding:1.5rem;">No active community connection requests.</div>`;
    return;
  }

  container.innerHTML = allRequestsData.map(req => {
    const isReq = req.status === 'Requested';
    const isAcc = req.status === 'Accepted';
    const isProg = req.status === 'In Progress';
    const isComp = req.status === 'Completed';

    return `
      <div class="request-item-card">
        <div>
          <h4 style="font-size:0.98rem; margin-bottom:4px;">${req.complaintTitle} (${req.complaintId})</h4>
          <div style="font-size:0.83rem; color:var(--text-muted);">
            <strong class="text-cyan">${req.volunteerName}</strong> • Type: ${req.assistanceType}
          </div>
          <div style="font-size:0.8rem; font-style:italic; color:var(--text-dim); margin-top:4px;">
            "${req.message}"
          </div>
        </div>

        <div class="req-lifecycle-stepper">
          <span class="lifecycle-step ${isReq ? 'active' : ''}">Requested</span>
          <i class="fa-solid fa-arrow-right" style="font-size:0.7rem;"></i>
          <span class="lifecycle-step ${isAcc ? 'active' : ''}">Accepted</span>
          <i class="fa-solid fa-arrow-right" style="font-size:0.7rem;"></i>
          <span class="lifecycle-step ${isProg ? 'active' : ''}">In Progress</span>
          <i class="fa-solid fa-arrow-right" style="font-size:0.7rem;"></i>
          <span class="lifecycle-step ${isComp ? 'active' : ''}">Completed</span>
        </div>
      </div>
    `;
  }).join('');
}

/* ==================================================
   VOICE AI ASSISTANT LOGIC
   ================================================== */

function initSpeechRecognition() {
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRecognition) {
    const label = document.getElementById('mic-state-label');
    if (label) label.innerText = "Web Speech API not supported on this browser (type query below)";
    return;
  }

  recognition = new SpeechRecognition();
  recognition.continuous = false;
  recognition.interimResults = true;

  const langSelect = document.getElementById('language-select');
  if (langSelect) {
    recognition.lang = langSelect.value || 'en-US';
    langSelect.addEventListener('change', () => recognition.lang = langSelect.value);
  }

  recognition.onstart = () => {
    isRecording = true;
    updateMicUI(true);
    document.getElementById('mic-state-label').innerText = "Listening... Speak your civic issue clearly.";
    startVisualizerAnimation();
  };

  recognition.onresult = (event) => {
    let transcript = '';
    for (let i = event.resultIndex; i < event.results.length; i++) {
      transcript += event.results[i][0].transcript;
    }
    document.getElementById('voice-text-input').value = transcript;
  };

  recognition.onerror = (event) => {
    console.error('Speech error:', event.error);
    isRecording = false;
    updateMicUI(false);
    document.getElementById('mic-state-label').innerText = `Speech error: ${event.error}. Please type request below.`;
    stopVisualizerAnimation();
  };

  recognition.onend = () => {
    isRecording = false;
    updateMicUI(false);
    stopVisualizerAnimation();
    const query = document.getElementById('voice-text-input').value.trim();
    if (query) {
      document.getElementById('mic-state-label').innerText = "Voice recognized! Click 'Process AI Query'.";
      sendVoiceQuery();
    } else {
      document.getElementById('mic-state-label').innerText = "Click Microphone to Start Speaking";
    }
  };
}

function toggleVoiceRecording() {
  if (!recognition) {
    showToast('Speech recognition not supported on this browser. Type below.', 'warning');
    return;
  }
  if (isRecording) {
    recognition.stop();
  } else {
    document.getElementById('voice-text-input').value = '';
    recognition.start();
  }
}

function updateMicUI(recording) {
  const micBtn = document.getElementById('mic-btn');
  const micIcon = document.getElementById('mic-icon');
  if (!micBtn || !micIcon) return;

  if (recording) {
    micBtn.classList.add('recording');
    micIcon.className = 'fa-solid fa-square';
  } else {
    micBtn.classList.remove('recording');
    micIcon.className = 'fa-solid fa-microphone';
  }
}

function handleInputKeyPress(event) {
  if (event.key === 'Enter') sendVoiceQuery();
}

function clearVoiceInput() {
  document.getElementById('voice-text-input').value = '';
  document.getElementById('ai-response-card').style.display = 'none';
}

function startVisualizerAnimation() {
  const canvas = document.getElementById('audio-visualizer');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');

  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const bars = 28;
    const barWidth = canvas.width / bars;

    for (let i = 0; i < bars; i++) {
      const height = isRecording ? Math.random() * 32 + 4 : 2;
      ctx.fillStyle = '#06b6d4';
      ctx.fillRect(i * barWidth, (canvas.height - height) / 2, barWidth - 3, height);
    }
    if (isRecording) animFrameId = requestAnimationFrame(draw);
  }
  draw();
}

function stopVisualizerAnimation() {
  if (animFrameId) cancelAnimationFrame(animFrameId);
  const canvas = document.getElementById('audio-visualizer');
  if (canvas) {
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
  }
}

async function sendVoiceQuery() {
  const query = document.getElementById('voice-text-input').value.trim();
  if (!query) {
    showToast('Please speak or type a civic issue first!', 'warning');
    return;
  }

  document.getElementById('mic-state-label').innerText = "AI Analyzing NLP intent & emergency levels...";
  const sendBtn = document.getElementById('send-btn');
  sendBtn.disabled = true;
  sendBtn.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i> Analyzing...`;

  try {
    const lang = document.getElementById('language-select').value;
    const res = await fetch('/api/voice/assistant', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ voiceTranscript: query, language: lang })
    });

    const data = await res.json();
    if (data.success && data.aiResponse) {
      currentAiVoiceResponse = { ...data.aiResponse, rawQuery: query };
      displayAiVoiceCard(data.aiResponse);
      speakAiResponse();
    }
  } catch (err) {
    console.error('Voice AI backend error:', err);
    showToast('Failed to connect to Voice AI backend.', 'error');
  } finally {
    sendBtn.disabled = false;
    sendBtn.innerHTML = `<i class="fa-solid fa-paper-plane"></i> Process AI Query`;
    document.getElementById('mic-state-label').innerText = "Click Microphone to Start Speaking";
  }
}

function displayAiVoiceCard(ai) {
  const card = document.getElementById('ai-response-card');
  card.style.display = 'block';

  document.getElementById('ai-intent-tag').innerText = ai.intent || 'CIVIC_REPORT';
  document.getElementById('ai-response-text').innerText = ai.replyText;
  document.getElementById('ai-category').innerText = ai.category || 'General';
  document.getElementById('ai-department').innerText = ai.department || 'Municipal Helpdesk';
  document.getElementById('ai-priority').innerText = ai.suggestedPriority || 'Medium';

  document.getElementById('ai-cat-confidence').innerText = `${ai.confidence ? ai.confidence.category : 92}%`;
  document.getElementById('ai-prio-confidence').innerText = `${ai.confidence ? ai.confidence.priority : 88}%`;

  const factorsList = document.getElementById('ai-factors-list');
  if (ai.explainableAi && ai.explainableAi.factors) {
    factorsList.innerHTML = ai.explainableAi.factors.map(f => `<li><i class="fa-solid fa-check text-cyan"></i> ${f}</li>`).join('');
  } else {
    factorsList.innerHTML = `<li><i class="fa-solid fa-check text-cyan"></i> Matched municipal category tags</li>`;
  }
}

function toggleAccordion(id) {
  const el = document.getElementById(id);
  if (el) el.style.display = el.style.display === 'none' ? 'block' : 'none';
}

function speakAiResponse() {
  if (!synth) return;
  const text = document.getElementById('ai-response-text').innerText;
  if (!text) return;

  synth.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = document.getElementById('language-select').value || 'en-US';
  utterance.rate = 0.95;

  const speakerIcon = document.getElementById('speaker-icon');
  utterance.onstart = () => { if (speakerIcon) speakerIcon.className = 'fa-solid fa-volume-high fa-beat'; };
  utterance.onend = () => { if (speakerIcon) speakerIcon.className = 'fa-solid fa-volume-high'; };
  synth.speak(utterance);
}

async function submitAiVoiceReport() {
  if (!currentAiVoiceResponse) return;

  try {
    const res = await fetch('/api/reports', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: currentAiVoiceResponse.suggestedTitle || 'Voice AI Reported Issue',
        category: currentAiVoiceResponse.category,
        priority: currentAiVoiceResponse.suggestedPriority,
        description: currentAiVoiceResponse.replyText,
        voiceTranscript: currentAiVoiceResponse.rawQuery,
        location: 'Ward 4 (Voice Geo-Tagged)',
        reporterName: currentRole === 'Admin' ? 'Admin Commander' : 'Sarah Jenkins'
      })
    });

    const data = await res.json();
    if (res.ok) {
      showToast('Complaint successfully registered in municipal registry!', 'success');
      document.getElementById('ai-response-card').style.display = 'none';
      document.getElementById('voice-text-input').value = '';
      await loadAllData();
      navigateTo('citizen');
    }
  } catch (err) {
    console.error('Failed to submit voice report:', err);
    showToast('Failed to register complaint.', 'error');
  }
}

/* ==================================================
   CITIZEN DASHBOARD LOGIC
   ================================================== */

function renderCitizenDashboard() {
  const container = document.getElementById('citizen-complaints-grid');
  if (!container) return;

  const userReports = allReportsData; // Showcase all reports in citizen dashboard for demo

  const pending = userReports.filter(r => r.status === 'Submitted' || r.status === 'Pending').length;
  const progress = userReports.filter(r => r.status === 'In Progress').length;
  const resolved = userReports.filter(r => r.status === 'Resolved').length;

  document.getElementById('c-stat-total').innerText = userReports.length;
  document.getElementById('c-stat-pending').innerText = pending;
  document.getElementById('c-stat-progress').innerText = progress;
  document.getElementById('c-stat-resolved').innerText = resolved;

  if (userReports.length === 0) {
    container.innerHTML = `<div style="grid-column:1/-1; text-align:center; color:var(--text-muted); padding:2rem;">No complaints registered yet.</div>`;
    return;
  }

  container.innerHTML = userReports.map(r => {
    const statusClass = (r.status || 'Submitted').replace(/\s+/g, '-');
    const dateFormatted = new Date(r.createdAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

    return `
      <div class="report-item-card">
        <div>
          <div class="report-top">
            <span class="report-category">${r.category}</span>
            <span class="status-badge status-${statusClass}">${r.status}</span>
          </div>

          <h4 class="report-title">${r.title}</h4>
          <p class="report-desc">${r.description}</p>

          ${r.voiceTranscript ? `
            <div class="voice-note-box">
              <i class="fa-solid fa-quote-left"></i> "${r.voiceTranscript}"
            </div>
          ` : ''}
        </div>

        <div>
          <div class="report-meta">
            <span><i class="fa-solid fa-location-dot"></i> ${r.location}</span>
            <span><i class="fa-solid fa-calendar"></i> ${dateFormatted}</span>
          </div>

          <button class="btn btn-secondary btn-sm" style="margin-top:12px; width:100%; justify-content:center;" onclick="openComplaintDetailModal('${r.id}')">
            <i class="fa-solid fa-eye"></i> View Detail & Timeline
          </button>
        </div>
      </div>
    `;
  }).join('');
}

/* ==================================================
   ADMIN COMMAND CENTER LOGIC
   ================================================== */

function renderAdminDashboard() {
  const activeReports = allReportsData;

  const total = activeReports.length;
  const pending = activeReports.filter(r => r.status === 'Submitted' || r.status === 'Pending').length;
  const high = activeReports.filter(r => r.priority === 'High').length;
  const progress = activeReports.filter(r => r.status === 'In Progress').length;
  const resolved = activeReports.filter(r => r.status === 'Resolved').length;
  const dups = activeReports.filter(r => r.duplicateInfo && r.duplicateInfo.isDuplicate).length;

  document.getElementById('admin-stat-total').innerText = total;
  document.getElementById('admin-stat-pending').innerText = pending;
  document.getElementById('admin-stat-high').innerText = high;
  document.getElementById('admin-stat-progress').innerText = progress;
  document.getElementById('admin-stat-resolved').innerText = resolved;
  document.getElementById('admin-stat-dup').innerText = dups;

  renderAdminTable(activeReports);
  renderAdminCharts();
}

function renderAdminTable(reports) {
  const tbody = document.getElementById('admin-table-body');
  if (!tbody) return;

  if (!reports || reports.length === 0) {
    tbody.innerHTML = `<tr><td colspan="8" style="text-align:center; color:var(--text-muted); padding:2rem;">No complaint records found.</td></tr>`;
    return;
  }

  tbody.innerHTML = reports.map(r => {
    const statusClass = (r.status || 'Submitted').replace(/\s+/g, '-');
    const dateFormatted = new Date(r.createdAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });

    return `
      <tr>
        <td style="font-family:var(--font-mono); font-weight:700; color:var(--accent-cyan);">${r.id}</td>
        <td>
          <div style="font-weight:600;">${r.title}</div>
          <span style="font-size:0.75rem; color:var(--text-muted);">${r.category}</span>
        </td>
        <td>
          <span style="font-weight:700; color: ${r.priority === 'High' ? 'var(--accent-rose)' : r.priority === 'Medium' ? 'var(--accent-amber)' : 'var(--accent-emerald)'}">
            ${r.priority}
          </span>
        </td>
        <td style="font-size:0.83rem;">${r.location}</td>
        <td style="font-size:0.83rem;">${r.reporterName || 'Citizen'}</td>
        <td>
          <select onchange="updateDepartmentAssignment('${r.id}', this.value)" style="background:var(--bg-input); border:1px solid var(--border-color); color:var(--text-main); font-size:0.78rem; padding:4px 8px; border-radius:4px;">
            <option value="${r.department}" selected>${r.department || 'Select Department'}</option>
            <option value="Public Works & Roads Department">Public Works & Roads</option>
            <option value="Sanitation & Solid Waste Management">Sanitation & Waste</option>
            <option value="Water & Sewage Authority">Water & Sewage</option>
            <option value="Electrical & Public Lighting Bureau">Electrical & Lighting</option>
          </select>
        </td>
        <td>
          <select onchange="updateComplaintStatus('${r.id}', this.value)" style="background:var(--bg-input); border:1px solid var(--border-color); color:var(--text-main); font-size:0.78rem; padding:4px 8px; border-radius:4px;" class="status-${statusClass}">
            <option value="Submitted" ${r.status === 'Submitted' ? 'selected' : ''}>Submitted</option>
            <option value="Pending" ${r.status === 'Pending' ? 'selected' : ''}>Pending</option>
            <option value="In Progress" ${r.status === 'In Progress' ? 'selected' : ''}>In Progress</option>
            <option value="Resolved" ${r.status === 'Resolved' ? 'selected' : ''}>Resolved</option>
            <option value="Rejected" ${r.status === 'Rejected' ? 'selected' : ''}>Rejected</option>
          </select>
        </td>
        <td>
          <button class="btn btn-secondary btn-sm" onclick="openComplaintDetailModal('${r.id}')">
            <i class="fa-solid fa-eye"></i> View
          </button>
        </td>
      </tr>
    `;
  }).join('');
}

function filterAdminTable() {
  const query = document.getElementById('admin-search').value.toLowerCase();
  const filtered = allReportsData.filter(r =>
    (r.id + r.title + r.category + r.location + r.reporterName + r.status).toLowerCase().includes(query)
  );
  renderAdminTable(filtered);
}

async function updateComplaintStatus(id, newStatus) {
  try {
    const res = await fetch(`/api/reports/${id}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: newStatus, actor: 'Admin Command Center' })
    });

    if (res.ok) {
      showToast(`Complaint ${id} status updated to ${newStatus}`, 'success');
      await loadAllData();
      renderAdminDashboard();
    }
  } catch (err) {
    console.error('Failed to update status:', err);
    showToast('Failed to update status.', 'error');
  }
}

async function updateDepartmentAssignment(id, department) {
  try {
    const res = await fetch(`/api/reports/${id}/assign`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ department })
    });

    if (res.ok) {
      showToast(`Reassigned ${id} to ${department}`, 'info');
      await loadAllData();
    }
  } catch (err) {
    console.error('Failed to assign department:', err);
  }
}

function renderAdminCharts() {
  const catCanvas = document.getElementById('categoryChart');
  const statCanvas = document.getElementById('statusChart');
  if (!catCanvas || !statCanvas) return;

  const categories = {};
  const statuses = { Submitted: 0, Pending: 0, 'In Progress': 0, Resolved: 0 };

  allReportsData.forEach(r => {
    categories[r.category] = (categories[r.category] || 0) + 1;
    if (statuses[r.status] !== undefined) statuses[r.status]++;
  });

  if (chartCategoryInstance) chartCategoryInstance.destroy();
  if (chartStatusInstance) chartStatusInstance.destroy();

  chartCategoryInstance = new Chart(catCanvas, {
    type: 'doughnut',
    data: {
      labels: Object.keys(categories),
      datasets: [{
        data: Object.values(categories),
        backgroundColor: ['#6366f1', '#06b6d4', '#10b981', '#f59e0b', '#f43f5e']
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { labels: { color: '#94a3b8' } } }
    }
  });

  chartStatusInstance = new Chart(statCanvas, {
    type: 'bar',
    data: {
      labels: Object.keys(statuses),
      datasets: [{
        label: 'Complaint Status Count',
        data: Object.values(statuses),
        backgroundColor: ['#f59e0b', '#fbbf24', '#c084fc', '#10b981']
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      scales: {
        x: { ticks: { color: '#94a3b8' }, grid: { color: '#334155' } },
        y: { ticks: { color: '#94a3b8' }, grid: { color: '#334155' } }
      },
      plugins: { legend: { display: false } }
    }
  });
}

/* ==================================================
   COMPLAINT DETAIL & TIMELINE MODAL
   ================================================== */

async function openComplaintDetailModal(id) {
  let complaint = allReportsData.find(c => c.id === id || c._id === id);
  if (!complaint) {
    try {
      const res = await fetch(`/api/reports/${id}`);
      complaint = await res.json();
    } catch (e) {}
  }

  if (!complaint) {
    showToast('Complaint record not found.', 'error');
    return;
  }

  document.getElementById('detail-id').innerText = complaint.id;
  document.getElementById('detail-title').innerText = complaint.title;
  document.getElementById('detail-category-tag').innerText = complaint.category;
  document.getElementById('detail-description').innerText = complaint.description;

  const voiceBox = document.getElementById('detail-voice-box');
  if (complaint.voiceTranscript) {
    voiceBox.style.display = 'block';
    document.getElementById('detail-voice-text').innerText = complaint.voiceTranscript;
  } else {
    voiceBox.style.display = 'none';
  }

  const photoBox = document.getElementById('detail-photo-container');
  if (complaint.photo) {
    photoBox.innerHTML = `<img src="${complaint.photo}" alt="Complaint Photo Evidence">`;
  } else {
    photoBox.innerHTML = `<span style="font-size:0.83rem; color:var(--text-dim); italic;">No photo evidence attached.</span>`;
  }

  document.getElementById('detail-location').innerText = complaint.location;
  document.getElementById('detail-coords').innerText = `(Lat: ${complaint.latitude || 13.0827}, Lng: ${complaint.longitude || 80.2707})`;

  document.getElementById('detail-cat-conf').innerText = `${complaint.aiClassification ? complaint.aiClassification.categoryConfidence : 95}%`;
  document.getElementById('detail-prio-conf').innerText = `${complaint.aiClassification ? complaint.aiClassification.priorityConfidence : 90}%`;
  document.getElementById('detail-dept').innerText = complaint.department || 'Public Works';

  const dupBox = document.getElementById('detail-dup-box');
  if (complaint.duplicateInfo && complaint.duplicateInfo.isDuplicate) {
    dupBox.style.display = 'flex';
    document.getElementById('detail-dup-text').innerText = `Duplicate Warning (${complaint.duplicateInfo.confidence}% match with ${complaint.duplicateInfo.matchedComplaintId})`;
  } else {
    dupBox.style.display = 'none';
  }

  // Render Interactive Timeline Stepper
  const timelineContainer = document.getElementById('detail-timeline');
  const timeline = complaint.timeline || [
    { stage: 'Submitted', status: 'Completed', note: 'Report logged in system', actor: 'Citizen', timestamp: complaint.createdAt },
    { stage: 'AI Classified', status: 'Completed', note: `Tagged as ${complaint.priority} Priority`, actor: 'CivicVoice AI', timestamp: complaint.createdAt }
  ];

  timelineContainer.innerHTML = timeline.map(item => {
    const isCompleted = item.status === 'Completed';
    const isActive = item.status === 'Active';
    const dateFormatted = new Date(item.timestamp).toLocaleDateString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });

    return `
      <div class="timeline-step ${isCompleted ? 'completed' : isActive ? 'active' : ''}">
        <div class="timeline-step-dot"></div>
        <div class="step-meta">
          <span>${item.stage}</span>
          <span style="font-size:0.75rem; color:var(--text-dim);">${dateFormatted}</span>
        </div>
        <div class="step-note">${item.note} (${item.actor})</div>
      </div>
    `;
  }).join('');

  document.getElementById('complaint-detail-modal').classList.add('active');
}

function closeComplaintDetailModal() {
  document.getElementById('complaint-detail-modal').classList.remove('active');
}

/* ==================================================
   UTILITIES: GEOLOCATION & PHOTO PREVIEW
   ================================================== */

function fetchDeviceLocation(latInputId, lngInputId, locationTextId) {
  if (!('geolocation' in navigator)) {
    showToast('Browser does not support GPS Geolocation.', 'warning');
    return;
  }

  showToast('Fetching GPS coordinates...', 'info');
  navigator.geolocation.getCurrentPosition(
    pos => {
      const { latitude, longitude } = pos.coords;
      document.getElementById(latInputId).value = latitude.toFixed(4);
      document.getElementById(lngInputId).value = longitude.toFixed(4);
      if (locationTextId) {
        document.getElementById(locationTextId).value = `Ward 4 GPS Pin (${latitude.toFixed(4)}, ${longitude.toFixed(4)})`;
      }
      showToast('GPS coordinates updated successfully!', 'success');
    },
    err => {
      console.warn('Geolocation error:', err.message);
      document.getElementById(latInputId).value = '13.0839';
      document.getElementById(lngInputId).value = '80.2700';
      if (locationTextId) {
        document.getElementById(locationTextId).value = '5th Ave & Elm St, Ward 4 (Default Pin)';
      }
      showToast('Using municipal default location pin.', 'info');
    }
  );
}

function previewImage(input, previewContainerId) {
  const container = document.getElementById(previewContainerId);
  if (!container) return;

  if (input.files && input.files[0]) {
    const reader = new FileReader();
    reader.onload = e => {
      container.innerHTML = `<img src="${e.target.result}" alt="Preview Upload">`;
    };
    reader.readAsDataURL(input.files[0]);
  }
}

function openNewReportModal() {
  document.getElementById('new-report-modal').classList.add('active');
}

function closeNewReportModal() {
  document.getElementById('new-report-modal').classList.remove('active');
}

async function handleManualReportSubmit(event) {
  event.preventDefault();

  const title = document.getElementById('manual-title').value.trim();
  const category = document.getElementById('manual-category').value;
  const priority = document.getElementById('manual-priority').value;
  const location = document.getElementById('manual-location').value.trim();
  const description = document.getElementById('manual-description').value.trim();

  try {
    const res = await fetch('/api/reports', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title,
        category,
        priority,
        location,
        description,
        reporterName: currentRole === 'Admin' ? 'Admin Commander' : 'Sarah Jenkins'
      })
    });

    if (res.ok) {
      showToast('Civic complaint successfully registered!', 'success');
      closeNewReportModal();
      document.getElementById('new-report-form').reset();
      await loadAllData();
      navigateTo('citizen');
    }
  } catch (err) {
    console.error('Manual submit error:', err);
    showToast('Failed to submit report.', 'error');
  }
}
