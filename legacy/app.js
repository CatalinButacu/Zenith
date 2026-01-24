const applicationConfig = {
    defaultLocation: { lat: 44.4268, lng: 26.1025 }, // Bucharest
    mapStyles: [
        { elementType: "geometry", stylers: [{ color: "#0f172a" }] },
        { elementType: "labels.text.stroke", stylers: [{ color: "#0f172a" }] },
        { elementType: "labels.text.fill", stylers: [{ color: "#94a3b8" }] },
        { featureType: "road", elementType: "geometry", stylers: [{ color: "#1e293b" }] },
        { featureType: "road", elementType: "geometry.stroke", stylers: [{ color: "#334155" }] },
        { featureType: "water", elementType: "geometry", stylers: [{ color: "#020617" }] }
    ],
    transitSpeeds: {
        walking: 5, // km/h
        bus: 15,
        transit: 30
    }
};

class RentOnTimeApp {
    constructor() {
        this.map = null;
        this.geocoder = null;
        this.mainMarker = null;
        this.maxMinutes = 30;
        this.mode = 'transit';

        this.ui = {
            addressInput: document.getElementById('address-search'),
            timeSlider: document.getElementById('time-slider'),
            timeDisplay: document.getElementById('time-display'),
            modeButtons: document.querySelectorAll('.mode-btn'),
            overlay: document.querySelector('.mock-isochrone-container'),
            pin: document.querySelector('.target-pin'),
            zones: {
                z1: document.querySelector('.isochrone-1'),
                z2: document.querySelector('.isochrone-2'),
                z3: document.querySelector('.isochrone-3')
            },
            labels: {
                l1: document.querySelector('.isochrone-1 .isochrone-label'),
                l2: document.querySelector('.isochrone-2 .isochrone-label'),
                l3: document.querySelector('.isochrone-3 .isochrone-label')
            }
        };

        window.initMap = () => this.initializeRealMap();
    }

    initializeRealMap() {
        this.geocoder = new google.maps.Geocoder();
        this.map = new google.maps.Map(document.getElementById('map-placeholder'), {
            center: applicationConfig.defaultLocation,
            zoom: 14,
            styles: applicationConfig.mapStyles,
            disableDefaultUI: true,
            backgroundColor: '#020617'
        });

        this.mainMarker = new google.maps.Marker({
            position: applicationConfig.defaultLocation,
            map: this.map,
            draggable: true,
            icon: {
                path: google.maps.SymbolPath.CIRCLE,
                scale: 0 // Hide default marker
            }
        });

        this.attachEventListeners();
        this.syncOverlayToMap();
        this.updateVisuals();
    }

    attachEventListeners() {
        this.ui.addressInput.addEventListener('keypress', (e) => {
            if (e.key === 'Enter') this.searchAddress(e.target.value);
        });

        this.ui.timeSlider.addEventListener('input', (e) => {
            this.maxMinutes = parseInt(e.target.value);
            this.ui.timeDisplay.innerText = `${this.maxMinutes} min`;
            this.updateVisuals();
        });

        this.ui.modeButtons.forEach(btn => {
            btn.addEventListener('click', () => {
                this.ui.modeButtons.forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                this.mode = btn.dataset.mode;
                this.updateVisuals();
            });
        });

        this.mainMarker.addListener('drag', () => this.syncOverlayToMap());
        this.map.addListener('bounds_changed', () => this.syncOverlayToMap());
    }

    searchAddress(address) {
        this.geocoder.geocode({ address }, (results, status) => {
            if (status === 'OK') {
                this.map.setCenter(results[0].geometry.location);
                this.mainMarker.setPosition(results[0].geometry.location);
                this.syncOverlayToMap();
            }
        });
    }

    syncOverlayToMap() {
        const projection = this.map.getProjection();
        if (!projection) return;

        const pos = this.mainMarker.getPosition();
        const topRight = this.map.getProjection().fromLatLngToPoint(this.map.getBounds().getNorthEast());
        const bottomLeft = this.map.getProjection().fromLatLngToPoint(this.map.getBounds().getSouthWest());
        const scale = Math.pow(2, this.map.getZoom());
        const worldPoint = projection.fromLatLngToPoint(pos);

        const mapDiv = document.getElementById('map-placeholder');
        const centerX = (worldPoint.x - bottomLeft.x) * scale;
        const centerY = (worldPoint.y - topRight.y) * scale;

        this.ui.overlay.style.left = `${centerX}px`;
        this.ui.overlay.style.top = `${centerY}px`;
    }

    updateVisuals() {
        const speed = applicationConfig.transitSpeeds[this.mode];
        const zoom = this.map.getZoom();
        const pixelsPerKm = this.calculatePixelsPerKm();

        const radiusBase = (speed * (this.maxMinutes / 60)) * pixelsPerKm;

        this.resizeZone(this.ui.zones.z1, radiusBase * 0.6);
        this.resizeZone(this.ui.zones.z2, radiusBase * 1.2);
        this.resizeZone(this.ui.zones.z3, radiusBase * 2.0);

        this.updateLabels();
    }

    resizeZone(el, radius) {
        el.style.width = `${radius * 2}px`;
        el.style.height = `${radius * 2}px`;
    }

    calculatePixelsPerKm() {
        const center = this.map.getCenter();
        const radius = 1; // 1km
        const points = 100;
        const lat = center.lat();
        const lng = center.lng();

        // Simple projection estimate
        const p1 = this.map.getProjection().fromLatLngToPoint(center);
        const p2 = this.map.getProjection().fromLatLngToPoint(new google.maps.LatLng(lat + 0.01, lng));
        const scale = Math.pow(2, this.map.getZoom());

        const pixelDist = Math.sqrt(Math.pow(p1.x - p2.x, 2) + Math.pow(p1.y - p2.y, 2)) * scale;
        const kmPerLat = 111;
        return (pixelDist / 0.01) / kmPerLat;
    }

    updateLabels() {
        const t = this.maxMinutes;
        this.ui.labels.l1.innerText = `0-${Math.round(t * 0.4)} min`;
        this.ui.labels.l2.innerText = `${Math.round(t * 0.4)}-${Math.round(t * 0.8)} min`;
        this.ui.labels.l3.innerText = `${Math.round(t * 0.8)}-${t} min`;
    }
}

document.addEventListener('DOMContentLoaded', () => {
    new RentOnTimeApp();
});
