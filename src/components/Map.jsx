import React, { useEffect } from 'react';
import { MapContainer, TileLayer, Marker, useMap, useMapEvents } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

import markerIcon from 'leaflet/dist/images/marker-icon.png';
import markerShadow from 'leaflet/dist/images/marker-shadow.png';

let DefaultIcon = L.icon({
    iconUrl: markerIcon,
    shadowUrl: markerShadow,
    iconSize: [25, 41],
    iconAnchor: [12, 41]
});

L.Marker.prototype.options.icon = DefaultIcon;

const ChangeView = ({ center }) => {
    const map = useMap();
    useEffect(() => {
        if (center) map.setView([center.lat, center.lng]);
    }, [center]);
    return null;
};

const MapEvents = ({ onMouseMove, onMouseLeave }) => {
    useMapEvents({
        mousemove: (e) => {
            onMouseMove({ lat: e.latlng.lat, lng: e.latlng.lng, x: e.containerPoint.x, y: e.containerPoint.y });
        },
        mouseout: () => {
            onMouseLeave();
        }
    });
    return null;
};

const Map = ({ center, onMouseMove, onMouseLeave, children }) => {
    return (
        <main className="map-container" style={{ position: 'relative' }}>
            <MapContainer
                center={[center.lat, center.lng]}
                zoom={14}
                scrollWheelZoom={true}
                style={{ height: '100%', width: '100%' }}
                zoomControl={false}
            >
                <TileLayer
                    attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                    url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
                    maxZoom={19}
                    className="dark-tiles"
                />
                <ChangeView center={center} />
                <MapEvents onMouseMove={onMouseMove} onMouseLeave={onMouseLeave} />
                {children}
            </MapContainer>
        </main>
    );
};

export default Map;
