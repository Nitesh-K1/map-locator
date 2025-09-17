class LiveLocationTracker {
  constructor() {
    this.map = null;
    this.userMarker = null;
    this.startMarker = null;
    this.destinationMarker = null;
    this.routeControl = null;
    this.watchId = null;
    this.isNavigating = false;
    this.userLocation = null;
    this.trackingMode = "auto";
    this.lastUpdateTime = null;
    this.locationHistory = [];
    this.maxHistoryLength = 100;
    this.accuracyCircle = null;
    this.wakeLock = null;
    this.config = {
      defaultZoom: 15,
      worldZoom: 2,
      highAccuracy: true,
      timeout: 10000,
      maximumAge: 60000,
      updateInterval: 1000,
      minDistanceForUpdate: 5,
      routeColor: "#667eea",
      routeWeight: 6,
      routeOpacity: 0.8,
    };
    this.init();
  }
  init() {
    this.initMap();
    this.bindEvents();
    this.initToastSystem();
    this.loadSettings();
    this.requestLocation();
    this.showToast("Welcome! Allow location access for live tracking.", "info");
  }
  initMap() {
    this.map = L.map("map", {
      center: [20, 0],
      zoom: this.config.worldZoom,
      zoomControl: true,
      attributionControl: true,
    });
    const osmLayer = L.tileLayer(
      "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
      {
        attribution: "© OpenStreetMap contributors",
        maxZoom: 19,
        name: "OpenStreetMap",
      }
    );
    const satelliteLayer = L.tileLayer(
      "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
      { attribution: "© Esri, Maxar, GeoEye", maxZoom: 18, name: "Satellite" }
    );
    osmLayer.addTo(this.map);
    L.control
      .layers({ "Street Map": osmLayer, Satellite: satelliteLayer })
      .addTo(this.map);
    this.map.on("click", (e) => this.onMapClick(e));
    this.map.on("contextmenu", (e) => this.onMapRightClick(e));
    this.map.on("zoomend", () => this.onMapZoom());
    L.control.scale().addTo(this.map);
  }
  requestLocation() {
    if (!navigator.geolocation) {
      this.updateStatus(
        "Geolocation is not supported by this browser",
        "error"
      );
      this.showToast("Geolocation not supported", "error");
      return;
    }
    this.showLoading(true);
    navigator.geolocation.getCurrentPosition(
      (position) => this.onLocationSuccess(position),
      (error) => this.onLocationError(error),
      {
        enableHighAccuracy: this.config.highAccuracy,
        timeout: this.config.timeout,
        maximumAge: this.config.maximumAge,
      }
    );
  }
  onLocationSuccess(position) {
    const { latitude, longitude, accuracy, timestamp } = position.coords;
    this.userLocation = [latitude, longitude];
    this.lastUpdateTime = timestamp;
    this.addToHistory(latitude, longitude, timestamp);
    if (this.trackingMode === "auto") {
      this.map.setView(this.userLocation, this.config.defaultZoom);
    }
    this.addUserMarker(latitude, longitude, accuracy);
    this.startLiveTracking();
    this.showLoading(false);
    this.updateStatus("Location found! Live tracking active.", "success");
    this.showToast(
      `Location acquired (±${Math.round(accuracy)}m accuracy)`,
      "success"
    );
    this.updateInfoPanel();
  }
  onLocationError(error) {
    this.showLoading(false);
    let message = "Location access failed: ";
    let toastMessage = "Location Error";
    switch (error.code) {
      case error.PERMISSION_DENIED:
        message += "Permission denied. Please allow location access.";
        toastMessage = "Location permission denied";
        break;
      case error.POSITION_UNAVAILABLE:
        message += "Position unavailable. Check your GPS/network.";
        toastMessage = "Position unavailable";
        break;
      case error.TIMEOUT:
        message += "Request timed out. Retrying...";
        toastMessage = "Location timeout - retrying...";
        setTimeout(() => this.requestLocation(), 3000);
        break;
      default:
        message += "Unknown error occurred.";
        toastMessage = "Unknown location error";
    }
    this.updateStatus(message, "error");
    this.showToast(toastMessage, "error");
    this.updateInfoPanel("Location access failed");
    console.error("Geolocation error:", error);
  }
  addUserMarker(lat, lng, accuracy = null) {
    if (this.userMarker) this.map.removeLayer(this.userMarker);
    if (this.accuracyCircle) this.map.removeLayer(this.accuracyCircle);
    if (accuracy && accuracy < 100)
      this.accuracyCircle = L.circle([lat, lng], {
        radius: accuracy,
        color: "#667eea",
        fillColor: "#667eea",
        fillOpacity: 0.1,
        weight: 1,
        interactive: false,
      }).addTo(this.map);
    const userIcon = L.divIcon({
      className: "user-marker",
      html: `<div style="width:24px;height:24px;background:linear-gradient(45deg,#667eea,#764ba2);border:3px solid white;border-radius:50%;box-shadow:0 3px 15px rgba(0,0,0,0.4);position:relative;animation:pulse 2s infinite;"><div style="position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);width:8px;height:8px;background:white;border-radius:50%;"></div></div>`,
      iconSize: [24, 24],
      iconAnchor: [12, 12],
    });
    this.userMarker = L.marker([lat, lng], { icon: userIcon })
      .addTo(this.map)
      .bindPopup(
        `<div style="text-align:center;"><strong>You are here!</strong><br><small>Lat:${lat.toFixed(
          6
        )}</small><br><small>Lng:${lng.toFixed(6)}</small>${
          accuracy
            ? `<br><small>Accuracy: ±${Math.round(accuracy)}m</small>`
            : ""
        }</div>`
      );
  }
  startLiveTracking() {
    if (this.watchId) navigator.geolocation.clearWatch(this.watchId);
    this.watchId = navigator.geolocation.watchPosition(
      (position) => this.onLocationUpdate(position),
      (error) => this.onLocationTrackingError(error),
      {
        enableHighAccuracy: this.config.highAccuracy,
        timeout: 5000,
        maximumAge: this.config.updateInterval,
      }
    );
  }
  onLocationUpdate(position) {
    const { latitude, longitude, accuracy, timestamp } = position.coords;
    const newLocation = [latitude, longitude];
    if (this.userLocation) {
      const distance = this.calculateDistance(this.userLocation, newLocation);
      if (distance < this.config.minDistanceForUpdate) return;
    }
    this.userLocation = newLocation;
    this.lastUpdateTime = timestamp;
    this.addToHistory(latitude, longitude, timestamp);
    this.addUserMarker(latitude, longitude, accuracy);
    if (this.trackingMode === "auto") this.map.panTo(this.userLocation);
    if (this.isNavigating && this.destinationMarker) this.updateRoute();
    this.updateInfoPanel();
  }
  onLocationTrackingError(error) {
    console.warn("Location tracking error:", error);
    if (error.code === error.TIMEOUT) return;
    this.showToast("Location tracking interrupted", "warning");
  }
  onMapClick(e) {
    const { lat, lng } = e.latlng;
    this.addMarker(lat, lng);
  }
  onMapRightClick(e) {
    const { lat, lng } = e.latlng;
    const popup = L.popup()
      .setLatLng(e.latlng)
      .setContent(
        `<div style="text-align:center;min-width:150px;"><strong>Coordinates:</strong><br><small>${lat.toFixed(
          6
        )}, ${lng.toFixed(
          6
        )}</small><br><br><button onclick="tracker.addMarker(${lat}, ${lng})" class="btn small">Add Marker</button><br><button onclick="tracker.shareLocation(${lat}, ${lng})" class="btn small" style="margin-top:5px;">Share Location</button></div>`
      )
      .openOn(this.map);
  }
  onMapZoom() {
    const zoom = this.map.getZoom();
    if (zoom < 5) this.showToast("Zoom in for better accuracy", "info");
  }
  addMarker(lat, lng) {
    if (!this.startMarker) this.addStartMarker(lat, lng);
    else if (!this.destinationMarker) this.addDestinationMarker(lat, lng);
    else {
      this.resetMarkers();
      this.addStartMarker(lat, lng);
    }
    this.updateInfoPanel();
  }
  addStartMarker(lat, lng) {
    const startIcon = L.divIcon({
      className: "start-marker",
      html: `<div style="width:20px;height:20px;background:linear-gradient(45deg,#27ae60,#2ecc71);border:3px solid white;border-radius:50%;box-shadow:0 3px 10px rgba(0,0,0,0.3);display:flex;align-items:center;justify-content:center;color:white;font-weight:bold;font-size:10px;">S</div>`,
      iconSize: [20, 20],
      iconAnchor: [10, 10],
    });
    this.startMarker = L.marker([lat, lng], { icon: startIcon })
      .addTo(this.map)
      .bindPopup(
        `<div style="text-align:center;"><strong>Start Point</strong><br><small>${lat.toFixed(
          6
        )}, ${lng.toFixed(
          6
        )}</small><br><button onclick="tracker.removeStartMarker()" class="btn small danger" style="margin-top:5px;">Remove</button></div>`
      );
    this.updateStatus(
      "Start point added. Click again to add destination.",
      "success"
    );
    this.showToast("Start point added", "success");
  }
  addDestinationMarker(lat, lng) {
    const destIcon = L.divIcon({
      className: "destination-marker",
      html: `<div style="width:20px;height:20px;background:linear-gradient(45deg,#e74c3c,#c0392b);border:3px solid white;border-radius:50%;box-shadow:0 3px 10px rgba(0,0,0,0.3);display:flex;align-items:center;justify-content:center;color:white;font-weight:bold;font-size:10px;">D</div>`,
      iconSize: [20, 20],
      iconAnchor: [10, 10],
    });
    this.destinationMarker = L.marker([lat, lng], { icon: destIcon })
      .addTo(this.map)
      .bindPopup(
        `<div style="text-align:center;"><strong>Destination</strong><br><small>${lat.toFixed(
          6
        )}, ${lng.toFixed(
          6
        )}</small><br><button onclick="tracker.removeDestinationMarker()" class="btn small danger" style="margin-top:5px;">Remove</button></div>`
      );
    this.createRoutes();
    this.enableNavigation();
    this.updateStatus("Route created! Select a route to navigate.", "success");
    this.showToast("Destination added - routes displayed!", "success");
  }
  createRoutes() {
    if (!this.startMarker || !this.destinationMarker) return;
    if (this.routeControl) {
      this.map.removeControl(this.routeControl);
    }
    const startPoint = this.startMarker.getLatLng();
    const endPoint = this.destinationMarker.getLatLng();
    this.routeControl = L.Routing.control({
      waypoints: [startPoint, endPoint],
      routeWhileDragging: false,
      show: true,
      createMarker: () => null,
      lineOptions: {
        styles: [
          {
            color: this.config.routeColor,
            weight: this.config.routeWeight,
            opacity: this.config.routeOpacity,
          },
        ],
      },
      router: L.Routing.osrmv1({
        serviceUrl: "https://router.project-osrm.org/route/v1",
      }),
      fitSelectedRoutes: true,
      plan: L.Routing.plan([startPoint, endPoint], {
        createMarker: () => null,
      }),
    }).addTo(this.map);
    this.routeControl.on("routesfound", (e) => {
      const routes = e.routes;
      const container = this.routeControl.getContainer();
      if (container) {
        container.innerHTML = "";
        routes.forEach((route, index) => {
          const btn = document.createElement("button");
          btn.textContent = `Route ${index + 1} - ${(
            route.summary.totalDistance / 1000
          ).toFixed(2)}km, ~${Math.round(route.summary.totalTime / 60)}min`;
          btn.className = "route-select-btn";
          btn.onclick = () => {
            this.routeControl.setWaypoints([startPoint, endPoint]);
            this.routeControl.selectRoute(index);
            this.showToast(`Route ${index + 1} selected`, "success");
          };
          container.appendChild(btn);
        });
      }
    });
  }
  updateRoute() {
    if (!this.routeControl || !this.userLocation || !this.destinationMarker)
      return;
    const endPoint = this.destinationMarker.getLatLng();
    this.routeControl.setWaypoints([
      L.latLng(this.userLocation[0], this.userLocation[1]),
      endPoint,
    ]);
  }
  startNavigation() {
    if (!this.destinationMarker) {
      this.showToast("Please set a destination first", "warning");
      return;
    }
    this.isNavigating = true;
    const navBtn = document.getElementById("startNavBtn");
    navBtn.textContent = "Stop Navigation";
    navBtn.classList.add("active");
    this.trackingMode = "auto";
    const trackingSelect = document.getElementById("trackingMode");
    if (trackingSelect) trackingSelect.value = "auto";
    if (this.userLocation && this.destinationMarker) this.updateRoute();
    this.updateStatus(
      "Navigation started! Route updates with your location.",
      "success"
    );
    this.showToast("Navigation started!", "success");
    this.requestWakeLock();
  }
  stopNavigation() {
    this.isNavigating = false;
    const navBtn = document.getElementById("startNavBtn");
    navBtn.textContent = "Start Navigation";
    navBtn.classList.remove("active");
    this.updateStatus("Navigation stopped.", "info");
    this.showToast("Navigation stopped", "info");
    this.releaseWakeLock();
  }
  enableNavigation() {
    const navBtn = document.getElementById("startNavBtn");
    if (navBtn) navBtn.disabled = false;
  }
  resetMarkers() {
    if (this.startMarker) {
      this.map.removeLayer(this.startMarker);
      this.startMarker = null;
    }
    if (this.destinationMarker) {
      this.map.removeLayer(this.destinationMarker);
      this.destinationMarker = null;
    }
    if (this.routeControl) {
      this.map.removeControl(this.routeControl);
      this.routeControl = null;
    }
    this.stopNavigation();
    const navBtn = document.getElementById("startNavBtn");
    if (navBtn) navBtn.disabled = true;
    this.updateStatus("All markers and routes cleared.", "success");
    this.showToast("Map reset complete", "success");
    this.updateInfoPanel();
  }
  removeStartMarker() {
    if (this.startMarker) {
      this.map.removeLayer(this.startMarker);
      this.startMarker = null;
      this.resetRoute();
      this.showToast("Start point removed", "info");
      this.updateInfoPanel();
    }
  }
  removeDestinationMarker() {
    if (this.destinationMarker) {
      this.map.removeLayer(this.destinationMarker);
      this.destinationMarker = null;
      this.resetRoute();
      this.showToast("Destination removed", "info");
      this.updateInfoPanel();
    }
  }
  resetRoute() {
    if (this.routeControl) {
      this.map.removeControl(this.routeControl);
      this.routeControl = null;
    }
    this.stopNavigation();
    const navBtn = document.getElementById("startNavBtn");
    if (navBtn) navBtn.disabled = true;
  }
  addMarkerFromInput() {
    const latInput = document.getElementById("latInput");
    const lngInput = document.getElementById("lngInput");
    if (!latInput || !lngInput) {
      this.showToast("Input fields not found", "error");
      return;
    }
    const lat = parseFloat(latInput.value);
    const lng = parseFloat(lngInput.value);
    if (isNaN(lat) || isNaN(lng)) {
      this.updateStatus(
        "Please enter valid latitude and longitude values",
        "error"
      );
      this.showToast("Invalid coordinates", "error");
      return;
    }
    if (lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      this.updateStatus(
        "Invalid range. Lat: -90 to 90, Lng: -180 to 180",
        "error"
      );
      this.showToast("Coordinates out of range", "error");
      return;
    }
    this.addMarker(lat, lng);
    this.map.setView([lat, lng], this.config.defaultZoom);
    latInput.value = "";
    lngInput.value = "";
    this.showToast(
      `Marker added at ${lat.toFixed(4)}, ${lng.toFixed(4)}`,
      "success"
    );
  }
  centerOnUser() {
    if (!this.userLocation) {
      this.showToast("Location not available", "warning");
      return;
    }
    this.map.setView(this.userLocation, this.config.defaultZoom);
    this.showToast("Centered on your location", "success");
  }
  getCurrentLocation() {
    this.showToast("Getting your location...", "info");
    this.requestLocation();
  }
  shareLocation(lat = null, lng = null) {
    const coords = lat && lng ? [lat, lng] : this.userLocation;
    if (!coords) {
      this.showToast("No location to share", "warning");
      return;
    }
    const url = `https://www.google.com/maps?q=${coords[0]},${coords[1]}`;
    if (navigator.share) {
      navigator.share({
        title: "My Location",
        text: `Check out this location: ${coords[0].toFixed(
          6
        )}, ${coords[1].toFixed(6)}`,
        url: url,
      });
    } else {
      navigator.clipboard
        .writeText(url)
        .then(() => {
          this.showToast("Location link copied to clipboard", "success");
        })
        .catch(() => {
          this.showToast("Could not copy to clipboard", "warning");
        });
    }
  }
  bindEvents() {
    [
      "addMarkerBtn",
      "startNavBtn",
      "resetBtn",
      "getCurrentLocationBtn",
      "centerMapBtn",
      "shareLocationBtn",
    ].forEach((id) => {
      const el = document.getElementById(id);
      if (el) {
        if (id === "startNavBtn") {
          el.addEventListener("click", () => {
            if (this.isNavigating) this.stopNavigation();
            else this.startNavigation();
          });
        } else {
          const func = {
            addMarkerBtn: () => this.addMarkerFromInput(),
            resetBtn: () => this.resetMarkers(),
            getCurrentLocationBtn: () => this.getCurrentLocation(),
            centerMapBtn: () => this.centerOnUser(),
            shareLocationBtn: () => this.shareLocation(),
          }[id];
          el.addEventListener("click", func);
        }
      }
    });
    ["latInput", "lngInput"].forEach((id) => {
      const el = document.getElementById(id);
      if (el) {
        el.addEventListener("keypress", (e) => {
          if (e.key === "Enter") this.addMarkerFromInput();
        });
      }
    });
    const panelToggle = document.getElementById("panelToggle");
    if (panelToggle)
      panelToggle.addEventListener("click", () => this.toggleControlsPanel());
    const trackingMode = document.getElementById("trackingMode");
    if (trackingMode)
      trackingMode.addEventListener("change", (e) => {
        this.trackingMode = e.target.value;
        this.saveSettings();
        this.showToast(`Tracking mode: ${e.target.value}`, "info");
      });
    document.addEventListener("keydown", (e) =>
      this.handleKeyboardShortcuts(e)
    );
    window.addEventListener("beforeunload", () => this.cleanup());
    window.addEventListener("online", () =>
      this.showToast("Back online", "success")
    );
    window.addEventListener("offline", () =>
      this.showToast("You are offline", "warning")
    );
  }
  handleKeyboardShortcuts(e) {
    if (e.ctrlKey || e.metaKey) {
      switch (e.key) {
        case "l":
          e.preventDefault();
          this.getCurrentLocation();
          break;
        case "r":
          e.preventDefault();
          this.resetMarkers();
          break;
        case "c":
          e.preventDefault();
          this.centerOnUser();
          break;
      }
    }
    if (e.key === "Escape") {
      this.map.closePopup();
    }
  }
  toggleControlsPanel() {
    const content = document.getElementById("panelContent");
    const toggle = document.getElementById("panelToggle");
    if (content && toggle) {
      content.classList.toggle("collapsed");
      toggle.textContent = content.classList.contains("collapsed") ? "+" : "−";
    }
  }
  updateStatus(message, type = "") {
    const statusEl = document.getElementById("status");
    if (statusEl) {
      statusEl.textContent = message;
      statusEl.className = `status ${type}`;
    }
  }
  updateInfoPanel(message = null) {
    const panel = document.getElementById("infoPanel");
    if (!panel) return;
    if (message) {
      panel.innerHTML = `<h3>Location Info</h3><p>${message}</p>`;
      return;
    }
    let content = "<h3>Location Info</h3>";
    if (this.userLocation) {
      const lastUpdate = this.lastUpdateTime
        ? new Date(this.lastUpdateTime).toLocaleTimeString()
        : "Unknown";
      content += `<div class="marker-info"><p><span class="live-indicator"></span><strong>Your Location:</strong></p><p>Lat: ${this.userLocation[0].toFixed(
        6
      )}</p><p>Lng: ${this.userLocation[1].toFixed(
        6
      )}</p><p><small>Updated: ${lastUpdate}</small></p></div>`;
    }
    if (this.startMarker) {
      const pos = this.startMarker.getLatLng();
      content += `<div class="marker-info"><p><strong>Start Point:</strong></p><p>Lat: ${pos.lat.toFixed(
        6
      )}</p><p>Lng: ${pos.lng.toFixed(6)}</p></div>`;
    }
    if (this.destinationMarker) {
      const pos = this.destinationMarker.getLatLng();
      let distance = "";
      if (this.userLocation) {
        const dist = this.calculateDistance(this.userLocation, [
          pos.lat,
          pos.lng,
        ]);
        distance = `<p><small>Distance: ${(dist / 1000).toFixed(
          2
        )}km</small></p>`;
      }
      content += `<div class="marker-info"><p><strong>Destination:</strong></p><p>Lat: ${pos.lat.toFixed(
        6
      )}</p><p>Lng: ${pos.lng.toFixed(6)}</p>${distance}</div>`;
    }
    if (this.isNavigating) {
      content +=
        '<p style="color:#27ae60;font-weight:bold;text-align:center;">Navigation Active</p>';
    }
    if (this.locationHistory.length > 1) {
      content += `<p><small>Location history: ${this.locationHistory.length} points</small></p>`;
    }
    panel.innerHTML = content;
  }
  showLoading(show) {
    const overlay = document.getElementById("loadingOverlay");
    if (overlay) {
      overlay.style.display = show ? "flex" : "none";
    }
  }
  initToastSystem() {
    this.toastContainer = document.getElementById("toastContainer");
  }
  showToast(message, type = "info", duration = 4000) {
    if (!this.toastContainer) return;
    const toast = document.createElement("div");
    toast.className = `toast ${type}`;
    toast.innerHTML = `<div style="display:flex;justify-content:space-between;align-items:center;"><span>${message}</span><button onclick="this.parentElement.parentElement.remove()" style="background:none;border:none;color:#666;cursor:pointer;font-size:18px;" aria-label="Close notification">&times;</button></div>`;
    this.toastContainer.appendChild(toast);
    setTimeout(() => {
      if (toast.parentElement) toast.remove();
    }, duration);
    toast.addEventListener("click", () => {
      if (toast.parentElement) toast.remove();
    });
  }
  calculateDistance(point1, point2) {
    const R = 6371e3;
    const φ1 = (point1[0] * Math.PI) / 180;
    const φ2 = (point2[0] * Math.PI) / 180;
    const Δφ = ((point2[0] - point1[0]) * Math.PI) / 180;
    const Δλ = ((point2[1] - point1[1]) * Math.PI) / 180;
    const a =
      Math.sin(Δφ / 2) * Math.sin(Δφ / 2) +
      Math.cos(φ1) * Math.cos(φ2) * Math.sin(Δλ / 2) * Math.sin(Δλ / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
  }
  addToHistory(lat, lng, timestamp) {
    this.locationHistory.push({
      coordinates: [lat, lng],
      timestamp: timestamp,
    });
    if (this.locationHistory.length > this.maxHistoryLength)
      this.locationHistory.shift();
  }
  async requestWakeLock() {
    if ("wakeLock" in navigator) {
      try {
        const wakeLockPromise = navigator.wakeLock.request("screen");
        if (wakeLockPromise && typeof wakeLockPromise.then === "function") {
          this.wakeLock = await wakeLockPromise;
        } else {
          this.wakeLock = wakeLockPromise;
        }
        console.log("Wake lock acquired");
      } catch (err) {
        console.warn("Wake lock failed:", err);
      }
    }
  }
  releaseWakeLock() {
    if (this.wakeLock) {
      this.wakeLock.release();
      this.wakeLock = null;
      console.log("Wake lock released");
    }
  }
  saveSettings() {
    const settings = {
      trackingMode: this.trackingMode,
      lastLocation: this.userLocation,
      mapZoom: this.map ? this.map.getZoom() : this.config.defaultZoom,
      mapCenter: this.map ? this.map.getCenter() : null,
    };
    try {
      localStorage.setItem("locationTrackerSettings", JSON.stringify(settings));
    } catch (e) {
      console.warn("Could not save settings:", e);
    }
  }
  loadSettings() {
    try {
      const saved = localStorage.getItem("locationTrackerSettings");
      if (saved) {
        const settings = JSON.parse(saved);
        this.trackingMode = settings.trackingMode || "auto";
        const trackingSelect = document.getElementById("trackingMode");
        if (trackingSelect) trackingSelect.value = this.trackingMode;
        if (settings.mapCenter && settings.mapZoom && !this.userLocation) {
          setTimeout(() => {
            if (this.map && !this.userLocation)
              this.map.setView(
                [settings.mapCenter.lat, settings.mapCenter.lng],
                settings.mapZoom
              );
          }, 1000);
        }
      }
    } catch (e) {
      console.warn("Could not load settings:", e);
    }
  }
  checkFeatureSupport() {
    const features = {
      geolocation: "geolocation" in navigator,
      wakeLock: "wakeLock" in navigator,
      share: "share" in navigator,
      clipboard: "clipboard" in navigator,
      localStorage: (() => {
        try {
          localStorage.setItem("test", "test");
          localStorage.removeItem("test");
          return true;
        } catch (e) {
          return false;
        }
      })(),
    };
    console.log("Feature support:", features);
    if (!features.geolocation)
      this.showToast("Geolocation not supported on this device", "error");
    return features;
  }
  cleanup() {
    if (this.watchId) {
      navigator.geolocation.clearWatch(this.watchId);
      this.watchId = null;
    }
    this.releaseWakeLock();
    this.saveSettings();
    if (this.retryTimeout) clearTimeout(this.retryTimeout);
    console.log("Location tracker cleanup complete");
  }
}
let tracker;
document.addEventListener("DOMContentLoaded", () => {
  try {
    tracker = new LiveLocationTracker();
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker
        .register("sw.js")
        .then((registration) => {
          console.log("Service worker registered:", registration);
        })
        .catch((error) => {
          console.warn("Service worker registration failed:", error);
        });
    }
    console.log("Live Location Tracker initialized successfully");
  } catch (error) {
    console.error("Failed to initialize Location Tracker:", error);
    const statusEl = document.getElementById("status");
    if (statusEl) {
      statusEl.textContent =
        "Failed to initialize application. Please refresh the page.";
      statusEl.className = "status error";
    }
  }
});
if (typeof module !== "undefined" && module.exports) {
  module.exports = LiveLocationTracker;
}
